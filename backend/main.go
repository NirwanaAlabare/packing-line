package main

import (
	"log"
	"net/http"

	"packing-line/backend/internal/config"
	"packing-line/backend/internal/database"
	"packing-line/backend/internal/router"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config: %v", err)
	}

	db, err := database.Open(cfg)
	if err != nil {
		log.Fatalf("database: %v", err)
	}
	defer db.Close()

	handler := router.New(cfg, db)
	log.Printf("server jalan di http://localhost:%s/packing-line", cfg.Port)
	if err := http.ListenAndServe(":"+cfg.Port, handler); err != nil {
		log.Fatal(err)
	}
}
