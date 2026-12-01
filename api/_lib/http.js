// Utilitários comuns das funções /api.
import { timingSafeEqual } from 'node:crypto';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function safeEqual(a = '', b = '') {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

// Envolve o handler: valida método, captura erros e nunca devolve detalhes internos ao navegador.
export const route = (methods, fn) => async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!methods.includes(req.method)) { res.setHeader('Allow', methods.join(', ')); return res.status(405).json({ error: 'method' }); }
  try { await fn(req, res); }
  catch (e) {
    if (e?.status) return res.status(e.status).json({ error: e.message });
    console.error(req.url, e); // aparece só nos logs do Vercel
    res.status(500).json({ error: 'internal' });
  }
};
export const fail = (status, message) => Object.assign(new Error(message), { status });
export const body = req => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body) || {};
