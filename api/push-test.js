// POST /api/push-test — envia agora uma notificação de teste para os aparelhos do usuário logado.
import { route, fail } from './_lib/http.js';
import { userFromReq, select } from './_lib/supa.js';
import { send, summary, localNow } from './_lib/push.js';

export default route(['POST'], async (req, res) => {
  const user = await userFromReq(req); if (!user) throw fail(401, 'login');
  const subs = await select('push_subs', `user_id=eq.${user.id}&select=*`);
  if (!subs.length) throw fail(404, 'nenhum aparelho inscrito');
  let ok = 0;
  for (const s of subs) { const p = await summary(user.id, s.cfg, s.tz, localNow(s.tz).hour); ok += (await send(s, { ...p, title: 'Teste · ' + p.title })) ? 1 : 0; }
  res.json({ ok: true, sent: ok, devices: subs.length });
});
