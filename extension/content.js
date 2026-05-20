// Content script für den GO-Passwort Manager für Microsoft Edge
console.log('GO-Passwort Manager für Edge: Content Script geladen');

// Speichert gefundene Anmeldeformulare
let detectedForms = [];

// Lausche auf Nachrichten vom Background Script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('Content script received message:', message.action);
    
    if (message.action === 'autofill' && message.data) {
        fillCredentials(message.data, sendResponse);
        return true;
    }
    
    if (message.action === 'detectForms') {
        detectLoginForms();
        sendResponse({ formsFound: detectedForms.length });
        return true;
    }
});

// Ausführen nach dem Laden des Dokuments
document.addEventListener('DOMContentLoaded', () => {
    // Scannen nach Anmeldeformularen beim Seitenladen
    setTimeout(() => {
        detectLoginForms();
        
        // Wenn Formulare gefunden wurden, informiere das Background Script
        if (detectedForms.length > 0) {
            chrome.runtime.sendMessage({
                action: 'formsDetected',
                count: detectedForms.length,
                url: window.location.href
            });
        }
    }, 1000); // Kleine Verzögerung, um sicherzustellen, dass dynamische Inhalte geladen sind
});

// Überwache dynamische Änderungen im DOM für nachträglich eingefügte Formulare
const observer = new MutationObserver((mutations) => {
    let shouldScanAgain = false;
    
    for (const mutation of mutations) {
        if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
            for (const node of mutation.addedNodes) {
                if (node.nodeType === Node.ELEMENT_NODE) {
                    // Prüfe, ob ein Formular oder ein potenzielles Login-Element hinzugefügt wurde
                    if (node.tagName === 'FORM' || 
                        node.querySelector('input[type="password"]') ||
                        node.querySelector('input[type="email"]')) {
                        shouldScanAgain = true;
                        break;
                    }
                }
            }
            if (shouldScanAgain) break;
        }
    }
    
    if (shouldScanAgain) {
        detectLoginForms();
    }
});

// Überwache das Formular für neue Anmeldedaten
document.addEventListener('submit', (event) => {
    const form = event.target;
    const usernameInput = findUsernameField(form);
    const passwordInput = findPasswordField(form);
    
    if (usernameInput && passwordInput && usernameInput.value && passwordInput.value) {
        // Verhindere das Speichern, wenn das Passwort leer ist (wahrscheinlich ein Suchformular)
        if (passwordInput.value.trim() === '') {
            return;
        }
        
        const credentials = {
            Service: window.location.hostname,
            Username: usernameInput.value,
            Password: passwordInput.value
        };
        
        // Sende eine Anfrage an das Background-Script, um zu prüfen, ob bereits Anmeldedaten existieren
        chrome.runtime.sendMessage({
            action: 'checkExistingCredentials',
            domain: window.location.hostname,
            username: usernameInput.value
        }, (response) => {
            if (response && response.exists) {
                // Existierende Einträge werden stillschweigend ignoriert
                console.log('Anmeldedaten für diese Website existieren bereits - ignoriere');
                return;
            } else {
                // Nur bei neuen Einträgen fragen, ob sie gespeichert werden sollen
                if (confirm(`Möchten Sie die Anmeldedaten für ${window.location.hostname} speichern?`)) {
                    // Sende die Anmeldedaten an das Background Script
                    chrome.runtime.sendMessage({
                        action: 'saveCredentials',
                        data: credentials
                    });
                }
            }
        });
    }
});

// Erkenne mögliche Login-Formulare auf der Seite
function detectLoginForms() {
    // Zurücksetzen der erkannten Formulare
    detectedForms = [];
    
    // Suche nach allen Formularen auf der Seite
    const allForms = document.querySelectorAll('form');
    
    // Durchlaufe alle Formulare und prüfe, ob es sich um ein Login-Formular handeln könnte
    allForms.forEach((form) => {
        const passwordField = findPasswordField(form);
        
        // Ein Login-Formular hat typischerweise ein Passwort-Feld
        if (passwordField) {
            const usernameField = findUsernameField(form);
            
            if (usernameField) {
                detectedForms.push({
                    form: form,
                    usernameField: usernameField,
                    passwordField: passwordField
                });
                
                // Füge einen visuellen Indikator und einen Klick-Handler hinzu
                addFormIndicator(form, usernameField, passwordField);
            }
        }
    });
    
    // Suche auch nach Passwortfeldern außerhalb von Formularen (für formlose Login-Felder)
    const allPasswordFields = document.querySelectorAll('input[type="password"]');
    
    allPasswordFields.forEach((passwordField) => {
        // Überprüfe, ob das Passwortfeld bereits als Teil eines Formulars erkannt wurde
        let alreadyDetected = false;
        
        for (const formData of detectedForms) {
            if (formData.passwordField === passwordField) {
                alreadyDetected = true;
                break;
            }
        }
        
        if (!alreadyDetected) {
            // Suche nach einem potenziellen Benutzernamenfeld in der Nähe
            const possibleContainer = findParentContainer(passwordField);
            let usernameField = null;
            
            if (possibleContainer) {
                usernameField = findUsernameFieldInContainer(possibleContainer, passwordField);
                
                if (usernameField) {
                    detectedForms.push({
                        form: possibleContainer,
                        usernameField: usernameField,
                        passwordField: passwordField
                    });
                    
                    // Füge einen visuellen Indikator und einen Klick-Handler hinzu
                    addFormIndicator(possibleContainer, usernameField, passwordField);
                }
            }
        }
    });
    
    console.log(`Erkannte Login-Formulare: ${detectedForms.length}`);
    return detectedForms.length;
}

// Hilfsfunktion: Finde den gemeinsamen Eltern-Container für formlose Login-Felder
function findParentContainer(element, maxDepth = 4) {
    let current = element;
    let depth = 0;
    
    while (current && depth < maxDepth) {
        // Suche nach gängigen Container-Klassen oder IDs
        if (current.classList && (
            current.classList.contains('login') ||
            current.classList.contains('signin') ||
            current.classList.contains('form') ||
            current.classList.contains('login-form') ||
            current.classList.contains('auth') ||
            current.id && (
                current.id.includes('login') ||
                current.id.includes('signin') ||
                current.id.includes('auth')
            )
        )) {
            return current;
        }
        
        // Prüfe, ob dieser Container andere typische Formular-Elemente enthält
        if (current.querySelectorAll('input, button').length >= 3) {
            return current;
        }
        
        current = current.parentElement;
        depth++;
    }
    
    // Wenn kein spezifischer Container gefunden wurde, gib den direkten Elternteil zurück
    if (element.parentElement) {
        return element.parentElement;
    }
    
    return null;
}

// Hilfsfunktion: Suche nach einem Benutzernamenfeld in einem Container
function findUsernameFieldInContainer(container, passwordField) {
    const inputFields = container.querySelectorAll('input');
    
    // Suche nach typischen Benutzernamenfeldern
    for (const field of inputFields) {
        if (field === passwordField) continue; // Überspringe das Passwortfeld
        
        if (isLikelyUsernameField(field)) {
            return field;
        }
    }
    
    // Wenn kein eindeutiges Feld gefunden wurde, nimm das Eingabefeld vor dem Passwortfeld
    const inputs = Array.from(inputFields);
    const passwordIndex = inputs.indexOf(passwordField);
    
    if (passwordIndex > 0) {
        return inputs[passwordIndex - 1];
    }
    
    return null;
}

// Hilfsfunktion: Prüft, ob ein Feld wahrscheinlich ein Benutzernamenfeld ist
function isLikelyUsernameField(field) {
    const type = field.type && field.type.toLowerCase();
    const name = field.name && field.name.toLowerCase();
    const id = field.id && field.id.toLowerCase();
    const placeholder = field.placeholder && field.placeholder.toLowerCase();
    const autocomplete = field.getAttribute('autocomplete');
    
    // Typische Attribute für Benutzernamenfelder
    if (type === 'email' || type === 'text') {
        if (name && (
            name.includes('email') ||
            name.includes('user') ||
            name.includes('login') ||
            name.includes('name') ||
            name.includes('account')
        )) {
            return true;
        }
        
        if (id && (
            id.includes('email') ||
            id.includes('user') ||
            id.includes('login') ||
            id.includes('name') ||
            id.includes('account')
        )) {
            return true;
        }
        
        if (placeholder && (
            placeholder.includes('email') ||
            placeholder.includes('user') ||
            placeholder.includes('login') ||
            placeholder.includes('name') ||
            placeholder.includes('account')
        )) {
            return true;
        }
        
        if (autocomplete && (
            autocomplete === 'username' ||
            autocomplete === 'email'
        )) {
            return true;
        }
    }
    
    return false;
}

// Hilfsfunktion: Fügt einen visuellen Indikator zum Formular hinzu
function addFormIndicator(formElement, usernameField, passwordField) {
    // Erstelle einen Button für das automatische Ausfüllen
    const autofillButton = document.createElement('button');
    autofillButton.textContent = '🔑 Autofill';
    autofillButton.style.cssText = `
        position: absolute;
        z-index: 10000;
        background-color: #4285f4;
        color: white;
        border: none;
        border-radius: 4px;
        padding: 5px 10px;
        font-size: 12px;
        cursor: pointer;
        opacity: 0.8;
        transition: opacity 0.3s;
    `;
    
    // Verstecke den Button standardmäßig
    autofillButton.style.display = 'none';
    
    // Zeige den Button beim Hovern über das Benutzernamen- oder Passwortfeld
    usernameField.addEventListener('mouseenter', () => {
        positionButton(autofillButton, usernameField);
        autofillButton.style.display = 'block';
    });
    
    passwordField.addEventListener('mouseenter', () => {
        positionButton(autofillButton, passwordField);
        autofillButton.style.display = 'block';
    });
    
    // Verstecke den Button, wenn die Maus das Feld verlässt
    usernameField.addEventListener('mouseleave', () => {
        setTimeout(() => {
            if (!isMouseOverElement(autofillButton)) {
                autofillButton.style.display = 'none';
            }
        }, 500);
    });
    
    passwordField.addEventListener('mouseleave', () => {
        setTimeout(() => {
            if (!isMouseOverElement(autofillButton)) {
                autofillButton.style.display = 'none';
            }
        }, 500);
    });
    
    // Verstecke den Button, wenn die Maus den Button verlässt
    autofillButton.addEventListener('mouseleave', () => {
        setTimeout(() => {
            if (!isMouseOverElement(usernameField) && !isMouseOverElement(passwordField)) {
                autofillButton.style.display = 'none';
            }
        }, 500);
    });
    
    // Klick-Handler für das automatische Ausfüllen
    autofillButton.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        
        // Hole den Domain-Namen
        const domain = window.location.hostname;
        
        // Sende Anfrage zum Abrufen passender Anmeldedaten
        chrome.runtime.sendMessage({
            action: 'getMatchingCredentials',
            domain: domain
        }, (response) => {
            if (response && response.credentials && response.credentials.length > 0) {
                if (response.credentials.length === 1) {
                    // Wenn nur ein Datensatz vorhanden ist, fülle direkt aus
                    fillCredentials(response.credentials[0]);
                } else {
                    // Wenn mehrere Datensätze vorhanden sind, zeige eine Auswahl an
                    showCredentialSelector(response.credentials, formElement, usernameField, passwordField);
                }
            } else {
                // Keine passenden Anmeldedaten gefunden
                showNoCredentialsMessage(formElement);
            }
        });
    });
    
    // Füge den Button zum DOM hinzu
    document.body.appendChild(autofillButton);
}

// Hilfsfunktion: Prüft, ob die Maus über einem Element ist
function isMouseOverElement(element) {
    const rect = element.getBoundingClientRect();
    const mouseX = event.clientX;
    const mouseY = event.clientY;
    
    return (
        mouseX >= rect.left &&
        mouseX <= rect.right &&
        mouseY >= rect.top &&
        mouseY <= rect.bottom
    );
}

// Hilfsfunktion: Positioniert den Autofill-Button in der Nähe des Eingabefelds
function positionButton(button, inputField) {
    const rect = inputField.getBoundingClientRect();
    button.style.top = `${rect.top + window.scrollY - 30}px`;
    button.style.left = `${rect.right + window.scrollX - 80}px`;
}

// Hilfsfunktion: Zeigt eine Meldung, wenn keine Anmeldedaten gefunden wurden
function showNoCredentialsMessage(formElement) {
    const messageDiv = document.createElement('div');
    messageDiv.textContent = 'Keine gespeicherten Anmeldedaten für diese Seite gefunden.';
    messageDiv.style.cssText = `
        position: absolute;
        z-index: 10001;
        background-color: #f8d7da;
        color: #721c24;
        border: 1px solid #f5c6cb;
        border-radius: 4px;
        padding: 10px;
        font-size: 14px;
        max-width: 300px;
        text-align: center;
    `;
    
    // Positioniere die Meldung über dem Formular
    const rect = formElement.getBoundingClientRect();
    messageDiv.style.top = `${rect.top + window.scrollY - 50}px`;
    messageDiv.style.left = `${rect.left + window.scrollX + rect.width/2 - 150}px`;
    
    // Füge die Meldung zum DOM hinzu
    document.body.appendChild(messageDiv);
    
    // Entferne die Meldung nach 3 Sekunden
    setTimeout(() => {
        document.body.removeChild(messageDiv);
    }, 3000);
}

// Hilfsfunktion: Zeigt einen Auswahldialog für mehrere Anmeldedaten
function showCredentialSelector(credentials, formElement, usernameField, passwordField) {
    // Erstelle einen Container für die Auswahl
    const selectorDiv = document.createElement('div');
    selectorDiv.style.cssText = `
        position: absolute;
        z-index: 10001;
        background-color: white;
        border: 1px solid #ccc;
        border-radius: 4px;
        padding: 10px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.2);
        max-width: 300px;
        max-height: 400px;
        overflow-y: auto;
    `;
    
    // Titel
    const title = document.createElement('h3');
    title.textContent = 'Wähle Anmeldedaten';
    title.style.cssText = `
        margin-top: 0;
        margin-bottom: 10px;
        font-size: 16px;
        color: #333;
    `;
    selectorDiv.appendChild(title);
    
    // Erstelle Elemente für jede Anmeldeoption
    credentials.forEach(cred => {
        const credDiv = document.createElement('div');
        credDiv.style.cssText = `
            padding: 8px;
            margin-bottom: 5px;
            border: 1px solid #eee;
            border-radius: 4px;
            cursor: pointer;
            transition: background-color 0.2s;
        `;
        
        credDiv.innerHTML = `
            <div><strong>${cred.Service}</strong></div>
            <div style="color: #666;">${cred.Username}</div>
        `;
        
        // Hover-Effekt
        credDiv.addEventListener('mouseenter', () => {
            credDiv.style.backgroundColor = '#f0f7ff';
        });
        
        credDiv.addEventListener('mouseleave', () => {
            credDiv.style.backgroundColor = 'white';
        });
        
        // Klick-Handler
        credDiv.addEventListener('click', () => {
            fillCredentials(cred);
            document.body.removeChild(selectorDiv);
        });
        
        selectorDiv.appendChild(credDiv);
    });
    
    // Schließen-Button
    const closeButton = document.createElement('button');
    closeButton.textContent = 'Schließen';
    closeButton.style.cssText = `
        width: 100%;
        padding: 8px;
        margin-top: 10px;
        background-color: #f2f2f2;
        border: 1px solid #ccc;
        border-radius: 4px;
        cursor: pointer;
    `;
    
    closeButton.addEventListener('click', () => {
        document.body.removeChild(selectorDiv);
    });
    
    selectorDiv.appendChild(closeButton);
    
    // Positioniere den Auswahldialog in der Nähe des Formulars
    const rect = formElement.getBoundingClientRect();
    selectorDiv.style.top = `${rect.top + window.scrollY}px`;
    selectorDiv.style.left = `${rect.left + window.scrollX}px`;
    
    // Füge den Auswahldialog zum DOM hinzu
    document.body.appendChild(selectorDiv);
    
    // Schließen des Dialogs beim Klicken außerhalb
    document.addEventListener('click', function closeSelector(e) {
        if (!selectorDiv.contains(e.target)) {
            document.body.removeChild(selectorDiv);
            document.removeEventListener('click', closeSelector);
        }
    });
}

// Hilfsfunktionen für das Formularhandling
function findUsernameField(form) {
    const usernameSelectors = [
        'input[type="email"]',
        'input[name*="email"]',
        'input[name*="user"]',
        'input[name*="login"]',
        'input[id*="email"]',
        'input[id*="user"]',
        'input[id*="login"]',
        'input[autocomplete="username"]',
        'input[autocomplete="email"]',
        'input[placeholder*="email" i]',
        'input[placeholder*="benutzer" i]',
        'input[placeholder*="user" i]',
        'input[placeholder*="login" i]'
    ];
    
    for (const selector of usernameSelectors) {
        const field = form.querySelector(selector);
        if (field) return field;
    }
    
    // Fallback: Das erste Input-Feld, das kein Passwort ist
    const inputs = form.querySelectorAll('input:not([type="password"]):not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="checkbox"]):not([type="radio"])');
    if (inputs.length > 0) {
        return inputs[0];
    }
    
    return null;
}

function findPasswordField(form) {
    return form.querySelector('input[type="password"]');
}

function fillCredentials(data, sendResponse) {
    console.log('Versuche Anmeldedaten auszufüllen:', data);
    
    let filled = false;
    
    // Zuerst in den erkannten Formularen suchen
    for (const formData of detectedForms) {
        if (formData.usernameField && formData.passwordField) {
            formData.usernameField.value = data.Username;
            formData.usernameField.dispatchEvent(new Event('input', { bubbles: true }));
            formData.usernameField.dispatchEvent(new Event('change', { bubbles: true }));
            
            formData.passwordField.value = data.Password;
            formData.passwordField.dispatchEvent(new Event('input', { bubbles: true }));
            formData.passwordField.dispatchEvent(new Event('change', { bubbles: true }));
            
            filled = true;
            
            // Optional: Autofocus auf Submit-Button oder automatisches Absenden
            const submitButton = findSubmitButton(formData.form);
            if (submitButton) {
                // Fokussiere den Submit-Button, aber sende das Formular nicht automatisch ab
                submitButton.focus();
            }
            
            break;
        }
    }
    
    // Wenn kein erkanntes Formular gefüllt wurde, versuche alle relevanten Felder zu finden
    if (!filled) {
        const usernameFields = document.querySelectorAll('input[type="email"], input[name*="email"], input[name*="user"], input[name*="login"], input[id*="email"], input[id*="user"], input[id*="login"], input[autocomplete="username"], input[autocomplete="email"]');
        const passwordFields = document.querySelectorAll('input[type="password"]');
        
        if (usernameFields.length > 0 && passwordFields.length > 0) {
            // Fülle das erste gefundene Paar aus
            usernameFields[0].value = data.Username;
            usernameFields[0].dispatchEvent(new Event('input', { bubbles: true }));
            usernameFields[0].dispatchEvent(new Event('change', { bubbles: true }));
            
            passwordFields[0].value = data.Password;
            passwordFields[0].dispatchEvent(new Event('input', { bubbles: true }));
            passwordFields[0].dispatchEvent(new Event('change', { bubbles: true }));
            
            filled = true;
            
            // Optional: Fokussiere den Submit-Button
            const form = findContainingForm(passwordFields[0]);
            if (form) {
                const submitButton = findSubmitButton(form);
                if (submitButton) {
                    submitButton.focus();
                }
            }
        }
    }
    
    // Sende eine Antwort zurück, wenn die Funktion über einen Message-Listener aufgerufen wurde
    if (sendResponse) {
        sendResponse({ success: filled });
    }
    
    return filled;
}

// Hilfsfunktion: Findet das Formular, das ein Element enthält
function findContainingForm(element) {
    let current = element;
    while (current) {
        if (current.tagName === 'FORM') {
            return current;
        }
        current = current.parentElement;
    }
    return null;
}

// Hilfsfunktion: Findet den Submit-Button in einem Formular
function findSubmitButton(form) {
    // Typische Submit-Buttons
    const submitSelectors = [
        'input[type="submit"]',
        'button[type="submit"]',
        'button[name*="login"]',
        'button[id*="login"]',
        'button[name*="signin"]',
        'button[id*="signin"]',
        'input[value*="Login" i]',
        'input[value*="Anmelden" i]',
        'input[value*="Sign in" i]',
        'button:contains("Login")',
        'button:contains("Anmelden")',
        'button:contains("Sign in")'
    ];
    
    for (const selector of submitSelectors) {
        try {
            const button = form.querySelector(selector);
            if (button) return button;
        } catch (e) {
            // Manche :contains Selektoren werden nicht unterstützt
            continue;
        }
    }
    
    // Fallback: Alle Buttons im Formular
    const buttons = form.querySelectorAll('button, input[type="button"], input[type="submit"]');
    if (buttons.length > 0) {
        return buttons[buttons.length - 1]; // Meistens ist der letzte Button der Submit-Button
    }
    
    return null;
}