// Package router mendaftarkan semua endpoint API.
package router

import (
	"database/sql"
	"net/http"

	"github.com/gin-gonic/gin"

	"packing-line/backend/internal/auth"
	"packing-line/backend/internal/config"
	"packing-line/backend/internal/leader"
	"packing-line/backend/internal/operator"
)

func New(cfg *config.Config, db *sql.DB) *gin.Engine {
	r := gin.Default()
	_ = r.SetTrustedProxies(nil)

	tokens := auth.NewTokenManager(cfg.JWTSecret, cfg.JWTTTL)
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

	return r
}
