package auth

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

const ctxClaimsKey = "auth_claims"

// RequireAuth menolak request tanpa header "Authorization: Bearer <token>" yang valid.
func RequireAuth(tokens *TokenManager) gin.HandlerFunc {
	return func(c *gin.Context) {
		h := c.GetHeader("Authorization")
		token, ok := strings.CutPrefix(h, "Bearer ")
		if !ok || token == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"message": "Silakan login terlebih dahulu"})
			return
		}
		claims, err := tokens.Parse(token)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"message": "Sesi berakhir, silakan login ulang"})
			return
		}
		c.Set(ctxClaimsKey, claims)
		c.Next()
	}
}

// ClaimsFrom mengambil data user login dari request (setelah RequireAuth).
func ClaimsFrom(c *gin.Context) *Claims {
	return c.MustGet(ctxClaimsKey).(*Claims)
}

// RequireRole membatasi endpoint untuk role tertentu. Pasang setelah RequireAuth.
func RequireRole(roles ...string) gin.HandlerFunc {
	allowed := map[string]bool{}
	for _, r := range roles {
		allowed[r] = true
	}
	return func(c *gin.Context) {
		claims := c.MustGet(ctxClaimsKey).(*Claims)
		if !allowed[claims.Role] {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"message": "Tidak punya akses"})
			return
		}
		c.Next()
	}
}
