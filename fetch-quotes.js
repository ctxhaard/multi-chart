/**
 * fetch-quotes.js  (ESM, nessuna dipendenza esterna)
 * Chiama direttamente l'API di Yahoo Finance via fetch built-in di Node.js 18+
 *
 * Utilizzo:
 *   node fetch-quotes.js           -> aggiorna i dati mancanti
 *   node fetch-quotes.js --force   -> riscarica tutto (ultimo mese)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import TICKERS from './tickers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUOTATIONS_DIR = path.join(__dirname, 'quotations');
const DAYS_TO_KEEP  = 35;   // giorni da mantenere
const LOOKBACK_DAYS = 45;   // giorni calendario (~30 trading days)
const DELAY_MS      = 400;  // pausa tra richieste (ms)

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// ── Yahoo Finance fetcher ─────────────────────────────────────────────────────

let _cookie = null;
let _crumb  = null;

async function initYahoo() {
  if (_crumb) return;

  // Ottieni cookie da fc.yahoo.com
  const r1 = await fetch('https://fc.yahoo.com', {
    redirect: 'follow',
    headers: { 'User-Agent': UA, 'Accept': '*/*' },
  });
  const setCookies = r1.headers.getSetCookie ? r1.headers.getSetCookie() : [];
  _cookie = setCookies.join('; ');
  if (!_cookie) {
    // fallback: prova a prendere il singolo header
    _cookie = r1.headers.get('set-cookie') || '';
  }

  // Ottieni crumb
  const r2 = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', {
    headers: { 'User-Agent': UA, 'Cookie': _cookie },
  });
  _crumb = (await r2.text()).trim();

  if (!_crumb || _crumb.includes('<')) {
    throw new Error('Impossibile ottenere il crumb da Yahoo Finance. Controlla la connessione.');
  }
  console.log(`  Yahoo Finance autenticato (crumb: ${_crumb.substring(0, 8)}...)\n`);
}

async function fetchHistory(symbol, period1, period2) {
  await initYahoo();

  const p1 = Math.floor(new Date(period1).getTime() / 1000);
  const p2 = Math.floor(new Date(period2 + 'T23:59:59').getTime() / 1000);

  const url =
    `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?period1=${p1}&period2=${p2}&interval=1d&events=history` +
    `&includeAdjustedClose=true&crumb=${encodeURIComponent(_crumb)}`;

  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Cookie': _cookie, 'Accept': 'application/json' },
  });

  if (res.status === 401 || res.status === 403) {
    // crumb scaduto: reimposta e riprova una volta
    _crumb = null;
    _cookie = null;
    return fetchHistory(symbol, period1, period2);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const data = await res.json();
  const chart = data?.chart?.result?.[0];
  if (!chart) {
    const errMsg = data?.chart?.error?.description || 'Nessun dato';
    throw new Error(errMsg);
  }

  const timestamps = chart.timestamp || [];
  const quote      = chart.indicators?.quote?.[0] || {};
  const adjCloses  = chart.indicators?.adjclose?.[0]?.adjclose || [];

  return timestamps
    .map((ts, i) => ({
      date:     new Date(ts * 1000),
      close:    quote.close?.[i],
      adjClose: adjCloses[i] ?? quote.close?.[i],
    }))
    .filter(d => d.adjClose != null && !isNaN(d.adjClose));
}

// ── Utilita' ──────────────────────────────────────────────────────────────────

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function dateStr(d) {
  return d.toISOString().split('T')[0];
}

function addDays(d, n) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function getExistingDates() {
  ensureDir(QUOTATIONS_DIR);
  return new Set(
    fs.readdirSync(QUOTATIONS_DIR)
      .filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .map(f => f.replace('.json', ''))
  );
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// ── Logica principale ─────────────────────────────────────────────────────────

export async function fetchQuotes({ force = false } = {}) {
  ensureDir(QUOTATIONS_DIR);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const period1Date = addDays(today, -LOOKBACK_DAYS);
  const period1     = dateStr(period1Date);
  const period2     = dateStr(today);

  const existingDates = force ? new Set() : getExistingDates();

  // Calcola giorni feriali nell'intervallo
  const targetDates = [];
  let cur = new Date(period1Date);
  while (cur <= today) {
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) targetDates.push(dateStr(cur));
    cur = addDays(cur, 1);
  }

  const missingDates = targetDates.filter(d => !existingDates.has(d));

  if (missingDates.length === 0) {
    console.log('Tutti i dati sono aggiornati.');
    return { fetched: 0, errors: 0 };
  }

  console.log(`Date mancanti: ${missingDates.length} (da ${missingDates[0]} a ${missingDates.at(-1)})`);
  console.log(`Titoli: ${TICKERS.length}`);
  console.log('');

  // Struttura raccolta: data -> ticker -> { adjClose, currency }
  const collected = {};
  missingDates.forEach(d => { collected[d] = {}; });

  let ok = 0, errors = 0;

  for (let i = 0; i < TICKERS.length; i++) {
    const t   = TICKERS[i];
    const tag = `[${String(i + 1).padStart(2)}/${TICKERS.length}]`;
    process.stdout.write(`  ${tag} ${t.ticker.padEnd(12)} ${t.name.substring(0, 28).padEnd(28)} ... `);

    try {
      const history = await fetchHistory(t.ticker, period1, period2);

      let saved = 0;
      for (const day of history) {
        // Normalizza al giorno locale (evita shift timezone)
        const d = new Date(day.date);
        d.setHours(12, 0, 0, 0);
        const ds = dateStr(d);
        if (collected[ds] !== undefined) {
          collected[ds][t.ticker] = {
            adjClose: +day.adjClose.toFixed(6),
            currency: t.currency,
          };
          saved++;
        }
      }
      console.log(`OK (${saved} giorni)`);
      ok++;
    } catch (err) {
      console.log(`ERRORE: ${err.message}`);
      errors++;
    }

    await sleep(DELAY_MS);
  }

  // Salva / aggiorna file giornalieri
  let savedFiles = 0;
  for (const [date, prices] of Object.entries(collected)) {
    if (Object.keys(prices).length === 0) continue;

    const filePath = path.join(QUOTATIONS_DIR, `${date}.json`);
    let existing = {};
    if (fs.existsSync(filePath)) {
      try { existing = JSON.parse(fs.readFileSync(filePath, 'utf8')).prices || {}; } catch (_) {}
    }
    const merged = { ...existing, ...prices };
    fs.writeFileSync(filePath, JSON.stringify({ date, prices: merged }, null, 2), 'utf8');
    savedFiles++;
  }

  console.log(`\nSalvati ${savedFiles} file. OK: ${ok}, Errori: ${errors}.`);
  removeOldFiles();
  return { fetched: savedFiles, errors };
}

function removeOldFiles() {
  const cutoff = dateStr(addDays(new Date(), -DAYS_TO_KEEP));
  const files  = fs.readdirSync(QUOTATIONS_DIR).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f));
  let removed  = 0;
  for (const f of files) {
    if (f.replace('.json', '') < cutoff) {
      fs.unlinkSync(path.join(QUOTATIONS_DIR, f));
      removed++;
    }
  }
  if (removed > 0) console.log(`Rimossi ${removed} file obsoleti.`);
}

// ── Entry point ───────────────────────────────────────────────────────────────

const force = process.argv.includes('--force');
fetchQuotes({ force })
  .then(({ errors }) => { process.exitCode = errors > 0 ? 1 : 0; })
  .catch(err => { console.error('Errore fatale:', err.message); process.exitCode = 1; });
