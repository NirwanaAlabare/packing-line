package leader

import (
	"fmt"
	"log"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"packing-line/backend/internal/xlsx"
)

// Export Excel dibuat di server supaya browser bisa memantau progres unduhannya
// (Content-Length dikirim, frontend membaca aliran datanya).

var lineRe = regexp.MustCompile(`(?i)line[\s_-]*0*(\d+)`)

// lineName: "line_01" -> "LINE 01" (sama dengan lineName di frontend).
func lineName(u string) string {
	m := lineRe.FindStringSubmatch(u)
	if m == nil {
		return u
	}
	n := m[1]
	if len(n) < 2 {
		n = strings.Repeat("0", 2-len(n)) + n
	}
	return "LINE " + n
}

// matchText: sama dengan matchText di frontend (persis, atau mengandung kalau ≥ 2 huruf).
func matchText(qq string, vals ...string) bool {
	if qq == "" {
		return true
	}
	for _, v := range vals {
		v = strings.ToLower(v)
		if v == qq || (len([]rune(qq)) > 1 && strings.Contains(v, qq)) {
			return true
		}
	}
	return false
}

// filterText: "Filter: a · b · c" (yang kosong ditulis "Semua", Cari hanya kalau diisi).
func filterText(parts []string, q string) string {
	if q != "" {
		parts = append(parts, "Cari: "+q)
	}
	return "Filter: " + strings.Join(parts, " · ")
}

func orAll(v, label string) string {
	if v == "" {
		return "Semua"
	}
	return label
}

func sendXlsx(c *gin.Context, name string, s xlsx.Sheet) {
	b, err := s.Bytes()
	if err != nil {
		log.Printf("export %s: %v", name, err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal membuat file Excel"})
		return
	}
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, name))
	c.Header("Cache-Control", "no-store")
	c.Data(http.StatusOK, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", b)
}

var txTypeName = map[string]string{"rcv": "WIP masuk", "scan": "Input", "undo": "Undo", "switch": "Transfer WIP", "swpo": "Switch PO"}

const tsFmt = "2006-01-02 15:04"

// HistoryExport: GET /api/report/history/export?from=&to=&line=&po=&type=&q= -> file Excel Data & Riwayat.
func (h *Handler) HistoryExport(c *gin.Context) {
	from, to, ok := validDates(c)
	if !ok {
		return
	}
	f := TxFilter{Line: c.Query("line"), PO: c.Query("po"), Type: c.Query("type")}
	q := strings.TrimSpace(c.Query("q"))
	qq := strings.ToLower(q)

	rows, err := h.repo.TxHistory(c.Request.Context(), from, to, f)
	if err != nil {
		log.Printf("report history export: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil riwayat"})
		return
	}

	data := make([][]any, 0, len(rows))
	for _, x := range rows {
		toLine := ""
		if x.ToLine != "" {
			toLine = lineName(x.ToLine)
		}
		ctn := ""
		if x.NoCarton.Valid {
			ctn = fmt.Sprintf("#%d", x.NoCarton.Int64)
		}
		if !matchText(qq, x.PO, x.WS, x.Style, x.Color, x.Size, ctn, lineName(x.Line), toLine, x.To.PO, x.To.WS) {
			continue
		}
		var carton any
		if x.NoCarton.Valid {
			carton = x.NoCarton.Int64
		}
		qty := x.Qty
		if x.Type == "undo" {
			qty = -qty
		}
		status := ""
		if x.UndoneAt.Valid {
			status = "di-undo " + time.UnixMilli(x.UndoneAt.Int64).Format(tsFmt)
		}
		data = append(data, []any{
			time.UnixMilli(x.At).Format(tsFmt), txTypeName[x.Type], lineName(x.Line),
			x.PO, x.WS, x.Color, x.Style, carton, x.Size, qty, status,
		})
	}

	tgl := from
	if from != to {
		tgl = from + " s/d " + to
	}
	sendXlsx(c, fmt.Sprintf("riwayat_packing_%s_sd_%s.xlsx", from, to), xlsx.Sheet{
		Name:  "Data & Riwayat",
		Title: "Data & Riwayat",
		Info: []string{filterText([]string{
			"Tanggal: " + tgl,
			"Jenis: " + orAll(f.Type, txTypeName[f.Type]),
			"Line: " + orAll(f.Line, lineName(f.Line)),
			"PO: " + orAll(f.PO, f.PO),
		}, q)},
		Head:   []string{"Waktu", "Jenis", "Line", "PO", "WS", "Color", "Style", "Karton", "Size", "Qty", "Status"},
		Rows:   data,
		Widths: []float64{17, 13, 10, 18, 16, 18, 18, 8, 8, 8, 24},
	})
}

// WipExport: GET /api/report/wip/export?date=&line=&po=&q= -> file Excel WIP Line per size.
func (h *Handler) WipExport(c *gin.Context) {
	day := c.Query("date")
	if _, err := time.Parse("2006-01-02", day); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Tanggal tidak valid"})
		return
	}
	line, po := c.Query("line"), c.Query("po")
	q := strings.TrimSpace(c.Query("q"))
	qq := strings.ToLower(q)

	rows, err := h.repo.WipDay(c.Request.Context(), day)
	if err != nil {
		log.Printf("report wip export: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil WIP line"})
		return
	}

	data := make([][]any, 0, len(rows))
	for _, x := range rows {
		if (line != "" && x.Line != line) || (po != "" && x.PO != po) || !matchText(qq, x.PO, x.WS, x.Style, x.Color, lineName(x.Line)) {
			continue
		}
		akhir := x.Awal + x.Rcv - x.Inp + x.Undo + x.Tin - x.Tout + x.Sin - x.Sout
		data = append(data, []any{
			lineName(x.Line), x.PO, x.WS, x.Style, x.Color, x.Size,
			x.Awal, x.Rcv, x.Inp, x.Undo, x.Tin, x.Tout, x.Sin, x.Sout, akhir,
		})
	}

	sendXlsx(c, fmt.Sprintf("wip_line_%s.xlsx", day), xlsx.Sheet{
		Name:  "WIP Line",
		Title: "WIP Line",
		Info: []string{filterText([]string{
			"Tanggal: " + day,
			"Line: " + orAll(line, lineName(line)),
			"PO: " + orAll(po, po),
		}, q)},
		Head:   []string{"Line", "PO", "WS", "Style", "Color", "Size", "Saldo awal", "WIP masuk", "Input", "Undo", "Trf masuk", "Trf keluar", "Sw masuk", "Sw keluar", "Saldo akhir"},
		Rows:   data,
		Widths: []float64{10, 18, 16, 18, 18, 8, 11, 11, 9, 9, 10, 10, 10, 10, 11},
	})
}
