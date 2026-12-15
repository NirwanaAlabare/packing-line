// Package database membuka koneksi ke MySQL.
package database

import (
	"database/sql"
	"fmt"
	"time"

	"github.com/go-sql-driver/mysql"

	"packing-line/backend/internal/config"
)

// Open membuat pool koneksi MySQL. Koneksi sungguhan baru dibuat saat query pertama.
func Open(cfg *config.Config) (*sql.DB, error) {
	dsn := mysql.NewConfig()
	dsn.Net = "tcp"
	dsn.Addr = fmt.Sprintf("%s:%s", cfg.DBHost, cfg.DBPort)
	dsn.DBName = cfg.DBName
	dsn.User = cfg.DBUser
	dsn.Passwd = cfg.DBPassword
	dsn.ParseTime = true
	dsn.Loc = time.Local
	dsn.Timeout = 5 * time.Second

	db, err := sql.Open("mysql", dsn.FormatDSN())
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(30 * time.Minute)
	return db, nil
}
