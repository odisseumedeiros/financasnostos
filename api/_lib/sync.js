// Sincroniza UM item do Pluggy para as tabelas do usuário dono dele.
import { select, upsert } from './supa.js';
import { pluggy } from './pluggy.js';

const day = n => new Date(Date.now() - 864e5 * n).toISOString().slice(0, 10);

export async function syncItem(itemId) {
  const [row] = await select('bank_items', `item_id=eq.${encodeURIComponent(itemId)}&select=*`);
  if (!row) return { skipped: true };
  const uid = row.user_id;
  const from = row.last_sync_at ? day(45) : day(120); // 1ª vez: 120 dias; depois só os últimos 45

  const item = await pluggy('/items/' + itemId);
  const accs = (await pluggy('/accounts?itemId=' + itemId)).results || [];
  const accRows = accs.map(a => ({
    user_id: uid, id: a.id, item_id: itemId, type: a.type, subtype: a.subtype || '',
    name: a.marketingName || a.name || 'Conta', number: a.number || '', balance: a.balance ?? 0, currency: a.currencyCode || 'BRL'
  }));
  if (accRows.length) await upsert('bank_accounts', accRows, 'user_id,id');

  let n = 0;
  for (const a of accs) {
    let url = `/v2/transactions?accountId=${a.id}&dateFrom=${from}`;
    for (let page = 0; url && page < 50; page++) {
      const r = await pluggy(url);
      url = r.next ? '/v2/transactions' + r.next : null;
      const rows = (r.results || []).filter(t => t.status !== 'PENDING').map(t => ({
        user_id: uid, id: t.id, account_id: a.id, date: String(t.date).slice(0, 10),
        description: (t.description || t.descriptionRaw || 'Sem descrição').trim(),
        amount: Math.abs(+t.amount || 0), dir: t.type === 'CREDIT' ? 'in' : 'out', category: t.category || ''
      }));
      if (rows.length) { await upsert('bank_txs', rows, 'user_id,id'); n += rows.length; }
    }
  }
  await upsert('bank_items', [{
    item_id: itemId, user_id: uid, connector: item.connector?.name || row.connector || '', status: item.status || '',
    consent_expires_at: item.consentExpiresAt || null, last_sync_at: new Date().toISOString()
  }], 'item_id');
  return { accounts: accRows.length, transactions: n };
}
