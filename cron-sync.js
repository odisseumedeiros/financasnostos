// GET /api/cron-sync — rede de segurança diária (o Vercel envia Authorization: Bearer CRON_SECRET).
import { route, fail, safeEqual } from './_lib/http.js';
import { select } from './_lib/supa.js';
import { syncItem } from './_lib/sync.js';

export default route(['GET'], async (req, res) => {
  if (!safeEqual((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), process.env.CRON_SECRET)) throw fail(401, 'secret');
  const t0 = Date.now(); let ok = 0, err = 0;
  for (const it of await select('bank_items', 'select=item_id&order=last_sync_at.asc.nullsfirst')) {
    if (Date.now() - t0 > 50000) break; // respeita o limite de 60 s; o resto fica para o próximo ciclo
    try { await syncItem(it.item_id); ok++; } catch (e) { err++; console.error('cron', it.item_id.slice(0, 8), e.message); }
  }
  res.json({ ok, err });
});
