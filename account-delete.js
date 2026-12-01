// POST /api/account-delete {confirm:"EXCLUIR"} — direito de exclusão (LGPD): apaga TUDO do usuário.
import { route, fail, body } from './_lib/http.js';
import { userFromReq, select, deleteAuthUser } from './_lib/supa.js';
import { pluggy } from './_lib/pluggy.js';

export default route(['POST'], async (req, res) => {
  const user = await userFromReq(req); if (!user) throw fail(401, 'login');
  if (body(req).confirm !== 'EXCLUIR') throw fail(400, 'confirmação ausente');
  for (const it of await select('bank_items', `user_id=eq.${user.id}&select=item_id`))
    await pluggy('/items/' + it.item_id, { method: 'DELETE' }).catch(e => { if (e.code !== 404) throw e; });
  await deleteAuthUser(user.id); // records, bank_* saem em cascata (on delete cascade)
  res.json({ ok: true });
});
