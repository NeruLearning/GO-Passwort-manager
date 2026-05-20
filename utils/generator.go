package utils

import (
	"crypto/rand"
	"math/big"
)

// GeneratePassword erzeugt ein zufälliges Passwort mit ASCII-Zeichen
// Die Länge wird zufällig zwischen 10 und 20 Zeichen gewählt
func GeneratePassword() string {
	// ASCII Zeichen von 33 (!) bis 126 (~)
	const minLength = 10
	const maxLength = 20
	const minChar = 33
	const maxChar = 126

	// Zufällige Länge zwischen 10 und 20
	length, _ := rand.Int(rand.Reader, big.NewInt(int64(maxLength-minLength+1)))
	passwordLength := int(length.Int64()) + minLength

	// Generiere das Passwort
	password := make([]byte, passwordLength)
	for i := 0; i < passwordLength; i++ {
		// Wähle ein zufälliges ASCII-Zeichen
		charRange := big.NewInt(int64(maxChar - minChar + 1))
		char, _ := rand.Int(rand.Reader, charRange)
		password[i] = byte(char.Int64()) + minChar
	}

	return string(password)
}
