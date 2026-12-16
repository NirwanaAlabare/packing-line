package operator

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sort"
	"strings"
)

// Input = 1 baris packingline_input = 1 pcs yang dimasukkan ke karton.

// InputRow = input milik user hari ini (untuk saldo WIP & daftar "Input hari ini").
type InputRow struct {
	ID            int64
	PackingListID int64
	SoDetID       int64
	At            int64 // unix milidetik
	Today         bool  // dibuat hari ini
}

// FilledBy: jumlah pcs terisi per baris packing list, dipisah per username yang mengisi.
func (r *Repository) FilledBy(ctx context.Context, ids []int64) (map[int64]map[string]int, error) {
	out := map[int64]map[string]int{}
	const chunk = 1000
	for start := 0; start < len(ids); start += chunk {
		part := ids[start:min(start+chunk, len(ids))]
		args := make([]any, len(part))
		for i, id := range part {
			args[i] = id
		}
		q := fmt.Sprintf(`
			SELECT packing_list_id, COALESCE(created_by_username, ''), COUNT(*)
			FROM %[1]s.packingline_input i
			WHERE i.packing_list_id IN (%[2]s)
			  AND `+notUndone+`
			GROUP BY packing_list_id, created_by_username`, r.nds, strings.TrimSuffix(strings.Repeat("?,", len(part)), ","))
		rows, err := r.db.QueryContext(ctx, q, args...)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var id int64
			var user string
			var n int
			if err := rows.Scan(&id, &user, &n); err != nil {
				rows.Close()
				return nil, err
			}
			if out[id] == nil {
				out[id] = map[string]int{}
			}
			out[id][user] += n
		}
		err = rows.Err()
		rows.Close()
		if err != nil {
			return nil, err
		}
	}
	return out, nil
}

// InputsSince: input milik username sejak tanggal awal saldo WIP.
func (r *Repository) InputsSince(ctx context.Context, username string) ([]InputRow, error) {
	q := fmt.Sprintf(`
		SELECT id, COALESCE(packing_list_id, 0), COALESCE(so_det_id, 0),
		       CAST(UNIX_TIMESTAMP(created_at) * 1000 AS SIGNED),
		       created_at >= CURDATE()
		FROM %[1]s.packingline_input i
		WHERE created_by_username = ?
		  AND `+sinceSQL+`
		  AND `+notUndone+`
		ORDER BY id`, r.nds)
	rows, err := r.db.QueryContext(ctx, q, username, r.start)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []InputRow{}
	for rows.Next() {
		var x InputRow
		if err := rows.Scan(&x.ID, &x.PackingListID, &x.SoDetID, &x.At, &x.Today); err != nil {
			return nil, err
		}
		out = append(out, x)
	}
	return out, rows.Err()
}

// notUndone = input yang belum dibatalkan leader (tabel packingline_undo). Alias input wajib "i".
const notUndone = "NOT EXISTS (SELECT 1 FROM %[1]s.packingline_undo u WHERE u.packingline_input_id = i.id)"

// Kesalahan input yang ditampilkan ke operator.
var (
	ErrNotFound    = errors.New("Baris packing list tidak ditemukan")
	ErrBarcode     = errors.New("Barcode tidak sesuai dengan karton ini")
	ErrCartonFull  = errors.New("Item ini di karton tersebut sudah full")
	ErrSaldoHabis  = errors.New("Saldo WIP item ini habis. Belum ada output masuk, hubungi Leader.")
	ErrLockTimeout = errors.New("Sedang ada input lain untuk item ini, coba lagi")
)

// AddResult = hasil simpan 1 input.
type AddResult struct {
	ID     int64
	At     int64
	Filled int // terisi di baris packing list ini (semua line)
	Saldo  int // sisa saldo WIP user untuk item ini
}

// plRow = data baris packing list yang dibutuhkan untuk input.
type plRow struct {
	id, poID, soDetID int64
	noCarton, qty     int
	barcode           string
}

// querier = *sql.Conn atau *sql.Tx.
type querier interface {
	QueryRowContext(ctx context.Context, q string, args ...any) *sql.Row
	ExecContext(ctx context.Context, q string, args ...any) (sql.Result, error)
}

func (r *Repository) loadPL(ctx context.Context, q querier, plID int64) (*plRow, error) {
	x := plRow{id: plID}
	err := q.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT pl.id_ppic_master_so, pl.id_so_det, CAST(pl.no_carton AS SIGNED), CAST(ROUND(pl.qty) AS SIGNED), COALESCE(p.barcode, '')
		FROM %[1]s.packing_master_packing_list pl
		INNER JOIN %[1]s.ppic_master_so p ON p.id = pl.id_ppic_master_so AND p.id_so_det = pl.id_so_det
		WHERE pl.id = ?
		LIMIT 1`, r.nds), plID).
		Scan(&x.poID, &x.soDetID, &x.noCarton, &x.qty, &x.barcode)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &x, nil
}

// filledOf = isi baris packing list saat ini (semua line, belum di-undo).
func (r *Repository) filledOf(ctx context.Context, q querier, plID int64) (int, error) {
	var n int
	err := q.QueryRowContext(ctx, fmt.Sprintf(
		`SELECT COUNT(*) FROM %[1]s.packingline_input i WHERE packing_list_id = ? AND `+notUndone, r.nds), plID).Scan(&n)
	return n, err
}

// saldoOf = saldo WIP user untuk so_det: output − input + transfer masuk − transfer keluar + switch PO masuk − switch PO keluar,
// sejak tanggal awal saldo.
func (r *Repository) saldoOf(ctx context.Context, q querier, username string, soDetID int64) (int, error) {
	var saldo int
	err := q.QueryRowContext(ctx, fmt.Sprintf(`
		SELECT
			(SELECT COUNT(*) FROM %[1]s.output_rfts_packing_po
			  WHERE created_by_line = ? AND so_det_id = ?
			    AND `+sinceSQL+` AND alokasi = 'po' AND status = 'NORMAL')
		  - (SELECT COUNT(*) FROM %[2]s.packingline_input i
			  WHERE created_by_username = ? AND so_det_id = ?
			    AND `+sinceSQL+`
			    AND `+strings.ReplaceAll(notUndone, "%[1]s", "%[2]s")+`)
		  + (SELECT COALESCE(SUM(qty), 0) FROM %[2]s.packingline_transfer
			  WHERE to_line = ? AND so_det_id = ? AND `+sinceSQL+`)
		  - (SELECT COALESCE(SUM(qty), 0) FROM %[2]s.packingline_transfer
			  WHERE from_line = ? AND so_det_id = ? AND `+sinceSQL+`)
		  + (SELECT COALESCE(SUM(qty), 0) FROM %[2]s.packingline_switch
			  WHERE line_username = ? AND to_so_det_id = ? AND `+sinceSQL+`)
		  - (SELECT COALESCE(SUM(qty), 0) FROM %[2]s.packingline_switch
			  WHERE line_username = ? AND from_so_det_id = ? AND `+sinceSQL+`)`, r.sb, r.nds),
		username, soDetID, r.start, username, soDetID, r.start,
		username, soDetID, r.start, username, soDetID, r.start,
		username, soDetID, r.start, username, soDetID, r.start).Scan(&saldo)
	return saldo, err
}

// insertInput menyimpan 1 pcs lalu mengembalikan id & waktu simpan (unix milidetik).
func (r *Repository) insertInput(ctx context.Context, q querier, x *plRow, username string, userID int64) (int64, int64, error) {
	res, err := q.ExecContext(ctx, fmt.Sprintf(`
		INSERT INTO %s.packingline_input
			(packing_list_id, ppic_master_so_id, so_det_id, no_carton, barcode, created_by_username, created_by, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`, r.nds),
		x.id, x.poID, x.soDetID, x.noCarton, x.barcode, username, userID)
	if err != nil {
		return 0, 0, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return 0, 0, err
	}
	var at int64
	err = q.QueryRowContext(ctx, fmt.Sprintf(
		`SELECT CAST(UNIX_TIMESTAMP(created_at) * 1000 AS SIGNED) FROM %s.packingline_input WHERE id = ?`, r.nds), id).Scan(&at)
	return id, at, err
}

// lockSoDets mengambil lock per so_det (urut naik supaya 2 permintaan tidak saling menunggu).
// Kembalikan fungsi untuk melepas semua lock.
func lockSoDets(ctx context.Context, conn *sql.Conn, ids []int64) (func(), error) {
	uniq := map[int64]bool{}
	var list []int64
	for _, id := range ids {
		if !uniq[id] {
			uniq[id] = true
			list = append(list, id)
		}
	}
	sort.Slice(list, func(i, j int) bool { return list[i] < list[j] })
	var held []string
	release := func() {
		for _, l := range held {
			conn.ExecContext(context.Background(), "SELECT RELEASE_LOCK(?)", l) //nolint:errcheck
		}
	}
	for _, id := range list {
		lock := fmt.Sprintf("packingline_input:%d", id)
		var got sql.NullInt64
		if err := conn.QueryRowContext(ctx, "SELECT GET_LOCK(?, 5)", lock).Scan(&got); err != nil {
			release()
			return nil, err
		}
		if got.Int64 != 1 {
			release()
			return nil, ErrLockTimeout
		}
		held = append(held, lock)
	}
	return release, nil
}

// AddInput menyimpan 1 pcs ke baris packing list `plID`.
// Dicek dulu: barcode cocok (barcode dari ppic_master_so), baris belum full, saldo WIP user masih ada.
// Pengecekan + insert dijaga lock per so_det supaya scan bersamaan tidak melebihi target/saldo.
func (r *Repository) AddInput(ctx context.Context, username string, userID int64, plID int64, barcode string) (*AddResult, error) {
	res, err := r.AddInputSet(ctx, username, userID, []int64{plID}, barcode)
	if err != nil {
		return nil, err
	}
	return &res[0], nil
}

// SetError = salah satu baris set gagal dicek; Index = urutan baris di permintaan.
type SetError struct {
	Index int
	Err   error
}

func (e *SetError) Error() string { return e.Err.Error() }
func (e *SetError) Unwrap() error { return e.Err }

// AddInputSet menyimpan 1 pcs ke SETIAP baris packing list `plIDs` sekaligus (mis. TOP & BOTTOM satu set).
// Semua baris harus lolos cek (barcode, belum full, saldo ada); kalau satu gagal tidak ada yang tersimpan.
func (r *Repository) AddInputSet(ctx context.Context, username string, userID int64, plIDs []int64, barcode string) ([]AddResult, error) {
	conn, err := r.db.Conn(ctx)
	if err != nil {
		return nil, err
	}
	defer conn.Close()

	rows := make([]*plRow, len(plIDs))
	soDets := make([]int64, len(plIDs))
	for i, id := range plIDs {
		x, err := r.loadPL(ctx, conn, id)
		if err != nil {
			return nil, &SetError{i, err}
		}
		if barcode != "" && barcode != x.barcode {
			return nil, &SetError{i, ErrBarcode}
		}
		rows[i], soDets[i] = x, x.soDetID
	}

	release, err := lockSoDets(ctx, conn, soDets)
	if err != nil {
		return nil, err
	}
	defer release()

	// cek semua dulu; kebutuhan dihitung per baris & per so_det (kalau 1 so_det muncul 2x butuh saldo 2)
	needPL := map[int64]int{}
	needSD := map[int64]int{}
	filled := make([]int, len(rows))
	saldo := make([]int, len(rows))
	for i, x := range rows {
		needPL[x.id]++
		needSD[x.soDetID]++
		if filled[i], err = r.filledOf(ctx, conn, x.id); err != nil {
			return nil, err
		}
		if filled[i]+needPL[x.id] > x.qty {
			return nil, &SetError{i, ErrCartonFull}
		}
		if saldo[i], err = r.saldoOf(ctx, conn, username, x.soDetID); err != nil {
			return nil, err
		}
		if saldo[i] < needSD[x.soDetID] {
			return nil, &SetError{i, ErrSaldoHabis}
		}
	}

	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback() //nolint:errcheck

	out := make([]AddResult, len(rows))
	usedPL := map[int64]int{}
	usedSD := map[int64]int{}
	for i, x := range rows {
		id, at, err := r.insertInput(ctx, tx, x, username, userID)
		if err != nil {
			return nil, err
		}
		usedPL[x.id]++
		usedSD[x.soDetID]++
		out[i] = AddResult{ID: id, At: at, Filled: filled[i] + usedPL[x.id], Saldo: saldo[i] - usedSD[x.soDetID]}
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return out, nil
}
