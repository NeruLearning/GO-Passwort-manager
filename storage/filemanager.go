package storage

import (
	"encoding/json"
	"io/ioutil"
	"os"

	"passwordmanager/encryption"
	"passwordmanager/models"
)

type FileManager struct {
	key      []byte
	dataFile string
}

func NewFileManager(dataFile string) *FileManager {
	return &FileManager{
		key:      encryption.LoadOrCreateKey(),
		dataFile: dataFile,
	}
}

func (fm *FileManager) SavePasswords(entries []models.PasswordEntry) error {
	data, err := json.Marshal(entries)
	if err != nil {
		return err
	}

	encrypted := encryption.Encrypt(fm.key, data)
	return ioutil.WriteFile(fm.dataFile, encrypted, 0644)
}

func (fm *FileManager) LoadPasswords() ([]models.PasswordEntry, error) {
	var entries []models.PasswordEntry

	if _, err := os.Stat(fm.dataFile); os.IsNotExist(err) {
		return entries, nil
	}

	data, err := ioutil.ReadFile(fm.dataFile)
	if err != nil {
		return entries, err
	}

	decrypted := encryption.Decrypt(fm.key, data)
	err = json.Unmarshal(decrypted, &entries)
	return entries, err
}
