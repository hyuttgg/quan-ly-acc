package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"sync"
	"time"
)

// APIKeyInfo stores information about generated API keys.
type APIKeyInfo struct {
	Key       string    `json:"api_key"`
	IP        string    `json:"ip"`
	CreatedAt time.Time `json:"created_at"`
}

type payloadCacheItem struct {
	Hash      string
	Timestamp time.Time
}

var (
	// In-memory store for generated API keys
	apiKeys      = make(map[string]APIKeyInfo)
	apiKeysMutex sync.RWMutex

	// In-memory cache for duplicate detection (hash of payload per username)
	payloadCache      = make(map[string]payloadCacheItem)
	payloadCacheMutex sync.RWMutex

	// In-memory record of the last successful forward timestamp per username
	lastProcessedTime      = make(map[string]time.Time)
	lastProcessedTimeMutex sync.RWMutex
)

// GenerateNewAPIKey generates a random secure key, stores it, and returns it.
func GenerateNewAPIKey(ip string) string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		// Fallback if random generator fails
		return hex.EncodeToString([]byte(time.Now().String()))[:32]
	}
	key := hex.EncodeToString(b)

	apiKeysMutex.Lock()
	apiKeys[key] = APIKeyInfo{
		Key:       key,
		IP:        ip,
		CreatedAt: time.Now(),
	}
	apiKeysMutex.Unlock()

	return key
}

// VerifyAPIKey checks if the key exists, is not expired, and matches the client IP.
func VerifyAPIKey(key string, ip string) bool {
	if key == "" {
		return false
	}

	apiKeysMutex.RLock()
	info, exists := apiKeys[key]
	apiKeysMutex.RUnlock()

	if !exists {
		return false
	}

	// Keys are valid for 2 hours
	if time.Since(info.CreatedAt) > 2*time.Hour {
		// Clean up expired key asynchronously
		go func() {
			apiKeysMutex.Lock()
			delete(apiKeys, key)
			apiKeysMutex.Unlock()
		}()
		return false
	}

	// Client IP check for "chống fake packet" (prevent fake packets)
	// We allow bypass for localhost / 127.0.0.1 loopbacks
	if info.IP != ip && ip != "127.0.0.1" && info.IP != "127.0.0.1" && info.IP != "::1" && ip != "::1" {
		return false
	}

	return true
}

// CheckDuplicate checks if the hash of the payload is identical to the cached one
// for that user, and if it was updated recently (e.g. within 5 minutes).
func CheckDuplicate(username string, hash string) bool {
	payloadCacheMutex.RLock()
	item, exists := payloadCache[username]
	payloadCacheMutex.RUnlock()

	if !exists {
		return false
	}

	if item.Hash == hash && time.Since(item.Timestamp) < 5*time.Minute {
		return true
	}

	return false
}

// UpdatePayloadCache updates the cached hash for a user.
func UpdatePayloadCache(username string, hash string) {
	payloadCacheMutex.Lock()
	payloadCache[username] = payloadCacheItem{
		Hash:      hash,
		Timestamp: time.Now(),
	}
	payloadCacheMutex.Unlock()
}

// GetLastProcessedTime gets the last processed timestamp for a user.
func GetLastProcessedTime(username string) time.Time {
	lastProcessedTimeMutex.RLock()
	t := lastProcessedTime[username]
	lastProcessedTimeMutex.RUnlock()
	return t
}

// SetLastProcessedTime sets the last processed timestamp for a user to now.
func SetLastProcessedTime(username string) {
	lastProcessedTimeMutex.Lock()
	lastProcessedTime[username] = time.Now()
	lastProcessedTimeMutex.Unlock()
}

// StartCleanupWorker starts a background loop to clean up expired keys.
func StartCleanupWorker() {
	go func() {
		for {
			time.Sleep(10 * time.Minute)
			apiKeysMutex.Lock()
			now := time.Now()
			for k, info := range apiKeys {
				if now.Sub(info.CreatedAt) > 2*time.Hour {
					delete(apiKeys, k)
				}
			}
			apiKeysMutex.Unlock()
		}
	}()
}
