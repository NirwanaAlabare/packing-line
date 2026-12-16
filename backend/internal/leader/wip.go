package leader

import (
	"context"
	"fmt"
	"strings"
)

// WipRow = mutasi WIP 1 line · 1 PO (ppic_master_so) · 1 so_det pada 1 tanggal.
// Awal = saldo sebelum tanggal itu (sejak WIP_START_DATE); kolom lain = mutasi di tanggal itu.
type WipRow struct {
	Line    string
	PoID    int64
	SoDetID int64
	Item
	Awal, Rcv, Inp, Undo, Tin, Tout, Sin, Sout int
}

// wipPart: 1 jenis mutasi -> (line, po_id, so_det_id, k, pre = sebelum tanggal, day = di tanggal).
// q = jumlah pcs per baris, at = kolom waktu, where = filter tambahan.
// Baris tanpa line / PO / so_det dilewati (tidak bisa dipetakan).
// Kolom line diseragamkan collation-nya karena di-UNION dari 2 database (signalbit_erp & laravel_nds).
// Param: tanggal, tanggal, start, tanggal.
func wipPart(line, po, det, k, q, at, from, where string) string {
	return fmt.Sprintf(`
		SELECT CONVERT(%[1]s USING utf8mb4) COLLATE utf8mb4_unicode_ci AS line, %[2]s AS po_id, %[3]s AS so_det_id, '%[4]s' AS k,
		       SUM(IF(%[6]s < ?, %[5]s, 0)) AS pre, SUM(IF(%[6]s >= ?, %[5]s, 0)) AS cur
		FROM %[7]s
		WHERE %[6]s >= COALESCE(?, CURDATE()) AND %[6]s < ? + INTERVAL 1 DAY%[8]s
		  AND %[1]s IS NOT NULL AND %[2]s IS NOT NULL AND %[3]s IS NOT NULL
		GROUP BY %[1]s, %[2]s, %[3]s`, line, po, det, k, q, at, from, where)
}

// outputLines: line (created_by_line) yang punya output sejak tanggal awal saldo.
// Loose index scan (1 lompatan per line) lewat index (created_by_line, created_at, ...).
func (r *Repository) outputLines(ctx context.Context) ([]string, error) {
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT created_by_line FROM %s.output_rfts_packing_po
		WHERE created_by_line IS NOT NULL
		GROUP BY created_by_line
		HAVING MAX(created_at) >= COALESCE(?, CURDATE())`, r.sb), r.start)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var s string
		if err := rows.Scan(&s); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// lineIn: placeholder "?,?,…" + argumen untuk filter created_by_line IN (...).
func lineIn(lines []string) (string, []any) {
	args := make([]any, len(lines))
	for i, l := range lines {
		args[i] = l
	}
	return strings.TrimSuffix(strings.Repeat("?,", len(lines)), ","), args
}

// WipDay: WIP semua line per PO + so_det pada tanggal day (YYYY-MM-DD).
func (r *Repository) WipDay(ctx context.Context, day string) ([]WipRow, error) {
	nds, sb := r.nds, r.sb
	// Output rfts disaring per line (IN daftar line) supaya MySQL memakai range (line, tanggal) di index,
	// bukan membaca semua output sejak tanggal awal dari semua departemen.
	lines, err := r.outputLines(ctx)
	if err != nil {
		return nil, err
	}
	rcvWhere := " AND alokasi = 'po' AND status = 'NORMAL' AND 1 = 0"
	lineArgs := []any{}
	if len(lines) > 0 {
		var in string
		in, lineArgs = lineIn(lines)
		rcvWhere = " AND alokasi = 'po' AND status = 'NORMAL' AND created_by_line IN (" + in + ")"
	}
	parts := []string{
		// WIP masuk = output rfts packing alokasi PO (semua line, walau belum punya akun packing line)
		wipPart("created_by_line", "po_id", "so_det_id", "rcv", "1", "created_at",
			sb+".output_rfts_packing_po", rcvWhere),
		// input packing (semua, termasuk yang nanti di-undo: undo dihitung di tanggal undo)
		wipPart("created_by_username", "ppic_master_so_id", "so_det_id", "inp", "1", "created_at",
			nds+".packingline_input", ""),
		// undo: hanya untuk input yang masuk hitungan (sejak tanggal awal saldo)
		wipPart("u.line_username", "u.ppic_master_so_id", "u.so_det_id", "undo", "1", "u.created_at",
			nds+".packingline_undo u INNER JOIN "+nds+".packingline_input i ON i.id = u.packingline_input_id",
			" AND i.created_at >= COALESCE(?, CURDATE())"),
		wipPart("to_line", "ppic_master_so_id", "so_det_id", "tin", "qty", "created_at", nds+".packingline_transfer", ""),
		wipPart("from_line", "ppic_master_so_id", "so_det_id", "tout", "qty", "created_at", nds+".packingline_transfer", ""),
		wipPart("line_username", "to_ppic_master_so_id", "to_so_det_id", "sin", "qty", "created_at", nds+".packingline_switch", ""),
		wipPart("line_username", "from_ppic_master_so_id", "from_so_det_id", "sout", "qty", "created_at", nds+".packingline_switch", ""),
	}
	union := ""
	var args []any
	for i, p := range parts {
		if i > 0 {
			union += " UNION ALL "
		}
		union += p
		args = append(args, day, day, r.start, day)
		if i == 0 { // daftar line di bagian output rfts
			args = append(args, lineArgs...)
		}
		if i == 2 { // filter tanggal input di bagian undo
			args = append(args, r.start)
		}
	}

	q := fmt.Sprintf(`
		SELECT y.line, y.po_id, y.so_det_id,
		       COALESCE(p.po, ''), COALESCE(p.dest, ''),
		       COALESCE(m.ws, ''), COALESCE(m.styleno, ''), COALESCE(m.color, ''), COALESCE(m.size, ''),
		       y.awal, y.rcv, y.inp, y.und, y.tin, y.tout, y.sin, y.sout
		FROM (
			SELECT line, po_id, so_det_id,
			       CAST(SUM(CASE WHEN k IN ('inp', 'tout', 'sout') THEN -pre ELSE pre END) AS SIGNED) AS awal,
			       CAST(SUM(IF(k = 'rcv', cur, 0)) AS SIGNED)  AS rcv,
			       CAST(SUM(IF(k = 'inp', cur, 0)) AS SIGNED)  AS inp,
			       CAST(SUM(IF(k = 'undo', cur, 0)) AS SIGNED) AS und,
			       CAST(SUM(IF(k = 'tin', cur, 0)) AS SIGNED)  AS tin,
			       CAST(SUM(IF(k = 'tout', cur, 0)) AS SIGNED) AS tout,
			       CAST(SUM(IF(k = 'sin', cur, 0)) AS SIGNED)  AS sin,
			       CAST(SUM(IF(k = 'sout', cur, 0)) AS SIGNED) AS sout
			FROM (%[2]s) x
			GROUP BY line, po_id, so_det_id
		) y
		LEFT JOIN %[1]s.ppic_master_so p ON p.id = y.po_id
		LEFT JOIN %[1]s.master_sb_ws m ON m.id_so_det = y.so_det_id
		WHERE y.awal <> 0 OR y.rcv <> 0 OR y.inp <> 0 OR y.und <> 0
		   OR y.tin <> 0 OR y.tout <> 0 OR y.sin <> 0 OR y.sout <> 0
		ORDER BY y.line, p.po, m.ws, m.color, y.so_det_id`, nds, union)

	rows, err := r.db.QueryContext(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []WipRow{}
	for rows.Next() {
		var x WipRow
		if err := rows.Scan(&x.Line, &x.PoID, &x.SoDetID, &x.PO, &x.Dest, &x.WS, &x.Style, &x.Color, &x.Size,
			&x.Awal, &x.Rcv, &x.Inp, &x.Undo, &x.Tin, &x.Tout, &x.Sin, &x.Sout); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}
