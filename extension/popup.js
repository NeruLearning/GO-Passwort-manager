// Aktiviere detailliertes Logging in der Console
const DEBUG = true;

function logDebug(...args) {
    if (DEBUG) {
        console.log('[GO-PasswortManager für Edge]', ...args);
    }
}

// popup.js - Benutzeroberfläche für den GO-Passwort Manager für Microsoft Edge
const API_BASE = 'http://localhost:8080';
let currentTabId = null;
let currentTabUrl = '';

document.addEventListener('DOMContentLoaded', async () => {
    // Debug-Ausgabe um zu prüfen, ob die Edge Extension geladen wird
    logDebug('Edge Extension loaded - DEBUG AKTIV');
    
    // Erzwinge Konsolen-Ausgabe spezifisch für Edge
    setTimeout(() => {
        logDebug('Microsoft Edge Extension geladen - Konsolenausgabe funktioniert');
        console.error('TEST ERROR - Edge Console-Ausgabe funktioniert');
    }, 1000);

    // Hole Informationen über den aktuellen Tab
    await getCurrentTabInfo();

    // Überprüfe Server-Verbindung mit CORS headers
    try {
        const response = await fetch(`${API_BASE}/passwords`, {
            method: 'GET',
            headers: {
                'Accept': 'application/json',
                'Content-Type': 'application/json'
            }
        });
        if (!response.ok) {
            throw new Error('Server nicht erreichbar');
        }
        console.log('Server ist erreichbar');
        
        // Lade passende Passwörter für die aktuelle Seite
        if (currentTabUrl) {
            loadMatchingPasswords(currentTabUrl);
        }
    } catch (error) {
        console.error('Server-Fehler:', error);
        document.body.innerHTML = '<div class="error">Server nicht erreichbar. Bitte starten Sie den GO-Server.</div>';
        return;
    }

    // Buttons und Event-Listener
    const generateBtn = document.getElementById('generateBtn');
    const saveBtn = document.getElementById('saveBtn');
    const searchBtn = document.getElementById('searchBtn');
    const refreshBtn = document.getElementById('refreshBtn');

    if (!generateBtn || !saveBtn || !searchBtn || !refreshBtn) {
        console.error('Nicht alle Buttons gefunden');
        return;
    }

    generateBtn.addEventListener('click', generatePassword);
    saveBtn.addEventListener('click', savePassword);
    searchBtn.addEventListener('click', searchPassword);
    refreshBtn.addEventListener('click', loadPasswords);

    // Nachricht aus dem Background-Script empfangen
    chrome.runtime.onMessage.addListener((message) => {
        console.log('Popup received message:', message.action);
        
        if (message.action === 'tabUpdated') {
            currentTabUrl = message.url;
            currentTabId = message.tabId;
            
            updateCurrentUrlDisplay();
            loadMatchingPasswords(currentTabUrl);
        }
        
        if (message.action === 'credentialsSaved') {
            alert(`Anmeldedaten für ${message.service} wurden gespeichert!`);
            loadPasswords(); // Aktualisiere die Passwortliste
            if (currentTabUrl) {
                loadMatchingPasswords(currentTabUrl); // Aktualisiere die passenden Passwörter
            }
        }
    });

    console.log("Popup geladen!"); // <-- Das MUSS in der Konsole erscheinen

    window.deletePassword = async function(service) {
        console.log("Löschvorgang gestartet für:", service);
        
        // Prüfen, ob ein Service angegeben wurde
        if (!service) {
            alert("Kein Service angegeben!");
            return;
        }
        
        // Bestätigungsdialog anzeigen
        if (!confirm(`Möchten Sie den Eintrag für "${service}" wirklich löschen?`)) {
            return;
        }
        
        try {
            // Service-Name in Kleinbuchstaben umwandeln (wie in main.go case 4)
            const deleteService = service.toLowerCase();
            console.log("Lösche Passwort für Service:", deleteService);
            
            // Element in der DOM finden für visuelle Rückmeldung
            const entryId = `entry-${service.replace(/[^a-zA-Z0-9]/g, '_')}`;
            const entryElement = document.getElementById(entryId);
            
            if (entryElement) {
                // Visuelle Rückmeldung hinzufügen
                entryElement.style.opacity = "0.5";
                entryElement.style.backgroundColor = "#ffcccc";
            }
            
            // URL für den Löschvorgang erstellen
            const url = `${API_BASE}/password/delete?service=${encodeURIComponent(deleteService)}`;
            
            // Löschanfrage an Server senden mit DELETE Methode
            const response = await fetch(url, {
                method: "DELETE"
            });
            
            // Überprüfe den Antwort-Status
            if (response.ok) {
                console.log(`Passwort für ${service} erfolgreich gelöscht`);
                
                // Erfolgsmeldung anzeigen
                alert(`Der Eintrag für "${service}" wurde erfolgreich gelöscht!`);
                
                // Aktualisiere die Passwortliste
                loadPasswords();
                
                // Aktualisiere auch die passenden Passwörter für die aktuelle URL
                if (currentTabUrl) {
                    loadMatchingPasswords(currentTabUrl);
                }
            } else {
                const errorText = await response.text();
                console.error("Server-Antwort Fehler:", errorText);
                alert(`Fehler beim Löschen: ${errorText}`);
                
                // Visuelle Rückmeldung zurücksetzen
                if (entryElement) {
                    entryElement.style.opacity = "1";
                    entryElement.style.backgroundColor = "";
                }
            }
        } catch (error) {
            console.error("Netzwerkfehler beim Löschen:", error);
            alert(`Netzwerkfehler beim Löschen: ${error.message}`);
            
            // Versuche, die visuelle Rückmeldung zurückzusetzen
            try {
                const entryId = `entry-${service.replace(/[^a-zA-Z0-9]/g, '_')}`;
                const entryElement = document.getElementById(entryId);
                if (entryElement) {
                    entryElement.style.opacity = "1";
                    entryElement.style.backgroundColor = "";
                }
            } catch (e) {
                console.error("Fehler beim Zurücksetzen des Elements:", e);
            }
        }
    };

    // Make autofillCredentials function available
    window.autofillCredentials = async function(service) {
        if (!currentTabId) {
            alert('Kein aktiver Tab gefunden');
            return;
        }

        try {
            console.log(`Autofill-Anfrage für Service: ${service} auf Tab: ${currentTabId}`);
            
            // Hole die Anmeldedaten für den angegebenen Service
            const response = await fetch(`${API_BASE}/password/search?service=${encodeURIComponent(service)}`);
            
            if (!response.ok) {
                throw new Error('Passwort nicht gefunden');
            }
            
            const credentials = await response.json();
            
            // Sende die Anmeldedaten über das Background-Script an das Content-Script
            chrome.runtime.sendMessage({
                action: 'fillCredentials',
                tabId: currentTabId,
                data: credentials
            }, (response) => {
                console.log('Antwort nach Autofill-Anfrage:', response);
                
                if (response && response.success) {
                    console.log('Anmeldedaten erfolgreich ausgefüllt');
                } else if (response && response.error) {
                    console.error('Fehler beim Ausfüllen:', response.error);
                    alert(`Fehler beim Ausfüllen: ${response.error}`);
                } else {
                    console.error('Unbekannter Fehler beim Ausfüllen der Anmeldedaten');
                }
            });
        } catch (error) {
            console.error('Autofill error:', error);
            alert('Fehler beim Ausfüllen: ' + error.message);
        }
    };

    // Lade initial die Passwörter
    loadPasswords();
    console.log('Popup geladen');
});

// Hole Informationen über den aktuellen Tab
async function getCurrentTabInfo() {
    return new Promise((resolve) => {
        chrome.runtime.sendMessage({action: 'getTabInfo'}, (response) => {
            console.log('Tab-Info erhalten:', response);
            
            if (response && !response.error) {
                currentTabUrl = response.url;
                currentTabId = response.tabId;
                updateCurrentUrlDisplay();
            } else if (response && response.error) {
                console.error('Fehler beim Holen der Tab-Info:', response.error);
            }
            resolve();
        });
    });
}

// Aktualisiere die Anzeige der aktuellen URL
function updateCurrentUrlDisplay() {
    const urlDisplay = document.getElementById('currentUrl');
    if (urlDisplay) {
        urlDisplay.textContent = `Aktuelle Seite: ${currentTabUrl || 'Unbekannt'}`;
    }
}

// Lade Passwörter, die zur aktuellen URL passen
async function loadMatchingPasswords(url) {
    if (!url) return;
    
    try {
        // Extrahiere die Domain aus der URL
        const domain = extractDomain(url);
        console.log('Suche nach passenden Passwörtern für Domain:', domain);
        
        // Hole alle Passwörter vom Server
        const response = await fetch(`${API_BASE}/passwords`);
        
        if (!response.ok) {
            throw new Error('Fehler beim Laden der Passwörter');
        }
        
        const passwords = await response.json();
        const matchingDiv = document.getElementById('matchingPasswords');
        
        // Filtere Passwörter, die zur aktuellen Domain passen könnten
        const matches = passwords.filter(entry => {
            const entryDomain = extractDomain(entry.Service.toLowerCase());
            return domain.includes(entryDomain) || entryDomain.includes(domain);
        });
        
        console.log(`${matches.length} passende Passwörter gefunden`);
        
        if (matches.length === 0) {
            matchingDiv.innerHTML = '<p>Keine passenden Passwörter für diese Seite gefunden.</p>';
            return;
        }
        
        // Zeige die passenden Passwörter an - OHNE inline event handlers!
        matchingDiv.innerHTML = matches.map(entry => `
            <div class="password-entry">
                <p><strong>Service:</strong> ${entry.Service}</p>
                <p><strong>Username:</strong> ${entry.Username}</p>
                <button class="autofill-btn" data-service="${entry.Service}">Ausfüllen</button>
            </div>
        `).join('');
        
        // Event-Listener für die Autofill-Buttons hinzufügen
        document.querySelectorAll('.autofill-btn').forEach(button => {
            button.addEventListener('click', function() {
                const service = this.getAttribute('data-service');
                autofillCredentials(service);
            });
        });
        
    } catch (error) {
        console.error('Fehler beim Laden passender Passwörter:', error);
        document.getElementById('matchingPasswords').innerHTML = 
            `<p class="error">Fehler beim Laden passender Passwörter: ${error.message}</p>`;
    }
}

// Extrahiere die Domain aus einer URL
function extractDomain(url) {
    // Prüfe, ob die URL schon eine Domain ist
    if (!url.includes('://') && !url.includes('/')) {
        return url.toLowerCase();
    }
    
    try {
        // Versuche die URL zu parsen
        const urlObj = new URL(url.startsWith('http') ? url : `http://${url}`);
        return urlObj.hostname.toLowerCase();
    } catch {
        // Fallback, wenn URL nicht korrekt geparst werden kann
        const domainMatch = url.match(/^(?:https?:\/\/)?(?:[^@\n]+@)?(?:www\.)?([^:/\n?]+)/i);
        return domainMatch ? domainMatch[1].toLowerCase() : url.toLowerCase();
    }
}

function generatePassword() {
    const length = 16;
    const charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+";
    let password = "";
    for (let i = 0; i < length; i++) {
        const randomIndex = Math.floor(Math.random() * charset.length);
        password += charset[randomIndex];
    }
    document.getElementById('password').value = password;
}

async function savePassword() {
    const serviceInput = document.getElementById('service');
    const usernameInput = document.getElementById('username');
    const passwordInput = document.getElementById('password');

    if (!serviceInput || !usernameInput || !passwordInput) {
        alert('Eingabefelder konnten nicht gefunden werden');
        return;
    }

    const Service = serviceInput.value;
    const Username = usernameInput.value;
    const Password = passwordInput.value;

    if (!Service || !Username) {
        alert('Service und Benutzername sind erforderlich!');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/password/add`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ Service, Username, Password }),
        });

        if (response.ok) {
            alert('Passwort erfolgreich gespeichert!');
            serviceInput.value = '';
            usernameInput.value = '';
            passwordInput.value = '';
            loadPasswords();
        } else {
            const errorData = await response.text();
            alert('Fehler beim Speichern: ' + errorData);
        }
    } catch (error) {
        alert('Fehler: ' + error.message);
    }
}

async function searchPassword() {
    const service = document.getElementById('searchService').value;
    if (!service) {
        alert('Bitte geben Sie einen Dienstnamen zur Suche ein');
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/password/search?service=${encodeURIComponent(service)}`);
        const resultDiv = document.getElementById('searchResult');

        if (response.ok) {
            const data = await response.json();
            resultDiv.innerHTML = `
                <div class="password-entry">
                    <p><strong>Service:</strong> ${data.Service}</p>
                    <p><strong>Username:</strong> ${data.Username}</p>
                    <p><strong>Password:</strong> ${data.Password}</p>
                </div>
            `;
        } else {
            resultDiv.innerHTML = '<p class="error">Passwort nicht gefunden</p>';
        }
    } catch (error) {
        document.getElementById('searchResult').innerHTML = `<p class="error">Fehler: ${error.message}</p>`;
    }
}

async function loadPasswords() {
    try {
        console.log('Lade alle Passwörter...');
        
        const response = await fetch(`${API_BASE}/passwords`, {
            method: 'GET',
            headers: {
                'Accept': 'application/json',
                'Content-Type': 'application/json'
            },
            // Cache-Vermeidung durch zufälligen Parameter
            cache: 'no-store'
        });
        
        if (!response.ok) {
            throw new Error('Fehler beim Laden der Passwörter');
        }
        
        const passwords = await response.json();
        console.log(`${passwords.length} Passwörter geladen`);
        
        const passwordsList = document.getElementById('passwordsList');
        
        if (!passwords || passwords.length === 0) {
            passwordsList.innerHTML = '<p>Keine Passwörter gespeichert</p>';
            return;
        }

        // HTML für jeden Passwort-Eintrag generieren - OHNE inline event handlers!
        const passwordEntries = passwords
            .filter(entry => entry && entry.Service && entry.Username) // Filtere ungültige Einträge
            .map(entry => `
                <div class="password-entry" id="entry-${entry.Service.replace(/[^a-zA-Z0-9]/g, '_')}">
                    <p><strong>Service:</strong> ${entry.Service}</p>
                    <p><strong>Username:</strong> ${entry.Username}</p>
                    <p><strong>Password:</strong> ${entry.Password}</p>
                    <button class="delete-btn" data-service="${entry.Service}">Löschen</button>
                </div>
            `);
        
        // Setze HTML-Inhalt
        passwordsList.innerHTML = passwordEntries.length > 0 
            ? passwordEntries.join('') 
            : '<p>Keine gültigen Passwörter gefunden</p>';
            
        // Event-Listener für die delete-Buttons hinzufügen (NACH dem Hinzufügen zum DOM)
        document.querySelectorAll('.delete-btn').forEach(button => {
            button.addEventListener('click', function() {
                const service = this.getAttribute('data-service');
                deletePassword(service);
            });
        });
    } catch (error) {
        console.error('Fehler beim Laden der Passwörter:', error);
        document.getElementById('passwordsList').innerHTML = `<p class="error">Fehler beim Laden der Passwörter: ${error.message}</p>`;
    }
}