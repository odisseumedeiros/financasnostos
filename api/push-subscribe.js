// POST /api/push-subscribe {sub, tz, hours, cfg} registra/atualiza o aparelho; {off:true, endpoint} remove.
import { route, fail, body } from './_lib/http.js';
import { userFromReq, select, upsert, remove } from './_lib/supa.js';

const MAX_SUBS = 5;
export default route(['POST'], async (req, res) => {
  const user = await userFromReq(req); if (!user) throw fail(401, 'login');
  const b = body(req);
  if (b.off) {
    if (typeof b.endpoint !== 'string') throw fail(400, 'endpoint');
    await remove('push_subs', `endpoint=eq.${encodeURIComponent(b.endpoint)}&user_id=eq.${user.id}`);
    return res.json({ ok: true });
  }
  const s = b.sub, k = s?.keys;
  if (typeof s?.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || typeof k?.p256dh !== 'string' || typeof k?.auth !== 'string') throw fail(400, 'inscrição inválida');
  const hours = (Array.isArray(b.hours) ? b.hours : [10, 16, 20]).map(Number).filter(h => Number.isInteger(h) && h >= 0 && h <= 23).slice(0, 6);
  const cfg = {}; for (const key of ['over', 'today', 'soon', 'rec']) cfg[key] = b.cfg?.[key] !== false;
  const mine = await select('push_subs', `user_id=eq.${user.id}&select=endpoint`);
  if (!mine.some(m => m.endpoint === s.endpoint) && mine.length >= MAX_SUBS) throw fail(403, `limite de ${MAX_SUBS} aparelhos`);
  await upsert('push_subs', [{ endpoint: s.endpoint, user_id: user.id, p256dh: k.p256dh, auth: k.auth, tz: typeof b.tz === 'string' ? b.tz.slice(0, 64) : 'America/Sao_Paulo', hours, cfg }], 'endpoint');
  res.json({ ok: true, hours });
});
