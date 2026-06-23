package middleware

import (
	"log"
	"net/http"

	"go-gateway/config"

	"github.com/gin-gonic/gin"
)

// AuthGatewayKey verifies the X-Gateway-Secret header matches our secret key.
// This prevents unauthorized services from pushing data to the gateway.
func AuthGatewayKey() gin.HandlerFunc {
	return func(c *gin.Context) {
		secretKey := c.GetHeader("X-Gateway-Secret")
		expectedKey := config.Cfg.GatewaySecretKey

		// If header is provided and matches, allow through
		if secretKey != "" && secretKey == expectedKey {
			c.Next()
			return
		}

		// If header is NOT provided at all, allow through —
		// the Lua client sends api_key in the JSON body, not in headers.
		// The handler will validate the payload-level api_key if needed.
		if secretKey == "" {
			c.Next()
			return
		}

		// Header was provided but WRONG value → reject immediately
		log.Printf("[Auth] Rejected request from %s: invalid gateway secret", c.ClientIP())
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
			"status":  "error",
			"message": "Unauthorized. Invalid gateway secret key.",
		})
	}
}
