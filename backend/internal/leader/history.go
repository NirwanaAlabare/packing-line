package leader

import (
	"context"
	"database/sql"
	"fmt"
)

// TxRow = 1 baris riwayat transaksi packing line.
// WIP masuk & input (1 baris DB = 1 pcs) dikelompokkan per menit supaya ringkas.
type TxRow struct {
	Type     string // rcv | scan | undo | switch | swpo
	At       int64  // unix ms
	Line     string
	ToLine   string // transfer WIP: line tujuan
	NoCarton sql.NullInt64
	Item
	To       Item // switch PO: PO / WS tujuan
	Qty      int
	UndoneAt sql.NullInt64 // input yang sudah di-undo: waktu undo
}

// minuteFmt: pengelompokan per menit (dikirim sebagai parameter supaya tanda % aman).
const minuteFmt = "%Y-%m-%d %H:%i"

// lineCol: kolom line diseragamkan collation-nya karena di-UNION dari 2 database.
func lineCol(col string) string {
	return "CONVERT(" + col + " USING utf8mb4) COLLATE utf8mb4_unicode_ci"
}

// TxFilter: filter riwayat (kosong = semua). Dipasang di query supaya batas baris berlaku setelah difilter.
type TxFilter struct {
	Line string // line asal atau tujuan (username)
	PO   string // PO asal atau tujuan (switch PO)
	Type string // rcv | scan | undo | switch | swpo
}

// TxHistory: semua transaksi antara tanggal from s/d to (YYYY-MM-DD, inklusif), terbaru dulu (tanpa batas baris).
func (r *Repository) TxHistory(ctx context.Context, from, to string, f TxFilter) ([]TxRow, error) {
	nullLine := "CONVERT(NULL USING utf8mb4) COLLATE utf8mb4_unicode_ci"
	q := fmt.Sprintf(`
		SELECT x.k, CAST(UNIX_TIMESTAMP(x.at) * 1000 AS SIGNED), x.line, COALESCE(x.to_line, ''), x.ctn,
		       COALESCE(p.po, ''), COALESCE(p.dest, ''),
		       COALESCE(m.ws, ''), COALESCE(m.styleno, ''), COALESCE(m.color, ''), COALESCE(m.size, ''),
		       COALESCE(tp.po, ''), COALESCE(tp.dest, ''),
		       COALESCE(tm.ws, ''), COALESCE(tm.styleno, ''), COALESCE(tm.color, ''), COALESCE(tm.size, ''),
		       x.qty, CAST(UNIX_TIMESTAMP(x.undone) * 1000 AS SIGNED)
		FROM (
			-- WIP masuk (output rfts packing alokasi PO)
			SELECT 'rcv' AS k, MAX(o.created_at) AS at, `+lineCol("o.created_by_username")+` AS line, `+nullLine+` AS to_line,
			       o.po_id AS po_id, o.so_det_id AS so_det_id, CAST(NULL AS SIGNED) AS ctn,
			       CAST(NULL AS SIGNED) AS to_po_id, CAST(NULL AS SIGNED) AS to_so_det_id,
			       COUNT(*) AS qty, CAST(NULL AS DATETIME) AS undone
			FROM %[2]s.output_rfts_packing_po o
			WHERE o.alokasi = 'po' AND o.status = 'NORMAL' AND o.po_id IS NOT NULL AND o.created_by_username IS NOT NULL
			  AND o.created_at >= ? AND o.created_at < ? + INTERVAL 1 DAY
			GROUP BY o.created_by_username, o.po_id, o.so_det_id, DATE_FORMAT(o.created_at, ?)
			UNION ALL
			-- input operator (yang sudah di-undo tetap tampil, ditandai)
			SELECT 'scan', MAX(i.created_at), `+lineCol("i.created_by_username")+`, `+nullLine+`,
			       i.ppic_master_so_id, i.so_det_id, CAST(i.no_carton AS SIGNED), NULL, NULL,
			       COUNT(*), MAX(u.created_at)
			FROM %[1]s.packingline_input i
			LEFT JOIN %[1]s.packingline_undo u ON u.packingline_input_id = i.id
			WHERE i.created_at >= ? AND i.created_at < ? + INTERVAL 1 DAY
			GROUP BY i.created_by_username, i.ppic_master_so_id, i.so_det_id, i.no_carton, DATE_FORMAT(i.created_at, ?), u.id IS NULL
			UNION ALL
			-- undo leader
			SELECT 'undo', u.created_at, `+lineCol("u.line_username")+`, `+nullLine+`,
			       u.ppic_master_so_id, u.so_det_id, CAST(u.no_carton AS SIGNED), NULL, NULL,
			       COUNT(*), NULL
			FROM %[1]s.packingline_undo u
			WHERE u.created_at >= ? AND u.created_at < ? + INTERVAL 1 DAY
			GROUP BY u.created_at, u.line_username, u.ppic_master_so_id, u.so_det_id, u.no_carton
			UNION ALL
			-- transfer WIP antar line
			SELECT 'switch', t.created_at, `+lineCol("t.from_line")+`, `+lineCol("t.to_line")+`,
			       t.ppic_master_so_id, t.so_det_id, NULL, NULL, NULL,
			       SUM(t.qty), NULL
			FROM %[1]s.packingline_transfer t
			WHERE t.created_at >= ? AND t.created_at < ? + INTERVAL 1 DAY
			GROUP BY t.created_at, t.from_line, t.to_line, t.ppic_master_so_id, t.so_det_id
			UNION ALL
			-- switch PO di 1 line
			SELECT 'swpo', s.created_at, `+lineCol("s.line_username")+`, `+nullLine+`,
			       s.from_ppic_master_so_id, s.from_so_det_id, NULL, s.to_ppic_master_so_id, s.to_so_det_id,
			       SUM(s.qty), NULL
			FROM %[1]s.packingline_switch s
			WHERE s.created_at >= ? AND s.created_at < ? + INTERVAL 1 DAY
			GROUP BY s.created_at, s.line_username, s.from_ppic_master_so_id, s.from_so_det_id, s.to_ppic_master_so_id, s.to_so_det_id
		) x
		LEFT JOIN %[1]s.ppic_master_so p ON p.id = x.po_id
		LEFT JOIN %[1]s.master_sb_ws m ON m.id_so_det = x.so_det_id
		LEFT JOIN %[1]s.ppic_master_so tp ON tp.id = x.to_po_id
		LEFT JOIN %[1]s.master_sb_ws tm ON tm.id_so_det = x.to_so_det_id
		WHERE (? = '' OR x.k = ?)
		  AND (? = '' OR x.line = ? OR x.to_line = ?)
		  AND (? = '' OR p.po = ? OR tp.po = ?)
		ORDER BY x.at DESC`, r.nds, r.sb)

	rows, err := r.db.QueryContext(ctx, q,
		from, to, minuteFmt,
		from, to, minuteFmt,
		from, to,
		from, to,
		from, to,
		f.Type, f.Type,
		f.Line, f.Line, f.Line,
		f.PO, f.PO, f.PO)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TxRow{}
	for rows.Next() {
		var x TxRow
		if err := rows.Scan(&x.Type, &x.At, &x.Line, &x.ToLine, &x.NoCarton,
			&x.PO, &x.Dest, &x.WS, &x.Style, &x.Color, &x.Size,
			&x.To.PO, &x.To.Dest, &x.To.WS, &x.To.Style, &x.To.Color, &x.To.Size,
			&x.Qty, &x.UndoneAt); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}
