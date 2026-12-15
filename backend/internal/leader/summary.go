package leader

import (
	"context"
	"fmt"
	"sort"
	"time"
)

// SumPO = ringkasan 1 PO untuk layar Manager.
type SumPO struct {
	PoProgress
	Last3 int            // pcs diinput 3 hari terakhir sebelum hari ini (untuk laju rata²)
	Lines []string       // line yang menginput hari ini
	Wip   map[string]int // saldo WIP per line saat ini
}

// Summary: progress semua PO aktif + input hari ini / 3 hari terakhir per line + WIP per line.
// wipTotal = saldo WIP semua line (semua PO).
func (r *Repository) Summary(ctx context.Context) (rows []SumPO, wipTotal int, err error) {
	pos, err := r.ProgressPOs(ctx)
	if err != nil {
		return nil, 0, err
	}
	by := map[PoKey]*SumPO{}
	rows = make([]SumPO, len(pos))
	for i, p := range pos {
		rows[i] = SumPO{PoProgress: p, Lines: []string{}, Wip: map[string]int{}}
		by[PoKey{p.PO, p.Dest}] = &rows[i]
	}

	// input aktif hari ini & 3 hari sebelumnya per PO + line
	q, err := r.db.QueryContext(ctx, fmt.Sprintf(`
		SELECT p.po, COALESCE(p.dest, ''), i.created_by_username,
		       CAST(SUM(i.created_at >= CURDATE()) AS SIGNED), CAST(SUM(i.created_at < CURDATE()) AS SIGNED)
		FROM %[1]s.packingline_input i
		INNER JOIN %[1]s.ppic_master_so p ON p.id = i.ppic_master_so_id
		WHERE i.created_at >= CURDATE() - INTERVAL 3 DAY AND p.po IS NOT NULL AND `+notUndone+`
		GROUP BY p.po, COALESCE(p.dest, ''), i.created_by_username`, r.nds))
	if err != nil {
		return nil, 0, err
	}
	for q.Next() {
		var k PoKey
		var line string
		var today, last3 int
		if err := q.Scan(&k.PO, &k.Dest, &line, &today, &last3); err != nil {
			q.Close()
			return nil, 0, err
		}
		if s := by[k]; s != nil {
			s.Last3 += last3
			if today > 0 {
				s.Lines = append(s.Lines, line)
			}
		}
	}
	q.Close()
	if err := q.Err(); err != nil {
		return nil, 0, err
	}

	// saldo WIP saat ini per line per PO (saldo akhir hari ini)
	wip, err := r.WipDay(ctx, time.Now().Format("2006-01-02"))
	if err != nil {
		return nil, 0, err
	}
	for _, w := range wip {
		akhir := w.Awal + w.Rcv - w.Inp + w.Undo + w.Tin - w.Tout + w.Sin - w.Sout
		wipTotal += akhir
		if s := by[PoKey{w.PO, w.Dest}]; s != nil && akhir != 0 {
			s.Wip[w.Line] += akhir
		}
	}
	for i := range rows {
		sort.Strings(rows[i].Lines)
	}
	return rows, wipTotal, nil
}
