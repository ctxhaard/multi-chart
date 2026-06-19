# Multi-Chart Viewer

Visualizzatore locale di quotazioni giornaliere (chiusura aggiustata) per il portafoglio **Finimve Investment Plan**.

Mostra i grafici degli ultimi 30 giorni di borsa per 67 titoli (Europa, USA, Asia) in una interfaccia web interattiva, con 16 grafici per pagina e tooltip su hover.

![screenshot](viewer/screenshot.png)

---

## Funzionamento

I dati vengono scaricati da **Yahoo Finance** e salvati localmente nella cartella `quotations/` come file JSON giornalieri:

```
quotations/
  2026-06-01.json   ← tutti i 67 titoli per quel giorno
  2026-06-02.json
  ...
```

Ad ogni aggiornamento vengono scaricati **solo i giorni mancanti**; i file più vecchi di 35 giorni vengono rimossi automaticamente.

---

## Requisiti

- [Node.js](https://nodejs.org) v18 o superiore
- Connessione internet (per scaricare le quotazioni da Yahoo Finance)

---

## Avvio rapido

### Windows

```bat
start.bat
```

### Linux / macOS

```bash
chmod +x start.sh
./start.sh
```

Lo script:
1. Installa le dipendenze npm (solo la prima volta)
2. Scarica le quotazioni mancanti
3. Avvia il server su `http://localhost:3000`
4. Apre il browser automaticamente

---

## Comandi manuali

```bash
# Installa dipendenze
npm install

# Scarica quotazioni mancanti
node fetch-quotes.js

# Riscarica tutto (ultimo mese)
node fetch-quotes.js --force

# Avvia solo il server (senza scaricare)
node server.js
```

Il pulsante **Aggiorna dati** nel browser equivale a `node fetch-quotes.js`.

---

## Struttura del progetto

```
multi-chart/
├── tickers.js          # Lista titoli con ticker Yahoo Finance e valuta
├── fetch-quotes.js     # Script di download quotazioni
├── server.js           # Server Express locale (porta 3000)
├── viewer/
│   └── index.html      # Frontend HTML/CSS/JS (Chart.js)
├── quotations/         # File JSON giornalieri (escluso da git)
├── resources/          # File sorgente (es. investment plan xlsx, escluso da git)
├── start.bat           # Avvio Windows
└── start.sh            # Avvio Linux/macOS
```

---

## Titoli monitorati

| Regione | Titoli |
|---------|--------|
| 🇪🇺 Europa | 22 (Euronext, Xetra, Madrid, Milano, Zurigo, Londra, Bruxelles) |
| 🇺🇸 USA    | 25 (NYSE, NASDAQ) |
| 🌏 Asia    | 20 (Tokyo, Hong Kong, Singapore, Taiwan, Australia) |

La lista completa è in `tickers.js` ed è modificabile liberamente.

---

## API locali

Il server espone alcune API REST usate dal frontend:

| Endpoint | Metodo | Descrizione |
|----------|--------|-------------|
| `/api/tickers` | GET | Lista titoli con metadati |
| `/api/quotes`  | GET | Quotazioni aggregate per ticker |
| `/api/status`  | GET | Date disponibili e ultima data |
| `/api/fetch`   | POST | Avvia download dati mancanti |

---

## Licenza

MIT — vedi [LICENSE.md](LICENSE.md)
