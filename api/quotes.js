// POST /api/quotes  (Authorization: Bearer <JWT do Supabase>)  corpo: { items: [{ id, ticker, cls }] }
// Cotação atual em R$ de ações/FIIs da B3 e de criptomoedas, para o botão "Atualizar cotações".
import { route, fail, body } from './_lib/http.js';
import { userFromReq } from './_lib/supa.js';

const NOMES = { BITCOIN: 'BTC', ETHEREUM: 'ETH', SOLANA: 'SOL', CARDANO: 'ADA', RIPPLE: 'XRP', LITECOIN: 'LTC', DOGECOIN: 'DOGE', TETHER: 'USDT' };
const get = async url => { const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error('http ' + r.status); return r.json(); };

async function price(ticker, cls) {
  const k = ticker.trim().toUpperCase(), crypto = cls === 'Cripto', sym = crypto ? (NOMES[k] || k) + '-BRL' : k + '.SA';
  try {
    const p = (await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=1d`))?.chart?.result?.[0]?.meta?.regularMarketPrice;
    if (p > 0) return p;
  } catch { /* tenta a alternativa */ }
  if (crypto) throw new Error('sem cotação');
  const p = (await get(`https://brapi.dev/api/quote/${encodeURIComponent(k)}`))?.results?.[0]?.regularMarketPrice; // alternativa para B3
  if (p > 0) return p;
  throw new Error('sem cotação');
}

export default route(['POST'], async (req, res) => {
  const user = await userFromReq(req); if (!user) throw fail(401, 'login');
  const items = (body(req).items || []).filter(i => i && typeof i.id === 'string' && typeof i.ticker === 'string' && /^[A-Za-z0-9.\- ]{1,20}$/.test(i.ticker)).slice(0, 40);
  const quotes = {}, failed = [];
  await Promise.all(items.map(async i => { try { quotes[i.id] = await price(i.ticker, i.cls); } catch { failed.push(i.id); } }));
  res.json({ quotes, failed });
});
