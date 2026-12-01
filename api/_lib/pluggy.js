// Cliente mínimo da API do Pluggy. O Client Secret só existe aqui (servidor).
const API = process.env.PLUGGY_API || 'https://api.pluggy.ai';
let cache = { key: '', exp: 0 };

async function apiKey() {
  if (cache.key && Date.now() < cache.exp) return cache.key;
  const r = await fetch(API + '/auth', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: process.env.PLUGGY_CLIENT_ID, clientSecret: process.env.PLUGGY_CLIENT_SECRET })
  });
  if (!r.ok) throw new Error('pluggy auth: HTTP ' + r.status);
  cache = { key: (await r.json()).apiKey, exp: Date.now() + 100 * 60 * 1000 }; // a chave dura 2h
  return cache.key;
}

export async function pluggy(path, { method = 'GET', body } = {}) {
  const r = await fetch(API + path, {
    method, headers: { 'Content-Type': 'application/json', 'X-API-KEY': await apiKey() }, body: body && JSON.stringify(body)
  });
  if (!r.ok) throw Object.assign(new Error(`pluggy ${method} ${path.split('?')[0]}: HTTP ${r.status}`), { code: r.status });
  return r.status === 204 ? null : r.json();
}
