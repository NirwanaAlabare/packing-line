package leader

import (
	"database/sql"
	"errors"
	"log"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"

	"packing-line/backend/internal/auth"
)

type Handler struct {
	repo *Repository
}

func NewHandler(repo *Repository) *Handler {
	return &Handler{repo: repo}
}

type itemJSON struct {
	PO    string `json:"po"`
	Dest  string `json:"dest"`
	WS    string `json:"ws"`
	Style string `json:"style"`
	Color string `json:"color"`
	Size  string `json:"size"`
}

func toItem(x Item) itemJSON {
	return itemJSON{PO: x.PO, Dest: x.Dest, WS: x.WS, Style: x.Style, Color: x.Color, Size: x.Size}
}

type inputJSON struct {
	Line          string `json:"line"`
	PackingListID int64  `json:"packing_list_id"`
	NoCarton      int    `json:"no_carton"`
	itemJSON
	Qty  int   `json:"qty"`
	Last int64 `json:"last"`
}

// UndoInputs: GET /api/leader/undo/inputs
// Input operator yang masih aktif (bisa di-undo) per line + karton + item, plus jumlah undo hari ini.
func (h *Handler) UndoInputs(c *gin.Context) {
	ctx := c.Request.Context()
	rows, err := h.repo.ActiveInputs(ctx)
	if err != nil {
		log.Printf("leader undo inputs: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil data input"})
		return
	}
	today, err := h.repo.UndoToday(ctx)
	if err != nil {
		log.Printf("leader undo today: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil data undo"})
		return
	}
	out := make([]inputJSON, len(rows))
	for i, x := range rows {
		out[i] = inputJSON{Line: x.Line, PackingListID: x.PackingListID, NoCarton: x.NoCarton, itemJSON: toItem(x.Item), Qty: x.Qty, Last: x.Last}
	}
	c.JSON(http.StatusOK, gin.H{"rows": out, "undo_today": today})
}

type undoJSON struct {
	At            int64  `json:"at"`
	Line          string `json:"line"`
	PackingListID int64  `json:"packing_list_id"`
	NoCarton      int    `json:"no_carton"`
	itemJSON
	Qty     int    `json:"qty"`
	InputAt int64  `json:"input_at"`
	By      string `json:"by"`
}

// UndoHistory: GET /api/leader/undo/history?from=YYYY-MM-DD&to=YYYY-MM-DD
func (h *Handler) UndoHistory(c *gin.Context) {
	from, to := c.Query("from"), c.Query("to")
	if _, err := time.Parse("2006-01-02", from); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Tanggal dari tidak valid"})
		return
	}
	if _, err := time.Parse("2006-01-02", to); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Tanggal s/d tidak valid"})
		return
	}
	rows, err := h.repo.History(c.Request.Context(), from, to)
	if err != nil {
		log.Printf("leader undo history: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil riwayat undo"})
		return
	}
	out := make([]undoJSON, len(rows))
	for i, x := range rows {
		out[i] = undoJSON{At: x.At, Line: x.Line, PackingListID: x.PackingListID, NoCarton: x.NoCarton, itemJSON: toItem(x.Item), Qty: x.Qty, InputAt: x.InputAt, By: x.By}
	}
	c.JSON(http.StatusOK, gin.H{"rows": out})
}

// Undo: POST /api/leader/undo  {items:[{line, packing_list_id, qty}]}
func (h *Handler) Undo(c *gin.Context) {
	var req struct {
		Items []UndoItem `json:"items"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(req.Items) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Belum ada qty undo"})
		return
	}
	claims := auth.ClaimsFrom(c)
	userID, _ := strconv.ParseInt(claims.Subject, 10, 64)

	n, err := h.repo.Undo(c.Request.Context(), req.Items, claims.Username, userID)
	if errors.Is(err, ErrNothing) {
		c.JSON(http.StatusConflict, gin.H{"message": err.Error()})
		return
	}
	if err != nil {
		log.Printf("leader undo: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyimpan undo"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"undone": n})
}

// validDates: cek query ?from & ?to format YYYY-MM-DD.
func validDates(c *gin.Context) (string, string, bool) {
	from, to := c.Query("from"), c.Query("to")
	_, e1 := time.Parse("2006-01-02", from)
	_, e2 := time.Parse("2006-01-02", to)
	if e1 != nil || e2 != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Tanggal tidak valid"})
		return "", "", false
	}
	return from, to, true
}

// Today: GET /api/leader/today -> jumlah undo, transfer & switch PO hari ini (badge tab).
func (h *Handler) Today(c *gin.Context) {
	ctx := c.Request.Context()
	u, err := h.repo.UndoToday(ctx)
	if err == nil {
		var t, s int
		if t, err = h.repo.TransferToday(ctx); err == nil {
			if s, err = h.repo.SwitchToday(ctx); err == nil {
				c.JSON(http.StatusOK, gin.H{"undo": u, "transfer": t, "switch": s})
				return
			}
		}
	}
	log.Printf("leader today: %v", err)
	c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil ringkasan"})
}

// Lines: GET /api/leader/lines -> akun operator (line).
func (h *Handler) Lines(c *gin.Context) {
	rows, err := h.repo.Lines(c.Request.Context())
	if err != nil {
		log.Printf("leader lines: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil daftar line"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"rows": rows})
}

type saldoJSON struct {
	PoID    int64 `json:"ppic_master_so_id"`
	SoDetID int64 `json:"so_det_id"`
	itemJSON
	Saldo int `json:"saldo"`
}

// Saldo: GET /api/leader/saldo?line=LINE 01 -> saldo WIP line per PO + item.
func (h *Handler) Saldo(c *gin.Context) {
	line := c.Query("line")
	if line == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Line wajib diisi"})
		return
	}
	rows, err := h.repo.LineSaldo(c.Request.Context(), line)
	if err != nil {
		log.Printf("leader saldo: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil saldo WIP"})
		return
	}
	out := make([]saldoJSON, len(rows))
	for i, x := range rows {
		out[i] = saldoJSON{PoID: x.PoID, SoDetID: x.SoDetID, itemJSON: toItem(x.Item), Saldo: x.Saldo}
	}
	c.JSON(http.StatusOK, gin.H{"rows": out})
}

type transferJSON struct {
	At   int64  `json:"at"`
	From string `json:"from_line"`
	To   string `json:"to_line"`
	itemJSON
	Qty int    `json:"qty"`
	By  string `json:"by"`
}

// TransferHistory: GET /api/leader/transfer/history?from=&to=
func (h *Handler) TransferHistory(c *gin.Context) {
	from, to, ok := validDates(c)
	if !ok {
		return
	}
	rows, err := h.repo.TransferHistory(c.Request.Context(), from, to)
	if err != nil {
		log.Printf("leader transfer history: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil riwayat transfer"})
		return
	}
	out := make([]transferJSON, len(rows))
	for i, x := range rows {
		out[i] = transferJSON{At: x.At, From: x.From, To: x.To, itemJSON: toItem(x.Item), Qty: x.Qty, By: x.By}
	}
	c.JSON(http.StatusOK, gin.H{"rows": out})
}

// Transfer: POST /api/leader/transfer {from_line, to_line, items:[{ppic_master_so_id, so_det_id, qty}]}
func (h *Handler) Transfer(c *gin.Context) {
	var req struct {
		From  string         `json:"from_line"`
		To    string         `json:"to_line"`
		Items []TransferItem `json:"items"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.From == "" || req.To == "" || len(req.Items) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Data transfer tidak lengkap"})
		return
	}
	claims := auth.ClaimsFrom(c)
	userID, _ := strconv.ParseInt(claims.Subject, 10, 64)

	n, err := h.repo.Transfer(c.Request.Context(), req.From, req.To, req.Items, claims.Username, userID)
	switch {
	case errors.Is(err, ErrSameLine), errors.Is(err, ErrSaldoKurang), errors.Is(err, ErrBusy):
		c.JSON(http.StatusConflict, gin.H{"message": err.Error()})
	case err != nil:
		log.Printf("leader transfer: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyimpan transfer"})
	default:
		c.JSON(http.StatusOK, gin.H{"transferred": n})
	}
}

type wipJSON struct {
	Line    string `json:"line"`
	PoID    int64  `json:"ppic_master_so_id"`
	SoDetID int64  `json:"so_det_id"`
	itemJSON
	Awal int `json:"awal"`
	Rcv  int `json:"rcv"`
	Inp  int `json:"inp"`
	Undo int `json:"undo"`
	Tin  int `json:"tin"`
	Tout int `json:"tout"`
	Sin  int `json:"sin"`
	Sout int `json:"sout"`
}

// Wip: GET /api/leader/wip?date=YYYY-MM-DD -> mutasi WIP semua line per PO + size di tanggal itu.
// start = tanggal awal saldo WIP (WIP_START_DATE), kosong = hanya hari ini.
func (h *Handler) Wip(c *gin.Context) {
	day := c.Query("date")
	if _, err := time.Parse("2006-01-02", day); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Tanggal tidak valid"})
		return
	}
	rows, err := h.repo.WipDay(c.Request.Context(), day)
	if err != nil {
		log.Printf("leader wip: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil WIP line"})
		return
	}
	out := make([]wipJSON, len(rows))
	for i, x := range rows {
		out[i] = wipJSON{Line: x.Line, PoID: x.PoID, SoDetID: x.SoDetID, itemJSON: toItem(x.Item),
			Awal: x.Awal, Rcv: x.Rcv, Inp: x.Inp, Undo: x.Undo, Tin: x.Tin, Tout: x.Tout, Sin: x.Sin, Sout: x.Sout}
	}
	c.JSON(http.StatusOK, gin.H{"rows": out, "start": h.repo.start.String})
}

// shipDate: tgl_shipment -> "YYYY-MM-DD" (nil kalau kosong).
func shipDate(s sql.NullString) *string {
	if !s.Valid || len(s.String) < 10 {
		return nil
	}
	v := s.String[:10]
	return &v
}

type progressPoJSON struct {
	PO         string   `json:"po"`
	Dest       string   `json:"dest"`
	Ship       *string  `json:"tgl_shipment"`
	WS         int      `json:"ws"`
	Order      int      `json:"order"`
	Packed     int      `json:"packed"`
	Cartons    int      `json:"cartons"`
	FullCarton int      `json:"full_cartons"`
	Today      int      `json:"today"`
	Items      []wsJSON `json:"items"`
}

type wsJSON struct {
	WS    string `json:"ws"`
	Color string `json:"color"`
	Style string `json:"style"`
}

// ProgressPOs: GET /api/leader/progress/pos -> progress PO yang punya output rfts sejak tanggal awal saldo.
func (h *Handler) ProgressPOs(c *gin.Context) {
	rows, err := h.repo.ProgressPOs(c.Request.Context())
	if err != nil {
		log.Printf("leader progress pos: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil progress PO"})
		return
	}
	out := make([]progressPoJSON, len(rows))
	for i, x := range rows {
		out[i] = toProgressJSON(x)
	}
	c.JSON(http.StatusOK, gin.H{"rows": out})
}

func toProgressJSON(x PoProgress) progressPoJSON {
	items := make([]wsJSON, len(x.Items))
	for j, w := range x.Items {
		items[j] = wsJSON{WS: w.WS, Color: w.Color, Style: w.Style}
	}
	return progressPoJSON{PO: x.PO, Dest: x.Dest, Ship: shipDate(x.Ship), WS: x.WS, Order: x.Order, Packed: x.Packed,
		Cartons: x.Cartons, FullCarton: x.FullCarton, Today: x.Today, Items: items}
}

type plJSON struct {
	ID       int64 `json:"packing_list_id"`
	NoCarton int   `json:"no_carton"`
	itemJSON
	TipePack string         `json:"tipe_pack"`
	Qty      int            `json:"qty"`
	Filled   int            `json:"filled"`
	FilledBy map[string]int `json:"filled_by,omitempty"`
}

type sumJSON struct {
	progressPoJSON
	Last3 int            `json:"last3"`
	Lines []string       `json:"lines"`
	Wip   map[string]int `json:"wip"`
}

// Summary: GET /api/report/summary -> ringkasan semua PO aktif (progress, input hari ini, laju 3 hari, WIP per line).
func (h *Handler) Summary(c *gin.Context) {
	rows, total, err := h.repo.Summary(c.Request.Context())
	if err != nil {
		log.Printf("report summary: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil ringkasan"})
		return
	}
	out := make([]sumJSON, len(rows))
	for i, x := range rows {
		out[i] = sumJSON{progressPoJSON: toProgressJSON(x.PoProgress), Last3: x.Last3, Lines: x.Lines, Wip: x.Wip}
	}
	c.JSON(http.StatusOK, gin.H{"rows": out, "wip_total": total})
}

// ProgressCartons: GET /api/leader/progress/cartons?po=&dest= -> isi semua karton 1 PO.
func (h *Handler) ProgressCartons(c *gin.Context) {
	po := c.Query("po")
	if po == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "PO wajib diisi"})
		return
	}
	rows, by, err := h.repo.ProgressCartons(c.Request.Context(), PoKey{po, c.Query("dest")})
	if err != nil {
		log.Printf("leader progress cartons: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil data karton"})
		return
	}
	out := make([]plJSON, len(rows))
	for i, x := range rows {
		out[i] = plJSON{ID: x.ID, NoCarton: x.NoCarton, itemJSON: toItem(x.Item), TipePack: x.TipePack, Qty: x.Qty, Filled: x.Filled, FilledBy: by[x.ID]}
	}
	c.JSON(http.StatusOK, gin.H{"rows": out})
}

type dayInputJSON struct {
	Line     string `json:"line"`
	ID       int64  `json:"packing_list_id"`
	NoCarton int    `json:"no_carton"`
	itemJSON
	Qty          int `json:"qty"`
	CartonFilled int `json:"carton_filled"`
	CartonTarget int `json:"carton_target"`
}

// ProgressDay: GET /api/leader/progress/day?date=YYYY-MM-DD -> input aktif semua line di tanggal itu.
func (h *Handler) ProgressDay(c *gin.Context) {
	day := c.Query("date")
	if _, err := time.Parse("2006-01-02", day); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Tanggal tidak valid"})
		return
	}
	rows, err := h.repo.ProgressDay(c.Request.Context(), day)
	if err != nil {
		log.Printf("leader progress day: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil input per line"})
		return
	}
	out := make([]dayInputJSON, len(rows))
	for i, x := range rows {
		out[i] = dayInputJSON{Line: x.Line, ID: x.ID, NoCarton: x.NoCarton, itemJSON: toItem(x.Item), Qty: x.Qty, CartonFilled: x.CartonFilled, CartonTarget: x.CartonTarget}
	}
	c.JSON(http.StatusOK, gin.H{"rows": out})
}

type txJSON struct {
	Type     string `json:"type"`
	At       int64  `json:"at"`
	Line     string `json:"line"`
	ToLine   string `json:"to_line,omitempty"`
	NoCarton *int64 `json:"no_carton"`
	itemJSON
	To       *itemJSON `json:"to,omitempty"`
	Qty      int       `json:"qty"`
	UndoneAt *int64    `json:"undone_at"`
}

// TxHistory: GET /api/report/history?from=&to=&line=&po=&type= -> transaksi (WIP masuk, input, undo, transfer, switch PO).
func (h *Handler) TxHistory(c *gin.Context) {
	from, to, ok := validDates(c)
	if !ok {
		return
	}
	f := TxFilter{Line: c.Query("line"), PO: c.Query("po"), Type: c.Query("type")}
	rows, err := h.repo.TxHistory(c.Request.Context(), from, to, f)
	if err != nil {
		log.Printf("report history: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil riwayat"})
		return
	}
	out := make([]txJSON, len(rows))
	for i, x := range rows {
		j := txJSON{Type: x.Type, At: x.At, Line: x.Line, ToLine: x.ToLine, itemJSON: toItem(x.Item), Qty: x.Qty}
		if x.NoCarton.Valid {
			j.NoCarton = &x.NoCarton.Int64
		}
		if x.UndoneAt.Valid {
			j.UndoneAt = &x.UndoneAt.Int64
		}
		if x.Type == "swpo" {
			t := toItem(x.To)
			j.To = &t
		}
		out[i] = j
	}
	c.JSON(http.StatusOK, gin.H{"rows": out})
}

// SwitchTargets: GET /api/leader/switch/targets?ppic_master_so_id= -> kandidat PO tujuan (style sama).
func (h *Handler) SwitchTargets(c *gin.Context) {
	id, err := strconv.ParseInt(c.Query("ppic_master_so_id"), 10, 64)
	if err != nil || id <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "PO asal tidak valid"})
		return
	}
	rows, err := h.repo.SwitchTargets(c.Request.Context(), id)
	if err != nil {
		log.Printf("leader switch targets: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil PO tujuan"})
		return
	}
	out := make([]saldoJSON, len(rows))
	for i, x := range rows {
		out[i] = saldoJSON{PoID: x.PoID, SoDetID: x.SoDetID, itemJSON: toItem(x.Item)}
	}
	c.JSON(http.StatusOK, gin.H{"rows": out})
}

type switchJSON struct {
	At   int64    `json:"at"`
	Line string   `json:"line"`
	From itemJSON `json:"from"`
	To   itemJSON `json:"to"`
	Qty  int      `json:"qty"`
	By   string   `json:"by"`
}

// SwitchHistory: GET /api/leader/switch/history?from=&to=
func (h *Handler) SwitchHistory(c *gin.Context) {
	from, to, ok := validDates(c)
	if !ok {
		return
	}
	rows, err := h.repo.SwitchHistory(c.Request.Context(), from, to)
	if err != nil {
		log.Printf("leader switch history: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil riwayat switch PO"})
		return
	}
	out := make([]switchJSON, len(rows))
	for i, x := range rows {
		out[i] = switchJSON{At: x.At, Line: x.Line, From: toItem(x.From), To: toItem(x.To), Qty: x.Qty, By: x.By}
	}
	c.JSON(http.StatusOK, gin.H{"rows": out})
}

// Switch: POST /api/leader/switch {line, items:[{from_ppic_master_so_id, from_so_det_id, to_ppic_master_so_id, to_so_det_id, qty}]}
func (h *Handler) Switch(c *gin.Context) {
	var req struct {
		Line  string       `json:"line"`
		Items []SwitchItem `json:"items"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.Line == "" || len(req.Items) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Data switch PO tidak lengkap"})
		return
	}
	claims := auth.ClaimsFrom(c)
	userID, _ := strconv.ParseInt(claims.Subject, 10, 64)

	n, err := h.repo.Switch(c.Request.Context(), req.Line, req.Items, claims.Username, userID)
	switch {
	case errors.Is(err, ErrSwitchEmpty), errors.Is(err, ErrSwitchSamePO), errors.Is(err, ErrSwitchTarget),
		errors.Is(err, ErrSaldoKurang), errors.Is(err, ErrBusy):
		c.JSON(http.StatusConflict, gin.H{"message": err.Error()})
	case err != nil:
		log.Printf("leader switch: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyimpan switch PO"})
	default:
		c.JSON(http.StatusOK, gin.H{"switched": n})
	}
}
