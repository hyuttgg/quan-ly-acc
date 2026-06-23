package middleware

import (
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// clientInfo tracks request timestamps for a single IP.
type clientInfo struct {
	timestamps []time.Time
}

// RateLimiter implements an in-memory sliding window rate limiter per IP.
type RateLimiter struct {
	mu       sync.Mutex
	clients  map[string]*clientInfo
	maxReqs  int
	window   time.Duration
}

// NewRateLimiter creates a rate limiter with the given max requests per time window.
func NewRateLimiter(maxReqs int, window time.Duration) *RateLimiter {
	rl := &RateLimiter{
		clients: make(map[string]*clientInfo),
		maxReqs: maxReqs,
		window:  window,
	}

	// Background goroutine to clean up stale entries every minute
	go func() {
		ticker := time.NewTicker(1 * time.Minute)
		defer ticker.Stop()
		for range ticker.C {
			rl.cleanup()
		}
	}()

	return rl
}

// cleanup removes expired timestamp entries to prevent memory leaks.
func (rl *RateLimiter) cleanup() {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	cutoff := time.Now().Add(-rl.window)
	for ip, info := range rl.clients {
		var valid []time.Time
		for _, t := range info.timestamps {
			if t.After(cutoff) {
				valid = append(valid, t)
			}
		}
		if len(valid) == 0 {
			delete(rl.clients, ip)
		} else {
			info.timestamps = valid
		}
	}
}

// RateLimit returns a Gin middleware that limits requests per IP.
func RateLimit(maxReqs int, window time.Duration) gin.HandlerFunc {
	limiter := NewRateLimiter(maxReqs, window)

	return func(c *gin.Context) {
		ip := c.ClientIP()

		limiter.mu.Lock()

		info, exists := limiter.clients[ip]
		if !exists {
			info = &clientInfo{}
			limiter.clients[ip] = info
		}

		// Remove timestamps outside the current window
		now := time.Now()
		cutoff := now.Add(-limiter.window)
		var valid []time.Time
		for _, t := range info.timestamps {
			if t.After(cutoff) {
				valid = append(valid, t)
			}
		}
		info.timestamps = valid

		if len(info.timestamps) >= limiter.maxReqs {
			limiter.mu.Unlock()
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"status":  "error",
				"message": "Rate limit exceeded. Try again later.",
			})
			return
		}

		info.timestamps = append(info.timestamps, now)
		limiter.mu.Unlock()

		c.Next()
	}
}
