// POST /api/pluggy-delete {itemId} — o usuário desconecta um banco (apaga no Pluggy e no nosso banco).
import { route, fail, body, UUID } from './_lib/http.js';
import { userFromReq, select, remove } from './_lib/supa.js';
import { pluggy } from './_lib/pluggy.js';

export default route(['POST'], async (req, res) => {
  const user = await userFromReq(req); if (!user) throw fail(401, 'login');
  const { itemId } = body(req);
  if (!UUID.test(itemId || '')) throw fail(400, 'itemId inválido');
  const [row] = await select('bank_items', `item_id=eq.${itemId}&user_id=eq.${user.id}&select=item_id`);
  if (!row) throw fail(404, 'não encontrado');
  await pluggy('/items/' + itemId, { method: 'DELETE' }).catch(e => { if (e.code !== 404) throw e; });
  await remove('bank_txs', `user_id=eq.${user.id}&account_id=in.(${(await select('bank_accounts', `item_id=eq.${itemId}&select=id`)).map(a => `"${a.id}"`).join(',') || '""'})`);
  await remove('bank_items', `item_id=eq.${itemId}`); // bank_accounts sai em cascata
  res.json({ ok: true });
});
