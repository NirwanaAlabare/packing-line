package auth

import (
	"context"
	"database/sql"
	"errors"
)

// User = baris dari tabel users (laravel_nds) yang dipakai untuk login packing line.
type User struct {
	ID           int64
	Name         string
	Username     string
	PasswordHash string
	Role         string // operator | leader | manager (kolom packingline_role)
}

type Repository struct {
	db *sql.DB
}

func NewRepository(db *sql.DB) *Repository {
	return &Repository{db: db}
}

// FindPackingLineUser mencari user aktif ber-type 'packingline' berdasarkan username.
// Mengembalikan (nil, nil) kalau tidak ditemukan.
func (r *Repository) FindPackingLineUser(ctx context.Context, username string) (*User, error) {
	const q = `
		SELECT id, name, username, password, COALESCE(packingline_role, '')
		FROM users
		WHERE username = ?
		  AND type = 'packingline'
		  AND deleted_at IS NULL
		LIMIT 1`

	var u User
	err := r.db.QueryRowContext(ctx, q, username).Scan(&u.ID, &u.Name, &u.Username, &u.PasswordHash, &u.Role)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}

// FindPackingLineUserByID dipakai untuk cek ulang user dari token (endpoint /me).
func (r *Repository) FindPackingLineUserByID(ctx context.Context, id int64) (*User, error) {
	const q = `
		SELECT id, name, username, '', COALESCE(packingline_role, '')
		FROM users
		WHERE id = ?
		  AND type = 'packingline'
		  AND deleted_at IS NULL
		LIMIT 1`

	var u User
	err := r.db.QueryRowContext(ctx, q, id).Scan(&u.ID, &u.Name, &u.Username, &u.PasswordHash, &u.Role)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}
