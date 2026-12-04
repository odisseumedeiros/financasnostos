// POST /api/pluggy-item {itemId}  — chamado pelo app quando o widget conclui a conexão.
// Registra o banco na conta do usuário logado e faz a primeira sincronização.
import { route, fail, body, UUID } from './_lib/http.js';
import { userFromReq, select, upsert } from './_lib/supa.js';
import { pluggy } from './_lib/pluggy.js';
import { syncItem } from './_lib/sync.js';

const MAX_ITEMS = +process.env.MAX_ITEMS_PER_USER || 5; // controla o custo por usuário

export default route(['POST'], async (req, res) => {
  const user = await userFromReq(req); if (!user) throw fail(401, 'login');
  const { itemId } = body(req);
  if (!UUID.test(itemId || '')) throw fail(400, 'itemId inválido');

  const item = await pluggy('/items/' + itemId).catch(e => { throw e.code === 404 ? fail(404, 'item não existe mais no Pluggy') : e; }); // confirma que o item existe no NOSSO app Pluggy
  if (item.clientUserId && item.clientUserId !== user.id) throw fail(403, 'item de outro usuário');

  const [dono] = await select('bank_items', `item_id=eq.${itemId}&select=user_id`);
  if (dono && dono.user_id !== user.id) throw fail(409, 'item já vinculado a outra conta');
  if (!dono) {
    const meus = await select('bank_items', `user_id=eq.${user.id}&select=item_id`);
    if (meus.length >= MAX_ITEMS) throw fail(403, `limite de ${MAX_ITEMS} conexões`);
  }
  await upsert('bank_items', [{ item_id: itemId, user_id: user.id, connector: item.connector?.name || '', status: item.status || '', consent_expires_at: item.consentExpiresAt || null }], 'item_id');
  res.json({ ok: true, ...(await syncItem(itemId)) });
});
