package operator

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"packing-line/backend/internal/auth"
)

type Handler struct {
	repo *Repository
}

func NewHandler(repo *Repository) *Handler {
	return &Handler{repo: repo}
}

type wipItem struct {
	SoDetID int64  `json:"so_det_id"`
	WS      string `json:"ws"`
	Style   string `json:"style"`
	Color   string `json:"color"`
	Size    string `json:"size"`
	Qty     int    `json:"qty"`
	// rincian saldo
	Rcv  int `json:"rcv"`
	Tin  int `json:"tin"`
	Tout int `json:"tout"`
	Sin  int `json:"sin"`
	Sout int `json:"sout"`
	Undo int `json:"undo"`
}

type cartonItem struct {
	ID       int64          `json:"packing_list_id"`
	FilledBy map[string]int `json:"filled_by"`
	NoCarton int            `json:"no_carton"`
	SoDetID  int64          `json:"so_det_id"`
	WS       string         `json:"ws"`
	Style    string         `json:"style"`
	Color    string         `json:"color"`
	Size     string         `json:"size"`
	Qty      int            `json:"qty"`
	Barcode  string         `json:"barcode"`
	TipePack string         `json:"tipe_pack"`
	// Deleted: baris packing list sudah dihapus; isi tetap ditampilkan (Qty = jumlah terisi)
	Deleted bool `json:"deleted,omitempty"`
}

type poItem struct {
	PO          string       `json:"po"`
	Dest        string       `json:"dest"`
	Buyer       string       `json:"buyer"`
	TglShipment *string      `json:"tgl_shipment"`
	Wip         []wipItem    `json:"wip"`
	Cartons     []cartonItem `json:"cartons"`
}

// Board: GET /api/operator/board
// PO + saldo WIP milik user login (sejak tanggal awal saldo), beserta isi packing list (karton) tiap PO.
// PO yang saldonya sudah habis disembunyikan, kecuali hari ini ada output rfts masuk atau input di PO itu.
func (h *Handler) Board(c *gin.Context) {
	ctx := c.Request.Context()
	username := auth.ClaimsFrom(c).Username

	wip, err := h.repo.WipSince(ctx, username)
	if err != nil {
		log.Printf("board: gagal baca WIP: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil data PO"})
		return
	}
	inputs, err := h.repo.InputsSince(ctx, username)
	if err != nil {
		log.Printf("board: gagal baca input: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil data input"})
		return
	}
	// pcs yang sudah diinput per so_det, dan so_det yang diinput hari ini
	used := map[int64]int{}
	today := map[int64]bool{}
	for _, x := range inputs {
		used[x.SoDetID]++
		if x.Today {
			today[x.SoDetID] = true
		}
	}

	// kelompokkan per PO + dest, urutan dipertahankan
	pos := []*poItem{}
	byKey := map[PoKey]*poItem{}
	for _, w := range wip {
		k := PoKey{w.PO, w.Dest}
		p := byKey[k]
		if p == nil {
			p = &poItem{PO: w.PO, Dest: w.Dest, Buyer: w.Buyer, Wip: []wipItem{}, Cartons: []cartonItem{}}
			if w.TglShipment.Valid {
				s := w.TglShipment.String
				p.TglShipment = &s
			}
			byKey[k] = p
			pos = append(pos, p)
		}
		p.Wip = append(p.Wip, wipItem{SoDetID: w.SoDetID, WS: w.WS, Style: w.Style, Color: w.Color, Size: w.Size, Qty: w.Qty,
			Rcv: w.Rcv, Tin: w.Tin, Tout: w.Tout, Sin: w.Sin, Sout: w.Sout, Undo: w.Undo})
	}

	// output rfts yang masuk hari ini juga membuat PO tetap tampil (walau saldo sudah 0)
	for _, w := range wip {
		if w.RcvToday > 0 {
			today[w.SoDetID] = true
		}
	}

	// sembunyikan PO yang saldonya habis & tidak ada output / input hari ini
	kept := pos[:0]
	for _, p := range pos {
		saldo, active := 0, false
		for _, w := range p.Wip {
			saldo += w.Qty - used[w.SoDetID]
			active = active || today[w.SoDetID]
		}
		if saldo > 0 || active {
			kept = append(kept, p)
		} else {
			delete(byKey, PoKey{p.PO, p.Dest})
		}
	}
	pos = kept

	keys := make([]PoKey, 0, len(pos))
	for _, p := range pos {
		keys = append(keys, PoKey{p.PO, p.Dest})
	}
	cartons, err := h.repo.Cartons(ctx, keys)
	if err != nil {
		log.Printf("board: gagal baca packing list: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil data karton"})
		return
	}
	ids := make([]int64, len(cartons))
	for i, r := range cartons {
		ids[i] = r.ID
	}
	filled, err := h.repo.FilledBy(ctx, ids)
	if err != nil {
		log.Printf("board: gagal baca isi karton: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil isi karton"})
		return
	}

	for _, r := range cartons {
		if p := byKey[PoKey{r.PO, r.Dest}]; p != nil {
			p.Cartons = append(p.Cartons, cartonItem{
				ID: r.ID, FilledBy: filled[r.ID],
				NoCarton: r.NoCarton, SoDetID: r.SoDetID, WS: r.WS, Style: r.Style, Color: r.Color,
				Size: r.Size, Qty: r.Qty, Barcode: r.Barcode, TipePack: r.TipePack,
			})
		}
	}

	// karton yang sudah dihapus dari packing list tapi sudah ada isinya
	deleted, err := h.repo.DeletedCartons(ctx, keys)
	if err != nil {
		log.Printf("board: gagal baca karton terhapus: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal mengambil data karton"})
		return
	}
	type delKey struct {
		k  PoKey
		id int64
	}
	delAt := map[delKey]int{} // posisi di p.Cartons
	for _, d := range deleted {
		p := byKey[PoKey{d.PO, d.Dest}]
		if p == nil {
			continue
		}
		dk := delKey{PoKey{d.PO, d.Dest}, d.PackingListID}
		i, ok := delAt[dk]
		if !ok {
			i = len(p.Cartons)
			delAt[dk] = i
			p.Cartons = append(p.Cartons, cartonItem{
				ID: d.PackingListID, FilledBy: map[string]int{}, Deleted: true,
				NoCarton: d.NoCarton, SoDetID: d.SoDetID, WS: d.WS, Style: d.Style, Color: d.Color, Size: d.Size,
			})
		}
		p.Cartons[i].FilledBy[d.User] += d.Qty
		p.Cartons[i].Qty += d.Qty
	}

	c.JSON(http.StatusOK, gin.H{"pos": pos, "inputs": toInputItems(inputs)})
}

type inputItem struct {
	ID            int64 `json:"id"`
	PackingListID int64 `json:"packing_list_id"`
	SoDetID       int64 `json:"so_det_id"`
	At            int64 `json:"at"` // unix milidetik
}

func toInputItems(rows []InputRow) []inputItem {
	out := make([]inputItem, len(rows))
	for i, x := range rows {
		out[i] = inputItem{ID: x.ID, PackingListID: x.PackingListID, SoDetID: x.SoDetID, At: x.At}
	}
	return out
}

type addInputReq struct {
	PackingListID int64  `json:"packing_list_id" binding:"required"`
	Barcode       string `json:"barcode"`
}

// AddInput: POST /api/operator/input
// Simpan 1 pcs ke baris packing list (karton + item) ke tabel packingline_input.
func (h *Handler) AddInput(c *gin.Context) {
	var req addInputReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Data input tidak lengkap"})
		return
	}
	claims := auth.ClaimsFrom(c)
	userID, _ := strconv.ParseInt(claims.Subject, 10, 64)

	res, err := h.repo.AddInput(c.Request.Context(), claims.Username, userID, req.PackingListID, strings.TrimSpace(req.Barcode))
	switch {
	case errors.Is(err, ErrNotFound):
		c.JSON(http.StatusNotFound, gin.H{"message": err.Error()})
		return
	case errors.Is(err, ErrBarcode), errors.Is(err, ErrCartonFull), errors.Is(err, ErrSaldoHabis), errors.Is(err, ErrLockTimeout):
		c.JSON(http.StatusConflict, gin.H{"message": err.Error()})
		return
	case err != nil:
		log.Printf("input: gagal simpan: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyimpan input"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"id": res.ID, "at": res.At, "filled": res.Filled, "saldo": res.Saldo})
}

type addSetReq struct {
	PackingListIDs []int64 `json:"packing_list_ids" binding:"required,min=1,max=10"`
	Barcode        string  `json:"barcode"`
}

// AddInputSet: POST /api/operator/input-set
// Mode "1 set": 1 scan = +1 pcs ke setiap baris packing list (mis. TOP & BOTTOM) sekaligus.
// Kalau salah satu baris gagal (full / saldo habis), tidak ada yang tersimpan; `index` = baris yang gagal.
func (h *Handler) AddInputSet(c *gin.Context) {
	var req addSetReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Data input tidak lengkap"})
		return
	}
	claims := auth.ClaimsFrom(c)
	userID, _ := strconv.ParseInt(claims.Subject, 10, 64)

	res, err := h.repo.AddInputSet(c.Request.Context(), claims.Username, userID, req.PackingListIDs, strings.TrimSpace(req.Barcode))
	if err != nil {
		idx := -1
		var se *SetError
		if errors.As(err, &se) {
			idx = se.Index
		}
		switch {
		case errors.Is(err, ErrNotFound):
			c.JSON(http.StatusNotFound, gin.H{"message": err.Error(), "index": idx})
		case errors.Is(err, ErrBarcode), errors.Is(err, ErrCartonFull), errors.Is(err, ErrSaldoHabis), errors.Is(err, ErrLockTimeout):
			c.JSON(http.StatusConflict, gin.H{"message": err.Error(), "index": idx})
		default:
			log.Printf("input set: gagal simpan: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"message": "Gagal menyimpan input"})
		}
		return
	}
	items := make([]gin.H, len(res))
	for i, x := range res {
		items[i] = gin.H{"id": x.ID, "at": x.At, "filled": x.Filled, "saldo": x.Saldo}
	}
	c.JSON(http.StatusOK, gin.H{"items": items})
}
