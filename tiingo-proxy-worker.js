// ChartLens proxy - Cloudflare Worker (ES module). Provider: Tiingo (free plan, IEX feed).
// Secret variable required: TIINGO_TOKEN   (Settings > Variables and Secrets > type "Secret")
// Secret variable for earnings (Phase 6, optional): ALPHAVANTAGE_KEY   (free key from alphavantage.co, 25 requests per day)
// Optional plain variable: ALLOWED_ORIGINS  (comma-separated, replaces the default list below)
// Routes: /health  /snapshots  /bars  /asset  /earnings-history
// Responses keep the Alpaca-style shapes so later phases need no change in index.html.

var DEFAULT_ORIGINS = ['https://gerser136.github.io', 'http://localhost:8765', 'http://127.0.0.1:8765'];
var MAX_SYMBOLS = 40;      // per request (Workers free plan allows 50 sub-requests per call)
var SNAP_CHUNK = 25;       // symbols per upstream call
var PAR = 8;               // simultaneous upstream calls
var TTL = { snap: 60, daily: 21600, intraday: 120, asset: 43200, earn: 43200 };  // seconds
var SYM_RE = /^[A-Z0-9][A-Z0-9-]{0,9}$/;
var mem = new Map();       // best-effort cache, lives as long as the Worker instance

function origins(env) {
  return env && env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',').map(function (s) { return s.trim(); }) : DEFAULT_ORIGINS;
}
function corsHeaders(req, env) {
  var list = origins(env), o = req.headers.get('Origin');
  return {
    'Access-Control-Allow-Origin': o && list.indexOf(o) >= 0 ? o : list[0],
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
}
function send(body, status, cors) {
  var h = Object.assign({ 'Content-Type': 'application/json' }, cors);
  return new Response(JSON.stringify(body), { status: status || 200, headers: h });
}
function fail(code, status) { var e = new Error(code); e.code = code; e.status = status; return e; }

async function memo(key, ttl, fn) {
  var hit = mem.get(key);
  if (hit && hit.exp > Date.now()) return hit.val;
  var val = await fn();
  mem.set(key, { val: val, exp: Date.now() + ttl * 1000 });
  if (mem.size > 600) mem.delete(mem.keys().next().value);
  return val;
}
async function pool(items, n, fn) {
  var out = [], i = 0;
  async function w() { while (i < items.length) { var k = i++; out[k] = await fn(items[k]); } }
  var workers = [];
  for (var j = 0; j < Math.min(n, items.length); j++) workers.push(w());
  await Promise.all(workers);
  return out;
}
function chunk(a, n) { var r = []; for (var i = 0; i < a.length; i += n) r.push(a.slice(i, i + n)); return r; }

// Tiingo writes BRK-B; the page may send BRK.B. Keep the caller's spelling in the answer.
function parseSymbols(url) {
  var raw = (url.searchParams.get('symbols') || url.searchParams.get('symbol') || '').toUpperCase().split(',');
  var seen = {}, out = [];
  raw.forEach(function (s) {
    s = s.trim();
    var tg = s.replace(/\./g, '-');
    if (s && SYM_RE.test(tg) && !seen[s]) { seen[s] = 1; out.push({ orig: s, tg: tg }); }
  });
  if (!out.length) throw fail('bad_request', 400);
  if (out.length > MAX_SYMBOLS) throw fail('too_many_symbols', 400);
  return out;
}

async function tiingo(env, path, params) {
  if (!env.TIINGO_TOKEN) throw fail('server_not_configured', 500);
  var qs = new URLSearchParams(params || {}).toString();
  var res = await fetch('https://api.tiingo.com' + path + (qs ? '?' + qs : ''), {
    headers: { 'Authorization': 'Token ' + env.TIINGO_TOKEN, 'Content-Type': 'application/json' }
  });
  if (res.status === 429) throw fail('rate_limited', 429);
  if (res.status === 401 || res.status === 403) throw fail('upstream_auth', 502);
  if (res.status === 404) return null;
  if (!res.ok) throw fail('upstream_' + res.status, 502);
  return res.json();
}
function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

async function snapshots(env, syms) {
  var out = {};
  await pool(chunk(syms, SNAP_CHUNK), PAR, async function (c) {
    var list = c.map(function (x) { return x.tg; }).join(',');
    var rows = await memo('snap:' + list, TTL.snap, function () { return tiingo(env, '/iex', { tickers: list }); });
    var byTg = {};
    (rows || []).forEach(function (r) { if (r && r.ticker) byTg[String(r.ticker).toUpperCase()] = r; });
    c.forEach(function (x) {
      var r = byTg[x.tg];
      if (!r) return;
      var p = [r.tngoLast, r.last, r.mid].map(num).filter(function (v) { return v !== null; })[0];
      if (p === undefined) return;
      out[x.orig] = {
        latestTrade: { p: p, t: r.lastSaleTimeStamp || r.timestamp || null },
        dailyBar: { o: num(r.open), h: num(r.high), l: num(r.low), c: p, v: num(r.volume), t: r.timestamp || null },
        prevDailyBar: { c: num(r.prevClose) }
      };
    });
  });
  return out;
}

async function bars(env, syms, url) {
  var tf = url.searchParams.get('timeframe') || '1Day';
  var start = url.searchParams.get('start');
  var limit = Math.min(parseInt(url.searchParams.get('limit'), 10) || 1000, 10000);
  if (['1Day', '5Min', '15Min'].indexOf(tf) < 0) throw fail('bad_timeframe', 400);
  if (!start) start = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw fail('bad_start', 400);
  var result = {}, errors = {};
  await pool(syms, PAR, async function (x) {
    try {
      var rows;
      if (tf === '1Day') {
        rows = await memo('d:' + x.tg + ':' + start, TTL.daily, function () {
          return tiingo(env, '/tiingo/daily/' + x.tg + '/prices', { startDate: start });
        });
        result[x.orig] = (rows || []).map(function (r) { return { t: r.date, o: r.open, h: r.high, l: r.low, c: r.close, v: r.volume }; }).slice(-limit);
      } else {
        var freq = tf === '5Min' ? '5min' : '15min';
        rows = await memo('i:' + x.tg + ':' + freq + ':' + start, TTL.intraday, function () {
          return tiingo(env, '/iex/' + x.tg + '/prices', { startDate: start, resampleFreq: freq, columns: 'open,high,low,close,volume', afterHours: 'true' });
        });
        result[x.orig] = (rows || []).map(function (r) { return { t: r.date, o: r.open, h: r.high, l: r.low, c: r.close, v: r.volume }; }).slice(-limit);
      }
    } catch (e) {
      errors[x.orig] = e.code || 'upstream_error';
    }
  });
  return { bars: result, errors: errors };
}

async function assets(env, syms) {
  var out = {};
  await pool(syms, PAR, async function (x) {
    var m = await memo('a:' + x.tg, TTL.asset, function () { return tiingo(env, '/tiingo/daily/' + x.tg); });
    if (m) out[x.orig] = { exchange: m.exchangeCode || null, name: m.name || null };
  });
  return out;
}


// ---- Earnings (Phase 6): Alpha Vantage free plan. History = function EARNINGS (one request per ticker),
// upcoming dates = function EARNINGS_CALENDAR for all companies (one request, shared by every ticker). Both cached 12 h.
// Revenue is not available on this source: revAct / revEst stay null (a Finviz source can fill them later).
async function avText(env, params){
  if (!env.ALPHAVANTAGE_KEY) throw fail('av_key_missing', 500);
  var qs = new URLSearchParams(Object.assign({}, params, { apikey: env.ALPHAVANTAGE_KEY })).toString();
  var res = await fetch('https://www.alphavantage.co/query?' + qs);
  if (!res.ok) throw fail('upstream_' + res.status, 502);
  var text = await res.text();
  if (text.charAt(0) === '{'){
    var j; try { j = JSON.parse(text); } catch(e){ throw fail('upstream_bad_json', 502); }
    var msg = j.Information || j.Note || '';
    if (msg){ var limited = /rate limit|per day|per minute|call frequency|spreading/i.test(msg); throw fail(limited ? 'av_rate_limited' : 'av_auth', limited ? 429 : 502); }
  }
  return text;
}
function numAV(v){ if (v === undefined || v === null || v === 'None' || v === '') return null; var n = parseFloat(v); return isFinite(n) ? n : null; }
function avTime(s){ s = String(s || '').toLowerCase(); if (/pre|before|bmo/.test(s)) return 'bmo'; if (/post|after|amc/.test(s)) return 'amc'; return ''; }
function csvRows(text){
  var rows = [], row = [], f = '', q = false;
  for (var i = 0; i < text.length; i++){
    var c = text[i];
    if (q){ if (c === '"'){ if (text[i + 1] === '"'){ f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ','){ row.push(f); f = ''; }
    else if (c === '\n'){ row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length){ row.push(f); rows.push(row); }
  return rows;
}
function parseCalendar(text){
  var rows = csvRows(text), head = (rows.shift() || []).map(function (h) { return h.trim(); });
  var iS = head.indexOf('symbol'), iD = head.indexOf('reportDate'), iF = head.indexOf('fiscalDateEnding'), iE = head.indexOf('estimate'), iT = head.indexOf('timeOfTheDay');
  if (iS < 0 || iD < 0) throw fail('upstream_bad_calendar', 502);
  var out = {};
  rows.forEach(function (r) {
    var s = (r[iS] || '').trim().toUpperCase();
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(r[iD] || '')) return;
    (out[s] = out[s] || []).push({ date: r[iD], fiscal: iF >= 0 ? r[iF] : null, epsEst: iE >= 0 ? numAV(r[iE]) : null, time: iT >= 0 ? avTime(r[iT]) : '' });
  });
  Object.keys(out).forEach(function (s) { out[s].sort(function (a, b) { return a.date < b.date ? -1 : 1; }); });
  return out;
}
async function earnings(env, syms){
  var x = syms[0];
  var hist = await memo('eh:' + x.tg, TTL.earn, async function () {
    var j; try { j = JSON.parse(await avText(env, { function: 'EARNINGS', symbol: x.tg })); } catch(e){ if (e.code) throw e; throw fail('upstream_bad_json', 502); }
    return j['Error Message'] ? { quarterlyEarnings: [] } : j;
  });
  var reports = (hist.quarterlyEarnings || []).map(function (q) {
    var act = numAV(q.reportedEPS), est = numAV(q.estimatedEPS), sp = numAV(q.surprisePercentage);
    if (sp === null && act !== null && est) sp = (act - est) / Math.abs(est) * 100;
    return { date: q.reportedDate, fiscal: q.fiscalDateEnding || null, time: avTime(q.reportTime), epsAct: act, epsEst: est, surprisePct: sp === null ? null : Math.round(sp * 100) / 100, revAct: null, revEst: null };
  }).filter(function (r) { return /^\d{4}-\d{2}-\d{2}$/.test(r.date || ''); })
    .sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 16);
  var next = null;
  try {
    var cal = await memo('cal', TTL.earn, async function () { return parseCalendar(await avText(env, { function: 'EARNINGS_CALENDAR', horizon: '3month' })); });
    var today = new Date().toISOString().slice(0, 10);
    next = (cal[x.tg] || []).filter(function (r) { return r.date >= today; })[0] || null;
  } catch(e){ next = null; }   // the history is still useful without the calendar
  return { symbol: x.orig, source: 'alphavantage', reports: reports, next: next };
}

export default {
  async fetch(req, env) {
    var cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    var o = req.headers.get('Origin');
    if (o && origins(env).indexOf(o) < 0) return send({ error: 'forbidden_origin' }, 403, cors);
    if (req.method !== 'GET') return send({ error: 'method_not_allowed' }, 405, cors);
    var url = new URL(req.url);
    try {
      if (url.pathname === '/health') return send({ ok: true, provider: 'tiingo', tokenSet: !!env.TIINGO_TOKEN }, 200, cors);
      if (url.pathname === '/snapshots') return send(await snapshots(env, parseSymbols(url)), 200, cors);
      if (url.pathname === '/bars') return send(await bars(env, parseSymbols(url), url), 200, cors);
      if (url.pathname === '/asset') return send(await assets(env, parseSymbols(url)), 200, cors);
      if (url.pathname === '/earnings-history') return send(await earnings(env, parseSymbols(url)), 200, cors);
      return send({ error: 'not_found' }, 404, cors);
    } catch (e) {
      return send({ error: e.code || 'worker_error' }, e.status || 500, cors);
    }
  }
};
