package handlers

import (
	"net/http"
	"runtime"
	"time"

	"go-gateway/config"

	"github.com/gin-gonic/gin"
)

// startTime records when the gateway was started for uptime reporting.
var startTime = time.Now()

// HealthCheck returns the gateway's health status.
func HealthCheck(c *gin.Context) {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)

	uptime := time.Since(startTime)

	c.JSON(http.StatusOK, gin.H{
		"status":      "healthy",
		"gateway":     "online",
		"version":     "3.0.0-go-gin",
		"language":    "Go",
		"uptime":      uptime.String(),
		"backend_url": config.Cfg.BackendURL,
		"memory": gin.H{
			"alloc_mb":       float64(m.Alloc) / 1024 / 1024,
			"total_alloc_mb": float64(m.TotalAlloc) / 1024 / 1024,
			"sys_mb":         float64(m.Sys) / 1024 / 1024,
			"goroutines":     runtime.NumGoroutine(),
		},
	})
}
