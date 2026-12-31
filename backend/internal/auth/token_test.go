package auth

import (
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	loginSecret = "rahasia-login-rahasia-login-rahasia"
	embedSecret = "rahasia-embed-rahasia-embed-rahasia"
)

func sign(t *testing.T, secret, issuer, role string, exp time.Time) string {
	t.Helper()
	claims := Claims{Role: role, RegisteredClaims: jwt.RegisteredClaims{Subject: "7", Issuer: issuer}}
	if !exp.IsZero() {
		claims.ExpiresAt = jwt.NewNumericDate(exp)
	}
	s, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(secret))
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func TestParse(t *testing.T) {
	later, past := time.Now().Add(time.Hour), time.Now().Add(-time.Hour)
	m := NewTokenManager(loginSecret, time.Hour, embedSecret)
	off := NewTokenManager(loginSecret, time.Hour, "")

	cases := []struct {
		name  string
		m     *TokenManager
		token string
		role  string // kosong = harus ditolak
	}{
		{"login leader", m, sign(t, loginSecret, "packing-line", "leader", later), "leader"},
		{"embed selalu manager", m, sign(t, embedSecret, "nds_wip", "leader", later), "manager"},
		{"embed kedaluwarsa", m, sign(t, embedSecret, "nds_wip", "manager", past), ""},
		{"embed tanpa masa berlaku", m, sign(t, embedSecret, "nds_wip", "manager", time.Time{}), ""},
		{"rahasia embed tidak bisa jadi token login", m, sign(t, embedSecret, "packing-line", "leader", later), ""},
		{"embed dimatikan", off, sign(t, embedSecret, "nds_wip", "manager", later), ""},
		{"embed dimatikan, rahasia kosong", off, sign(t, "", "nds_wip", "manager", later), ""},
	}
	for _, c := range cases {
		claims, err := c.m.Parse(c.token)
		if c.role == "" {
			if err == nil {
				t.Errorf("%s: seharusnya ditolak", c.name)
			}
			continue
		}
		if err != nil || claims.Role != c.role {
			t.Errorf("%s: claims=%+v err=%v", c.name, claims, err)
		}
	}
}
