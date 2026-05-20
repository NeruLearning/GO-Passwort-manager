// background.js - Verarbeitet Nachrichten zwischen Popup und Content-Script für Microsoft Edge

// Edge-specific API
const browserAPI = chrome;

console.log('GO-Passwort Manager für Edge: Background Script gestartet');

// Nachrichtenweiterleitung zwischen Popup und Content-Script
browserAPI.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('Background script received message:', message.action);
    
    if (message.action === 'getTabInfo') {
        // Sende die aktuelle Tab-URL an das Popup
        browserAPI.tabs.query({active: true, currentWindow: true}, (tabs) => {
            if (tabs && tabs[0]) {
                sendResponse({url: tabs[0].url, tabId: tabs[0].id});
            } else {
                sendResponse({error: 'Kein aktiver Tab gefunden'});
            }
        });
        return true; // Wichtig für asynchrone Antworten
    }
    
    if (message.action === 'fillCredentials' && message.data && message.tabId) {
        // Leite die Anmeldedaten an das Content-Script weiter
        console.log('Weiterleitung der Autofill-Anfrage an Tab:', message.tabId);
        browserAPI.tabs.sendMessage(message.tabId, {
            action: 'autofill',
            data: message.data
        }, (response) => {
            if (browserAPI.runtime.lastError) {
                console.error('Fehler beim Senden der Nachricht:', browserAPI.runtime.lastError);
                sendResponse({success: false, error: browserAPI.runtime.lastError.message});
            } else {
                console.log('Autofill-Antwort erhalten:', response);
                sendResponse(response);
            }
        });
        return true; // Wichtig für asynchrone Antworten
    }
    
    if (message.action === 'checkExistingCredentials' && message.domain) {
        console.log('Überprüfe existierende Anmeldedaten für:', message.domain);
        
        // Hole alle Passwörter vom Server
        fetch('http://localhost:8080/passwords')
        .then(response => {
            if (!response.ok) {
                throw new Error('Fehler beim Laden der Passwörter');
            }
            return response.json();
        })
        .then(passwords => {
            // Filtere Passwörter, die zur Domain passen könnten
            const domainToMatch = message.domain.toLowerCase();
            const matches = passwords.filter(entry => {
                // Extrahiere auch aus Service-Namen potenzielle Domains
                const entryDomain = extractDomain(entry.Service.toLowerCase());
                // Prüfe Domain-Übereinstimmung
                const domainMatch = domainToMatch.includes(entryDomain) || entryDomain.includes(domainToMatch);
                
                // Wenn ein Benutzername angegeben wurde, prüfe auch diesen
                if (message.username && domainMatch) {
                    return entry.Username.toLowerCase() === message.username.toLowerCase();
                }
                
                return domainMatch;
            });
            
            console.log(`${matches.length} passende bestehende Anmeldedaten gefunden`);
            sendResponse({exists: matches.length > 0, count: matches.length});
        })
        .catch(error => {
            console.error('Fehler beim Überprüfen bestehender Anmeldedaten:', error);
            sendResponse({error: error.message});
        });
        
        return true; // Wichtig für asynchrone Antworten
    }
    
    if (message.action === 'saveCredentials' && message.data) {
        // Anmeldedaten vom Content-Script speichern
        console.log('Speichern von Anmeldedaten für:', message.data.Service);
        
        // Wenn Update-Flag gesetzt ist, versuche zuerst den alten Eintrag zu löschen
        if (message.update) {
            // Lösche vorhandene Anmeldedaten (optional)
            console.log('Aktualisiere bestehende Anmeldedaten');
            
            // In der aktuellen Implementierung des Backends ist kein direktes Update möglich,
            // daher fügen wir einfach einen neuen Eintrag hinzu, der den alten überschreiben wird
        }
        
        // API-Anfrage senden, um die Anmeldedaten zu speichern
        fetch('http://localhost:8080/password/add', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(message.data),
        })
        .then(response => {
            if (!response.ok) {
                throw new Error('Fehler beim Speichern der Anmeldedaten');
            }
            return response.text();
        })
        .then(() => {
            console.log('Anmeldedaten erfolgreich gespeichert');
            // Informiere das Popup, wenn es geöffnet ist
            try {
                browserAPI.runtime.sendMessage({
                    action: 'credentialsSaved',
                    service: message.data.Service
                });
            } catch (e) {
                console.log('Popup ist nicht geöffnet:', e);
                // Ignoriere Fehler, wenn das Popup nicht geöffnet ist
            }
            
            // Optional: Zeige eine Benachrichtigung an
            browserAPI.notifications.create({
                type: 'basic',
                iconUrl: 'icons/icon128.png',
                title: 'GO-Passwort Manager',
                message: `Anmeldedaten für ${message.data.Service} wurden ${message.update ? 'aktualisiert' : 'gespeichert'}.`
            });
            
        })
        .catch(error => {
            console.error('Fehler beim Speichern:', error);
            
            // Optional: Zeige eine Fehlerbenachrichtigung an
            browserAPI.notifications.create({
                type: 'basic',
                iconUrl: 'icons/icon128.png',
                title: 'GO-Passwort Manager - Fehler',
                message: `Fehler beim Speichern der Anmeldedaten: ${error.message}`
            });
        });
        
        sendResponse({received: true});
        return true;
    }
    
    if (message.action === 'getMatchingCredentials' && message.domain) {
        console.log('Suche nach passenden Anmeldedaten für Domain:', message.domain);
        
        // Hole alle Passwörter vom Server
        fetch('http://localhost:8080/passwords')
        .then(response => {
            if (!response.ok) {
                throw new Error('Fehler beim Laden der Passwörter');
            }
            return response.json();
        })
        .then(passwords => {
            // Filtere Passwörter, die zur Domain passen könnten
            const domainToMatch = message.domain.toLowerCase();
            const matches = passwords.filter(entry => {
                // Extrahiere auch aus Service-Namen potenzielle Domains
                const entryDomain = extractDomain(entry.Service.toLowerCase());
                return domainToMatch.includes(entryDomain) || entryDomain.includes(domainToMatch);
            });
            
            console.log(`${matches.length} passende Anmeldedaten gefunden`);
            sendResponse({credentials: matches});
        })
        .catch(error => {
            console.error('Fehler beim Laden passender Anmeldedaten:', error);
            sendResponse({error: error.message});
        });
        
        return true; // Wichtig für asynchrone Antworten
    }
    
    if (message.action === 'formsDetected') {
        console.log(`Login-Formulare erkannt: ${message.count} auf ${message.url}`);
        
        // Optional: Zeige eine Benachrichtigung oder ein Icon-Badge an
        if (message.count > 0) {
            browserAPI.browserAction.setBadgeText({
                text: message.count.toString(),
                tabId: sender.tab.id
            });
            
            browserAPI.browserAction.setBadgeBackgroundColor({
                color: '#4285f4',
                tabId: sender.tab.id
            });
        }
        
        return true;
    }
    
    if (message.action === 'detectForms') {
        // Sende Anfrage an den aktiven Tab, um Formulare zu erkennen
        browserAPI.tabs.query({active: true, currentWindow: true}, (tabs) => {
            if (tabs && tabs[0]) {
                browserAPI.tabs.sendMessage(tabs[0].id, {
                    action: 'detectForms'
                }, (response) => {
                    if (browserAPI.runtime.lastError) {
                        console.error('Fehler bei der Formularerkennung:', browserAPI.runtime.lastError);
                        sendResponse({success: false, error: browserAPI.runtime.lastError.message});
                    } else {
                        console.log('Formularerkennung abgeschlossen:', response);
                        sendResponse(response);
                    }
                });
            } else {
                sendResponse({error: 'Kein aktiver Tab gefunden'});
            }
        });
        return true;
    }
});

// Lausche auf Tab-Updates, um bei Bedarf die Passwörter für die aktuelle Seite anzuzeigen
browserAPI.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab.url) {
        // Informiere das Popup, wenn es geöffnet ist
        try {
            browserAPI.runtime.sendMessage({
                action: 'tabUpdated',
                url: tab.url,
                tabId: tabId
            });
        } catch (e) {
            console.log('Popup ist nicht geöffnet:', e);
            // Ignoriere Fehler, wenn das Popup nicht geöffnet ist
        }
        
        // Setze Badge zurück
        browserAPI.browserAction.setBadgeText({
            text: '',
            tabId: tabId
        });
        
        // Prüfe nach Formularen, wenn die Seite geladen ist
        setTimeout(() => {
            browserAPI.tabs.sendMessage(tabId, {
                action: 'detectForms'
            }, (response) => {
                // Ignoriere Fehler, falls das Content-Script nicht geladen ist
                if (browserAPI.runtime.lastError) {
                    console.log('Content-Script noch nicht bereit:', browserAPI.runtime.lastError.message);
                    return;
                }
                
                if (response && response.formsFound > 0) {
                    console.log(`${response.formsFound} Formulare auf Tab ${tabId} gefunden`);
                    
                    // Setze Badge, um anzuzeigen, dass Formulare gefunden wurden
                    browserAPI.browserAction.setBadgeText({
                        text: response.formsFound.toString(),
                        tabId: tabId
                    });
                    
                    browserAPI.browserAction.setBadgeBackgroundColor({
                        color: '#4285f4',
                        tabId: tabId
                    });
                }
            });
        }, 1500); // Kurze Verzögerung, um sicherzustellen, dass das Content-Script geladen ist
    }
});

// Hilfsfunktion: Extrahiere die Domain aus einer URL oder einem Service-Namen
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