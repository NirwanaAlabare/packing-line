package auth

import (
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

var validRoles = map[string]bool{"operator": true, "leader": true, "manager": true}

type Handler struct {
	repo   *Repository
	tokens *TokenManager
}

func NewHandler(repo *Repository, tokens *TokenManager) *Handler {
	return &Handler{repo: repo, tokens: tokens}
}

type loginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// UserResponse = data user yang dikirim ke frontend (tanpa password).
type UserResponse struct {
	ID       int64  `json:"id"`
	Name     string `json:"name"`
	Username string `json:"username"`
	Role     string `json:"role"`
}

func toResponse(u *User) UserResponse {
	return UserResponse{ID: u.ID, Name: u.Name, Username: u.Username, Role: u.Role}
}

// Login: POST /api/auth/login  {username, password}
func (h *Handler) Login(c *gin.Context) {
	var req loginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Format data tidak valid"})
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	if req.Username == "" || req.Password == "" {
		c.JSON(http.StatusBadRequest, gin.H{"message": "Username dan password wajib diisi"})
		return
	}

	u, err := h.repo.FindPackingLineUser(c.Request.Context(), req.Username)
	if err != nil {
		log.Printf("login: gagal baca user: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Server sedang bermasalah, coba lagi"})
		return
	}
	// Pesan sama untuk "user tidak ada" & "password salah" supaya username tidak bisa ditebak
	if u == nil || bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(req.Password)) != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Username atau password salah"})
		return
	}
	if !validRoles[u.Role] {
		c.JSON(http.StatusForbidden, gin.H{"message": "Akun belum punya role packing line. Hubungi admin."})
		return
	}

	token, exp, err := h.tokens.Issue(u)
	if err != nil {
		log.Printf("login: gagal buat token: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Server sedang bermasalah, coba lagi"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"token":      token,
		"expires_at": exp.Format(time.RFC3339),
		"user":       toResponse(u),
	})
}

// Me: GET /api/auth/me — cek token masih berlaku & user masih aktif.
func (h *Handler) Me(c *gin.Context) {
	claims := c.MustGet(ctxClaimsKey).(*Claims)
	id, err := strconv.ParseInt(claims.Subject, 10, 64)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Token tidak valid"})
		return
	}

	u, err := h.repo.FindPackingLineUserByID(c.Request.Context(), id)
	if err != nil {
		log.Printf("me: gagal baca user: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"message": "Server sedang bermasalah, coba lagi"})
		return
	}
	if u == nil || !validRoles[u.Role] {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Akun sudah tidak aktif"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"user": toResponse(u)})
}
