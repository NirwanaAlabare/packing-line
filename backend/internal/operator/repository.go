// Package operator menyediakan data layar operator (PO, saldo WIP, karton).
package operator

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
)

// WipRow = saldo WIP hari ini per PO + dest + so_det (dari output_rfts_packing_po).
type WipRow struct {
	PO          string
	Dest        string
	TglShipment sql.NullString
	Buyer       string
	SoDetID     int64
	WS          string
	Style       string
	Color       string
	Size        string
	Qty         int // saldo masuk bersih: Rcv + Tin − Tout + Sin − Sout (belum dikurangi input)

	// rincian (untuk layar Rincian saldo)
	Rcv, Tin, Tout, Sin, Sout int
	Undo                      int // input line ini yang sudah di-undo leader
	RcvToday                  int // output rfts line ini yang masuk HARI INI
}

// CartonRow = 1 baris packing list = 1 size di dalam 1 karton.
type CartonRow struct {
	ID       int64 // packing_master_packing_list.id
	PO       string
	Dest     string
	NoCarton int
	SoDetID  int64
	WS       string
	Style    string
	Color    string
	Size     string
	Qty      int
	Barcode  string
	TipePack string
}

type Repository struct {
	db  *sql.DB
	nds string // nama database laravel_nds
	sb  string // nama database signalbit_erp

	// tanggal awal saldo WIP; NULL -> CURDATE() (hanya hari ini)
	start sql.NullString
}

func NewRepository(db *sql.DB, ndsDB, sbDB, startDate string) *Repository {
	return &Repository{db: db, nds: ndsDB, sb: sbDB, start: sql.NullString{String: startDate, Valid: startDate != ""}}
}

// sinceSQL = filter tanggal saldo WIP: mulai tanggal awal (atau hari ini) sampai sekarang.
const sinceSQL = "created_at >= COALESCE(?, CURDATE())"

// WipSince: saldo masuk line sejak tanggal awal saldo, per PO + dest + so_det:
// output rfts + transfer WIP masuk − transfer WIP keluar + switch PO masuk − switch PO keluar,
// beserta rinciannya (dan jumlah input yang di-undo).
// Satu baris output_rfts_packing_po = 1 pcs.
func (r *Repository) WipSince(ctx context.Context, username string) ([]WipRow, error) {
	q := fmt.Sprintf(`
		SELECT
			p.po,
			COALESCE(p.dest, '')                AS dest,
			MIN(DATE_FORMAT(p.tgl_shipment, '%%Y-%%m-%%d')) AS tgl_shipment,
			COALESCE(MAX(m.buyer), '')          AS buyer,
			src.so_det_id,
			COALESCE(MAX(m.ws), '')             AS ws,
			COALESCE(MAX(m.styleno), '')        AS style,
			COALESCE(MAX(m.color), '')          AS color,
			COALESCE(MAX(m.size), '')           AS size,
			CAST(SUM(IF(src.k IN ('undo', 'rtoday'), 0, IF(src.k IN ('tout', 'sout'), -src.q, src.q))) AS SIGNED) AS qty,
			CAST(SUM(IF(src.k = 'rcv', src.q, 0)) AS SIGNED)  AS rcv,
			CAST(SUM(IF(src.k = 'tin', src.q, 0)) AS SIGNED)  AS tin,
			CAST(SUM(IF(src.k = 'tout', src.q, 0)) AS SIGNED) AS tout,
			CAST(SUM(IF(src.k = 'sin', src.q, 0)) AS SIGNED)  AS sin,
			CAST(SUM(IF(src.k = 'sout', src.q, 0)) AS SIGNED) AS sout,
			CAST(SUM(IF(src.k = 'undo', src.q, 0)) AS SIGNED) AS und,
			CAST(SUM(IF(src.k = 'rtoday', src.q, 0)) AS SIGNED) AS rtoday
		FROM (
			-- output rfts line ini
			SELECT 'rcv' AS k, po_id, so_det_id, COUNT(*) AS q
			FROM %[1]s.output_rfts_packing_po
			WHERE created_by_username = ? AND `+sinceSQL+` AND alokasi = 'po' AND status = 'NORMAL'
			GROUP BY po_id, so_det_id
			UNION ALL
			-- transfer WIP masuk ke line ini
			SELECT 'tin', ppic_master_so_id, so_det_id, SUM(qty)
			FROM %[2]s.packingline_transfer
			WHERE to_line = ? AND `+sinceSQL+`
			GROUP BY ppic_master_so_id, so_det_id
			UNION ALL
			-- transfer WIP keluar dari line ini
			SELECT 'tout', ppic_master_so_id, so_det_id, SUM(qty)
			FROM %[2]s.packingline_transfer
			WHERE from_line = ? AND `+sinceSQL+`
			GROUP BY ppic_master_so_id, so_det_id
			UNION ALL
			-- switch PO masuk (PO tujuan) di line ini
			SELECT 'sin', to_ppic_master_so_id, to_so_det_id, SUM(qty)
			FROM %[2]s.packingline_switch
			WHERE line_username = ? AND `+sinceSQL+`
			GROUP BY to_ppic_master_so_id, to_so_det_id
			UNION ALL
			-- switch PO keluar (PO asal) di line ini
			SELECT 'sout', from_ppic_master_so_id, from_so_det_id, SUM(qty)
			FROM %[2]s.packingline_switch
			WHERE line_username = ? AND `+sinceSQL+`
			GROUP BY from_ppic_master_so_id, from_so_det_id
			UNION ALL
			-- input line ini yang sudah di-undo (hanya untuk rincian, tidak mengubah saldo bersih)
			SELECT 'undo', i.ppic_master_so_id, i.so_det_id, COUNT(*)
			FROM %[2]s.packingline_undo u
			INNER JOIN %[2]s.packingline_input i ON i.id = u.packingline_input_id
			WHERE i.created_by_username = ? AND i.created_at >= COALESCE(?, CURDATE())
			GROUP BY i.ppic_master_so_id, i.so_det_id
			UNION ALL
			-- output rfts line ini yang masuk hari ini (hanya penanda, tidak mengubah saldo)
			SELECT 'rtoday', po_id, so_det_id, COUNT(*)
			FROM %[1]s.output_rfts_packing_po
			WHERE created_by_username = ? AND created_at >= CURDATE() AND alokasi = 'po' AND status = 'NORMAL'
			GROUP BY po_id, so_det_id
		) src
		INNER JOIN %[2]s.ppic_master_so p ON p.id = src.po_id
		LEFT JOIN %[2]s.master_sb_ws m ON m.id_so_det = src.so_det_id
		GROUP BY p.po, p.dest, src.so_det_id
		ORDER BY MIN(p.tgl_shipment), p.po, p.dest, src.so_det_id`, r.sb, r.nds)

	rows, err := r.db.QueryContext(ctx, q,
		username, r.start, username, r.start, username, r.start,
		username, r.start, username, r.start,
		username, r.start, username)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []WipRow
	for rows.Next() {
		var w WipRow
		if err := rows.Scan(&w.PO, &w.Dest, &w.TglShipment, &w.Buyer, &w.SoDetID, &w.WS, &w.Style, &w.Color, &w.Size, &w.Qty,
			&w.Rcv, &w.Tin, &w.Tout, &w.Sin, &w.Sout, &w.Undo, &w.RcvToday); err != nil {
			return nil, err
		}
		out = append(out, w)
	}
	return out, rows.Err()
}

// PoKey = PO + dest (1 packing list).
type PoKey struct{ PO, Dest string }

// Cartons: isi packing list untuk PO + dest yang diberikan.
// Join ke ppic_master_so lewat id_ppic_master_so (= po_id di output_rfts_packing_po).
func (r *Repository) Cartons(ctx context.Context, keys []PoKey) ([]CartonRow, error) {
	if len(keys) == 0 {
		return nil, nil
	}
	cond := make([]string, len(keys))
	args := make([]any, 0, len(keys)*2)
	for i, k := range keys {
		cond[i] = "(p.po = ? AND COALESCE(p.dest, '') = ?)"
		args = append(args, k.PO, k.Dest)
	}

	q := fmt.Sprintf(`
		SELECT
			pl.id,
			MAX(p.po)                     AS po,
			COALESCE(MAX(p.dest), '')     AS dest,
			CAST(pl.no_carton AS SIGNED)  AS no_carton,
			pl.id_so_det,
			COALESCE(MAX(m.ws), '')       AS ws,
			COALESCE(MAX(m.styleno), '')  AS style,
			COALESCE(MAX(m.color), pl.color, '') AS color,
			COALESCE(pl.size, MAX(m.size), '')   AS size,
			CAST(ROUND(pl.qty) AS SIGNED) AS qty,
			COALESCE(MAX(p.barcode), '')  AS barcode, -- barcode resmi dari ppic_master_so
			COALESCE(pl.tipe_pack, '')    AS tipe_pack
		FROM %[1]s.packing_master_packing_list pl
		INNER JOIN %[1]s.ppic_master_so p
			ON p.id = pl.id_ppic_master_so
		   AND p.id_so_det = pl.id_so_det
		LEFT JOIN %[1]s.master_sb_ws m ON m.id_so_det = pl.id_so_det
		WHERE %[2]s
		GROUP BY pl.id
		ORDER BY po, dest, no_carton, pl.id`, r.nds, strings.Join(cond, " OR "))

	rows, err := r.db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []CartonRow
	for rows.Next() {
		var c CartonRow
		if err := rows.Scan(&c.ID, &c.PO, &c.Dest, &c.NoCarton, &c.SoDetID, &c.WS, &c.Style, &c.Color, &c.Size, &c.Qty, &c.Barcode, &c.TipePack); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// DeletedRow = isi karton yang baris packing list-nya sudah dihapus (input masih ada),
// per baris packing list (lama) + username pengisi.
type DeletedRow struct {
	PackingListID int64
	PO            string
	Dest          string
	NoCarton      int
	SoDetID       int64
	WS            string
	Style         string
	Color         string
	Size          string
	User          string
	Qty           int
}

// DeletedCartons: input (belum di-undo) untuk PO + dest yang diberikan, yang packing_list_id-nya
// sudah tidak ada di packing_master_packing_list. Karton ini tetap ditampilkan (ditandai dihapus)
// supaya isinya tidak hilang, walaupun packing list sudah input ulang dengan nomor karton yang sama.
func (r *Repository) DeletedCartons(ctx context.Context, keys []PoKey) ([]DeletedRow, error) {
	if len(keys) == 0 {
		return nil, nil
	}
	cond := make([]string, len(keys))
	args := make([]any, 0, len(keys)*2)
	for i, k := range keys {
		cond[i] = "(p.po = ? AND COALESCE(p.dest, '') = ?)"
		args = append(args, k.PO, k.Dest)
	}

	q := fmt.Sprintf(`
		SELECT
			i.packing_list_id,
			MAX(p.po)                            AS po,
			COALESCE(MAX(p.dest), '')            AS dest,
			CAST(MAX(i.no_carton) AS SIGNED)     AS no_carton,
			MAX(i.so_det_id)                     AS so_det_id,
			COALESCE(MAX(m.ws), '')              AS ws,
			COALESCE(MAX(m.styleno), '')         AS style,
			COALESCE(MAX(m.color), '')           AS color,
			COALESCE(MAX(m.size), '')            AS size,
			COALESCE(i.created_by_username, '')  AS username,
			COUNT(*)                             AS qty
		FROM %[1]s.packingline_input i
		INNER JOIN %[1]s.ppic_master_so p ON p.id = i.ppic_master_so_id
		LEFT JOIN %[1]s.master_sb_ws m ON m.id_so_det = i.so_det_id
		WHERE (%[2]s)
		  AND NOT EXISTS (SELECT 1 FROM %[1]s.packing_master_packing_list pl WHERE pl.id = i.packing_list_id)
		  AND `+notUndone+`
		GROUP BY i.packing_list_id, i.created_by_username
		ORDER BY po, dest, no_carton, i.packing_list_id`, r.nds, strings.Join(cond, " OR "))

	rows, err := r.db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []DeletedRow
	for rows.Next() {
		var d DeletedRow
		if err := rows.Scan(&d.PackingListID, &d.PO, &d.Dest, &d.NoCarton, &d.SoDetID, &d.WS, &d.Style, &d.Color, &d.Size, &d.User, &d.Qty); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}
