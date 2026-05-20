package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"

	"passwordmanager/models"
	"passwordmanager/storage"
	"passwordmanager/utils"
)

const (
	DATA_FILE = "passwords.dat"
)

var fileManager *storage.FileManager
var entries []models.PasswordEntry

func handleCORS(w http.ResponseWriter) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
}

func getPasswordsHandler(w http.ResponseWriter, r *http.Request) {
	handleCORS(w)
	if r.Method == "OPTIONS" {
		return
	}

	w.Header().Set("Content-Type", "application/json")

	// Überprüfen ob Einträge existieren
	if entries == nil || len(entries) == 0 {
		json.NewEncoder(w).Encode([]models.PasswordEntry{})
		return
	}

	json.NewEncoder(w).Encode(entries)
}

func addPasswordHandler(w http.ResponseWriter, r *http.Request) {
	handleCORS(w)
	if r.Method == "OPTIONS" {
		return
	}

	var entry models.PasswordEntry
	if err := json.NewDecoder(r.Body).Decode(&entry); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	if entry.Password == "" {
		entry.Password = utils.GeneratePassword()
	}

	entries = append(entries, entry)
	if err := fileManager.SavePasswords(entries); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(entry)
}

func searchPasswordHandler(w http.ResponseWriter, r *http.Request) {
	handleCORS(w)
	if r.Method == "OPTIONS" {
		return
	}

	service := r.URL.Query().Get("service")
	if service == "" {
		http.Error(w, "Service parameter is required", http.StatusBadRequest)
		return
	}

	for _, entry := range entries {
		if strings.ToLower(entry.Service) == strings.ToLower(service) {
			json.NewEncoder(w).Encode(entry)
			return
		}
	}

	http.Error(w, "Password not found", http.StatusNotFound)
}

func deletePasswordHandler(w http.ResponseWriter, r *http.Request) {
	handleCORS(w)
	if r.Method == "OPTIONS" {
		return
	}

	// Protokolliere die eingehende Anfrage für Debugging-Zwecke
	fmt.Printf("DELETE-Anfrage empfangen: %s\n", r.URL.String())

	service := r.URL.Query().Get("service")
	if service == "" {
		http.Error(w, "Service parameter is required", http.StatusBadRequest)
		fmt.Println("Delete fehlgeschlagen: Service-Parameter fehlt")
		return
	}

	fmt.Printf("Suche Passwort zum Löschen für Service: '%s'\n", service)
	found := false

	for i, entry := range entries {
		// Case-insensitive Vergleich des Service-Namens
		if strings.EqualFold(entry.Service, service) {
			fmt.Printf("Passwort für '%s' gefunden an Position %d, wird gelöscht\n", service, i)
			// Entferne den Eintrag aus der Liste
			entries = append(entries[:i], entries[i+1:]...)

			// Speichere die aktualisierte Liste
			if err := fileManager.SavePasswords(entries); err != nil {
				fmt.Printf("Fehler beim Speichern nach dem Löschen: %v\n", err)
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}

			fmt.Printf("Passwort für '%s' erfolgreich gelöscht und gespeichert\n", service)
			found = true
			w.WriteHeader(http.StatusOK)
			w.Write([]byte(`{"message": "Password deleted successfully"}`))
			return
		}
	}

	if !found {
		fmt.Printf("Passwort für '%s' nicht gefunden\n", service)
		http.Error(w, "Password not found", http.StatusNotFound)
	}
}

func startServer() {
	http.HandleFunc("/passwords", getPasswordsHandler)
	http.HandleFunc("/password/add", addPasswordHandler)
	http.HandleFunc("/password/search", searchPasswordHandler)
	http.HandleFunc("/password/delete", deletePasswordHandler)

	fmt.Println("Server starting on http://127.0.0.1:8080")
	if err := http.ListenAndServe("127.0.0.1:8080", nil); err != nil {
		fmt.Printf("Server error: %v\n", err)
	}
}

func main() {
	fileManager = storage.NewFileManager(DATA_FILE)
	var err error
	entries, err = fileManager.LoadPasswords()
	if err != nil {
		entries = make([]models.PasswordEntry, 0)
	}

	go startServer()

	scanner := bufio.NewScanner(os.Stdin)

	for {
		fmt.Println("\nPasswort Manager - Optionen:")
		fmt.Println("1. Passwort hinzufügen")
		fmt.Println("2. Passwort suchen")
		fmt.Println("3. Alle Passwörter anzeigen")
		fmt.Println("4. Passwort löschen")
		fmt.Println("5. Beenden")
		fmt.Print("Wähle eine Option (1-5): ")

		scanner.Scan()
		choice := strings.TrimSpace(scanner.Text())

		switch choice {
		case "1":
			fmt.Println("\nWie möchten Sie das Passwort erstellen?")
			fmt.Println("1. Manuell eingeben")
			fmt.Println("2. Automatisch generieren")
			fmt.Print("Wähle eine Option (1-2): ")

			scanner.Scan()
			passwordChoice := strings.TrimSpace(scanner.Text())

			fmt.Print("Service: ")
			scanner.Scan()
			service := strings.TrimSpace(scanner.Text())

			fmt.Print("Benutzername: ")
			scanner.Scan()
			username := strings.TrimSpace(scanner.Text())

			var password string

			switch passwordChoice {
			case "1":
				fmt.Print("Passwort: ")
				scanner.Scan()
				password = strings.TrimSpace(scanner.Text())
			case "2":
				password = utils.GeneratePassword()
				fmt.Printf("Generiertes Passwort: %s\n", password)
			default:
				fmt.Println("Ungültige Option.")
				continue
			}

			entries = append(entries, models.PasswordEntry{
				Service:  service,
				Username: username,
				Password: password,
			})

			if err := fileManager.SavePasswords(entries); err != nil {
				fmt.Println("Fehler beim Speichern:", err)
			} else {
				fmt.Println("Passwort erfolgreich gespeichert!")
			}

		case "2":
			fmt.Print("Gib den Service-Namen ein: ")
			scanner.Scan()
			searchService := strings.ToLower(strings.TrimSpace(scanner.Text()))

			found := false
			for _, entry := range entries {
				if strings.ToLower(entry.Service) == searchService {
					fmt.Printf("\nService: %s\nBenutzername: %s\nPasswort: %s\n",
						entry.Service, entry.Username, entry.Password)
					found = true
					break
				}
			}

			if !found {
				fmt.Println("Kein Eintrag für diesen Service gefunden.")
			}

		case "3":
			if len(entries) == 0 {
				fmt.Println("Keine Passwörter gespeichert.")
				continue
			}

			fmt.Println("\nGespeicherte Passwörter:")
			for i, entry := range entries {
				fmt.Printf("%d. Service: %s, Benutzername: %s\n",
					i+1, entry.Service, entry.Username)
			}

		case "4":
			if len(entries) == 0 {
				fmt.Println("Keine Passwörter zum Löschen vorhanden.")
				continue
			}

			fmt.Print("Gib den Service-Namen zum Löschen ein: ")
			scanner.Scan()
			deleteService := strings.ToLower(strings.TrimSpace(scanner.Text()))

			for i, entry := range entries {
				if strings.ToLower(entry.Service) == deleteService {
					entries = append(entries[:i], entries[i+1:]...)
					if err := fileManager.SavePasswords(entries); err != nil {
						fmt.Println("Fehler beim Speichern:", err)
					} else {
						fmt.Println("Passwort erfolgreich gelöscht!")
					}
					break
				}
			}

		case "5":
			fmt.Println("Programm wird beendet.")
			return

		default:
			fmt.Println("Ungültige Option. Bitte wähle 1-5.")
		}
	}
}
