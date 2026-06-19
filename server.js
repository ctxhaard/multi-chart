/**
 * server.js  (ESM)
 * Server Express locale per il Multi-Chart Viewer.
 * Avvia con: node server.js
 * Poi apri:  http://localhost:3000
 */

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { fetchQuotes } from './fetch-quotes.js';
import TICKERS from './tickers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app           = express();
const PORT          = process.env.PORT || 3000;
const QUOTATIONS_DIR = path.join(__dirname, 'quotations');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'viewer')));

// ── GET /api/tickers ──────────────────────────────────────────────────────────
app.get('/api/tickers', (_req, res) => res.json(TICKERS));

// ── GET /api/quotes ───────────────────────────────────────────────────────────
app.get('/api/quotes', (_req, res) => {
  const result = {};
  for (const t of TICKERS) result[t.ticker] = [];

  if (!fs.existsSync(QUOTATIONS_DIR)) return res.json(result);

  const files = fs.readdirSync(QUOTATIONS_DIR)
    .filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort();

  for (const file of files) {
    try {
      const { date, prices } = JSON.parse(fs.readFileSync(path.join(QUOTATIONS_DIR, file), 'utf8'));
      for (const [ticker, data] of Object.entries(prices)) {
        if (result[ticker]) result[ticker].push({ date, adjClose: data.adjClose, currency: data.currency });
      }
    } catch (err) {
      console.warn(`Attenzione: impossibile leggere ${file} - ${err.message}`);
    }
  }

  res.json(result);
});

// ── GET /api/status ───────────────────────────────────────────────────────────
app.get('/api/status', (_req, res) => {
  if (!fs.existsSync(QUOTATIONS_DIR)) return res.json({ dates: [], lastDate: null, count: 0 });
  const dates = fs.readdirSync(QUOTATIONS_DIR)
    .filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .map(f => f.replace('.json', ''))
    .sort();
  res.json({ dates, lastDate: dates.at(-1) || null, count: dates.length });
});

// ── POST /api/fetch ───────────────────────────────────────────────────────────
let fetchInProgress = false;

app.post('/api/fetch', async (req, res) => {
  if (fetchInProgress) return res.status(409).json({ error: 'Fetch gia in corso.' });
  fetchInProgress = true;
  try {
    const result = await fetchQuotes({ force: req.body?.force === true });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    fetchInProgress = false;
  }
});

app.get('/api/fetch/status', (_req, res) => res.json({ inProgress: fetchInProgress }));

// ── Avvio ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  const nFiles = fs.existsSync(QUOTATIONS_DIR)
    ? fs.readdirSync(QUOTATIONS_DIR).filter(f => f.endsWith('.json')).length
    : 0;
  console.log(`\nMulti-Chart Viewer -> http://localhost:${PORT}`);
  console.log(`Titoli: ${TICKERS.length}  |  File quotazioni: ${nFiles}`);
  if (nFiles === 0) console.log('Nessun dato. Esegui: node fetch-quotes.js\n');
});
