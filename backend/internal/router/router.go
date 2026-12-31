// Package router mendaftarkan semua endpoint API.
package router

import (
	"database/sql"
	"log"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"

	"packing-line/backend/internal/auth"
	"packing-line/backend/internal/config"
	"packing-line/backend/internal/leader"
	"packing-line/backend/internal/operator"
)

// basePath = awalan semua alamat aplikasi (harus sama dengan `base` di frontend/vite.config.ts).
const basePath = "/packing-line"

func New(cfg *config.Config, db *sql.DB) http.Handler {
	r := gin.Default()
	_ = r.SetTrustedProxies(nil)

	tokens := auth.NewTokenManager(cfg.JWTSecret, cfg.JWTTTL, cfg.EmbedSecret)
	authHandler := auth.NewHandler(auth.NewRepository(db), tokens)

	api := r.Group("/api")
	{
		api.GET("/ping", func(c *gin.Context) {
			c.JSON(http.StatusOK, gin.H{"message": "pong"})
		})

		api.POST("/auth/login", authHandler.Login)

		// endpoint di bawah ini wajib login
		private := api.Group("", auth.RequireAuth(tokens))
		private.GET("/auth/me", authHandler.Me)

		// layar operator
		opHandler := operator.NewHandler(operator.NewRepository(db, cfg.DBName, cfg.DBNameSB, cfg.WIPStartDate))
		op := private.Group("/operator", auth.RequireRole("operator"))
		op.GET("/board", opHandler.Board)
		op.POST("/input", opHandler.AddInput)
		op.POST("/input-set", opHandler.AddInputSet)

		// layar leader
		ldHandler := leader.NewHandler(leader.NewRepository(db, cfg.DBName, cfg.DBNameSB, cfg.WIPStartDate))
		ld := private.Group("/leader", auth.RequireRole("leader"))
		ld.GET("/undo/inputs", ldHandler.UndoInputs)
		ld.GET("/undo/history", ldHandler.UndoHistory)
		ld.POST("/undo", ldHandler.Undo)
		ld.GET("/today", ldHandler.Today)
		ld.GET("/lines", ldHandler.Lines)
		ld.GET("/saldo", ldHandler.Saldo)
		ld.GET("/transfer/history", ldHandler.TransferHistory)
		ld.POST("/transfer", ldHandler.Transfer)
		ld.GET("/switch/targets", ldHandler.SwitchTargets)
		ld.GET("/switch/history", ldHandler.SwitchHistory)
		ld.POST("/switch", ldHandler.Switch)
		ld.GET("/wip", ldHandler.Wip)

		// laporan baca-saja: leader & manager
		rp := private.Group("/report", auth.RequireRole("leader", "manager"))
		rp.GET("/wip", ldHandler.Wip)
		rp.GET("/history", ldHandler.TxHistory)
		rp.GET("/history/export", ldHandler.HistoryExport)
		rp.GET("/wip/export", ldHandler.WipExport)
		rp.GET("/lines", ldHandler.Lines)
		rp.GET("/progress/pos", ldHandler.ProgressPOs)
		rp.GET("/progress/cartons", ldHandler.ProgressCartons)
		rp.GET("/summary", ldHandler.Summary)
		ld.GET("/progress/day", ldHandler.ProgressDay)
		ld.GET("/progress/pos", ldHandler.ProgressPOs)
		ld.GET("/progress/cartons", ldHandler.ProgressCartons)
	}

	serveFrontend(r, cfg.StaticDir)
	return withBasePath(r)
}

// withBasePath melayani aplikasi di bawah basePath, contoh /packing-line/login dan /packing-line/api/ping.
// Alamat tanpa awalan itu (mis. /login) tidak bisa dibuka (404).
func withBasePath(app http.Handler) http.Handler {
	stripped := http.StripPrefix(basePath, app)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := r.URL.Path
		switch {
		case strings.HasPrefix(p, basePath+"/"):
			stripped.ServeHTTP(w, r)
		case p == basePath:
			http.Redirect(w, r, basePath+"/", http.StatusFound)
		default:
			http.NotFound(w, r)
		}
	})
}

// serveFrontend menyajikan hasil build frontend (folder dist) dari backend yang sama, jadi cukup
// satu port. Path yang bukan file (mis. /operator) diarahkan ke index.html supaya routing React jalan.
func serveFrontend(r *gin.Engine, dir string) {
	index := filepath.Join(dir, "index.html")
	if _, err := os.Stat(index); err != nil {
		log.Printf("frontend: %s tidak ditemukan, hanya API yang disajikan", index)
		return
	}
	log.Printf("frontend: menyajikan %s", dir)

	r.NoRoute(func(c *gin.Context) {
		p := c.Request.URL.Path
		if strings.HasPrefix(p, "/api/") || p == "/api" {
			c.JSON(http.StatusNotFound, gin.H{"message": "endpoint tidak ditemukan"})
			return
		}
		if c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead {
			c.Status(http.StatusNotFound)
			return
		}
		// path.Clean dengan awalan "/" mencegah keluar folder (../)
		f := filepath.Join(dir, filepath.FromSlash(path.Clean("/"+p)))
		if st, err := os.Stat(f); err == nil && !st.IsDir() {
			if strings.HasPrefix(p, "/assets/") {
				// nama file aset sudah ber-hash, aman di-cache lama
				c.Header("Cache-Control", "public, max-age=31536000, immutable")
			}
			c.File(f)
			return
		}
		// index.html jangan di-cache supaya build baru langsung terpakai setelah refresh
		c.Header("Cache-Control", "no-cache")
		c.File(index)
	})
}
