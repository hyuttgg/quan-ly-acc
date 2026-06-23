package config

import (
	"log"
	"os"

	"github.com/joho/godotenv"
)

// Config holds all configuration for the Go Gateway.
type Config struct {
	BackendURL       string
	GatewaySecretKey string
	Port             string
}

// Global configuration instance
var Cfg Config

// Load reads .env file and populates the Config struct.
func Load() {
	// Load .env file (ignore error if file doesn't exist — environment vars take priority)
	err := godotenv.Load()
	if err != nil {
		log.Println("[Config] No .env file found, using environment variables")
	}

	Cfg = Config{
		BackendURL:       getEnv("BACKEND_URL", "http://localhost:5000"),
		GatewaySecretKey: getEnv("GATEWAY_SECRET_KEY", "bf_local_gateway_secure_handshake_auth_token_7755"),
		Port:             getEnv("PORT", "5050"),
	}

	log.Printf("[Config] BackendURL: %s", Cfg.BackendURL)
	log.Printf("[Config] Port: %s", Cfg.Port)
}

// getEnv retrieves an environment variable with a fallback default.
func getEnv(key, fallback string) string {
	if value, exists := os.LookupEnv(key); exists && value != "" {
		return value
	}
	return fallback
}
