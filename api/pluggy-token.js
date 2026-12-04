// POST /api/pluggy-token  (Authorization: Bearer <JWT do Supabase>)
// Gera o "connect token" que abre o widget do Pluggy para ESTE usuário.
import { route, fail } from './_lib/http.js';
import { userFromReq } from './_lib/supa.js';
import { pluggy } from './_lib/pluggy.js';

export default route(['POST'], async (req, res) => {
  const user = await userFromReq(req); if (!user) throw fail(401, 'login');
  const hook = `${process.env.APP_URL}/api/pluggy-webhook?s=${encodeURIComponent(process.env.WEBHOOK_SECRET)}`;
  const r = await pluggy('/connect_token', { method: 'POST', body: { options: { clientUserId: user.id, webhookUrl: hook, avoidDuplicates: false } } });
  res.json({ accessToken: r.accessToken });
});
