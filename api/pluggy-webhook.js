// POST /api/pluggy-webhook?s=<WEBHOOK_SECRET> — o Pluggy avisa quando há dados novos.
import { waitUntil } from '@vercel/functions';
import { route, fail, body, safeEqual, UUID } from './_lib/http.js';
import { remove } from './_lib/supa.js';
import { syncItem } from './_lib/sync.js';

export default route(['POST'], async (req, res) => {
  if (!safeEqual(req.query?.s, process.env.WEBHOOK_SECRET)) throw fail(401, 'secret');
  const { event, itemId } = body(req);
  if (!UUID.test(itemId || '')) return res.json({ ok: true, ignored: true });
  if (event === 'item/deleted') { await remove('bank_items', `item_id=eq.${itemId}`); return res.json({ ok: true }); }
  if (/^(item\/(created|updated|login_succeeded)|transactions\/(created|updated))$/.test(event || '')) {
    // responde logo (o Pluggy espera resposta rápida) e termina a sincronização em segundo plano
    waitUntil(syncItem(itemId).catch(e => console.error('webhook sync', e.message)));
  }
  res.json({ ok: true });
});
