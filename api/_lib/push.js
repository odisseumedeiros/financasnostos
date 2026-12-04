// Web Push: envio das notificações (chaves VAPID nas variáveis de ambiente) e resumo de pendências por usuário.
import webpush from 'web-push';
import { select, remove } from './supa.js';

let ready = false;
function setup() {
  if (ready) return;
  if (!process.env.VAPID_PUBLIC || !process.env.VAPID_PRIVATE) throw Object.assign(new Error('push não configurado'), { status: 503 });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'https://financasnostos.vercel.app', process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  ready = true;
}

// Data (yyyy-mm-dd) e hora locais no fuso do aparelho.
export function localNow(tz, d = new Date()) {
  let z = tz; try { new Intl.DateTimeFormat('en', { timeZone: z }); } catch { z = 'America/Sao_Paulo'; }
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  const hour = +new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', hour12: false }).format(d) % 24;
  return { date, hour };
}
const addDays = (s, n) => { const t = new Date(s + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const brl = v => (+v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pl = (n, s, p) => `${n} ${n === 1 ? s : p}`;

// Resumo do dia a partir dos lançamentos pendentes do usuário (mesma regra do app: despesas fora do cartão + receitas, se pedido).
export async function summary(userId, cfg, tz, hour) {
  const c = { over: true, today: true, soon: true, rec: true, ...cfg };
  const { date: hoje } = localNow(tz), d7 = addDays(hoje, 7), amanha = addDays(hoje, 1);
  const rows = await select('records', `user_id=eq.${userId}&store=eq.transactions&deleted=eq.false&data-%3E%3Estatus=eq.pending&select=data`);
  const p = rows.map(r => r.data).filter(t => t && t.date && ((t.type === 'expense' && !t.cardId) || (t.type === 'income' && c.rec)));
  const sum = l => l.reduce((s, t) => s + (+t.amount || 0), 0), pay = l => l.filter(t => t.type === 'expense');
  const od = p.filter(t => t.date < hoje), td = p.filter(t => t.date === hoje), am = p.filter(t => t.date === amanha), s7 = p.filter(t => t.date > hoje && t.date <= d7);
  const parts = [];
  if (c.over && od.length) parts.push(`${pl(od.length, 'vencido', 'vencidos')} (${brl(sum(pay(od)))})`);
  if (c.today && td.length) parts.push(`${pl(td.length, 'vence hoje', 'vencem hoje')} (${brl(sum(pay(td)))})`);
  if (hour >= 18 && c.soon && am.length) parts.push(`${pl(am.length, 'vence amanhã', 'vencem amanhã')}`);
  else if (c.soon && s7.length) parts.push(`${s7.length} nos próximos 7 dias`);
  const title = hour < 12 ? 'Bom dia ☀️' : hour < 18 ? 'Boa tarde 🌤️' : 'Boa noite 🌙';
  return { title, body: parts.length ? parts.join(' · ') : 'Tudo em dia por aqui ✅', go: 'payments' };
}

// Envia para uma inscrição; remove do banco as que o navegador já invalidou (404/410).
export async function send(sub, payload) {
  setup();
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: 'normal' });
    return true;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) await remove('push_subs', `endpoint=eq.${encodeURIComponent(sub.endpoint)}`).catch(() => {});
    else console.error('push', e.statusCode || e.message);
    return false;
  }
}
