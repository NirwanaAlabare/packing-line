package leader

import (
	"context"
	"database/sql"
	"fmt"
	"sort"
	"strings"
)

// PoKey = PO + dest (1 packing list).
type PoKey struct{ PO, Dest string }

// PlRow = 1 baris packing list (1 karton · 1 size) beserta jumlah yang sudah terisi (input aktif, semua line).
type PlRow struct {
	ID       int64
	Ship     sql.NullString
	NoCarton int
	Item
	TipePack string
	Qty      int
	Filled   int
}

// plRows: isi packing list untuk PO + dest yang diberikan (format sama dengan karton di layar operator).
func (r *Repository) plRows(ctx context.Context, keys []PoKey) ([]PlRow, error) {
	if len(keys) == 0 {
		return []PlRow{}, nil
	}
	// Filter SQL cukup per PO (IN, bisa pakai index & dicek cepat); pasangan PO + dest dicek di Go.
	// (OR panjang "(po = ? AND COALESCE(dest,'') = ?)" dicek satu per satu tiap baris -> lambat.)
	want := make(map[PoKey]bool, len(keys))
	seen := map[string]bool{}
	var args []any
	for _, k := range keys {
		want[k] = true
		if !seen[k.PO] {
			seen[k.PO] = true
			args = append(args, k.PO)
		}
	}
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT pl.id, MAX(p.tgl_shipment), CAST(pl.no_carton AS SIGNED),
		       MAX(p.po), COALESCE(MAX(p.dest), ''),
		       COALESCE(MAX(m.ws), ''), COALESCE(MAX(m.styleno), ''), COALESCE(MAX(m.color), pl.color, ''), COALESCE(pl.size, MAX(m.size), ''),
		       COALESCE(pl.tipe_pack, ''), CAST(ROUND(pl.qty) AS SIGNED),
		       CAST(COALESCE(MAX(f.n), 0) AS SIGNED)
		FROM %[1]s.packing_master_packing_list pl
		INNER JOIN %[1]s.ppic_master_so p ON p.id = pl.id_ppic_master_so AND p.id_so_det = pl.id_so_det
		LEFT JOIN %[1]s.master_sb_ws m ON m.id_so_det = pl.id_so_det
		LEFT JOIN (
			-- input aktif (belum di-undo) per baris packing list
			SELECT i.packing_list_id, COUNT(*) AS n
			FROM %[1]s.packingline_input i
			WHERE `+notUndone+`
			GROUP BY i.packing_list_id
		) f ON f.packing_list_id = pl.id
		WHERE p.po IN (%[2]s)
		GROUP BY pl.id
		ORDER BY MAX(p.po), MAX(p.dest), CAST(pl.no_carton AS SIGNED), pl.id`,
		r.nds, strings.TrimSuffix(strings.Repeat("?,", len(args)), ",")), args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []PlRow{}
	for rows.Next() {
		var x PlRow
		if err := rows.Scan(&x.ID, &x.Ship, &x.NoCarton, &x.PO, &x.Dest, &x.WS, &x.Style, &x.Color, &x.Size, &x.TipePack, &x.Qty, &x.Filled); err != nil {
			return nil, err
		}
		if want[PoKey{x.PO, x.Dest}] {
			out = append(out, x)
		}
	}
	return out, rows.Err()
}

// activePoKeys: PO + dest yang punya output rfts packing (alokasi PO) sejak tanggal awal saldo.
// Disaring per line (IN daftar line) supaya MySQL memakai range (line, tanggal) di index.
func (r *Repository) activePoKeys(ctx context.Context) ([]PoKey, error) {
	lines, err := r.outputLines(ctx)
	if err != nil {
		return nil, err
	}
	if len(lines) == 0 {
		return []PoKey{}, nil
	}
	in, args := lineIn(lines)
	args = append(args, r.start)
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT DISTINCT p.po, COALESCE(p.dest, '')
		FROM (
			SELECT DISTINCT po_id FROM %[2]s.output_rfts_packing_po
			WHERE created_by_line IN (`+in+`) AND `+since+`
			  AND alokasi = 'po' AND status = 'NORMAL' AND po_id IS NOT NULL
		) o
		INNER JOIN %[1]s.ppic_master_so p ON p.id = o.po_id
		WHERE p.po IS NOT NULL`, r.nds, r.sb), args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []PoKey{}
	for rows.Next() {
		var k PoKey
		if err := rows.Scan(&k.PO, &k.Dest); err != nil {
			return nil, err
		}
		out = append(out, k)
	}
	return out, rows.Err()
}

// PoProgress = ringkasan progress 1 PO + dest.
type PoProgress struct {
	PO, Dest   string
	Ship       sql.NullString
	WS         int // jumlah WS · color
	Order      int // total pcs packing list
	Packed     int // pcs terisi (maks. target per baris)
	Cartons    int
	FullCarton int
	Today      int      // pcs diinput hari ini (belum di-undo, semua line)
	Items      []WsInfo // WS · color · style di PO ini
}

// WsInfo = 1 WS · color dalam 1 PO.
type WsInfo struct {
	WS, Color, Style string
}

// cartonKey = 1 karton dalam 1 PO + dest.
type cartonKey struct {
	PoKey
	No int
}

// cartonTotals: target & terisi per karton.
func cartonTotals(rows []PlRow) map[cartonKey][2]int {
	m := map[cartonKey][2]int{}
	for _, x := range rows {
		k := cartonKey{PoKey{x.PO, x.Dest}, x.NoCarton}
		v := m[k]
		v[0] += min(x.Filled, x.Qty)
		v[1] += x.Qty
		m[k] = v
	}
	return m
}

// ProgressPOs: progress semua PO aktif (punya output rfts sejak tanggal awal saldo).
func (r *Repository) ProgressPOs(ctx context.Context) ([]PoProgress, error) {
	keys, err := r.activePoKeys(ctx)
	if err != nil {
		return nil, err
	}
	rows, err := r.plRows(ctx, keys)
	if err != nil {
		return nil, err
	}
	ctn := cartonTotals(rows)
	by := map[PoKey]*PoProgress{}
	ws := map[PoKey]map[string]bool{}
	for _, x := range rows {
		k := PoKey{x.PO, x.Dest}
		p := by[k]
		if p == nil {
			p = &PoProgress{PO: x.PO, Dest: x.Dest, Ship: x.Ship}
			by[k] = p
			ws[k] = map[string]bool{}
		}
		if wk := x.WS + "~" + x.Color; !ws[k][wk] {
			ws[k][wk] = true
			p.Items = append(p.Items, WsInfo{x.WS, x.Color, x.Style})
		}
		p.Order += x.Qty
		p.Packed += min(x.Filled, x.Qty)
	}
	for k, v := range ctn {
		p := by[k.PoKey]
		p.Cartons++
		if v[1] > 0 && v[0] >= v[1] {
			p.FullCarton++
		}
	}
	today, err := r.todayByPO(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]PoProgress, 0, len(by))
	for k, p := range by {
		p.WS = len(ws[k])
		p.Today = today[k]
		out = append(out, *p)
	}
	sort.Slice(out, func(i, j int) bool {
		a, b := out[i], out[j]
		if a.Ship.String != b.Ship.String {
			if !a.Ship.Valid || !b.Ship.Valid {
				return a.Ship.Valid
			}
			return a.Ship.String < b.Ship.String
		}
		if a.PO != b.PO {
			return a.PO < b.PO
		}
		return a.Dest < b.Dest
	})
	return out, nil
}

// todayByPO: pcs diinput hari ini (belum di-undo) per PO + dest, semua line.
func (r *Repository) todayByPO(ctx context.Context) (map[PoKey]int, error) {
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT p.po, COALESCE(p.dest, ''), COUNT(*)
		FROM %[1]s.packingline_input i
		INNER JOIN %[1]s.ppic_master_so p ON p.id = i.ppic_master_so_id
		WHERE i.created_at >= CURDATE() AND p.po IS NOT NULL AND `+notUndone+`
		GROUP BY p.po, COALESCE(p.dest, '')`, r.nds))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[PoKey]int{}
	for rows.Next() {
		var k PoKey
		var n int
		if err := rows.Scan(&k.PO, &k.Dest, &n); err != nil {
			return nil, err
		}
		out[k] = n
	}
	return out, rows.Err()
}

// filledBy: jumlah input aktif per baris packing list per line.
func (r *Repository) filledBy(ctx context.Context, ids []int64) (map[int64]map[string]int, error) {
	out := map[int64]map[string]int{}
	if len(ids) == 0 {
		return out, nil
	}
	ph := strings.TrimSuffix(strings.Repeat("?,", len(ids)), ",")
	args := make([]any, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT i.packing_list_id, i.created_by_username, COUNT(*)
		FROM %[1]s.packingline_input i
		WHERE i.packing_list_id IN (%[2]s) AND `+notUndone+`
		GROUP BY i.packing_list_id, i.created_by_username`, r.nds, ph), args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id int64
		var u string
		var n int
		if err := rows.Scan(&id, &u, &n); err != nil {
			return nil, err
		}
		if out[id] == nil {
			out[id] = map[string]int{}
		}
		out[id][u] = n
	}
	return out, rows.Err()
}

// ProgressCartons: semua baris packing list 1 PO + dest, beserta isi per line.
func (r *Repository) ProgressCartons(ctx context.Context, k PoKey) ([]PlRow, map[int64]map[string]int, error) {
	rows, err := r.plRows(ctx, []PoKey{k})
	if err != nil {
		return nil, nil, err
	}
	ids := make([]int64, len(rows))
	for i, x := range rows {
		ids[i] = x.ID
	}
	by, err := r.filledBy(ctx, ids)
	return rows, by, err
}

// DayInput = input aktif 1 line ke 1 baris packing list pada 1 tanggal, plus status kartonnya.
type DayInput struct {
	Line string
	PlRow
	Qty          int // pcs diinput line ini di tanggal itu
	CartonFilled int
	CartonTarget int
}

// ProgressDay: input aktif (belum di-undo) semua line pada tanggal day, per baris packing list.
func (r *Repository) ProgressDay(ctx context.Context, day string) ([]DayInput, error) {
	rows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT i.created_by_username, i.packing_list_id, COUNT(*)
		FROM %[1]s.packingline_input i
		WHERE i.created_at >= ? AND i.created_at < ? + INTERVAL 1 DAY AND `+notUndone+`
		GROUP BY i.created_by_username, i.packing_list_id`, r.nds), day, day)
	if err != nil {
		return nil, err
	}
	type in struct {
		line string
		id   int64
		n    int
	}
	var ins []in
	for rows.Next() {
		var x in
		if err := rows.Scan(&x.line, &x.id, &x.n); err != nil {
			rows.Close()
			return nil, err
		}
		ins = append(ins, x)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if len(ins) == 0 {
		return []DayInput{}, nil
	}

	// PO + dest dari baris packing list yang diinput, lalu ambil semua barisnya (untuk status karton)
	ph := strings.TrimSuffix(strings.Repeat("?,", len(ins)), ",")
	args := make([]any, len(ins))
	for i, x := range ins {
		args[i] = x.id
	}
	krows, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT DISTINCT p.po, COALESCE(p.dest, '')
		FROM %[1]s.packing_master_packing_list pl
		INNER JOIN %[1]s.ppic_master_so p ON p.id = pl.id_ppic_master_so AND p.id_so_det = pl.id_so_det
		WHERE pl.id IN (%[2]s) AND p.po IS NOT NULL`, r.nds, ph), args...)
	if err != nil {
		return nil, err
	}
	var keys []PoKey
	for krows.Next() {
		var k PoKey
		if err := krows.Scan(&k.PO, &k.Dest); err != nil {
			krows.Close()
			return nil, err
		}
		keys = append(keys, k)
	}
	krows.Close()
	if err := krows.Err(); err != nil {
		return nil, err
	}

	pl, err := r.plRows(ctx, keys)
	if err != nil {
		return nil, err
	}
	byID := map[int64]PlRow{}
	for _, x := range pl {
		byID[x.ID] = x
	}
	ctn := cartonTotals(pl)
	out := make([]DayInput, 0, len(ins))
	for _, x := range ins {
		p, ok := byID[x.id]
		if !ok {
			continue
		}
		t := ctn[cartonKey{PoKey{p.PO, p.Dest}, p.NoCarton}]
		out = append(out, DayInput{Line: x.line, PlRow: p, Qty: x.n, CartonFilled: t[0], CartonTarget: t[1]})
	}
	return out, nil
}
