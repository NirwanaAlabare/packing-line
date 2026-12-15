// Package leader menyediakan data & aksi layar Leader.
package leader

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
)

type Repository struct {
	db    *sql.DB
	nds   string         // nama database laravel_nds
	sb    string         // nama database signalbit_erp
	start sql.NullString // tanggal awal saldo WIP (NULL = hari ini)
}

func NewRepository(db *sql.DB, ndsDB, sbDB, startDate string) *Repository {
	return &Repository{db: db, nds: ndsDB, sb: sbDB, start: sql.NullString{String: startDate, Valid: startDate != ""}}
}

// notUndone: input (alias i) yang belum dibatalkan.
const notUndone = "NOT EXISTS (SELECT 1 FROM %[1]s.packingline_undo u WHERE u.packingline_input_id = i.id)"

// Info barang (PO, WS, color, size) dari baris packing list. Alias packing list "pl".
const itemJoin = `
	LEFT JOIN %[1]s.packing_master_packing_list pl ON pl.id = x.packing_list_id
	LEFT JOIN %[1]s.ppic_master_so p ON p.id = x.po_id
	LEFT JOIN %[1]s.master_sb_ws m ON m.id_so_det = x.so_det_id`

const itemCols = `
	COALESCE(p.po, ''), COALESCE(p.dest, ''),
	COALESCE(m.ws, ''), COALESCE(m.styleno, ''), COALESCE(m.color, ''),
	COALESCE(pl.size, m.size, '')`

// Item = keterangan barang untuk tampilan.
type Item struct {
	PO, Dest, WS, Style, Color, Size string
}

// InputRow = input yang masih aktif per line + baris packing list (karton + item).
type InputRow struct {
	Line          string
	PackingListID int64
	NoCarton      int
	Item
	Qty  int
	Last int64 // unix ms input terakhir
}

// ActiveInputs: input sejak tanggal awal saldo yang belum di-undo, dikelompokkan per line + baris packing list.
func (r *Repository) ActiveInputs(ctx context.Context) ([]InputRow, error) {
	q := fmt.Sprintf(`
		SELECT x.line, x.packing_list_id, x.no_carton, `+itemCols+`, x.qty, x.last
		FROM (
			SELECT
				COALESCE(i.created_by_username, '') AS line,
				i.packing_list_id,
				MAX(i.no_carton)                     AS no_carton,
				MAX(i.ppic_master_so_id)             AS po_id,
				MAX(i.so_det_id)                     AS so_det_id,
				COUNT(*)                             AS qty,
				CAST(UNIX_TIMESTAMP(MAX(i.created_at)) * 1000 AS SIGNED) AS last
			FROM %[1]s.packingline_input i
			WHERE i.created_at >= COALESCE(?, CURDATE())
			  AND `+notUndone+`
			GROUP BY i.created_by_username, i.packing_list_id
		) x`+itemJoin+`
		ORDER BY x.last DESC
		LIMIT 1000`, r.nds)

	rows, err := r.db.QueryContext(ctx, q, r.start)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []InputRow{}
	for rows.Next() {
		var x InputRow
		if err := rows.Scan(&x.Line, &x.PackingListID, &x.NoCarton, &x.PO, &x.Dest, &x.WS, &x.Style, &x.Color, &x.Size, &x.Qty, &x.Last); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// UndoRow = 1 aksi undo (dikelompokkan per waktu + line + baris packing list + leader).
type UndoRow struct {
	At            int64
	Line          string
	PackingListID int64
	NoCarton      int
	Item
	Qty     int
	InputAt int64 // input pertama yang di-undo
	By      string
}

// History: riwayat undo antara tanggal from s/d to (YYYY-MM-DD, inklusif).
func (r *Repository) History(ctx context.Context, from, to string) ([]UndoRow, error) {
	q := fmt.Sprintf(`
		SELECT x.at, x.line, x.packing_list_id, x.no_carton, `+itemCols+`, x.qty, x.input_at, x.by_user
		FROM (
			SELECT
				CAST(UNIX_TIMESTAMP(u.created_at) * 1000 AS SIGNED) AS at,
				COALESCE(u.line_username, '')       AS line,
				u.packing_list_id,
				MAX(u.no_carton)                    AS no_carton,
				MAX(u.ppic_master_so_id)            AS po_id,
				MAX(u.so_det_id)                    AS so_det_id,
				COUNT(*)                            AS qty,
				CAST(UNIX_TIMESTAMP(MIN(i.created_at)) * 1000 AS SIGNED) AS input_at,
				COALESCE(u.created_by_username, '') AS by_user
			FROM %[1]s.packingline_undo u
			LEFT JOIN %[1]s.packingline_input i ON i.id = u.packingline_input_id
			WHERE u.created_at >= ? AND u.created_at < ? + INTERVAL 1 DAY
			GROUP BY u.created_at, u.line_username, u.packing_list_id, u.created_by_username
		) x`+itemJoin+`
		ORDER BY x.at DESC
		LIMIT 2000`, r.nds)

	rows, err := r.db.QueryContext(ctx, q, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []UndoRow{}
	for rows.Next() {
		var x UndoRow
		var inAt sql.NullInt64
		if err := rows.Scan(&x.At, &x.Line, &x.PackingListID, &x.NoCarton, &x.PO, &x.Dest, &x.WS, &x.Style, &x.Color, &x.Size, &x.Qty, &inAt, &x.By); err != nil {
			return nil, err
		}
		x.InputAt = inAt.Int64
		out = append(out, x)
	}
	return out, rows.Err()
}

// UndoToday: jumlah aksi undo hari ini (badge tab).
func (r *Repository) UndoToday(ctx context.Context) (int, error) {
	var n int
	err := r.db.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT COUNT(*) FROM (
			SELECT 1 FROM %s.packingline_undo
			WHERE created_at >= CURDATE()
			GROUP BY created_at, line_username, packing_list_id, created_by_username
		) t`, r.nds)).Scan(&n)
	return n, err
}

// UndoItem = permintaan undo `Qty` pcs dari 1 line + baris packing list.
type UndoItem struct {
	Line          string `json:"line"`
	PackingListID int64  `json:"packing_list_id"`
	Qty           int    `json:"qty"`
}

// ErrNothing: input yang diminta sudah tidak ada (sudah di-undo leader lain).
var ErrNothing = errors.New("Input sudah berubah (mungkin sudah di-undo). Muat ulang lalu coba lagi.")

// Undo membatalkan input terakhir sebanyak qty per item, dalam 1 transaksi.
// Tiap pcs = 1 baris packingline_undo yang menunjuk 1 baris packingline_input.
func (r *Repository) Undo(ctx context.Context, items []UndoItem, username string, userID int64) (int, error) {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback() //nolint:errcheck

	// 1 aksi undo = 1 waktu yang sama (dipakai mengelompokkan riwayat)
	if _, err := tx.ExecContext(ctx, "SET @now = NOW()"); err != nil {
		return 0, err
	}

	total := 0
	for _, it := range items {
		if it.Qty <= 0 {
			continue
		}
		// input aktif terakhir milik line + baris packing list ini, dikunci supaya tidak dobel
		rows, err := tx.QueryContext(ctx, fmt.Sprintf(`
			SELECT i.id
			FROM %[1]s.packingline_input i
			WHERE i.created_by_username = ? AND i.packing_list_id = ?
			  AND `+notUndone+`
			ORDER BY i.id DESC
			LIMIT ?
			FOR UPDATE`, r.nds), it.Line, it.PackingListID, it.Qty)
		if err != nil {
			return 0, err
		}
		var ids []int64
		for rows.Next() {
			var id int64
			if err := rows.Scan(&id); err != nil {
				rows.Close()
				return 0, err
			}
			ids = append(ids, id)
		}
		rows.Close()
		if len(ids) < it.Qty {
			return 0, ErrNothing
		}

		ph := strings.TrimSuffix(strings.Repeat("?,", len(ids)), ",")
		args := []any{username, userID}
		for _, id := range ids {
			args = append(args, id)
		}
		if _, err := tx.ExecContext(ctx, fmt.Sprintf(`
			INSERT INTO %[1]s.packingline_undo
				(packingline_input_id, packing_list_id, ppic_master_so_id, so_det_id, no_carton,
				 line_username, created_by_username, created_by, created_at, updated_at)
			SELECT i.id, i.packing_list_id, i.ppic_master_so_id, i.so_det_id, i.no_carton,
			       i.created_by_username, ?, ?, @now, @now
			FROM %[1]s.packingline_input i
			WHERE i.id IN (%[2]s)`, r.nds, ph), args...); err != nil {
			return 0, err
		}
		total += len(ids)
	}
	if err := tx.Commit(); err != nil {
		return 0, err
	}
	return total, nil
}
