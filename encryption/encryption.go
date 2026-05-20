package encryption

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/zalando/go-keyring"
)

const (
	keyringService = "go-passwort-manager"
	keyringUser    = "master-key"
	legacyKeyFile  = "master.key"
)

func GenerateKey() []byte {
	key := make([]byte, 32)
	if _, err := io.ReadFull(rand.Reader, key); err != nil {
		panic(err)
	}
	return key
}

func LoadOrCreateKey() []byte {
	storedKey, err := keyring.Get(keyringService, keyringUser)
	if err == nil {
		decoded, decodeErr := base64.StdEncoding.DecodeString(storedKey)
		if decodeErr != nil || len(decoded) != 32 {
			panic(fmt.Errorf("invalid key stored in keychain"))
		}
		return decoded
	}

	if err != keyring.ErrNotFound {
		panic(err)
	}

	if legacyKey, ok := loadLegacyKeyFile(legacyKeyFile); ok {
		encoded := base64.StdEncoding.EncodeToString(legacyKey)
		if err := keyring.Set(keyringService, keyringUser, encoded); err != nil {
			panic(err)
		}
		return legacyKey
	}

	key := GenerateKey()
	encoded := base64.StdEncoding.EncodeToString(key)
	if err := keyring.Set(keyringService, keyringUser, encoded); err != nil {
		panic(err)
	}

	return key
}

func loadLegacyKeyFile(path string) ([]byte, bool) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, false
	}

	keyHex := strings.TrimSpace(string(data))
	decoded, err := hex.DecodeString(keyHex)
	if err != nil || len(decoded) != 32 {
		return nil, false
	}

	return decoded, true
}

func Encrypt(key []byte, data []byte) []byte {
	block, err := aes.NewCipher(key)
	if err != nil {
		panic(err)
	}

	gcm, err := cipher.NewGCM(block)
	if err != nil {
		panic(err)
	}

	nonce := make([]byte, gcm.NonceSize())
	if _, err = io.ReadFull(rand.Reader, nonce); err != nil {
		panic(err)
	}

	return gcm.Seal(nonce, nonce, data, nil)
}

func Decrypt(key []byte, data []byte) []byte {
	block, err := aes.NewCipher(key)
	if err != nil {
		panic(err)
	}

	gcm, err := cipher.NewGCM(block)
	if err != nil {
		panic(err)
	}

	nonceSize := gcm.NonceSize()
	if len(data) < nonceSize {
		panic("Verschlüsselte Daten zu kurz")
	}

	nonce, ciphertext := data[:nonceSize], data[nonceSize:]
	plaintext, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		panic(err)
	}

	return plaintext
}
