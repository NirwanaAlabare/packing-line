// Package config membaca pengaturan aplikasi dari file .env / environment.
package config

import (
	"fmt"
	"os"
	"regexp"
	"strconv"
	"time"

	"github.com/joho/godotenv"
)

type Config struct {
	Port string

	DBHost     string
	DBPort     string
	DBName     string // laravel_nds
	DBNameSB   string // signalbit_erp
	DBUser     string
	DBPassword string

	JWTSecret string
	JWTTTL    time.Duration

	// EmbedSecret = rahasia bersama nds_wip untuk menampilkan halaman Manager di sana. Kosong = dimatikan.
	EmbedSecret string

	// WIPStartDate = tanggal awal saldo WIP (YYYY-MM-DD). Kosong = hanya hari ini.
	WIPStartDate string

	// StaticDir = folder hasil build frontend (npm run build) yang ikut disajikan backend.
	StaticDir string
}

// Load membaca .env (kalau ada) lalu environment variable.
func Load() (*Config, error) {
	_ = godotenv.Load() // .env boleh tidak ada (misal di server pakai env asli)

	ttlHours, err := strconv.Atoi(get("JWT_TTL_HOURS", "12"))
	if err != nil || ttlHours <= 0 {
		return nil, fmt.Errorf("JWT_TTL_HOURS tidak valid")
	}

	cfg := &Config{
		Port:       get("PORT", "8080"),
		DBHost:     get("DB_HOST", "127.0.0.1"),
		DBPort:     get("DB_PORT", "3306"),
		DBName:     get("DB_DATABASE", ""),
		DBNameSB:   get("DB_DATABASE_SB", "signalbit_erp"),
		DBUser:     get("DB_USERNAME", ""),
		DBPassword: get("DB_PASSWORD", ""),
		JWTSecret:  get("JWT_SECRET", ""),
		JWTTTL:     time.Duration(ttlHours) * time.Hour,

		EmbedSecret:  get("EMBED_SECRET", ""),
		WIPStartDate: get("WIP_START_DATE", ""),
		StaticDir:    get("STATIC_DIR", "../frontend/dist"),
	}

	if cfg.DBName == "" || cfg.DBUser == "" {
		return nil, fmt.Errorf("DB_DATABASE dan DB_USERNAME wajib diisi di .env")
	}
	// nama database dipakai langsung di query (laravel_nds.tabel), jadi wajib nama yang aman
	for _, n := range []string{cfg.DBName, cfg.DBNameSB} {
		if !safeName.MatchString(n) {
			return nil, fmt.Errorf("nama database %q tidak valid", n)
		}
	}
	if cfg.WIPStartDate != "" {
		if _, err := time.Parse("2006-01-02", cfg.WIPStartDate); err != nil {
			return nil, fmt.Errorf("WIP_START_DATE harus format YYYY-MM-DD, contoh 2026-12-11")
		}
	}
	if len(cfg.JWTSecret) < 32 {
		return nil, fmt.Errorf("JWT_SECRET wajib diisi minimal 32 karakter di .env")
	}
	if cfg.EmbedSecret != "" && len(cfg.EmbedSecret) < 32 {
		return nil, fmt.Errorf("EMBED_SECRET minimal 32 karakter")
	}
	return cfg, nil
}

var safeName = regexp.MustCompile(`^[A-Za-z0-9_]+$`)

func get(key, def string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return def
}
