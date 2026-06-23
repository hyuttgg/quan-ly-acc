package handlers

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"mime/multipart"
	"net/http"
	"strings"
	"time"

	"go-gateway/config"
	"go-gateway/models"

	"github.com/gin-gonic/gin"
)

// httpClient is a reusable HTTP client with sensible timeouts for forwarding to Node.js backend.
var httpClient = &http.Client{
	Timeout: 15 * time.Second,
}

// ReceiveData handles POST /data — the main endpoint for Lua client data ingestion.
func ReceiveData(c *gin.Context) {
	var payload models.AccountPayload

	if err := c.ShouldBindJSON(&payload); err != nil {
		log.Printf("[Handler] Invalid JSON from %s: %v", c.ClientIP(), err)
		c.JSON(http.StatusBadRequest, gin.H{
			"status":  "error",
			"message": "Invalid JSON payload",
		})
		return
	}

	username := payload.GetUsername()
	if username == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"status":  "error",
			"message": "username is required",
		})
		return
	}

	log.Printf("[HTTP POST /data] Received data for: @%s (Level: %d, Fruit: %s)", username, payload.Level, payload.Fruit)

	// Forward to Node.js backend
	response, err := forwardToBackend(&payload)
	if err != nil {
		log.Printf("[Handler] Backend forward failed for @%s: %v", username, err)
		c.JSON(http.StatusBadGateway, gin.H{
			"status":  "error",
			"message": "Backend forward failed",
			"details": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, response)
}

// UploadData handles POST /upload — alternative endpoint for Lua clients.
func UploadData(c *gin.Context) {
	ReceiveData(c)
}

// forwardToBackend sends the validated account data to the Node.js Express backend.
// Uses Go's mime/multipart writer for correct multipart encoding.
func forwardToBackend(payload *models.AccountPayload) (gin.H, error) {
	uploadURL := fmt.Sprintf("%s/api/accounts/update", config.Cfg.BackendURL)

	// Serialize the full payload as JSON string in the "data" field
	// This matches how Python gateway sends: data={"username":..., "level":...}
	payloadJSON, err := json.Marshal(payload)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal payload: %w", err)
	}

	// Build proper multipart form using Go's standard library.
	// Previously we hand-crafted the boundary which caused parsing issues
	// in the Node.js multer middleware due to incorrect CRLF sequences.
	body := &bytes.Buffer{}
	writer := multipart.NewWriter(body)

	// Write "username" field
	if err := writer.WriteField("username", payload.GetUsername()); err != nil {
		return nil, fmt.Errorf("failed to write username field: %w", err)
	}

	// Write "data" field (full JSON payload as string)
	if err := writer.WriteField("data", string(payloadJSON)); err != nil {
		return nil, fmt.Errorf("failed to write data field: %w", err)
	}

	// Close the writer to finalize the multipart body with proper closing boundary
	if err := writer.Close(); err != nil {
		return nil, fmt.Errorf("failed to close multipart writer: %w", err)
	}

	req, err := http.NewRequest("POST", uploadURL, body)
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}

	// Use the writer's FormDataContentType which includes the correct boundary
	req.Header.Set("Content-Type", writer.FormDataContentType())
	req.Header.Set("X-Gateway-Secret", config.Cfg.GatewaySecretKey)

	resp, err := httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("backend request failed: %w", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read response: %w", err)
	}

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("backend returned status %d: %s", resp.StatusCode, string(respBody))
	}

	// Parse backend response
	var result gin.H
	if err := json.Unmarshal(respBody, &result); err != nil {
		// If we can't parse the response, return a generic success
		result = gin.H{
			"status":  "success",
			"message": "Data forwarded to backend",
		}
	}

	log.Printf("[Handler] Data forwarded successfully for @%s", payload.GetUsername())
	return result, nil
}

// ForwardToBackendPublic is the exported version of forwardToBackend for use by WebSocket handler.
func ForwardToBackendPublic(payload *models.AccountPayload) (gin.H, error) {
	return forwardToBackend(payload)
}

// GetAPIKey handles GET /api/key. Generates a temporary key for the client.
func GetAPIKey(c *gin.Context) {
	clientIP := c.ClientIP()
	key := GenerateNewAPIKey(clientIP)
	log.Printf("[Auth] Generated temp API Key for IP %s: %s", clientIP, key)
	c.JSON(http.StatusOK, gin.H{
		"api_key": key,
	})
}

// ReceiveDataWithKey handles POST /push — verifies the api_key, filters duplicates, and retries in the background if Node backend is down.
func ReceiveDataWithKey(c *gin.Context) {
	var payload models.AccountPayload

	if err := c.ShouldBindJSON(&payload); err != nil {
		log.Printf("[Handler] Invalid JSON from %s: %v", c.ClientIP(), err)
		c.JSON(http.StatusBadRequest, gin.H{
			"status":  "error",
			"message": "Invalid JSON payload",
		})
		return
	}

	username := payload.GetUsername()
	if username == "" {
		c.JSON(http.StatusBadRequest, gin.H{
			"status":  "error",
			"message": "username is required",
		})
		return
	}

	// 1. Verify API Key
	clientIP := c.ClientIP()
	if !VerifyAPIKey(payload.APIKey, clientIP) {
		log.Printf("[Auth] Unauthorized data push attempt from %s for @%s: invalid or expired api_key", clientIP, username)
		c.JSON(http.StatusUnauthorized, gin.H{
			"status":  "error",
			"message": "Unauthorized. Invalid or expired api_key. Please request a new key via GET /api/key",
		})
		return
	}

	log.Printf("[HTTP POST /push] Received authenticated data for: @%s (Level: %d, Fruit: %s)", username, payload.Level, payload.Fruit)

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

	if CheckDuplicate(username, hashInput) {
		log.Printf("[Handler] Duplicate payload detected for @%s. Skipping forwarding to Node.js backend.", username)
		c.JSON(http.StatusOK, gin.H{
			"status":  "success",
			"message": "Data duplicate (skipped backend upload)",
		})
		return
	}

	// 3. Forward to backend
	response, err := forwardToBackend(&payload)
	if err != nil {
		log.Printf("[Handler] Backend forward failed for @%s: %v. Queuing for background retry...", username, err)
		
		// Spawn async background retry queue
		retryForward(&payload, hashInput, 3, 5*time.Second)

		c.JSON(http.StatusAccepted, gin.H{
			"status":  "success",
			"message": "Backend temporarily offline. Data has been queued for background retry.",
		})
		return
	}

	// Update caches on successful forward
	UpdatePayloadCache(username, hashInput)
	SetLastProcessedTime(username)

	c.JSON(http.StatusOK, response)
}

// retryForward runs in the background to retry forwarding to the Node.js backend if it was down.
func retryForward(payload *models.AccountPayload, hash string, maxAttempts int, initialDelay time.Duration) {
	go func() {
		username := payload.GetUsername()
		delay := initialDelay

		for attempt := 1; attempt <= maxAttempts; attempt++ {
			time.Sleep(delay)

			// Check if a newer payload has already been successfully processed
			payloadCacheMutex.RLock()
			cacheItem, exists := payloadCache[username]
			payloadCacheMutex.RUnlock()

			if exists && cacheItem.Hash != hash && cacheItem.Timestamp.After(time.Now().Add(-10*time.Minute)) {
				log.Printf("[Retry] Discarding outdated retry for @%s. Newer data is already active.", username)
				return
			}

			log.Printf("[Retry] Retrying forward for @%s (Attempt %d/%d)", username, attempt, maxAttempts)
			_, err := forwardToBackend(payload)
			if err == nil {
				log.Printf("[Retry] Successfully forwarded data for @%s on attempt %d", username, attempt)
				UpdatePayloadCache(username, hash)
				SetLastProcessedTime(username)
				return
			}
			log.Printf("[Retry] Forward retry %d failed for @%s: %v", attempt, username, err)
			delay *= 2 // Exponential backoff
		}
		log.Printf("[Retry] All %d retries failed for @%s", maxAttempts, username)
	}()
}
