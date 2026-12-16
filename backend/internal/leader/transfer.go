package leader

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sort"
)

// since = filter tanggal saldo WIP (kolom created_at tanpa alias), param: r.start.
const since = "created_at >= COALESCE(?, CURDATE())"

// saldoParts = jumlah bagian UNION di saldoSQL (tiap bagian: line [, so_det], start).
const saldoParts = 6

// saldoSQL: saldo WIP 1 line per PO + so_det
// (output − input aktif + transfer masuk − transfer keluar + switch PO masuk − switch PO keluar).
// Kalau withSoDet, dibatasi 1 so_det (param tambahan setelah line di tiap bagian).
// Format: %[1]s = laravel_nds, %[2]s = signalbit_erp.
func saldoSQL(withSoDet bool) string {
	fc := func(col string) string {
		if withSoDet {
			return " AND " + col + " = ?"
		}
		return ""
	}
	f := fc("so_det_id")
	return `
		SELECT po_id, so_det_id, CAST(SUM(q) AS SIGNED) AS saldo FROM (
			SELECT po_id, so_det_id, COUNT(*) AS q
			FROM %[2]s.output_rfts_packing_po
			WHERE created_by_line = ?` + f + ` AND ` + since + ` AND alokasi = 'po' AND status = 'NORMAL'
			GROUP BY po_id, so_det_id
			UNION ALL
			SELECT i.ppic_master_so_id, i.so_det_id, -COUNT(*)
			FROM %[1]s.packingline_input i
			WHERE i.created_by_username = ?` + f + ` AND ` + since + ` AND ` + notUndone + `
			GROUP BY i.ppic_master_so_id, i.so_det_id
			UNION ALL
			SELECT ppic_master_so_id, so_det_id, SUM(qty)
			FROM %[1]s.packingline_transfer
			WHERE to_line = ?` + f + ` AND ` + since + `
			GROUP BY ppic_master_so_id, so_det_id
			UNION ALL
			SELECT ppic_master_so_id, so_det_id, -SUM(qty)
			FROM %[1]s.packingline_transfer
			WHERE from_line = ?` + f + ` AND ` + since + `
			GROUP BY ppic_master_so_id, so_det_id
			UNION ALL
			SELECT to_ppic_master_so_id, to_so_det_id, SUM(qty)
			FROM %[1]s.packingline_switch
			WHERE line_username = ?` + fc("to_so_det_id") + ` AND ` + since + `
			GROUP BY to_ppic_master_so_id, to_so_det_id
			UNION ALL
			SELECT from_ppic_master_so_id, from_so_det_id, -SUM(qty)
			FROM %[1]s.packingline_switch
			WHERE line_username = ?` + fc("from_so_det_id") + ` AND ` + since + `
			GROUP BY from_ppic_master_so_id, from_so_det_id
		) s
		GROUP BY po_id, so_det_id`
}

// saldoArgs: argumen untuk saldoSQL (tiap bagian: line [, so_det], start).
func (r *Repository) saldoArgs(line string, soDet *int64) []any {
	var a []any
	for i := 0; i < saldoParts; i++ {
		a = append(a, line)
		if soDet != nil {
			a = append(a, *soDet)
		}
		a = append(a, r.start)
	}
	return a
}

// Line = akun operator (username = nama line, contoh LINE 01).
type Line struct {
	Username string `json:"username"`
	Name     string `json:"name"`
}

// Lines: line dari output rfts packing (sejak tanggal awal saldo, walau belum punya akun)
// + akun operator packing line (supaya line baru tetap bisa jadi tujuan transfer).
// Collation diseragamkan karena di-UNION dari 2 database.
// Line dari output dicari 2 tahap supaya cepat (index created_by_line, created_at, alokasi, status, ...):
// 1) kandidat = line yang output terakhirnya >= tanggal awal (loose index scan, 1 lompatan per line),
// 2) output alokasi PO NORMAL terbaru line itu >= tanggal awal (index dibaca dari yang terbaru, berhenti di baris pertama).
func (r *Repository) Lines(ctx context.Context) ([]Line, error) {
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT username, username FROM (
			SELECT CONVERT(l.line USING utf8mb4) COLLATE utf8mb4_unicode_ci AS username
			FROM (
				SELECT created_by_line AS line
				FROM %[2]s.output_rfts_packing_po
				WHERE created_by_line IS NOT NULL
				GROUP BY created_by_line
				HAVING MAX(created_at) >= COALESCE(?, CURDATE())
			) l
			WHERE (
				SELECT o.created_at FROM %[2]s.output_rfts_packing_po o
				WHERE o.created_by_line = l.line AND o.alokasi = 'po' AND o.status = 'NORMAL'
				ORDER BY o.created_at DESC
				LIMIT 1
			) >= COALESCE(?, CURDATE())
			UNION
			SELECT CONVERT(username USING utf8mb4) COLLATE utf8mb4_unicode_ci
			FROM %[1]s.users
			WHERE type = 'packingline' AND packingline_role = 'operator' AND deleted_at IS NULL
		) x
		WHERE username <> ''
		ORDER BY username`, r.nds, r.sb), r.start, r.start)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Line{}
	for rows.Next() {
		var l Line
		if err := rows.Scan(&l.Username, &l.Name); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

// SaldoRow = saldo WIP 1 line untuk 1 PO + item.
type SaldoRow struct {
	PoID    int64
	SoDetID int64
	Item
	Saldo int
}

// LineSaldo: saldo WIP line per PO + item (yang tidak nol).
func (r *Repository) LineSaldo(ctx context.Context, line string) ([]SaldoRow, error) {
	q := fmt.Sprintf(`
		SELECT x.po_id, x.so_det_id,
		       COALESCE(p.po, ''), COALESCE(p.dest, ''),
		       COALESCE(m.ws, ''), COALESCE(m.styleno, ''), COALESCE(m.color, ''), COALESCE(m.size, ''),
		       x.saldo
		FROM (`+saldoSQL(false)+`) x
		LEFT JOIN %[1]s.ppic_master_so p ON p.id = x.po_id
		LEFT JOIN %[1]s.master_sb_ws m ON m.id_so_det = x.so_det_id
		WHERE x.saldo <> 0
		ORDER BY p.po, m.ws, m.color, x.so_det_id`, r.nds, r.sb)
	rows, err := r.db.QueryContext(ctx, q, r.saldoArgs(line, nil)...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []SaldoRow{}
	for rows.Next() {
		var x SaldoRow
		if err := rows.Scan(&x.PoID, &x.SoDetID, &x.PO, &x.Dest, &x.WS, &x.Style, &x.Color, &x.Size, &x.Saldo); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// TransferItem = 1 size (so_det) yang dipindah.
type TransferItem struct {
	PoID    int64 `json:"ppic_master_so_id"`
	SoDetID int64 `json:"so_det_id"`
	Qty     int   `json:"qty"`
}

var (
	ErrSameLine    = errors.New("Line asal dan tujuan tidak boleh sama")
	ErrSaldoKurang = errors.New("Saldo WIP line asal tidak cukup (mungkin sudah berubah). Muat ulang lalu coba lagi.")
	ErrBusy        = errors.New("Sedang ada input lain untuk item ini, coba lagi")
)

// Transfer memindahkan saldo WIP dari line asal ke line tujuan (per so_det), dalam 1 transaksi.
// Dikunci per so_det (nama lock sama dengan input operator) supaya saldo tidak minus.
func (r *Repository) Transfer(ctx context.Context, from, to string, items []TransferItem, username string, userID int64) (int, error) {
	if from == to {
		return 0, ErrSameLine
	}
	// gabung qty per so_det + urutkan supaya urutan lock selalu sama
	byDet := map[int64]*TransferItem{}
	var dets []int64
	for _, it := range items {
		if it.Qty <= 0 {
			continue
		}
		if x := byDet[it.SoDetID]; x != nil {
			x.Qty += it.Qty
			continue
		}
		c := it
		byDet[it.SoDetID] = &c
		dets = append(dets, it.SoDetID)
	}
	sort.Slice(dets, func(i, j int) bool { return dets[i] < dets[j] })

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
	total := 0
	for _, d := range dets {
		it := byDet[d]
		var got sql.NullInt64
		if err := tx.QueryRowContext(ctx, "SELECT GET_LOCK(?, 5)", fmt.Sprintf("packingline_input:%d", d)).Scan(&got); err != nil {
			return 0, err
		}
		if got.Int64 != 1 {
			return 0, ErrBusy
		}
		var saldo sql.NullInt64
		if err := tx.QueryRowContext(ctx, fmt.Sprintf(`SELECT SUM(saldo) FROM (`+saldoSQL(true)+`) x`, r.nds, r.sb),
			r.saldoArgs(from, &d)...).Scan(&saldo); err != nil {
			return 0, err
		}
		if int(saldo.Int64) < it.Qty {
			return 0, ErrSaldoKurang
		}
		if _, err := tx.ExecContext(ctx, fmt.Sprintf(`
			INSERT INTO %s.packingline_transfer
				(ppic_master_so_id, so_det_id, qty, from_line, to_line, created_by_username, created_by, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, @now, @now)`, r.nds),
			it.PoID, d, it.Qty, from, to, username, userID); err != nil {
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

// TransferRow = 1 baris riwayat transfer.
type TransferRow struct {
	At       int64
	From, To string
	Item
	Qty int
	By  string
}

// TransferHistory: riwayat transfer antara tanggal from s/d to (YYYY-MM-DD, inklusif).
func (r *Repository) TransferHistory(ctx context.Context, from, to string) ([]TransferRow, error) {
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT CAST(UNIX_TIMESTAMP(t.created_at) * 1000 AS SIGNED), t.from_line, t.to_line,
		       COALESCE(p.po, ''), COALESCE(p.dest, ''),
		       COALESCE(m.ws, ''), COALESCE(m.styleno, ''), COALESCE(m.color, ''), COALESCE(m.size, ''),
		       t.qty, COALESCE(t.created_by_username, '')
		FROM %[1]s.packingline_transfer t
		LEFT JOIN %[1]s.ppic_master_so p ON p.id = t.ppic_master_so_id
		LEFT JOIN %[1]s.master_sb_ws m ON m.id_so_det = t.so_det_id
		WHERE t.created_at >= ? AND t.created_at < ? + INTERVAL 1 DAY
		ORDER BY t.created_at DESC, t.id DESC
		LIMIT 2000`, r.nds), from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TransferRow{}
	for rows.Next() {
		var x TransferRow
		if err := rows.Scan(&x.At, &x.From, &x.To, &x.PO, &x.Dest, &x.WS, &x.Style, &x.Color, &x.Size, &x.Qty, &x.By); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// TransferToday: jumlah baris transfer hari ini (badge tab).
func (r *Repository) TransferToday(ctx context.Context) (int, error) {
	var n int
	err := r.db.QueryRowContext(ctx, fmt.Sprintf(`SELECT COUNT(*) FROM %s.packingline_transfer WHERE created_at >= CURDATE()`, r.nds)).Scan(&n)
	return n, err
}
