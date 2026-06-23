package models

// Material represents a game material with quantity.
type Material struct {
	Name   string `json:"name"`
	Amount int    `json:"amount"`
}

// AccountPayload represents the JSON data sent from the Lua client.
// All fields match the existing Lua client payload format for backward compatibility.
//
// IMPORTANT: Integer fields like Level, Beli, Sea do NOT use `omitempty` because
// Go treats 0 as the zero value for int, and omitempty would silently drop
// valid level=0 or beli=0 values during JSON marshaling.
type AccountPayload struct {
	// Identity
	Username    string `json:"username"`
	Account     string `json:"account,omitempty"`     // Alias for username (Lua compat)
	DisplayName string `json:"displayName,omitempty"`

	// Core Stats — no omitempty on ints! 0 is a valid value (e.g. new account at level 0)
	Level     int `json:"level"`
	Beli      int `json:"beli"`
	Fragments int `json:"fragments"`
	Fragment  int `json:"fragment,omitempty"` // Lua compat alias (rarely used)

	// Character Info
	Race    string `json:"race,omitempty"`
	Sea     int    `json:"sea"`
	Fruit   string `json:"fruit,omitempty"`
	Mastery int    `json:"mastery"`

	// Inventory
	Swords         []string   `json:"swords,omitempty"`
	FightingStyles []string   `json:"fightingStyles,omitempty"`
	Guns           []string   `json:"guns,omitempty"`
	Accessories    []string   `json:"accessories,omitempty"`
	Materials      []Material `json:"materials,omitempty"`

	// Timing
	PlayTime   int         `json:"playTime,omitempty"`
	OnlineTime interface{} `json:"onlineTime,omitempty"` // Can be int (seconds) or string ("2h 30m")
	StartTime  string      `json:"startTime,omitempty"`

	// Security (optional)
	APIKey    string `json:"api_key,omitempty"`
	Signature string `json:"signature,omitempty"`
}

// GetUsername returns the resolved username from either username or account field.
func (a *AccountPayload) GetUsername() string {
	if a.Username != "" {
		return a.Username
	}
	return a.Account
}
