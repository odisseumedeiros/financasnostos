// POST/GET /api/push-cron — chamado de hora em hora pelo pg_cron do Supabase (Authorization: Bearer NOTIFY_SECRET).
// Envia às inscrições cuja hora LOCAL (no fuso do aparelho) está entre as escolhidas (padrão 10h, 16h e 20h).
import { route, fail, safeEqual } from './_lib/http.js';
import { select, upsert } from './_lib/supa.js';
import { send, summary, localNow } from './_lib/push.js';

export default route(['GET', 'POST'], async (req, res) => {
  if (!safeEqual((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), process.env.NOTIFY_SECRET)) throw fail(401, 'secret');
  const now = new Date(), t0 = Date.now(); let sent = 0, skipped = 0;
  for (const s of await select('push_subs', 'select=*')) {
    if (Date.now() - t0 > 50000) break;
    const { hour } = localNow(s.tz, now);
    if (!(s.hours || [10, 16, 20]).includes(hour)) { skipped++; continue; }
    if (s.last_sent_at && now - new Date(s.last_sent_at) < 50 * 60000) { skipped++; continue; } // já enviou nesta hora
    try {
      const ok = await send(s, await summary(s.user_id, s.cfg, s.tz, hour));
      if (ok) { sent++; await upsert('push_subs', [{ ...s, last_sent_at: now.toISOString() }], 'endpoint'); }
    } catch (e) { console.error('push-cron', e.message); }
  }
  res.json({ ok: true, sent, skipped });
});
