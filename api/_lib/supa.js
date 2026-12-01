// Acesso ao Supabase com a service_role (ignora RLS). Só roda no servidor.
const base = () => process.env.SUPABASE_URL, key = () => process.env.SUPABASE_SERVICE_ROLE_KEY;
// Chave pública (anon): basta para validar o token do usuário. Se não estiver definida, cai na secreta.
const anon = () => process.env.SUPABASE_ANON_KEY || key();
// Chaves novas (sb_secret_...) só podem ir no cabeçalho apikey; as antigas (JWT) também vão em Authorization.
const hdr = (x = {}) => ({ apikey: key(), ...(/^sb_secret_/.test(key() || '') ? {} : { Authorization: 'Bearer ' + key() }), 'Content-Type': 'application/json', ...x });

// Valida o token do usuário logado (JWT do Supabase) e devolve { id, email } ou null.
export async function userFromReq(req) {
  const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!t) return null;
  const r = await fetch(base() + '/auth/v1/user', { headers: { apikey: anon(), Authorization: 'Bearer ' + t } });
  if (!r.ok) return null;
  const u = await r.json();
  return u?.id ? { id: u.id, email: u.email } : null;
}

export async function select(table, query = '') {
  const r = await fetch(`${base()}/rest/v1/${table}?${query}`, { headers: hdr() });
  if (!r.ok) throw new Error(`select ${table}: HTTP ${r.status}`);
  return r.json();
}

export async function upsert(table, rows, onConflict) {
  for (let i = 0; i < rows.length; i += 500) {
    const r = await fetch(`${base()}/rest/v1/${table}?on_conflict=${onConflict}`, {
      method: 'POST', headers: hdr({ Prefer: 'resolution=merge-duplicates,return=minimal' }), body: JSON.stringify(rows.slice(i, i + 500))
    });
    if (!r.ok) throw new Error(`upsert ${table}: HTTP ${r.status} ${await r.text()}`);
  }
}

export async function remove(table, query) {
  const r = await fetch(`${base()}/rest/v1/${table}?${query}`, { method: 'DELETE', headers: hdr({ Prefer: 'return=minimal' }) });
  if (!r.ok) throw new Error(`delete ${table}: HTTP ${r.status}`);
}

export async function deleteAuthUser(id) {
  const r = await fetch(`${base()}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: hdr() });
  if (!r.ok) throw new Error('delete user: HTTP ' + r.status);
}
