// cloud-sync.js — login (Supabase Auth) + sincronização na nuvem + Open Finance (Pluggy) via /api.
// Mantém a mesma interface do github-sync.js (init, sync, signOut, onStatus, getStatus, getErr, fetchInbox).
import { DB } from './db.js';

const C = () => window.NOSTOS || {};
export const configured = () => /^https:\/\/.+\.supabase\.co/.test(C().SUPABASE_URL || '') && !!C().SUPABASE_ANON_KEY && !/COLE_AQUI/.test(C().SUPABASE_ANON_KEY);
const SKEY = 'cl_sess';

/* ---------- estado ---------- */
let status = 'signedout', lastErr = '', busy = false, timer = null;
const subs = [];
const set = s => { status = s; subs.forEach(f => f(s)); };
export const onStatus = f => subs.push(f);
export const getStatus = () => status;
export const getErr = () => lastErr;
export const getCfg = () => ({ token: getSession() ? 'x' : '' });  // compatibilidade
export const saveCfg = () => {};

/* ---------- sessão ---------- */
export const getSession = () => { try { return JSON.parse(localStorage.getItem(SKEY)); } catch { return null; } };
const saveSession = j => {
  const old = getSession();
  localStorage.setItem(SKEY, JSON.stringify({
    access_token: j.access_token, refresh_token: j.refresh_token,
    expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
    uid: j.user?.id || old?.uid, email: j.user?.email || old?.email
  }));
};
const authErr = () => Object.assign(new Error('auth'), { auth: true });
const keyHdr = () => ({ apikey: C().SUPABASE_ANON_KEY, 'Content-Type': 'application/json' });

async function authCall(path, payload) {
  const r = await fetch(C().SUPABASE_URL + '/auth/v1' + path, { method: 'POST', headers: keyHdr(), body: JSON.stringify(payload) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || 'Falha (HTTP ' + r.status + ')');
  return j;
}

// Token válido (renova se estiver para vencer). Offline: devolve o que tem.
async function token() {
  let s = getSession(); if (!s) throw authErr();
  if (s.expires_at - 60 > Date.now() / 1000 || !navigator.onLine) return s.access_token;
  try {
    const j = await authCall('/token?grant_type=refresh_token', { refresh_token: s.refresh_token });
    saveSession(j); return j.access_token;
  } catch (e) { if (/network|fetch/i.test(e.message)) return s.access_token; localStorage.removeItem(SKEY); throw authErr(); }
}

// Ao entrar: se for OUTRO usuário neste aparelho, apaga os dados locais do anterior (não misturar contas).
async function adoptUser(uid) {
  const prev = localStorage.cl_uid;
  const limpa = async () => { await DB.wipe(); Object.keys(localStorage).filter(k => /^(pl_|cl_cur_|cl_seed_|cl_sh1_|cl_cp|cl_pt|cl_vm|foto$|nome$)/.test(k)).forEach(k => localStorage.removeItem(k)); };
  if (prev && prev !== uid) await limpa();
  // Dados locais sem dono conhecido (sobras de antes do login): nunca vão para a nuvem sem a pessoa confirmar.
  else if (!prev && await DB.hasData() && !confirm('Este aparelho tem dados salvos de antes do login (de outra pessoa ou de um teste).\n\nOK = importar esses dados para a SUA conta\nCancelar = descartar daqui (escolha isto se não forem seus)')) await limpa();
  localStorage.cl_uid = uid;
}

export async function signIn(email, password) {
  const j = await authCall('/token?grant_type=password', { email, password });
  await adoptUser(j.user.id); saveSession(j); return j;
}
export async function signUp(email, password) {
  const inv = localStorage.inv_pend; // link de convite válido libera o cadastro com qualquer e-mail
  const j = await authCall('/signup', { email, password, ...(inv ? { data: { invite: inv } } : {}) });
  if (j.access_token) { await adoptUser(j.user.id); saveSession(j); return { confirm: false }; }
  return { confirm: true };   // projeto exige confirmar o e-mail antes de entrar
}
export const resetPassword = email => authCall('/recover?redirect_to=' + encodeURIComponent(location.origin + '/'), { email });
// Define a nova senha usando o token que veio no link do e-mail (rec = {access_token, refresh_token, expires_in}); depois já deixa o usuário logado.
export async function setNewPassword(rec, password) {
  const h = { apikey: C().SUPABASE_ANON_KEY, Authorization: 'Bearer ' + rec.access_token, 'Content-Type': 'application/json' };
  const r = await fetch(C().SUPABASE_URL + '/auth/v1/user', { method: 'PUT', headers: h, body: JSON.stringify({ password }) });
  const user = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(/same|different/i.test(user.msg || user.message || '') ? 'A nova senha precisa ser diferente da anterior.' : user.error_description || user.msg || user.message || 'Falha (HTTP ' + r.status + ')');
  await adoptUser(user.id); saveSession({ ...rec, user });
}

// Entrar com Google (OAuth do Supabase, fluxo por redirecionamento). O Google devolve o usuário ao app com a sessão no #hash.
export function signInGoogle() {
  const back = location.origin + location.pathname;
  location.href = `${C().SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}`;
}
// Ao abrir o app depois do retorno do Google: lê a sessão do #hash, confirma o usuário e limpa a URL. Devolve {ok} ou {error}.
export async function consumeOAuthReturn() {
  const raw = location.hash.slice(1); if (!raw || !/(access_token|error)=/.test(raw)) return null;
  const h = new URLSearchParams(raw); history.replaceState(null, '', location.pathname + location.search);
  if (h.get('error')) return { error: /expired|invalid/i.test(h.get('error_description') || h.get('error_code') || '') ? 'Este link expirou ou já foi usado. Peça um novo em "Esqueci a senha".' : (h.get('error_description') || h.get('error')).replace(/\+/g, ' ') };
  if (h.get('type') === 'recovery') return { recovery: { access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') || 3600 } };   // link de redefinir senha: pede a nova senha antes de entrar
  try {
    const r = await fetch(C().SUPABASE_URL + '/auth/v1/user', { headers: { apikey: C().SUPABASE_ANON_KEY, Authorization: 'Bearer ' + h.get('access_token') } });
    if (!r.ok) throw new Error('Não consegui confirmar o usuário (HTTP ' + r.status + ')');
    const user = await r.json(); await adoptUser(user.id);
    saveSession({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') || 3600, user });
    return { ok: true };
  } catch (e) { return { error: e.message }; }
}

// Sair: se houver alterações não enviadas, tenta enviar; depois apaga os dados deste aparelho.
export async function signOut(all = false) {
  try { await sync(); } catch {}
  const pend = (await DB.queue()).length;
  if (pend && !confirm(`Há ${pend} alteração(ões) que ainda não foram enviadas à nuvem e serão PERDIDAS neste aparelho. Sair mesmo assim?`)) return false;
  try { const s = getSession(); if (s) await fetch(C().SUPABASE_URL + '/auth/v1/logout' + (all ? '?scope=global' : ''), { method: 'POST', headers: { ...keyHdr(), Authorization: 'Bearer ' + s.access_token } }); } catch {}
  localStorage.removeItem(SKEY); await DB.wipe();
  Object.keys(localStorage).filter(k => /^(pl_|cl_)/.test(k)).forEach(k => localStorage.removeItem(k));
  set('signedout'); return true;
}

/* ---------- PostgREST ---------- */
async function rest(path, opt = {}, retry = true) {
  const t = await token();
  const r = await fetch(C().SUPABASE_URL + '/rest/v1/' + path, { ...opt, cache: 'no-store', headers: { ...keyHdr(), Authorization: 'Bearer ' + t, ...(opt.headers || {}) } });
  if (r.status === 401 && retry) { const s = getSession(); if (s) { s.expires_at = 0; localStorage.setItem(SKEY, JSON.stringify(s)); } return rest(path, opt, false); }
  if (r.status === 401 || r.status === 403) throw authErr();
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
}
async function all(path) {          // pagina de 1000 em 1000
  const out = [];
  for (let off = 0; off < 200000; off += 1000) {
    const rows = await (await rest(`${path}${path.includes('?') ? '&' : '?'}limit=1000&offset=${off}`)).json();
    out.push(...rows); if (rows.length < 1000) break;
  }
  return out;
}

/* ---------- sincronização dos dados do app ---------- */
export function init() {
  window.addEventListener('online', () => sync());
  window.addEventListener('offline', () => set('offline'));
  document.addEventListener('db:change', () => { clearTimeout(timer); timer = setTimeout(sync, 3000); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (!document.hidden) sync(); }, 120000);
  set(!getSession() ? 'signedout' : navigator.onLine ? 'synced' : 'offline');
  if (getSession()) sync();
}

export async function sync() {
  const s = getSession();
  if (busy) return;
  if (!s) return set('signedout');
  if (!navigator.onLine) return set('offline');
  busy = true; set('syncing');
  try {
    const t0 = Date.now(), uid = s.uid;
    // Trava de segurança: os dados deste aparelho precisam ser da conta logada; se não forem, apaga em vez de enviar para a conta errada.
    if (localStorage.cl_uid && localStorage.cl_uid !== uid) { await DB.wipe(); Object.keys(localStorage).filter(k => /^(pl_|cl_cur_|cl_seed_|cl_sh1_|cl_cp|cl_pt|cl_vm|foto$|nome$)/.test(k)).forEach(k => localStorage.removeItem(k)); }
    localStorage.cl_uid = uid;
    // 1) PULL: traz o que mudou desde o último ciclo (mais recente vence)
    const curK = 'cl_cur_' + uid; let cursor = +localStorage[curK] || 0, pulled = 0, maxLm = cursor;
    const rows = await all(`records?select=store,id,data,last_modified&user_id=eq.${uid}&last_modified=gte.${cursor}&order=last_modified.asc,store.asc,id.asc`);
    const local = {};
    for (const st of DB.stores) local[st] = new Map((await DB.raw(st)).map(x => [x.id, x]));
    for (const r of rows) {
      maxLm = Math.max(maxLm, r.last_modified);
      if (!local[r.store]) continue;
      const l = local[r.store].get(r.id);
      if (!l || r.last_modified > (l.lastModified || 0)) { await DB.put(r.store, { ...r.data, id: r.id, lastModified: r.last_modified }, true); pulled++; }
    }
    // 2) PUSH: só o que está na fila (ou tudo, na 1ª vez deste usuário / importação)
    const q = await DB.queue(), seedK = 'cl_seed_' + uid, shK = 'cl_sh1_' + uid;
    const full = q.some(x => x.store === '*') || localStorage[seedK] !== '1' || localStorage[shK] !== '1';
    const shA = new Map((await DB.raw('accounts')).map(x => [x.id, !!x.shared])), shC = new Map((await DB.raw('cards')).map(x => [x.id, !!x.shared]));
    const sharedOf = (st, o) => st === 'categories' ? true : st === 'recon' && o.id === 'pub:acerto' ? true : /^(recon|snaps|pluggyx)$/.test(st) ? false : st === 'transactions' ? !!(shA.get(o.accountId) || shA.get(o.toAccountId) || shC.get(o.cardId)) : !!o.shared;
    let out = [];
    if (full) { for (const st of DB.stores) for (const o of await DB.raw(st)) out.push([st, o]); }
    else for (const x of q) { const o = (await DB.raw(x.store)).find(y => y.id === x.rid); if (o) out.push([x.store, o]); }
    for (let i = 0; i < out.length; i += 500) {
      await rest('records?on_conflict=user_id,store,id', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(out.slice(i, i + 500).map(([st, o]) => ({ user_id: uid, store: st, id: o.id, data: o, last_modified: o.lastModified || 0, deleted: !!o.deleted, shared: sharedOf(st, o) })))
      });
      for (const [, o] of out.slice(i, i + 500)) maxLm = Math.max(maxLm, o.lastModified || 0);
    }
    await DB.clearQueue(t0);
    localStorage[seedK] = '1'; localStorage[shK] = '1'; localStorage[curK] = Math.max(0, maxLm - 1);   // -1 ms: nunca perde registros com o mesmo carimbo
    if (pulled) document.dispatchEvent(new Event('db:change'));
    lastErr = ''; set('synced');
  } catch (e) {
    console.error('sync', e);
    lastErr = e.message === 'Failed to fetch' ? 'sem conexão com a nuvem' : (e.message || String(e));
    set(e.auth ? 'auth' : navigator.onLine ? 'error' : 'offline');
  } finally { busy = false; }
}

/* ---------- Open Finance (Pluggy) ---------- */
const BAD = { LOGIN_ERROR: 'login recusado pelo banco', OUTDATED: 'dados desatualizados', WAITING_USER_INPUT: 'o banco pediu uma confirmação sua', ERROR: 'erro na conexão' };

// Mesmo formato que a tela "Bancos" já usava (pluggy_inbox.json). Retorna null se não há banco conectado.
export async function fetchInbox() {
  const [items, accounts, txs, invs] = await Promise.all([
    all('bank_items?select=item_id,connector,status,consent_expires_at,last_sync_at'),
    all('bank_accounts?select=id,item_id,type,subtype,name,number,balance,currency'),
    all('bank_txs?select=id,account_id,date,description,amount,dir,category&order=date.desc,id.asc'),
    all('bank_invs?select=id,item_id,name,code,type,subtype,issuer,quantity,balance,amount,due_date' + (getSession()?.uid ? '&user_id=eq.' + getSession().uid : '')).catch(() => []) // só os meus: a RLS do casal também libera os do parceiro
  ]);
  if (!items.length) return null;
  const warnings = [];
  for (const i of items) {
    if (BAD[i.status]) warnings.push(`${i.connector || 'Banco'}: ${BAD[i.status]}. Use "Conectar banco" para reconectar.`);
    if (i.consent_expires_at && new Date(i.consent_expires_at) < new Date()) warnings.push(`${i.connector || 'Banco'}: a autorização venceu. Reconecte o banco.`);
  }
  return {
    version: 1, updatedAt: items.map(i => i.last_sync_at).filter(Boolean).sort().pop() || new Date().toISOString(),
    items: items.map(i => ({ itemId: i.item_id, connector: i.connector, status: i.status, consentExpiresAt: i.consent_expires_at, lastUpdatedAt: i.last_sync_at })),
    accounts: accounts.map(a => ({ id: a.id, itemId: a.item_id, type: a.type, subtype: a.subtype, name: a.name, number: a.number, balance: +a.balance, currency: a.currency })),
    transactions: txs.map(t => ({ id: t.id, accountId: t.account_id, date: t.date, description: t.description, amount: +t.amount, dir: t.dir, category: t.category })),
    investments: invs.map(v => ({ id: v.id, itemId: v.item_id, name: v.name, code: v.code, type: v.type, subtype: v.subtype, issuer: v.issuer, quantity: +v.quantity, balance: +v.balance, amount: +v.amount, dueDate: v.due_date })),
    warnings
  };
}

async function api(path, body) {
  const r = await fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error === 'login' ? 'Sessão expirada: entre de novo.' : (j.error || 'HTTP ' + r.status));
  return j;
}

let sdk;
const loadWidget = () => sdk || (sdk = new Promise((ok, err) => {
  if (window.PluggyConnect) return ok();
  const s = document.createElement('script'); s.src = 'https://cdn.pluggy.ai/pluggy-connect/latest/pluggy-connect.js';
  s.onload = ok; s.onerror = () => { sdk = null; err(new Error('Não consegui carregar o widget do Pluggy (sem internet?)')); }; document.head.appendChild(s);
}));

// Abre o widget do Pluggy; ao concluir, registra o banco na conta e sincroniza. Resolve com o nº de movimentos.
export async function connectBank() {
  if (!navigator.onLine) throw new Error('Sem internet.');
  const [{ accessToken }] = await Promise.all([api('pluggy-token'), loadWidget()]);
  return new Promise((ok, err) => {
    const w = new window.PluggyConnect({
      connectToken: accessToken,
      onSuccess: async d => {
        try { const id = d?.item?.id || d?.id; ok(await api('pluggy-item', { itemId: id })); } catch (e) { err(e); }
      },
      onError: e => err(new Error(e?.message || 'Conexão cancelada')),
      onClose: () => err(Object.assign(new Error('Fechado'), { closed: true }))
    });
    w.init();
  });
}
export const syncBanks = () => api('pluggy-sync');
export const disconnectBank = itemId => api('pluggy-delete', { itemId });
export const linkItem = itemId => api('pluggy-item', { itemId });
export const deleteAccount = async () => { await api('account-delete', { confirm: 'EXCLUIR' }); localStorage.clear(); await DB.wipe(); };

/* ---------- Casal: convite, parceria e leitura do que o parceiro compartilhou (somente leitura) ---------- */
async function rpc(fn, body) {
  const r = await fetch(C().SUPABASE_URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { ...keyHdr(), Authorization: 'Bearer ' + await token() }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error((j && (j.message || j.error)) || 'Falha (HTTP ' + r.status + ')');
  return j;
}
export const coupleStatus = () => rpc('couple_status');
export const coupleInvite = (email, name) => rpc('couple_invite', { p_email: email, p_name: name || null }); // devolve o id do convite (vai no link)
export const coupleInfo = id => rpc('couple_invite_info', { p_id: id });
export const jointList = () => rpc('joint_list', {});
export const jointPropose = (k, t, tg, sp) => rpc('joint_propose', { p_kind: k, p_title: t, p_target: tg, p_split: sp });
export const jointAnswer = (id, ok, why) => rpc('joint_answer', { p_item: id, p_ok: ok, p_reason: why || null });
export const jointDismiss = id => rpc('joint_dismiss', { p_item: id });
export const jointRequestChange = (id, t, tg, sp, arq) => rpc('joint_request_change', { p_item: id, p_title: t, p_target: tg, p_split: sp, p_archive: !!arq });
export const jointWithdraw = id => rpc('joint_withdraw', { p_item: id });
export const jointAddEntry = (id, v, dir, d, n) => rpc('joint_add_entry', { p_item: id, p_amount: v, p_dir: dir, p_date: d, p_note: n });
export const coupleAccept = id => rpc('couple_accept', { p_id: id });
export const coupleDecline = id => rpc('couple_decline', { p_id: id });
export const coupleLeave = () => rpc('couple_leave');
export const coupleSetName = n => rpc('couple_set_name', { p_name: n });
export const coupleSetAll = v => rpc('couple_set_all', { p_all: !!v });
// Registros do parceiro que ele compartilhou (o banco já filtra; nunca vêm recon/snaps/pluggyx)
export const fetchPartnerInvs = pid => all(`bank_invs?select=id,item_id,name,code,type,subtype,issuer,quantity,balance,amount,due_date&user_id=eq.${pid}`).catch(() => []); // investimentos do Open Finance (só com 'compartilhar tudo')
export const fetchPartner = pid => all(`records?select=store,id,data,deleted&user_id=eq.${pid}`);

/* ---------- Backups automáticos na nuvem ---------- */
export const listBackups = () => rest('backups?select=id,created_at,n_records&order=created_at.desc&limit=12').then(r => r.json());
export const getBackup = async id => (await (await rest(`backups?select=data&id=eq.${id}`)).json())[0]?.data;
export async function saveBackup(data, n) {
  await rest('backups', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: getSession().uid, n_records: n, data }) });
  const old = (await (await rest('backups?select=id&order=created_at.desc&offset=1&limit=100')).json()).map(x => x.id);   // guarda só o mais recente: cada backup novo sobrescreve o anterior
  if (old.length) await rest(`backups?id=in.(${old.join(',')})`, { method: 'DELETE' });
}
export const pushApi = api;
