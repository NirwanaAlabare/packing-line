package auth

import (
	"errors"
	"strconv"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// Claims = isi token login.
type Claims struct {
	Name     string `json:"name"`
	Username string `json:"username"`
	Role     string `json:"role"`
	jwt.RegisteredClaims
}

type TokenManager struct {
	secret      []byte
	ttl         time.Duration
	embedSecret []byte // tanda tangan token dari nds_wip, kosong = tidak dipakai
}

func NewTokenManager(secret string, ttl time.Duration, embedSecret string) *TokenManager {
	return &TokenManager{secret: []byte(secret), ttl: ttl, embedSecret: []byte(embedSecret)}
}

// Issue membuat token untuk user, berlaku selama ttl.
func (m *TokenManager) Issue(u *User) (string, time.Time, error) {
	exp := time.Now().Add(m.ttl)
	claims := Claims{
		Name:     u.Name,
		Username: u.Username,
		Role:     u.Role,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   strconv.FormatInt(u.ID, 10),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
			ExpiresAt: jwt.NewNumericDate(exp),
			Issuer:    "packing-line",
		},
	}
	tok, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(m.secret)
	return tok, exp, err
}

// Parse memeriksa tanda tangan & masa berlaku token.
func (m *TokenManager) Parse(token string) (*Claims, error) {
	claims := &Claims{}
	_, err := jwt.ParseWithClaims(token, claims, func(t *jwt.Token) (any, error) {
		return m.secret, nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithIssuer("packing-line"))
	if err != nil {
		if claims, ok := m.parseEmbed(token); ok {
			return claims, nil
		}
		return nil, errors.New("token tidak valid atau sudah kedaluwarsa")
	}
	return claims, nil
}

// parseEmbed memeriksa token yang dibuat nds_wip untuk halaman Manager yang ditanam di sana.
// Apa pun isi tokennya, aksesnya selalu manager (hanya baca laporan).
func (m *TokenManager) parseEmbed(token string) (*Claims, bool) {
	if len(m.embedSecret) == 0 {
		return nil, false
	}
	claims := &Claims{}
	_, err := jwt.ParseWithClaims(token, claims, func(t *jwt.Token) (any, error) {
		return m.embedSecret, nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithIssuer("nds_wip"), jwt.WithExpirationRequired())
	if err != nil {
		return nil, false
	}
	claims.Role = "manager"
	return claims, true
}
