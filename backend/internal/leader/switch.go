package leader

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sort"
)

// SwitchItem = 1 size yang saldonya dipindah dari PO asal ke PO tujuan (di line yang sama).
type SwitchItem struct {
	FromPoID  int64 `json:"from_ppic_master_so_id"`
	FromSoDet int64 `json:"from_so_det_id"`
	ToPoID    int64 `json:"to_ppic_master_so_id"`
	ToSoDet   int64 `json:"to_so_det_id"`
	Qty       int   `json:"qty"`
}

var (
	ErrSwitchEmpty  = errors.New("Belum ada qty switch")
	ErrSwitchSamePO = errors.New("PO asal dan tujuan tidak boleh sama")
	ErrSwitchTarget = errors.New("PO / size tidak ditemukan. Muat ulang lalu coba lagi.")
)

// TargetRow = 1 size dari PO lain yang bisa jadi tujuan switch.
type TargetRow struct {
	PoID    int64
	SoDetID int64
	Item
}

// SwitchTargets: kandidat PO tujuan untuk switch dari baris ppic_master_so poID.
// Diambil dari PO lain dengan style (styleno) yang sama; color sama diurutkan duluan.
func (r *Repository) SwitchTargets(ctx context.Context, poID int64) ([]TargetRow, error) {
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT p.id, p.id_so_det,
		       COALESCE(p.po, ''), COALESCE(p.dest, ''),
		       COALESCE(m.ws, ''), COALESCE(m.styleno, ''), COALESCE(m.color, ''), COALESCE(m.size, '')
		FROM %[1]s.ppic_master_so s
		INNER JOIN %[1]s.master_sb_ws sm ON sm.id_so_det = s.id_so_det
		INNER JOIN %[1]s.master_sb_ws m ON m.styleno = sm.styleno
		INNER JOIN %[1]s.ppic_master_so p ON p.id_so_det = m.id_so_det
		WHERE s.id = ? AND p.po <> s.po
		ORDER BY (m.color = sm.color) DESC, p.tgl_shipment DESC, p.po, m.ws, m.color, p.id
		LIMIT 3000`, r.nds), poID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TargetRow{}
	for rows.Next() {
		var x TargetRow
		if err := rows.Scan(&x.PoID, &x.SoDetID, &x.PO, &x.Dest, &x.WS, &x.Style, &x.Color, &x.Size); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// Switch memindahkan saldo WIP line dari PO asal ke PO tujuan (per size), dalam 1 transaksi.
// Saldo PO asal dikunci per so_det (nama lock sama dengan input operator) supaya tidak minus.
func (r *Repository) Switch(ctx context.Context, line string, items []SwitchItem, username string, userID int64) (int, error) {
	type src struct{ po, det int64 }
	need := map[src]int{}
	var list []SwitchItem
	for _, it := range items {
		if it.Qty <= 0 {
			continue
		}
		if it.FromPoID == it.ToPoID {
			return 0, ErrSwitchSamePO
		}
		need[src{it.FromPoID, it.FromSoDet}] += it.Qty
		list = append(list, it)
	}
	if len(list) == 0 {
		return 0, ErrSwitchEmpty
	}
	// urutan lock selalu sama (so_det naik) supaya tidak saling tunggu
	keys := make([]src, 0, len(need))
	for k := range need {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		if keys[i].det != keys[j].det {
			return keys[i].det < keys[j].det
		}
		return keys[i].po < keys[j].po
	})

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback() //nolint:errcheck
	// lock dilepas sebelum rollback (defer berjalan terbalik)
	defer tx.ExecContext(context.Background(), "DO RELEASE_ALL_LOCKS()") //nolint:errcheck

	if _, err := tx.ExecContext(ctx, "SET @now = NOW()"); err != nil {
		return 0, err
	}

	// PO + size asal & tujuan harus ada di ppic_master_so
	for _, it := range list {
		var n int
		if err := tx.QueryRowContext(ctx, fmt.Sprintf(`
			SELECT COUNT(*) FROM %s.ppic_master_so
			WHERE (id = ? AND id_so_det = ?) OR (id = ? AND id_so_det = ?)`, r.nds),
			it.FromPoID, it.FromSoDet, it.ToPoID, it.ToSoDet).Scan(&n); err != nil {
			return 0, err
		}
		if n != 2 {
			return 0, ErrSwitchTarget
		}
	}

	locked := map[int64]bool{}
	for _, k := range keys {
		if !locked[k.det] {
			var got sql.NullInt64
			if err := tx.QueryRowContext(ctx, "SELECT GET_LOCK(?, 5)", fmt.Sprintf("packingline_input:%d", k.det)).Scan(&got); err != nil {
				return 0, err
			}
			if got.Int64 != 1 {
				return 0, ErrBusy
			}
			locked[k.det] = true
		}
		det := k.det
		var saldo sql.NullInt64
		if err := tx.QueryRowContext(ctx, fmt.Sprintf(`SELECT SUM(saldo) FROM (`+saldoSQL(true)+`) x WHERE x.po_id = ?`, r.nds, r.sb),
			append(r.saldoArgs(line, &det), k.po)...).Scan(&saldo); err != nil {
			return 0, err
		}
		if int(saldo.Int64) < need[k] {
			return 0, ErrSaldoKurang
		}
	}

	total := 0
	for _, it := range list {
		if _, err := tx.ExecContext(ctx, fmt.Sprintf(`
			INSERT INTO %s.packingline_switch
				(line_username, from_ppic_master_so_id, from_so_det_id, to_ppic_master_so_id, to_so_det_id, qty,
				 created_by_username, created_by, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, @now, @now)`, r.nds),
			line, it.FromPoID, it.FromSoDet, it.ToPoID, it.ToSoDet, it.Qty, username, userID); err != nil {
			return 0, err
		}
		total += it.Qty
	}
	if _, err := tx.ExecContext(ctx, "DO RELEASE_ALL_LOCKS()"); err != nil {
		return 0, err
	}
	if err := tx.Commit(); err != nil {
		return 0, err
	}
	return total, nil
}

// SwitchRow = 1 baris riwayat switch PO.
type SwitchRow struct {
	At       int64
	Line     string
	From, To Item
	Qty      int
	By       string
}

// SwitchHistory: riwayat switch PO antara tanggal from s/d to (YYYY-MM-DD, inklusif).
func (r *Repository) SwitchHistory(ctx context.Context, from, to string) ([]SwitchRow, error) {
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT CAST(UNIX_TIMESTAMP(s.created_at) * 1000 AS SIGNED), s.line_username,
		       COALESCE(fp.po, ''), COALESCE(fp.dest, ''),
		       COALESCE(fm.ws, ''), COALESCE(fm.styleno, ''), COALESCE(fm.color, ''), COALESCE(fm.size, ''),
		       COALESCE(tp.po, ''), COALESCE(tp.dest, ''),
		       COALESCE(tm.ws, ''), COALESCE(tm.styleno, ''), COALESCE(tm.color, ''), COALESCE(tm.size, ''),
		       s.qty, COALESCE(s.created_by_username, '')
		FROM %[1]s.packingline_switch s
		LEFT JOIN %[1]s.ppic_master_so fp ON fp.id = s.from_ppic_master_so_id
		LEFT JOIN %[1]s.master_sb_ws fm ON fm.id_so_det = s.from_so_det_id
		LEFT JOIN %[1]s.ppic_master_so tp ON tp.id = s.to_ppic_master_so_id
		LEFT JOIN %[1]s.master_sb_ws tm ON tm.id_so_det = s.to_so_det_id
		WHERE s.created_at >= ? AND s.created_at < ? + INTERVAL 1 DAY
		ORDER BY s.created_at DESC, s.id DESC
		LIMIT 2000`, r.nds), from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SwitchRow{}
	for rows.Next() {
		var x SwitchRow
		if err := rows.Scan(&x.At, &x.Line,
			&x.From.PO, &x.From.Dest, &x.From.WS, &x.From.Style, &x.From.Color, &x.From.Size,
			&x.To.PO, &x.To.Dest, &x.To.WS, &x.To.Style, &x.To.Color, &x.To.Size,
			&x.Qty, &x.By); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// SwitchToday: jumlah baris switch PO hari ini (badge tab).
func (r *Repository) SwitchToday(ctx context.Context) (int, error) {
	var n int
	err := r.db.QueryRowContext(ctx, fmt.Sprintf(`SELECT COUNT(*) FROM %s.packingline_switch WHERE created_at >= CURDATE()`, r.nds)).Scan(&n)
	return n, err
}
