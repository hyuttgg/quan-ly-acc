package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"go-gateway/config"
	"go-gateway/handlers"
	"go-gateway/middleware"
	"go-gateway/models"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
)

// WebSocket upgrader configuration
var wsUpgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true // Allow all origins for Lua client compatibility
	},
}

func main() {
	// Load configuration
	config.Load()

	// Start API Key background cleanup worker
	handlers.StartCleanupWorker()

	// Set Gin to release mode for production performance
	gin.SetMode(gin.ReleaseMode)

	r := gin.New()

	// Custom logging middleware
	r.Use(gin.LoggerWithFormatter(func(param gin.LogFormatterParams) string {
		return fmt.Sprintf("[Go Gateway] %s | %3d | %13v | %15s | %-7s %s\n",
			param.TimeStamp.Format("2006/01/02 - 15:04:05"),
			param.StatusCode,
			param.Latency,
			param.ClientIP,
			param.Method,
			param.Path,
		)
	}))
	r.Use(gin.Recovery())

	// Global middleware
	r.Use(middleware.CORSMiddleware())

	// Rate limiting: 120 requests per minute per IP (generous for Lua clients sending every 10-30s)
	r.Use(middleware.RateLimit(120, 1*time.Minute))

	// Health check (no auth required)
	r.GET("/health", handlers.HealthCheck)

	// Auth Server API endpoints (no header secret check, verified at handler level using api_key)
	r.GET("/api/key", handlers.GetAPIKey)
	r.POST("/push", handlers.ReceiveDataWithKey)

	// Data ingestion endpoints (from Lua client)
	// Auth middleware checks X-Gateway-Secret header
	dataRoutes := r.Group("/")
	dataRoutes.Use(middleware.AuthGatewayKey())
	{
		dataRoutes.POST("/data", handlers.ReceiveData)
		dataRoutes.POST("/upload", handlers.UploadData)
		dataRoutes.POST("/forward", handlers.ReceiveData)
	}

	// WebSocket endpoint for Lua clients that cannot use HTTP POST
	r.GET("/ws", handleWebSocket)

	// Print startup banner
	printBanner()

	// Start server
	addr := fmt.Sprintf(":%s", config.Cfg.Port)
	log.Printf("[Go Gateway] Listening on http://127.0.0.1%s", addr)
	log.Printf("[Go Gateway] WebSocket on ws://127.0.0.1%s/ws", addr)
	log.Printf("[Go Gateway] Backend target: %s", config.Cfg.BackendURL)

	if err := r.Run(addr); err != nil {
		log.Fatalf("[Go Gateway] Failed to start server: %v", err)
	}
}

// handleWebSocket manages WebSocket connections from Lua clients.
// Acts as a persistent channel alternative to HTTP POST for environments
// where repeated HTTP connections are unreliable.
func handleWebSocket(c *gin.Context) {
	conn, err := wsUpgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		log.Printf("[WebSocket] Upgrade failed: %v", err)
		return
	}
	defer conn.Close()

	clientIP := c.ClientIP()
	log.Printf("[WebSocket] Client connected: %s", clientIP)

	for {
		_, message, err := conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseNormalClosure) {
				log.Printf("[WebSocket] Unexpected close from %s: %v", clientIP, err)
			} else {
				log.Printf("[WebSocket] Client disconnected: %s", clientIP)
			}
			break
		}

		// Parse the JSON payload from the Lua client
		var payload models.AccountPayload
		if err := json.Unmarshal(message, &payload); err != nil {
			log.Printf("[WebSocket] Invalid JSON from %s: %v", clientIP, err)
			sendWSResponse(conn, "error", "Invalid JSON")
			continue
		}

		username := payload.GetUsername()
		if username == "" {
			sendWSResponse(conn, "error", "username is required")
			continue
		}

		// 1. Verify API Key
		if !handlers.VerifyAPIKey(payload.APIKey, clientIP) {
			log.Printf("[WebSocket] Unauthorized data push from %s for @%s: invalid or expired api_key", clientIP, username)
			sendWSResponse(conn, "error", "Unauthorized. Invalid or expired api_key")
			continue
		}

		log.Printf("[WebSocket] Received data for: @%s from %s", username, clientIP)

		// 2. Check duplicate
		hashInput := fmt.Sprintf("%s:%d:%d:%d:%s:%d:%s:%s",
			username,
			payload.Level,
			payload.Beli,
			payload.Fragments,
			payload.Fruit,
			payload.Sea,
			strings.Join(payload.Swords, ","),
			strings.Join(payload.FightingStyles, ","),
		)

		if handlers.CheckDuplicate(username, hashInput) {
			log.Printf("[WebSocket] Duplicate payload detected for @%s. Skipping forwarding.", username)
			sendWSResponse(conn, "success", "Data duplicate (skipped)")
			continue
		}

		// Forward to Node.js backend using the same function as HTTP handler
		_, fwdErr := handlers.ForwardToBackendPublic(&payload)
		if fwdErr != nil {
			log.Printf("[WebSocket] Forward failed for @%s: %v", username, fwdErr)
			sendWSResponse(conn, "error", fmt.Sprintf("Backend error: %v", fwdErr))
			continue
		}

		// Update caches on successful forward
		handlers.UpdatePayloadCache(username, hashInput)
		handlers.SetLastProcessedTime(username)

		sendWSResponse(conn, "success", "Data forwarded")
	}
}

// sendWSResponse sends a JSON response message over the WebSocket connection.
func sendWSResponse(conn *websocket.Conn, status, message string) {
	resp := map[string]string{
		"status":  status,
		"message": message,
	}
	data, _ := json.Marshal(resp)
	conn.WriteMessage(websocket.TextMessage, data)
}

// printBanner displays the startup banner with ASCII art.
func printBanner() {
	banner := `
╔══════════════════════════════════════════════════════╗
║        🚀 BLOX FRUITS GO GATEWAY v3.0.0             ║
║                                                      ║
║  High-performance gateway for account management     ║
║  Powered by Go + Gin                                 ║
║                                                      ║
║  Endpoints:                                          ║
║    POST /data     ← Lua HTTP data ingestion          ║
║    POST /upload   ← Alternative data endpoint        ║
║    GET  /ws       ← WebSocket fallback               ║
║    GET  /health   ← Health check                     ║
╚══════════════════════════════════════════════════════╝
`
	fmt.Println(banner)
}
