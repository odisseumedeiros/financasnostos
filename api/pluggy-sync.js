// POST /api/pluggy-sync — botão "Sincronizar": pede ao banco uma atualização e traz os dados novos para o app.
import { route, fail } from './_lib/http.js';
import { userFromReq, select } from './_lib/supa.js';
import { pluggy } from './_lib/pluggy.js';
import { syncItem } from './_lib/sync.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

export default route(['POST'], async (req, res) => {
  const user = await userFromReq(req); if (!user) throw fail(401, 'login');
  const t0 = Date.now(), out = [];
  for (const it of await select('bank_items', `user_id=eq.${user.id}&select=item_id,connector`)) {
    let status = '';
    try { // 1) pede ao Pluggy para buscar dados novos no banco; 2) espera terminar (até ~35 s)
      status = (await pluggy('/items/' + it.item_id, { method: 'PATCH', body: {} })).status;
      for (let i = 0; i < 12 && status === 'UPDATING' && Date.now() - t0 < 35000; i++) { await wait(3000); status = (await pluggy('/items/' + it.item_id)).status; }
    } catch (e) { status = 'sem-atualizacao'; } // o banco pode exigir reconexão; ainda assim trazemos o que o Pluggy já tem
    try { out.push({ banco: it.connector, status, ...(await syncItem(it.item_id)) }); }
    catch (e) { console.error('sync', it.item_id.slice(0, 8), e.message); out.push({ banco: it.connector, status, erro: true }); }
  }
  res.json({ ok: true, itens: out });
});
