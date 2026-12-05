// app.js — UI, regras de negócio e orquestração (db.js + github-sync.js).
import { DB } from './db.js';
import * as sx from './sx.js';
import * as Sync from './cloud-sync.js';
import { ensureLogin } from './login.js';

/* ================= Utilidades ================= */
const $ = (s, r = document) => r.querySelector(s);
const hidden = () => localStorage.hidev === '1' && isWide(); // olhinho do Início (só desktop)
sx.setEye(() => sx.ibtn(hidden() ? 'eyeoff' : 'eye', hidden() ? 'Mostrar valores' : 'Ocultar valores', 'width:40px;height:40px', 'data-a="eyev"')); // hidden() vale só no desktop
const brl = v => { if (hidden()) return 'R$ ••••'; const r = Math.round((v || 0) * 100) / 100; return (r === 0 ? 0 : r).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); };
const fdate = d => d.split('-').reverse().join('/');                       // AAAA-MM-DD -> DD/MM/AAAA
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => crypto.randomUUID();
const nowDate = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const addMonths = (d, n) => {                                              // soma meses preservando o fim de mês
  const [y, m, day] = d.split('-').map(Number);
  const last = new Date(y, m + n, 0).getDate();
  const t = new Date(y, m - 1 + n, Math.min(day, last));
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};
const download = (name, data, type) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const opts = (list, sel) => list.map(([v, l]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(l)}</option>`).join('');
const fld = (label, html) => `<label class="block text-sm"><span class="text-slate-500">${label}</span>${html}</label>`;

/* ================= Estado e seeds ================= */
{ const q = new URLSearchParams(location.search).get('convite'); if (q && /^[0-9a-f-]{36}$/i.test(q)) { localStorage.inv_pend = q; history.replaceState(null, '', location.pathname); } } // link de convite: guarda e segue para o login
const S = { tx: [], acc: [], cat: [], card: [], hold: [], goal: [], asset: [], debt: [], snap: [], ftype: '', fcat: '', sub: '', view: 'dashboard', month: nowDate().slice(0, 7), charts: [], plDone: new Set(), rc: [], cc: null, own: {}, pt: null, vm: localStorage.cl_vm || 'eu', couple: (() => { try { return JSON.parse(localStorage.cl_cp); } catch { return null; } })() };
// Visões Casal (Ela/Casal) são somente leitura: qualquer gravação feita por engano é ignorada.
{ const _put = DB.put.bind(DB); let w = 0; DB.put = (st, o, silent) => { if (S.vm !== 'eu' && !silent && !(S.vm === 'casal' && !o?._p && !String(o?.id || '').startsWith('p:'))) { if (Date.now() - w > 4000) { w = Date.now(); alert('Visão somente leitura. Volte para "Eu" para lançar ou editar.'); } return Promise.resolve(o); } return _put(st, o, silent); }; }
const MORE = ['more', 'insights', 'cards', 'transfers', 'investments', 'patrimonio', 'bancos', 'dre', 'casal', 'metas', 'settings']; // telas que ficam sob o "Mais" no celular
const DNAV = [['dashboard', 'home', 'Início'], ['insights', 'bulb', 'Insights'], ['transactions', 'list', 'Transações'], ['payments', 'calendar', 'Pagamentos'], ['cards', 'card', 'Cartões'], ['transfers', 'swap', 'Transferências'], ['investments', 'trending', 'Investimentos'], ['patrimonio', 'bank', 'Patrimônio'], ['bancos', 'bank', 'Conciliação'], ['casal', 'heart', 'Casal'], ['metas', 'target', 'Metas'], ['dre', 'activity', 'DRE']];
const NAV = [['dashboard', 'grid', 'Dashboard', 'MENU PRINCIPAL'], ['insights', 'bulb', 'Insights', 'MENU PRINCIPAL'], ['cards', 'card', 'Cartões', 'MENU PRINCIPAL'], ['transfers', 'swap', 'Transferências', 'MENU PRINCIPAL'], ['transactions', 'list', 'Transações', 'MENU PRINCIPAL'], ['payments', 'calendar', 'Pagamentos', 'MENU PRINCIPAL'], ['investments', 'trending', 'Investimentos', 'MENU PRINCIPAL'], ['patrimonio', 'bank', 'Patrimônio', 'MENU PRINCIPAL'], ['bancos', 'bank', 'Conciliação', 'MENU PRINCIPAL'], ['dre', 'activity', 'DRE', 'MENU PRINCIPAL'], ['casal', 'heart', 'Casal', 'MENU PRINCIPAL'], ['metas', 'target', 'Metas', 'MENU PRINCIPAL'], ['settings', 'sliders', 'Configurações', 'SISTEMA']];
const bnav = () => { try { const v = JSON.parse(localStorage.bnav); if (Array.isArray(v)) { const f = v.filter(x => NAV.some(n => n[0] === x)); if (f.length >= 2) return f; } } catch {} return ['dashboard', 'investments', 'payments', 'settings']; };
// IDs fixos nas categorias padrão evitam duplicatas ao sincronizar vários dispositivos.
const CATS = [
  ['moradia', 'Moradia', 'home', '#6366f1', 'expense'], ['alimentacao', 'Alimentação', 'utensils', '#f59e0b', 'expense'],
  ['transporte', 'Transporte', 'car', '#0ea5e9', 'expense'], ['lazer', 'Lazer', 'gamepad', '#ec4899', 'expense'],
  ['saude', 'Saúde', 'heart', '#ef4444', 'expense'], ['educacao', 'Educação', 'book', '#8b5cf6', 'expense'],
  ['outros_d', 'Outros', 'package', '#64748b', 'expense'], ['salario', 'Salário', 'banknote', '#10b981', 'income'],
  ['investimentos', 'Investimentos', 'trending', '#14b8a6', 'income'], ['outros_r', 'Outras receitas', 'plus', '#84cc16', 'income']
];

async function seed() {
  if (!(await DB.raw('categories')).length)
    for (const c of CATS) await DB.put('categories', { id: 'cat_' + c[0], name: c[1], icon: c[2], color: c[3], type: c[4], lastModified: 1 }, true);
  if (!(await DB.raw('accounts')).length)
    await DB.put('accounts', { id: 'acc_carteira', name: 'Carteira', type: 'Carteira', initial: 0, lastModified: 1 }, true);
}
async function load() {
  { const [tx, acc, cat, card, hold, goal, asset, debt, snap] = await Promise.all(['transactions', 'accounts', 'categories', 'cards', 'holdings', 'goals', 'assets', 'debts', 'snaps'].map(s => DB.list(s))); S.own = { tx, acc, cat, card, hold, goal, asset, debt, snap }; }
  S.rc = await DB.list('recon'); S.rcMine = null;
  { const pr = S.rc.find(r => r.id === 'profile'); // foto e nome sincronizam entre aparelhos (loja 'recon')
    if (pr) { if (pr.foto) localStorage.foto = pr.foto; else delete localStorage.foto; if (pr.nome) localStorage.nome = pr.nome; }
    else if (localStorage.foto || localStorage.nome) DB.put('recon', { id: 'profile', foto: localStorage.foto || '', nome: localStorage.nome || '' }); }
  // movimentos do banco já lançados (inclusive os que você excluiu) ou ignorados: não voltam para a fila de pendentes
  plApply();
  S.plDone = new Set([...(await DB.raw('transactions')).flatMap(t => [t.pluggyId, t.pluggyId2]), ...(await DB.raw('pluggyx')).map(x => x.id)].filter(Boolean));
}

/* ================= Cálculos ================= */
/* ---- Contas de investimento + ativos do Open Finance (Pluggy) ---- */
const isInvAcc = a => a && a.type === 'Investimentos';
const balC = (a, end) => isInvAcc(a) ? 0 : balance(a, end && end >= nowDate() ? undefined : end); // 'hoje' = saldo atual da conta (tudo que está pago), igual à aba Contas // o dinheiro da corretora é contado pelos ativos, não pelo saldo da conta
const plCls = v => { const t = (v.type || '') + '/' + (v.subtype || ''), c = v.code || ''; return /REAL_ESTATE|FII/i.test(t) ? 'FIIs' : /STOCK|EQUITY/i.test(t) ? (/\d{2}11$/.test(c) ? 'FIIs' : 'Ações') : /CRYPTO/i.test(t) ? 'Cripto' : /FUND|ETF/i.test(t) ? 'Fundos' : /FIXED|TREASURY|COE|SECURITY|CDB|LCI|LCA/i.test(t) ? 'Renda fixa' : 'Outros'; };
const plHold = v => { const q = v.quantity > 0 ? v.quantity : 1, bal = +v.balance || 0; return { id: 'pl:' + v.id, pl: true, ticker: v.code || v.name, name: v.name, cls: plCls(v), qty: q, price: bal / q, avg: (+v.amount > 0 ? +v.amount : bal) / q, issuer: v.issuer, due: v.dueDate || v.due_date }; };
function plApply() { // ativos vindos do banco entram em S.hold como somente leitura; transferência para conta de investimento vira aporte
  const ib = (() => { try { return JSON.parse(localStorage.pl_inbox); } catch { return null; } })();
  S.own.hold = S.own.hold.filter(h => !h.pl).concat((ib?.investments || []).map(plHold));
  const inv = new Set(S.own.acc.filter(isInvAcc).map(a => a.id));
  S.own.tx.forEach(t => { if (t.type === 'transfer' && t.toAccountId && inv.has(t.toAccountId)) t.invest = true; });
  applyView();
}
/* ---- Casal: dados do parceiro (somente leitura) e visões Eu / Ela / Casal ---- */
const PK = { transactions: 'tx', accounts: 'acc', categories: 'cat', cards: 'card', holdings: 'hold', goals: 'goal', assets: 'asset', debts: 'debt', snaps: 'snap' };
function ptBuild(rows, invs) {
  const o = { tx: [], acc: [], cat: [], card: [], hold: [], goal: [], asset: [], debt: [], rc: [], snap: [] };
  o.rc = [];
  for (const r of rows || []) {
    if (r.store === 'recon' && /^(obj|pub):/.test(r.id) && !r.deleted && !r.data?.deleted) { o.rc.push({ ...r.data, id: r.id, _p: true }); continue; } // objetivos e metas que o parceiro compartilhou
    const k = PK[r.store]; if (!k || r.deleted || r.data?.deleted) continue;
    const d = { ...r.data, _p: true };
    if (k !== 'cat') { d.id = 'p:' + r.id; ['accountId', 'toAccountId', 'payAccountId', 'cardId'].forEach(f => { if (d[f]) d[f] = 'p:' + d[f]; }); }
    o[k].push(d);
  }
  (invs || []).forEach(v => o.hold.push({ ...plHold(v), id: 'p:pl:' + v.id, _p: true })); // ativos do Open Finance dele(a)
  const inv = new Set(o.acc.filter(isInvAcc).map(a => a.id));
  o.tx.forEach(t => { if (t.type === 'transfer' && t.toAccountId && inv.has(t.toAccountId)) t.invest = true; });
  return o;
}
function applyView() {
  const o = S.own, p = S.pt || ptBuild([]);
  if (!S.couple?.partner) S.vm = 'eu';
  document.documentElement.dataset.vm = S.vm; 
  // 'recon' (objetivos, saldos manuais, trava de mês, vínculos do banco) é só meu: some na visão dela e volta nas outras
  if (S.vm !== 'eu') { if (!S.rcMine) S.rcMine = S.rc; S.rc = S.vm === 'ela' ? p.rc : [...S.rcMine, ...p.rc]; } else if (S.rcMine) { S.rc = S.rcMine; S.rcMine = null; }
  if (S.vm === 'ela') return void Object.assign(S, { ...p, rc: S.rc });
  if (S.vm === 'casal') {
    const m = new Map(o.cat.map(x => [x.id, x])); p.cat.forEach(x => { if (!m.has(x.id)) m.set(x.id, x); });
    return void Object.assign(S, { rc: S.rc, tx: [...o.tx, ...p.tx], acc: [...o.acc, ...p.acc], cat: [...m.values()], card: [...o.card, ...p.card], hold: [...o.hold, ...p.hold], goal: [...o.goal, ...p.goal], asset: [...o.asset, ...p.asset], debt: [...o.debt, ...p.debt], snap: [] }); // histórico de patrimônio do casal é recalculado (a foto de cada um sozinha não serve para a soma)
  }
  Object.assign(S, { ...o });
}
const myName = () => localStorage.nome || 'Eu';
const ptName = () => localStorage.cl_ptn || S.couple?.partner?.name || ((S.couple?.partner?.email || '').split('@')[0].split(/[^a-z]+/i).sort((a, b) => b.length - a.length)[0] || 'Parceiro(a)').replace(/^./, c => c.toUpperCase());
async function ptLoad() {
  const pid = S.couple?.partner?.id; if (!pid) { S.pt = null; return; }
  if (!S.pt) try { const c = JSON.parse(localStorage.cl_pt || 'null'); if (c && c.pid === pid) S.pt = ptBuild(c.rows, c.invs); } catch { }
  if (!navigator.onLine) return;
  try { const [rows, invs] = await Promise.all([Sync.fetchPartner(pid), Sync.fetchPartnerInvs(pid)]); S.pt = ptBuild(rows, invs); try { localStorage.cl_pt = JSON.stringify({ pid, rows, invs }); } catch { } } catch (e) { console.warn('parceiro', e); }
}
async function cpRefresh() {
  if (!Sync.getSession() || !navigator.onLine || !Sync.coupleStatus) return;
  try { S.couple = await Sync.coupleStatus(); localStorage.cl_cp = JSON.stringify(S.couple); } catch (e) { console.warn('casal', e); return; }
  { const n = (localStorage.nome || '').trim(); if (S.couple?.partner && n !== (S.couple.partner.my_name || '')) Sync.coupleSetName(n).then(() => { S.couple.partner.my_name = n; }).catch(() => { }); }
  { const had = (JSON.parse(localStorage.cl_cp_prev || 'null')?.pending_out || []).length > 0; if (had && S.couple?.partner) localStorage.cl_note = ptName() + ' aceitou o seu convite 💜'; localStorage.cl_cp_prev = JSON.stringify(S.couple); }
  await ptLoad(); await jnLoad(); applyView();
}
const vsLabel = k => k === 'eu' ? myName() : k === 'ela' ? ptName() : 'Casal';
const vsSub = k => ({ eu: 'Pessoal', ela: 'Compartilhado com você', casal: 'Casal' })[k];
const wSub = k => k === 'ela' ? 'Compartilhado' : vsSub(k); // card do menu lateral (desktop): texto curto para caber
function paintWsw() { // desktop: card do menu lateral com a visão atual (Eu / Ela / Casal)
  const w = $('#side .wsw'); if (!w) return; const n = vsLabel(S.vm);
  w.querySelector('.wav').textContent = (n[0] || 'E').toUpperCase(); w.querySelector('.wn').textContent = n; w.querySelector('.wsub').textContent = wSub(S.vm);
  w.title = n + ' · ' + vsSub(S.vm); w.setAttribute('aria-label', `Visão atual: ${n}. Abrir para trocar entre ${myName()}, ${ptName()} e Casal`);
}
function paintVsw() { // celular: botão flutuante e arrastável; toque abre o pop-up Eu / Ela / Casal. Desktop: o card do menu lateral faz esse papel
  paintWsw();
  let el = $('#vfab');
  if (isWide() || !S.couple?.partner || S.view !== 'dashboard') { el?.remove(); closeVsw(); return; }
  if (!el) {
    el = document.createElement('button'); el.id = 'vfab'; el.type = 'button'; el.setAttribute('aria-haspopup', 'dialog'); document.body.appendChild(el);
    const W = 52, M = 12, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const place = (x, y) => { el.style.left = clamp(x, M, innerWidth - W - M) + 'px'; el.style.top = clamp(y, 64, innerHeight - W - 76) + 'px'; };
    let pos; try { pos = JSON.parse(localStorage.cl_vfab); } catch { }
    place(pos?.x ?? innerWidth - W - M, pos?.y ?? innerHeight - 200);
    addEventListener('resize', () => place(parseFloat(el.style.left), parseFloat(el.style.top)));
    let st = null;
    el.addEventListener('pointerdown', e => { st = { x: e.clientX, y: e.clientY, l: parseFloat(el.style.left), t: parseFloat(el.style.top), moved: false }; el.setPointerCapture(e.pointerId); el.style.transition = 'none'; });
    el.addEventListener('pointermove', e => { if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y; if (!st.moved && Math.hypot(dx, dy) < 6) return; st.moved = true; place(st.l + dx, st.t + dy); });
    el.addEventListener('pointerup', () => {
      if (!st) return; const moved = st.moved; st = null; el.style.transition = 'left .2s ease-out';
      if (!moved) { el.dataset.tap = '1'; return; }
      const l = parseFloat(el.style.left), t = parseFloat(el.style.top); place(l + W / 2 < innerWidth / 2 ? M : innerWidth - W - M, t); // encosta na borda mais próxima
      try { localStorage.cl_vfab = JSON.stringify({ x: parseFloat(el.style.left), y: parseFloat(el.style.top) }); } catch { }
    });
    el.addEventListener('click', e => { e.preventDefault(); if (el.dataset.tap) { delete el.dataset.tap; openVsw(); } }); // abre no click (não no pointerup): o clique sintético do toque não atravessa para o pop-up recém-aberto
    el.addEventListener('pointercancel', () => { st = null; });
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openVsw(); } });
  }
  el.setAttribute('aria-label', `Visão atual: ${vsLabel(S.vm)}. Toque para trocar entre ${myName()}, ${ptName()} e Casal; arraste para mover.`);
  el.dataset.vm = S.vm;
  el.innerHTML = S.vm === 'casal' ? ic('heart', 'w-5 h-5') : `<b>${esc(vsLabel(S.vm).slice(0, 1).toUpperCase())}</b>`;
}
const invLink = id => location.origin + location.pathname.replace(/[^/]*$/, '') + '?convite=' + id;
const invMsg = () => `Meu amor, quero ter você ao meu lado também nas finanças. Sonhar, planejar e conquistar juntos fica muito mais leve quando a gente divide o caminho. Topa construir isso comigo? 💜 — ${myName()}`;
const invText = link => `${$('#invmsg')?.value.trim() || invMsg()}\n\nToque para aceitar: ${link}`;
function invShare(id) {
  const link = invLink(id); $('#invsh')?.remove(); const d = document.createElement('div'); d.id = 'invsh'; d.className = 'fpbd'; d.dataset.a = 'invshx'; d.dataset.link = link;
  d.innerHTML = `<div class="card text-center" style="display:block;width:min(360px,100%);padding:1.4rem 1.2rem" role="dialog" aria-modal="true" aria-label="Convite pronto"><span class="dial-ic" style="width:4rem;height:4rem;margin:0 auto .8rem">${ic('heart', 'w-7 h-7')}</span><p class="text-xs text-neutral-400 mb-2">Sua mensagem (toque para editar)</p><textarea id="invmsg" class="inp mb-3" rows="5" style="width:100%;resize:none;background:rgba(139,92,246,.1);text-align:left">${esc(invMsg())}</textarea><p class="text-[11px] text-neutral-500 mb-3">O link vale por 7 dias e só pode ser usado uma vez. Ela pode criar a conta com qualquer e-mail.</p><div class="flex gap-2"><button class="btn btn-p flex-1" data-a="invsend">Enviar link</button><button class="btn flex-1" data-a="invcopy">Copiar link</button></div><button class="btn btn-g w-full mt-2" data-a="invshx">Fechar</button></div>`;
  document.body.appendChild(d);
}
function invPopup(i) {
  $('#invpop')?.remove(); const d = document.createElement('div'); d.id = 'invpop'; d.className = 'fpbd'; d.dataset.a = 'invx';
  const who = esc(i.name || i.email);
  d.innerHTML = `<div class="card text-center" style="display:block;width:min(360px,100%);padding:1.4rem 1.2rem" role="dialog" aria-modal="true" aria-label="Convite de parceria"><span class="dial-ic" style="width:4rem;height:4rem;margin:0 auto .8rem">${ic('heart', 'w-7 h-7')}</span><p class="text-lg font-semibold mb-1">${who} quer dividir a vida financeira com você</p><p class="text-sm text-neutral-300 mb-2">Um convite feito com carinho: cada um continua com as próprias contas, e juntos vocês enxergam o <b>Casal</b>.</p><p class="text-[11px] text-neutral-500 mb-4">Nada é compartilhado sem a sua escolha. Depois de aceitar, você decide o que mostrar e pode desfazer quando quiser.</p><div class="flex flex-col gap-2"><button class="btn btn-p w-full" style="min-height:46px" data-a="invok" data-id="${i.id}">Aceitar convite</button><button class="btn w-full" data-a="invno">Agora não</button></div></div>`;
  document.body.appendChild(d); localStorage.inv_seen = i.id;
}
async function invCheck() {
  const want = localStorage.inv_pend, pin = S.couple?.pending_in || []; if (!S.couple) return;
  if (want) { localStorage.removeItem('inv_pend'); if (S.couple.partner) return; let inv = pin.find(x => x.id === want); if (!inv) try { inv = await Sync.coupleInfo(want); } catch { } if (inv) return invPopup(inv); alert('Este convite expirou, já foi usado ou foi cancelado. Peça um novo link.'); return; }
  const novo = pin.find(x => x.id !== localStorage.inv_seen); if (novo) invPopup(novo);
}
const closeVsw = () => { $('#vswp')?.remove(); };
function openVsw() {
  closeVsw(); const d = document.createElement('div'); d.id = 'vswp';
  if (isWide()) { // menu ancorado no card do menu lateral
    const sub = { eu: 'Suas finanças', ela: 'O que foi compartilhado com você', casal: myName() + ' + ' + ptName() }, nj = (S.jn?.list || []).filter(i => i.status === 'active').length, td = jnTodo().length;
    const row = (a, id, icon, t, s, on) => `<button type="button" role="menuitem" data-a="${a}" ${id ? `data-id="${id}"` : ''} style="display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border-radius:10px;border:0;text-align:left;cursor:pointer;background:${on ? sx.C.ACCBG : 'transparent'};color:${sx.C.TX}">${icon}<span style="flex:1;min-width:0"><b style="display:block;font-size:14px;line-height:17px">${t}</b><span style="font-size:12.5px;color:${sx.C.MU}">${s}</span></span>${on ? sx.ic('check', 16, sx.C.ACC, 2.4) : ''}</button>`;
    const av = k => k === 'casal' ? `<span style="width:30px;height:30px;border-radius:50%;background:#F0506E;color:#fff;display:flex;align-items:center;justify-content:center;flex:none">${sx.ic('heart', 15, '#fff', 2)}</span>` : sx.avatar(esc(vsLabel(k).slice(0, 1).toUpperCase()), k === 'ela' ? '#0B7F72' : '#7C5CFF', 30);
    const r = document.querySelector('#side .wsw')?.getBoundingClientRect(), x = r ? r.left : 14, y = r ? r.bottom + 8 : 130, w = r ? Math.max(r.width, 264) : 264;
    d.innerHTML = `<div data-a="vswx" style="position:fixed;inset:0;z-index:69"></div><div role="menu" aria-label="Trocar visão" style="position:fixed;z-index:70;left:${x}px;top:${y}px;width:${w}px;background:#fff;border:1px solid ${sx.C.BD};border-radius:14px;padding:8px;box-shadow:0 20px 50px rgba(14,18,48,.25)">${['eu', 'ela', 'casal'].map(k => row('vm', k, av(k), esc(vsLabel(k)), esc(sub[k]), S.vm === k)).join('')}<div style="height:1px;background:#EEF0F6;margin:6px 4px"></div>${row('jgo', '', `<span style="width:30px;height:30px;border-radius:50%;background:${sx.C.ACCBG};color:${sx.C.ACC};display:flex;align-items:center;justify-content:center;flex:none">${sx.ic('target', 15, sx.C.ACC, 2)}</span>`, 'Objetivos em conjunto', `${nj} ativo(s)${td ? ' · ' + td + ' aguardando você' : ''}`, false)}</div>`;
    document.body.appendChild(d); return;
  }
  const sub = { eu: 'Suas finanças', ela: 'O que foi compartilhado com você', casal: myName() + ' + ' + ptName() };
  d.innerHTML = `<div class="dial-bg" data-a="vswx"></div><div class="dial-items vsw-items" role="menu">${['eu', 'ela', 'casal'].map((k, n) => `<button role="menuitem" data-a="vm" data-id="${k}" class="dial-it" style="--i:${n};${S.vm === k ? 'border-color:rgb(var(--v5));border-width:2px' : ''}"><span class="dial-ic">${k === 'casal' ? ic('heart', 'w-5 h-5') : `<b>${esc(vsLabel(k).slice(0, 1).toUpperCase())}</b>`}</span><span class="text-left leading-tight"><span class="block">${esc(vsLabel(k))}</span><span class="block text-[11px] font-normal text-neutral-400">${esc(sub[k])}</span></span></button>`).join('')}<button role="menuitem" data-a="jgo" class="dial-it" style="--i:3"><span class="dial-ic">${ic('target', 'w-5 h-5')}</span><span class="text-left leading-tight"><span class="block">Objetivos em conjunto</span><span class="block text-[11px] font-normal text-neutral-400">${(S.jn?.list || []).filter(i => i.status === 'active').length} ativo(s)${jnTodo().length ? ' · ' + jnTodo().length + ' aguardando você' : ''}</span></span></button></div>`;
  document.body.appendChild(d);
}


/* ================= Ícones (SVG de traço, estilo Lucide) ================= */
const ICONS = {
  chevl: '<path d="M15 6l-6 6 6 6"/>', chevr: '<path d="M9 6l6 6-6 6"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  card: '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>',
  swap: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
  list: '<line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  trending: '<path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/>',
  trendingdown: '<path d="M22 17 13.5 8.5 8.5 13.5 2 7"/><path d="M16 17h6v-6"/>',
  sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  menu: '<line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  down: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  up: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  bank: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  gamepad: '<line x1="6" x2="10" y1="12" y2="12"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="15" x2="15.01" y1="13" y2="13"/><line x1="18" x2="18.01" y1="11" y2="11"/><rect width="20" height="12" x="2" y="6" rx="2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  banknote: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  shopping: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>'
};
const ic = (n, c = 'w-5 h-5') => `<svg class="${c} shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ICONS.tag}</svg>`;
const saveProf = () => DB.put('recon', { id: 'profile', foto: localStorage.foto || '', nome: localStorage.nome || '' });
const avatar = (px = 32) => { const f = localStorage.foto, n = (localStorage.nome || '').trim(), st = `width:${px}px;height:${px}px;min-width:${px}px;border-radius:50%;object-fit:cover`; return f ? `<img src="${f}" alt="" style="${st}">` : n ? `<span style="${st};display:inline-flex;align-items:center;justify-content:center;font-weight:700;color:#fff;font-size:${Math.round(px * .45)}px;background:rgb(var(--v5))">${esc(n[0].toUpperCase())}</span>` : ''; };
const CATIC = [['home', 'Casa'], ['utensils', 'Alimentação'], ['car', 'Transporte'], ['gamepad', 'Lazer'], ['heart', 'Saúde'], ['book', 'Educação'], ['package', 'Outros'], ['banknote', 'Salário'], ['shopping', 'Compras'], ['zap', 'Contas de consumo'], ['gift', 'Presentes'], ['trending', 'Investimentos'], ['wallet', 'Carteira'], ['tag', 'Etiqueta']];
const DEFIC = { cat_moradia: 'home', cat_alimentacao: 'utensils', cat_transporte: 'car', cat_lazer: 'gamepad', cat_saude: 'heart', cat_educacao: 'book', cat_outros_d: 'package', cat_salario: 'banknote', cat_investimentos: 'trending', cat_outros_r: 'plus' };
const catIc = c => ICONS[c.icon] ? c.icon : DEFIC[c.id] || 'tag';
const cat = id => { const c = S.cat.find(x => x.id === id); return c ? { ...c, icon: `<span style="color:${c.color}">${ic(catIc(c), 'w-5 h-5')}</span>` } : { name: '—', icon: ic('tag'), color: '#94a3b8' }; };
const accName = id => S.acc.find(a => a.id === id)?.name || '—';
// Saldo = saldo inicial + movimentações PAGAS vinculadas à conta (transferência sai de uma e entra na outra).
const balance = (a, end) => S.tx.filter(t => t.status === 'paid' && (!end || t.date <= end)).reduce((s, t) => {
  if (t.type === 'income' && t.accountId === a.id) return s + t.amount;
  if (t.type === 'expense' && t.accountId === a.id) return s - t.amount;
  if (t.type === 'transfer') { if (t.accountId === a.id) s -= t.amount; if (t.toAccountId === a.id) s += t.amount; }
  return s;
}, a.initial || 0);
const inMonth = m => S.tx.filter(t => t.date.startsWith(m));
const inMonthR = m => inMonth(m).filter(t => t.status !== 'pending' || t.cardId); // Início: só realizado (pago/recebido e compras no cartão)
const sum = (l, type) => l.filter(t => t.type === type).reduce((s, t) => s + t.amount, 0);

/* ================= Tema ================= */
const PALS = [['violeta', 'Crepúsculo', '#0B0A16', '#12101F', '#25233D', '#8B5CF6', '#C4B5FD'], ['ciano', 'Glacial', '#05080B', '#0E1A24', '#1E3648', '#00B4F0', '#99DDF7'], ['oceano', 'Brasa Naval', '#001624', '#003049', '#115576', '#C1121F', '#F2A0A6'],
  ['azul', 'Azul Noturno', '#0D1117', '#121820', '#263544', '#3D5F8A', '#A7B7C9'], ['inverno', 'Bosque Nevado', '#071018', '#111F2D', '#28394B', '#38506A', '#A9BED3'], ['floresta', 'Floresta', '#021010', '#081F1C', '#224B40', '#406D61', '#A9C9BE'], ['carmesim', 'Carmesim', '#0B0B0B', '#151012', '#2D1A1E', '#8B0D1A', '#F5F2ED']]; // id, nome, bg0, bg1, bg3, destaque, claro
const palChip = (p, on, ck) => `<button type="button" data-a="pal" data-id="${p[0]}" class="pc" style="background:${p[4]};${on ? `border:2px solid ${p[5]};box-shadow:0 0 0 3px ${p[5]}33;` : ''}"><span style="display:flex;height:32px;border-radius:9px;overflow:hidden"><i style="flex:1;background:${p[2]}"></i><i style="flex:1;background:${p[3]}"></i><i style="flex:1;background:${p[4]}"></i><i style="flex:1;background:${p[5]}"></i><i style="flex:1;background:${p[6]}"></i></span><span style="display:block;font-size:13px;font-weight:700;margin-top:8px;color:${p[6]}">${p[1]}</span><span style="display:block;font-size:11px;height:14px;color:${p[6]};opacity:.7">${on ? 'Em uso' : ''}</span></button>`;
function palSheet(open) { // folha de paletas na tela de início
  let el = $('#palsheet'); if (open === false) { el?.remove(); return; }
  if (localStorage.palsnd !== '0') dropLoad();
  if (!el) { el = document.createElement('div'); el.id = 'palsheet'; document.body.appendChild(el); }
  const cur = localStorage.pal || 'violeta';
  el.innerHTML = `<div class="bd" data-a="pal-close"></div><div class="sh" role="dialog" aria-label="Paleta de cores"><div style="width:40px;height:4px;border-radius:2px;background:rgb(var(--bd1));margin:0 auto 12px"></div><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:18px">Paleta de cores</b><button type="button" data-a="pal-snd" class="chip" style="min-height:32px">${localStorage.palsnd === '0' ? 'Som desligado' : 'Som da gota'}</button></div><div class="row">${PALS.map(p => palChip(p, p[0] === cur)).join('')}</div></div>`;
  const on = el.querySelector('[style*="box-shadow"]'); on?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}
function dropLoad() { // carrega o som real da gota (gota.mp3) já decodificado
  if (dropLoad.p) return dropLoad.p;
  try { const A = window.AudioContext || window.webkitAudioContext, c = dropSound.c || (dropSound.c = new A()); dropLoad.p = fetch('gota.mp3').then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(b => (dropLoad.b = b)).catch(() => (dropLoad.p = null)); } catch { }
  return dropLoad.p;
}
function dropSound() { // gota de chuva na água: "plip" que sobe de tom, gotinha menor em seguida e chuvisco leve (sintetizado, sem arquivo)
  if (localStorage.palsnd === '0') return;
  try {
    const A = window.AudioContext || window.webkitAudioContext, c = dropSound.c || (dropSound.c = new A()), t = c.currentTime;
    c.resume?.();
    if (dropLoad.b) { const n = c.createBufferSource(), g = c.createGain(); n.buffer = dropLoad.b; g.gain.value = .9; n.connect(g); g.connect(c.destination); n.start(); return; }
    const nb = c.createBuffer(1, c.sampleRate * .06, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const tick = (d, f, v, len) => { const n = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(); n.buffer = nb; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.2;
      g.gain.setValueAtTime(v, t + d); g.gain.exponentialRampToValueAtTime(.0001, t + d + len); n.connect(bp); bp.connect(g); g.connect(c.destination); n.start(t + d); n.stop(t + d + len + .02); };
    const plip = (d, f0, f1, v, rise, len) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(f0, t + d); o.frequency.exponentialRampToValueAtTime(f1, t + d + rise);
      g.gain.setValueAtTime(.0001, t + d); g.gain.exponentialRampToValueAtTime(v, t + d + .006); g.gain.exponentialRampToValueAtTime(.0001, t + d + len);
      o.connect(g); g.connect(c.destination); o.start(t + d); o.stop(t + d + len + .02); };
    tick(0, 3200, .1, .035); plip(0, 820, 2100, .17, .07, .26);       // pingo principal
    tick(.13, 4200, .05, .025); plip(.13, 1500, 3000, .07, .045, .16); // gotinha menor
    for (let i = 0; i < 7; i++) tick(.25 + Math.random() * .8, 2600 + Math.random() * 2600, .012 + Math.random() * .02, .03); // chuvisco
  } catch {}
}
function setPal(id) { // uma gota cai no centro, faz o barulhinho e a paleta nova se espalha em ondas
  if (id === (localStorage.pal || 'violeta') || setPal.busy) return;
  const go = () => { localStorage.pal = id; applyTheme(); render(); if ($('#palsheet')) { const sc = $('#palsheet .row')?.scrollLeft || 0; palSheet(); const r = $('#palsheet .row'); if (r) r.scrollLeft = sc; } };
  const R = Math.hypot(innerWidth, innerHeight) / 2 + 30, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !document.startViewTransition) { go(); dropSound(); return; }
  setPal.busy = true; dropSound.c?.resume?.();
  const np = PALS.find(x => x[0] === id), ease = 'cubic-bezier(.25,.6,.3,1)';
  const drop = document.createElement('div'); drop.style.cssText = `position:fixed;left:50%;top:50%;width:14px;height:20px;margin:-10px 0 0 -7px;border-radius:50% 50% 50% 50%/62% 62% 38% 38%;background:${np[6]};box-shadow:0 0 12px ${np[5]};pointer-events:none;z-index:99999;opacity:0`;
  document.body.appendChild(drop);
  drop.animate([{ transform: 'translateY(-42vh)', opacity: 0 }, { opacity: 1, offset: .25 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' }).finished.then(() => {
    drop.remove(); dropSound();
    const rings = [0, 1, 2].map(i => { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:50%;top:50%;width:200px;height:200px;margin:-100px 0 0 -100px;border-radius:50%;pointer-events:none;opacity:0;view-transition-name:rip${i};border:${i ? 1.5 : 2.5}px solid ${np[6]}`; document.body.appendChild(d); return d; });
    const t = document.startViewTransition(go);
    t.ready.then(() => {
      document.documentElement.animate({ clipPath: ['circle(0px at 50% 50%)', `circle(${R}px at 50% 50%)`] }, { duration: 1100, easing: ease, pseudoElement: '::view-transition-new(root)' });
      const k = R / 100;
      rings.forEach((d, i) => d.animate([{ transform: 'scale(.05)', opacity: 0 }, { opacity: .7 - i * .15, offset: .1 }, { transform: `scale(${k * (1 - i * .14)})`, opacity: 0 }], { duration: 1100 + i * 100, delay: i * 140, easing: ease, fill: 'both' }));
    }).catch(() => {});
    t.finished.finally(() => { rings.forEach(d => d.remove()); setPal.busy = false; });
  }).catch(() => { setPal.busy = false; });
}
const applyTheme = () => {  // tema fixo: escuro
  document.documentElement.classList.add('dark'); if (!PALS.some(x => x[0] === localStorage.pal)) localStorage.pal = 'violeta'; document.documentElement.dataset.pal = localStorage.pal;
  sx.setAccent(localStorage.pal);
  { const p = PALS.find(x => x[0] === (localStorage.pal || 'violeta')); if (p) document.querySelector('meta[name=theme-color]')?.setAttribute('content', p[2]); }
  if (window.Chart) { const C = Chart.defaults; C.color = TH('mut'); C.borderColor = TH('bd0'); C.font.size = 11; C.animation.duration = 350;
    C.plugins.tooltip.backgroundColor = '#0b1020f2'; C.plugins.tooltip.borderColor = TH('v5'); C.plugins.tooltip.borderWidth = 1; C.plugins.tooltip.padding = 10; C.plugins.tooltip.cornerRadius = 8; C.plugins.tooltip.boxPadding = 4; C.plugins.tooltip.titleColor = '#fff'; C.plugins.tooltip.bodyColor = '#e5e7eb'; C.plugins.tooltip.titleFont = { weight: '700' };
    C.elements.bar.borderRadius = 5; C.datasets.bar.maxBarThickness = 26; C.datasets.bar.categoryPercentage = .7;
    for (const t of ['bar', 'line']) { const sc = Chart.overrides[t].scales || (Chart.overrides[t].scales = {}); for (const a of ['x', 'y']) { sc[a] = sc[a] || {}; sc[a].border = { ...(sc[a].border || {}), display: false }; if (a === 'x') sc[a].grid = { ...(sc[a].grid || {}), display: false }; } } }
};

/* ================= Status da nuvem ================= */
const ST = {
  synced: ['Sincronizado', 'bg-emerald-500'], syncing: ['Sincronizando...', 'bg-amber-500 animate-pulse'],
  offline: ['Offline', 'bg-slate-400'], auth: ['Erro de Autenticação', 'bg-rose-500'],
  signedout: ['Não conectado', 'bg-slate-400'], error: ['Erro ao sincronizar', 'bg-rose-500']
};
const syncBad = () => !!Sync.getSession() && (Sync.getStatus() === 'error' || (Sync.getStatus() === 'offline' && navigator.onLine === false));
function syncErrCard() { // desktop: mesmo cartão do estado "Não foi possível sincronizar"
  const { RED, REDBG, TX, MU, BD } = sx.C, off = Sync.getStatus() === 'offline';
  return `<div style="display:flex;align-items:center;gap:14px;padding:14px 18px;border-radius:14px;background:#fff;border:1px solid ${BD};margin-bottom:16px"><span style="width:44px;height:44px;border-radius:12px;background:${REDBG};color:${RED};display:flex;align-items:center;justify-content:center;flex:none">${sx.ic('x', 22)}</span><div style="flex:1;min-width:0"><b style="font-size:15px;color:${TX}">Não foi possível sincronizar</b><div style="font-size:13px;color:${MU}">${off ? 'Sem conexão.' : esc(Sync.getErr() || 'Houve um erro.')} Seus dados estão salvos neste aparelho.</div></div>${sx.btn('Tentar de novo', 'sec', 'refresh', 'md', '', 'data-a="synretry"')}</div>`;
}
function paintStatus(s) {
  if (S.view === 'dashboard' && isWide() && syncBad() !== !!S.synBad) { S.synBad = syncBad(); setTimeout(render, 0); }
  if (s === 'synced') localStorage.lastSync = Date.now(); paintSyncCard(s);
  const [l, c] = ST[s] || ST.offline, login = s === 'auth' || s === 'signedout';
  $('#syncBtn').dataset.a = login ? 'signin' : 'sync';
  DB.queue().then(q => { const n = q.length, err = s === 'error' && Sync.getErr ? ' — ' + Sync.getErr() : '';
    $('#sync').innerHTML = `<span class="w-2 h-2 rounded-full ${c}"></span><span class="hidden sm:inline">${l}${n && s !== 'syncing' ? ` · ${n} pendente${n > 1 ? 's' : ''}` : ''}</span>`;
    $('#sync').title = l + err + (n ? ` · ${n} alteração(ões) aguardando sincronizar` : '');
    $('#syncBtn').innerHTML = (login ? ic('sliders', 'w-4 h-4') : ic('refresh', 'w-4 h-4')) + (n ? `<span class="absolute -top-1 -right-1 min-w-[1rem] h-4 px-1 rounded-full bg-violet-500 text-white text-[10px] flex items-center justify-center">${n}</span>` : '');
    $('#syncBtn').title = login ? 'Configurar sincronização' : 'Forçar sincronização'; });
}

/* ================= Navegação / render ================= */
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#sbtn')?.click(); } });
function sbApply() { let m = false; try { m = localStorage.getItem('sbmin') === '1'; } catch { } document.body.classList.toggle('sbmin', m); const b = $('#side .sbt'); if (b) b.innerHTML = ic(m ? 'chevr' : 'chevl', 'w-4 h-4'); }
const WIC = { dashboard: 'home', insights: 'bulb', transactions: 'list', payments: 'cal', transfers: 'swap', cards: 'card', bancos: 'bank', metas: 'target', patrimonio: 'wallet', investments: 'trend', dre: 'chart', casal: 'heart', settings: 'sliders' };
const navBtn = (v, i, l, x = '') => `<button data-a="nav" data-id="${v}" title="${l}" class="nav text-left"${x}><span class="ico-m" style="display:contents">${ic(i, 'w-5 h-5')}</span><span class="ico-w" style="align-items:center">${sx.ic(WIC[v], 18)}</span><span class="lbl">${l}</span></button>`;
function paintSyncCard(s = Sync.getStatus()) {
  const r1 = $('#ucs'), r2 = $('#ucl'), dt = $('#ucd'), ci = $('#uci'); if (!r1) return;
  const L = { synced: ['Sincronizado', '#34D399', 'cloud'], syncing: ['Sincronizando…', '#FBBF24', 'refresh'], offline: ['Offline', '#94A3B8', 'cloud'], auth: ['Reconectar conta', '#FB7185', 'alert'], signedout: ['Não conectado', '#94A3B8', 'cloud'], error: ['Falha ao sincronizar', '#FB7185', 'alert'] }[s] || ['Offline', '#94A3B8', 'cloud'];
  r1.textContent = L[0]; dt.style.background = L[1]; dt.parentNode.style.setProperty('--sc', L[1]);
  ci.innerHTML = sx.ic(L[2], 18); ci.classList.toggle('spin', s === 'syncing');
  const t = +localStorage.lastSync || 0, m = Math.max(0, Math.round((Date.now() - t) / 6e4));
  r2.textContent = s === 'offline' ? 'Dados salvos no aparelho' : s === 'signedout' ? 'Entre para sincronizar' : s === 'syncing' ? 'Enviando alterações' : s === 'auth' || s === 'error' ? 'Toque para tentar de novo' : t ? (m < 1 ? 'agora há pouco' : m < 60 ? 'há ' + m + ' min' : m < 1440 ? 'há ' + Math.floor(m / 60) + ' h' : 'há ' + Math.floor(m / 1440) + ' d') : 'Aguardando a primeira vez';
}
setInterval(() => paintSyncCard(), 30000);
function buildNav() {
  $('#burger').innerHTML = ic('menu'); $('#sbtn').innerHTML = ic('search') + '<span class="sl">Pesquisar transação</span><kbd class="kb">' + (/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? '⌘ K' : 'Ctrl K') + '</kbd>';
  const n0 = vsLabel(S.vm);
  $('#side').innerHTML = `<div class="flex items-center gap-2 px-2 py-3 font-bold text-violet-400"><img src="ic-${appIcon()}-192.png" class="app-logo w-8 h-8 rounded-lg" alt=""><span class="lbl" style="flex:1"><b style="display:block;font-size:16px;color:#f1f5f9;line-height:1.1">Nostos</b><span class="brand-sub" style="font-size:12px;font-weight:500;color:rgb(var(--mut))">Finanças</span></span><button data-a="sbtoggle" class="sbt" aria-label="Recolher ou expandir o menu" title="Recolher ou expandir o menu">${ic('chevl', 'w-4 h-4')}</button></div>` +
    `<button type="button" class="wsw" data-a="wsw" aria-haspopup="dialog"><span class="wav">${esc((n0[0] || 'E').toUpperCase())}</span><span class="wt" style="flex:1;min-width:0"><b class="wn truncate">${esc(n0)}</b><span class="wsub">${wSub(S.vm)}</span></span>${sx.ic('cd', 16, '#A7AED0', 2)}</button>` +
    [['Visão geral', ['dashboard', 'insights']], ['Movimentação', ['transactions', 'payments', 'transfers', 'cards', 'bancos']], ['Planejamento', ['metas', 'patrimonio', 'investments', 'dre', 'casal']]].map(([g, ids]) => `<p class="gh lbl">${g}</p><div class="sbdiv"></div>` + ids.map(id => DNAV.find(x => x[0] === id)).filter(Boolean).map(([v, i, l]) => navBtn(v, i, l)).join('')).join('') +
    navBtn('settings', 'sliders', 'Configurações', ' style="margin-top:auto"') +
    (Sync.getSession() ? `<button data-a="signout" title="Sair da conta" class="nav nav-out text-left" style="color:#fb7185">${ic('logout', 'w-5 h-5')}<span class="lbl">Sair da conta</span></button>` : '') +
    `<div class="ucard" title="Estado da sincronização"><span class="uci" id="uci"></span><div class="uct"><div class="r1" id="ucs">Sincronizado</div><div class="r2" id="ucl"></div></div><i id="ucd"></i></div>`;
  paintSyncCard();
  sbApply();
  const bb = ([v, i, l]) => `<button data-a="nav" data-id="${v}" class="nav !flex-col !gap-1 !px-1 !py-2 text-[11px] rounded-none flex-1" style="min-height:56px">${ic(i, 'w-6 h-6')}${l}</button>`;
  $('#bottom').innerHTML = [['dashboard', 'home', 'Início'], ['transactions', 'list', 'Transações']].map(bb).join('') + `<button data-a="new-tx" class="nav-add" aria-label="Novo lançamento">${ic('plus', 'w-6 h-6')}</button>` + [['payments', 'calendar', 'Pagamentos'], ['more', 'grid', 'Mais']].map(bb).join('');
}
function paintProfile() { const b = $('#hprof'); if (b) b.innerHTML = avatar(36) || `<span style="width:36px;height:36px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#7C5CFF;color:#fff;font-weight:700">${esc((myName()[0] || 'E').toUpperCase())}</span>`; }
let VLAST = 'dashboard', VSTACK = [], VBACK = false;
function render() {
  if (S.view !== VLAST) { if (!VBACK && VLAST !== undefined) VSTACK.push(VLAST); if (VSTACK.length > 30) VSTACK.shift(); VLAST = S.view; } VBACK = false;
  selEnhance($('#view')); paintVsw(); paintProfile(); { const pb = $('#pbtn'); if (pb) { pb.hidden = S.view !== 'dashboard'; if (!pb.firstChild) pb.innerHTML = '<i></i>'; } } { const sl = $('#sbtn .sl'); if (sl) sl.textContent = isWide() ? 'Buscar transações, contas, cartões' : ['dashboard', 'transactions'].includes(S.view) ? 'Pesquisar transação' : 'Pesquisar'; }
  { const v = $('#view'); const w = S.view === 'settings' && isWide(); v.style.maxWidth = w ? '72rem' : ''; v.style.marginLeft = w ? '0' : ''; }
  paintBell(); mpLabel(); S.charts.forEach(c => c.destroy()); S.charts = []; $('#view').dataset.v = document.body.dataset.v = S.view;
  document.querySelectorAll('[data-a="nav"]').forEach(b => {
    const on = b.dataset.id === S.view || (b.dataset.id === 'more' && MORE.includes(S.view));
    b.classList.toggle('bg-violet-500', on && b.closest('#side')); b.classList.toggle('text-white', on && !!b.closest('#side'));
    b.classList.toggle('text-violet-500', on && !!b.closest('#bottom')); b.classList.toggle('font-semibold', on);
  });
  const hi = () => { const h = new Date().getHours(); return `<button data-a="sub" data-id="geral" class="inline-flex items-center gap-2 text-left" aria-label="Perfil">${avatar(32)}<span>` + 'Olá, ' + (localStorage.nome ? esc(localStorage.nome) + ', ' : '') + 'bem-vindo de volta' + '</span></button>'; };
  $('#title').innerHTML = S.view === 'dashboard' ? (isWide() ? 'Início' : hi()) : S.view === 'more' ? 'Mais' : NAV.find(n => n[0] === S.view)[2];
  if (isWide()) { const T = S.view === 'dashboard' ? 'Resumo' : S.view === 'more' ? 'Mais' : NAV.find(n => n[0] === S.view)[2]; $('#title').innerHTML = `<span>${esc(vsLabel(S.vm))}</span>${sx.ic('cr', 14, '#98A0BC', 2)}<b>${T}</b>`; }
  $('#subtitle').textContent = { casal: 'Despesas, painel e objetivos a dois', metas: 'Limites de gastos por categoria', dashboard: 'Veja o que está acontecendo nas suas finanças', cards: 'Gestão dos cartões de crédito', transfers: 'Entre as suas contas', transactions: 'Todos os lançamentos', payments: 'A pagar e a receber', bancos: 'Cruze o banco com os seus lançamentos', investments: 'Carteira e alocação', patrimonio: 'Bens, dívidas e patrimônio líquido', dre: 'Demonstração do resultado', insights: 'O que merece sua atenção hoje', settings: 'Preferências e cadastros' }[S.view];
  if (S.view === 'dashboard') { const l = inMonth(S.month), r = sum(l, 'income'), d = sum(l, 'expense'), by = {}; l.filter(t => t.type === 'expense').forEach(t => by[t.categoryId] = (by[t.categoryId] || 0) + t.amount);
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    if (r > 0 && d > 0 && top) $('#subtitle').textContent = `${ml(S.month)}: ${r >= d ? 'guardou ' + Math.round((r - d) / r * 100) + '% da renda' : 'gastou ' + Math.round((d - r) / r * 100) + '% a mais do que ganhou'} · maior gasto: ${cat(top[0]).name} (${Math.round(top[1] / d * 100)}%)`; }
  $('#fab').classList.toggle('hidden', S.vm !== 'eu' || !['dashboard', 'transactions', 'cards', 'payments'].includes(S.view));
  document.querySelectorAll('.nav-add').forEach(b => { b.style.visibility = S.vm === 'eu' ? '' : 'hidden'; });
  paintCC();
  if (S.vm !== 'eu' && S.view === 'bancos') $('#view').innerHTML = '<div class="card"><p class="text-sm text-slate-500">A conciliação com o banco é só da visão <b>Eu</b>.</p></div>';
  else ({ dashboard: isWide() ? dashWide : dashboardM, more, insights: insightsView, transactions, transfers, cards, payments, investments, patrimonio, bancos, dre, casal: casalView, metas: metasView, settings })[S.view]();
  if (S.view === 'dashboard' && S.vm === 'eu') { const cc = ccAlerts(); if (cc.n) $('#view').insertAdjacentHTML('afterbegin', `<div data-a="nav" data-id="bancos" class="cursor-pointer rounded-xl px-4 py-3 text-sm mb-3" style="background:rgba(244,63,94,.12);border:1px solid rgba(244,63,94,.4)"><b>${cc.n} ${cc.n > 1 ? 'contas divergem' : 'conta diverge'} do banco</b><br><span class="text-xs text-neutral-400">${cc.list.slice(0, 3).map(i => esc(i.t0.name) + ' ' + (i.diff > 0 ? '+' : '−') + brl(Math.abs(i.diff))).join(' · ')} · toque para conciliar</span></div>`); }
  if (S.view === 'dashboard' && isWide() && syncBad()) $('#view').insertAdjacentHTML('afterbegin', syncErrCard());
  if (S.vm !== 'eu' && !['settings', 'casal'].includes(S.view)) $('#view').insertAdjacentHTML('afterbegin', `<div class="card !p-3 mb-3 text-xs" style="border-color:rgb(var(--v4)/.5)">${S.vm === 'casal' ? ic('heart', 'w-4 h-4').replace('<svg', '<svg style="display:inline;vertical-align:-3px;margin-right:4px;color:rgb(var(--v4))"') + 'Visão <b>Casal</b>: soma dos seus dados com o que ' + esc(ptName()) + ' compartilhou.' : 'Visão de <b>' + esc(ptName()) + '</b>: só o que foi compartilhado com você.'} ${S.vm === 'casal' && isWide() ? 'Você pode editar e excluir os seus lançamentos; os de ' + esc(ptName()) + ' são só leitura. Para lançar algo novo, volte para <b>Eu</b>.' : 'Somente leitura. Volte para <b>Eu</b> para lançar ou editar.'}</div>`);
  if (S.couple?.partner && S.jn) {
    if (S.view === 'insights') $('#view').insertAdjacentHTML('afterbegin', jnInsights());
    if (S.view === 'dashboard' && S.vm === 'casal') { const r = jnResumo(); if (r) { const f = $('#view').firstElementChild; if (f) f.insertAdjacentHTML('afterend', r); else $('#view').innerHTML = r; } }
  }
  jnBanner();
}

/* ================= Objetivos em conjunto (criar, editar ou arquivar precisa do OK do outro) ================= */
const jnWho = u => u === S.jn?.me ? myName() : ptName();
async function jnLoad() {
  if (!S.couple?.partner || !Sync.jointList) { S.jn = null; return; }
  const me = Sync.getSession()?.uid || Sync.getSession()?.user?.id;
  try { S.jn = { list: await Sync.jointList(), me }; } catch (e) { console.warn('objetivos', e); S.jn = S.jn || { list: [], me, err: true }; }
  jnNotify();
}
const jnTodo = () => { const me = S.jn?.me, r = []; for (const i of S.jn?.list || []) { if (i.status === 'pending' && i.created_by !== me) r.push({ t: 'item', i }); if (i.status === 'active' && i.change && i.change.by !== me) r.push({ t: 'chg', i }); } return r; };
const jnNotes = () => (S.jn?.list || []).filter(i => i.notice && i.notice.to === S.jn.me);
const jnNoteTx = i => { const n = i.notice, w = `<b>${esc(jnWho(n.by))}</b>`, t = `“${esc(i.title)}”`;
  return { item_ok: `${w} aprovou o objetivo ${t}`, item_no: `${w} recusou o objetivo ${t}`, chg_ok: `${w} aprovou a alteração em ${t}`, chg_no: `${w} recusou ${n.archive ? 'arquivar' : 'alterar'} ${t}`, arq_ok: `${w} aprovou arquivar ${t}` }[n.type] || ''; };
function jnNotify() { // avisa uma vez (notificação do aparelho, se os lembretes estiverem ligados)
  if (!S.jn) return; let seen; try { seen = JSON.parse(localStorage.cl_jn_seen || '[]'); } catch { seen = []; }
  const ids = [...jnTodo().map(x => 'p' + x.i.id + (x.i.change?.by ? 'c' : '')), ...jnNotes().map(i => 'n' + i.id + i.notice.type)], novos = ids.filter(x => !seen.includes(x));
  if (!novos.length) return; localStorage.cl_jn_seen = JSON.stringify(ids);
  if (!seen.length && !localStorage.cl_jn_init) { localStorage.cl_jn_init = '1'; return; }
  const n = jnNotes().filter(i => novos.includes('n' + i.id + i.notice.type))[0], p = jnTodo()[0];
  try { notify(n ? jnNoteTx(n).replace(/<[^>]+>/g, '') : `${novos.length} pedido(s) de objetivo aguardando o seu OK`, 'casal'); } catch { }
}
const jnAge = i => Math.floor((Date.now() - new Date(i.created_at)) / 864e5);
function jnForm(o, cb) {
  $('#jnf')?.remove(); const d = document.createElement('div'); d.id = 'jnf'; d.className = 'fpbd'; d.dataset.a = 'jnfx';
  d.innerHTML = `<div class="card" style="display:block;width:min(380px,100%);padding:1.2rem" role="dialog" aria-modal="true" aria-label="${esc(o.title)}"><p class="text-lg font-semibold mb-1">${esc(o.title)}</p>${o.hint ? `<p class="text-xs text-neutral-400 mb-3">${o.hint}</p>` : ''}<div class="flex flex-col gap-2.5 mb-3">${o.fields.map(f => `<label class="text-xs text-neutral-400 flex flex-col gap-1">${esc(f.l)}<input class="inp" data-k="${f.k}" type="${f.t || 'text'}" ${f.m ? 'inputmode="decimal"' : ''} placeholder="${esc(f.p || '')}" value="${esc(f.v || '')}" maxlength="60"></label>`).join('')}</div><div class="flex gap-2"><button class="btn btn-p flex-1" data-a="jnfok">${esc(o.ok || 'Salvar')}</button><button class="btn flex-1" data-a="jnfx">Cancelar</button></div></div>`;
  d._cb = cb; document.body.appendChild(d); d.querySelector('input')?.focus();
}
async function jnRun(fn) { try { await fn(); await jnLoad(); render(); return true; } catch (x) { alert((x.message || x) + ''); return false; } }
const jnNew = (pre = {}) => jnForm({ title: 'Novo objetivo em conjunto', hint: `${esc(ptName())} precisa aprovar antes de valer.`, ok: 'Enviar para aprovação',
  fields: [{ k: 't', l: 'Nome do objetivo', p: 'Ex.: Viagem de aniversário', v: pre.t }, { k: 'v', l: 'Quanto vocês querem juntar (R$)', p: '0,00', m: 1, v: pre.v }] }, v => {
  if (!v.t.trim()) throw 'Dê um nome ao objetivo.'; const tg = numBR(v.v); if (!(tg > 0)) throw 'Informe o valor do objetivo.';
  return jnRun(() => Sync.jointPropose('meta', v.t.trim(), tg, 50)); });
const jnAporte = i => jnForm({ title: 'Guardar em “' + i.title + '”', hint: 'O aporte vale na hora e aparece para os dois.', ok: 'Guardar',
  fields: [{ k: 'v', l: 'Valor (R$)', p: '0,00', m: 1 }, { k: 'd', l: 'Data', t: 'date', v: new Date().toISOString().slice(0, 10) }, { k: 'n', l: 'Observação (opcional)' }] }, v => {
  const n = numBR(v.v); if (!(n > 0)) throw 'Informe o valor.'; return jnRun(() => Sync.jointAddEntry(i.id, n, 'in', v.d || null, v.n || null)); });
const jnNo = id => jnForm({ title: 'Recusar', hint: `${esc(ptName())} vai receber um aviso.`, ok: 'Recusar', fields: [{ k: 'r', l: 'Motivo (opcional)', p: 'Ex.: vamos deixar para depois da reforma' }] }, v => jnRun(() => Sync.jointAnswer(id, false, v.r.trim() || null)));
const jnSum = i => i.entries.reduce((s, e) => s + +e.amount, 0);
function jnForecast(i) { // média dos aportes dos últimos 90 dias
  const lim = Date.now() - 90 * 864e5, m = i.entries.filter(e => new Date(e.date) >= lim).reduce((s, e) => s + +e.amount, 0) / 3, falta = Math.max(0, i.target - jnSum(i));
  if (falta <= 0) return 'Objetivo alcançado 🎉'; if (m <= 0) return 'Sem aportes recentes para prever o prazo';
  const mm = Math.ceil(falta / m); return `No ritmo atual: ${mm >= 24 ? Math.round(mm / 12 * 10) / 10 + ' anos' : mm + (mm === 1 ? ' mês' : ' meses')}`;
}
function jnCardAtivo(i, full) {
  const me = S.jn.me, s = jnSum(i), pc = Math.max(0, Math.min(100, s / i.target * 100)), por = [me, S.couple.partner.id].map(u => [u, i.entries.filter(e => e.user === u).reduce((a, e) => a + +e.amount, 0)]);
  const es = i.entries.slice(0, 4).map(e => `<li class="flex justify-between gap-2 text-xs"><span class="truncate">${esc(jnWho(e.user))} · ${String(e.date).slice(8, 10)}/${String(e.date).slice(5, 7)}${e.note ? ' · ' + esc(e.note) : ''}</span><span>+${brl(e.amount)}</span></li>`).join('');
  return `<div class="card"><div class="flex items-center gap-2 mb-2"><span class="dial-ic" style="width:2rem;height:2rem">${ic('heart', 'w-4 h-4')}</span><p class="font-semibold flex-1 truncate">${esc(i.title)}</p></div>
  <p class="text-2xl font-bold">${brl(s)} <span class="text-sm font-normal text-neutral-400">de ${brl(i.target)}</span></p><div class="h-2 rounded-full bg-bg3 my-2 overflow-hidden"><div style="width:${pc}%;height:100%;background:rgb(var(--v5))"></div></div>
  <p class="text-xs text-neutral-400">${Math.round(pc)}% · faltam ${brl(Math.max(0, i.target - s))} · ${jnForecast(i)}</p>
  <p class="text-xs mt-1">${por.map(([u, v]) => `${esc(jnWho(u))}: <b>${brl(v)}</b>`).join(' · ')}</p>
  ${i.change ? '<p class="text-[11px] mt-1" style="color:rgb(var(--v4))">Alteração aguardando resposta</p>' : ''}
  ${full ? `<div class="flex gap-2 my-3"><button class="btn btn-p !py-1.5 !px-3 text-sm" data-a="jent" data-id="${i.id}">Guardar</button></div>${es ? `<ul class="flex flex-col gap-1 mb-2">${es}</ul>` : ''}${i.change ? '' : `<div class="flex gap-3 text-xs text-neutral-400"><button data-a="jedit" data-id="${i.id}" class="underline">Editar (pede OK)</button><button data-a="jarq" data-id="${i.id}" class="underline">Arquivar (pede OK)</button></div>`}` : ''}</div>`;
}
const jnNoteCard = i => `<div class="card !p-3" style="border-color:rgb(var(--v4)/.6)"><p class="text-sm mb-1">${/_no$/.test(i.notice.type) ? '💔 ' : '✅ '}${jnNoteTx(i)}</p>${i.notice.reason ? `<p class="text-xs text-neutral-400 mb-2">Motivo: “${esc(i.notice.reason)}”</p>` : ''}<div class="flex gap-2">${i.notice.type === 'item_no' ? `<button class="btn btn-p !py-1.5 !px-3 text-sm" data-a="jre" data-id="${i.id}">Ajustar e reenviar</button>` : ''}<button class="btn !py-1.5 !px-3 text-sm" data-a="jdis" data-id="${i.id}">Ok</button></div></div>`;
function juntos() {
  const el = $('#cbody') || $('#view'), p = S.couple?.partner;
  if (!p) { el.innerHTML = `<div class="card text-center"><span class="dial-ic" style="width:3.5rem;height:3.5rem;margin:0 auto .6rem">${ic('heart', 'w-6 h-6')}</span><p class="font-semibold mb-1">Objetivos em conjunto</p><p class="text-sm text-neutral-400 mb-3">Convide a pessoa para juntar dinheiro por objetivos, como uma viagem ou a casa própria.</p><button class="btn btn-p" data-a="cptab" data-id="share">Convidar</button></div>`; return; }
  if (!S.jn) { el.innerHTML = '<div class="card text-sm text-neutral-400">Carregando…</div>'; jnLoad().then(() => { if (S.view === 'casal') casalView(); }); return; }
  const me = S.jn.me, L = S.jn.list, td = jnTodo(), nt = jnNotes(), btn = (a, id, l, c = 'btn') => `<button class="${c} !py-1.5 !px-3 text-sm" data-a="${a}" data-id="${id}">${l}</button>`;
  const todo = td.map(x => { const i = x.i, c = i.change, idade = jnAge(i), tx = x.t === 'item' ? `<b>${esc(jnWho(i.created_by))}</b> propõe o objetivo “${esc(i.title)}” de ${brl(i.target)}` : `<b>${esc(jnWho(c.by))}</b> quer ${c.archive ? 'arquivar' : 'alterar'} “${esc(i.title)}”${c.title ? ' → ' + esc(c.title) : ''}${c.target ? ' · meta ' + brl(c.target) : ''}`;
    return `<div class="card !p-3" style="border-color:rgb(var(--v4)/.6)"><p class="text-sm mb-2">${tx}${idade >= 3 ? ` <span class="text-[11px]" style="color:rgb(var(--v4))">· aguardando há ${idade} dias</span>` : ''}</p><div class="flex gap-2">${btn('jok', i.id, 'Aprovar', 'btn btn-p')}${btn('jno', i.id, 'Recusar')}</div></div>`; }).join('');
  const wait = L.filter(i => (i.status === 'pending' && i.created_by === me) || (i.status === 'active' && i.change?.by === me)).map(i => `<div class="card !p-3 flex items-center gap-2 text-sm"><span class="flex-1 min-w-0">Aguardando <b>${esc(ptName())}</b>: ${i.status === 'pending' ? 'novo objetivo' : i.change.archive ? 'arquivar' : 'alterar'} “${esc(i.title)}”</span>${btn('jwd', i.id, 'Retirar')}</div>`).join('');
  const act = L.filter(i => i.status === 'active').map(i => jnCardAtivo(i, true)).join('');
  const WD = isWide(), actL = L.filter(i => i.status === 'active'), gTot = actL.reduce((q, i) => q + jnSum(i), 0), gAlvo = actL.reduce((q, i) => q + i.target, 0), nAg = td.length + L.filter(i => (i.status === 'pending' && i.created_by === me) || (i.status === 'active' && i.change?.by === me)).length;
  const kq = (l, v, sb, c = sx.C.TX) => sx.card(`<div style="font-size:14px;color:${sx.C.MU}">${l}</div><div style="font-size:24px;font-weight:800;color:${c};margin:6px 0 2px;letter-spacing:-.02em">${v}</div><div style="font-size:13px;color:${sx.C.MU}">${sb}</div>`, 'flex:1;min-width:0', 18);
  const kpiW = WD ? `<div style="display:flex;gap:16px;margin-bottom:16px">${kq('Guardado juntos', brl(gTot), `${actL.length} ${actL.length === 1 ? 'objetivo' : 'objetivos'}`)}${kq('Meta dos dois', brl(gAlvo), gAlvo ? Math.round(gTot / gAlvo * 100) + '% concluído' : 'sem objetivos')}${kq('Aguardando OK', String(nAg), nAg ? 'pedidos em aberto' : 'nada pendente', nAg ? sx.C.WARN : sx.C.OK)}${kq('Parceria', esc(ptName()), 'objetivos compartilhados', sx.C.ACC)}</div>` : '';
  el.innerHTML = `${kpiW}<div class="card !p-3 text-xs text-neutral-400">${ic('heart', 'w-4 h-4').replace('<svg', '<svg style="display:inline;vertical-align:-3px;margin-right:4px;color:rgb(var(--v4))"')}Objetivos que vocês juntam a dois. Criar, alterar ou arquivar precisa do OK de <b>${esc(ptName())}</b>; os aportes valem na hora.</div>
  <button class="btn btn-p w-full my-3" data-a="jnew">+ Novo objetivo</button>${S.jn.err ? '<div class="card text-sm text-neutral-400 mb-3">Não consegui atualizar agora. Mostrando o que já estava salvo.</div>' : ''}
  ${nt.length ? `<p class="kick px-1">Respostas</p><div class="flex flex-col gap-2 mb-3">${nt.map(jnNoteCard).join('')}</div>` : ''}${todo ? `<p class="kick px-1">Aguardando você (${td.length})</p><div class="flex flex-col gap-2 mb-3">${todo}</div>` : ''}${wait ? `<p class="kick px-1">Aguardando ${esc(ptName())}</p><div class="flex flex-col gap-2 mb-3">${wait}</div>` : ''}
  <div class="flex flex-col gap-3" ${WD ? 'style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr))"' : ''}>${act || (!todo && !wait && !nt.length ? '<div class="card text-sm text-neutral-400 text-center">Nada por aqui ainda. Que tal começar por um objetivo, como a viagem dos sonhos ou a reserva dos dois?</div>' : '')}</div>`;
}
function jnResumo() { // Início e Insights na visão Casal
  const act = (S.jn?.list || []).filter(i => i.status === 'active'); if (!act.length) return '';
  const tot = act.reduce((s, i) => s + jnSum(i), 0), alvo = act.reduce((s, i) => s + i.target, 0);
  return `<p class="kick px-1">Objetivos em conjunto</p><div class="card"><div class="flex items-baseline gap-2"><span class="text-xl font-bold">${brl(tot)}</span><span class="text-xs text-neutral-400">de ${brl(alvo)} · ${act.length} objetivo(s)</span></div>${act.map(i => { const s = jnSum(i), pc = Math.min(100, s / i.target * 100); return `<div class="mt-3"><div class="flex justify-between text-xs"><span>${esc(i.title)}</span><span class="text-neutral-400">${brl(s)} / ${brl(i.target)}</span></div><div class="h-2 rounded-full bg-bg3 my-1 overflow-hidden"><div style="width:${pc}%;height:100%;background:rgb(var(--v5))"></div></div><p class="text-[11px] text-neutral-400">${jnForecast(i)}</p></div>`; }).join('')}<button data-a="jgo" class="btn w-full mt-3 !py-1.5 text-sm">Abrir objetivos</button></div>`;
}
function jnInsights() { // "Respostas do casal" + relatório na visão Casal
  if (!S.couple?.partner || !S.jn) return '';
  const me = S.jn.me, L = S.jn.list, nt = jnNotes(), td = jnTodo(), wait = L.filter(i => (i.status === 'pending' && i.created_by === me) || (i.status === 'active' && i.change?.by === me));
  let h = '';
  if (nt.length || td.length || wait.length) h += `<p class="kick px-1">Respostas do casal</p><div class="flex flex-col gap-2">${nt.map(jnNoteCard).join('')}${td.length ? `<button data-a="jgo" class="card !p-3 text-sm text-left">${td.length} pedido(s) aguardando o seu OK ›</button>` : ''}${wait.map(i => `<div class="card !p-3 text-sm">⏳ Aguardando <b>${esc(ptName())}</b>: “${esc(i.title)}”</div>`).join('')}</div>`;
  if (S.vm === 'casal') { const act = L.filter(i => i.status === 'active'); if (act.length) { const por = [me, S.couple.partner.id].map(u => [u, act.reduce((a, i) => a + i.entries.filter(e => e.user === u).reduce((s, e) => s + +e.amount, 0), 0)]), tt = por[0][1] + por[1][1];
    h += `<p class="kick px-1 mt-3">Quem coloca nos objetivos</p><div class="card"><div class="flex h-3 rounded-full overflow-hidden bg-bg3 mb-2"><div style="width:${tt ? por[0][1] / tt * 100 : 50}%;background:rgb(var(--v5))"></div><div style="width:${tt ? por[1][1] / tt * 100 : 50}%;background:rgb(251 191 160)"></div></div>${por.map(([u, v]) => `<div class="flex justify-between text-sm"><span>${esc(jnWho(u))}</span><b>${brl(v)}${tt ? ' · ' + (u === me ? Math.round(v / tt * 100) : 100 - Math.round(por[0][1] / tt * 100)) + '%' : ''}</b></div>`).join('')}</div>`; } }
  return h ? `<div class="flex flex-col gap-2 mb-3">${h}</div>` : '';
}
/* Casal › Despesas e Painel: lançamentos marcados "Dividir com…" (meus e do parceiro). O acerto guarda neste aparelho quais despesas já foram acertadas (cl_acertos: id → data): elas continuam na lista, marcadas como "Acertada", e saem só do saldo. */
const mesNome = m => MESF[+m.slice(5) - 1] + (m.slice(0, 4) !== nowDate().slice(0, 4) ? ' de ' + m.slice(0, 4) : '');
const cz = () => isWide() ? { W: 1, MU: sx.C.MU, TX: sx.C.TX, BD: sx.C.BD, ME: sx.C.ACC, PT: '#0B7F72', OK: sx.C.OK, OKBG: sx.C.OKBG, RED: sx.C.RED, REDBG: sx.C.REDBG, BLUE: sx.C.BLUE, BLUEBG: sx.C.BLUEBG, BOX: '#FAFBFE', LN: '#EEF0F6', FILL: '#F2F3F9', WHITE: '#fff' }
  : { W: 0, MU: 'rgb(var(--mut))', TX: 'inherit', BD: 'rgb(var(--bd0))', ME: 'rgb(var(--v4))', PT: '#2dd4bf', OK: '#34d399', OKBG: 'rgba(16,185,129,.14)', RED: '#fb7185', REDBG: 'rgba(244,63,94,.14)', BLUE: '#93c5fd', BLUEBG: 'rgba(59,130,246,.14)', BOX: 'rgb(var(--bg2))', LN: 'rgb(var(--bd0))', FILL: 'rgb(var(--bg3))', WHITE: 'rgb(var(--bg3))' };
const acRec = () => (S.rcMine || S.rc).find(r => r.id === 'pub:acerto' && !r._p);
const acSave = async m => { const rec = { ...(acRec() || {}), id: 'pub:acerto', map: m }, arr = S.rcMine || S.rc, i = arr.findIndex(r => r.id === 'pub:acerto' && !r._p); if (i >= 0) arr[i] = rec; else arr.push(rec); await DB.put('recon', rec); };
function acOwn() { // despesas que EU acertei: id (como eu vejo) → data. Fica num registro sincronizado, então vale em todos os meus aparelhos e a outra pessoa também lê
  const m = { ...(acRec()?.map || {}) }; let ch = false;
  try { const l = JSON.parse(localStorage.cl_acertos || 'null'); if (l) { Object.assign(m, l); ch = true; } } catch { }
  const lg = localStorage.cl_acerto; // marco antigo (só a data, neste aparelho): vira lista assim que os dados da outra pessoa chegam
  if (lg && (S.pt || !S.couple?.partner)) { [...S.own.tx.filter(t => !t.deleted), ...(S.pt?.tx || [])].filter(t => t.split && t.type === 'expense' && t.date <= lg).forEach(t => { m[t.id] ||= lg; }); ch = true; }
  if (ch && S.vm !== 'ela') { localStorage.removeItem('cl_acertos'); localStorage.removeItem('cl_acerto'); acSave(m); }
  return m;
}
function acPt() { // o que a outra pessoa acertou, traduzido para os meus ids: o que é meu aparece para ela como "p:id" e o dela como "id"
  const m = {}; Object.entries((S.pt?.rc || []).find(r => r.id === 'pub:acerto')?.map || {}).forEach(([k, d]) => { m[k.startsWith('p:') ? k.slice(2) : 'p:' + k] = d; });
  return m;
}
const acMap = () => ({ ...acPt(), ...acOwn() });
const acRegister = async L => { const m = acOwn(), d = nowDate(); L.forEach(t => { m[t.id] = d; }); await acSave(m); };
const acUndo = async () => { const m = acOwn(), last = Object.values(m).sort().pop(); Object.keys(m).forEach(k => { if (m[k] === last) delete m[k]; }); await acSave(m); };
function casalSplit(m = S.month) {
  const me = myName(), pt = ptName(), own = acOwn(), ac = { ...acPt(), ...own }, pc = t => t.splitPct ?? 50, oth = t => Math.round(t.amount * pc(t)) / 100; // oth = parte da outra pessoa
  const ex = (t, by) => ({ ...t, by, oth: oth(t), ok: !!ac[t.id], at: ac[t.id] || '' });
  const every = [...S.own.tx.filter(t => t.split && t.type === 'expense' && !t.deleted).map(t => ex(t, 0)), ...(S.pt?.tx || []).filter(t => t.split && t.type === 'expense').map(t => ex(t, 1))];
  const all = every.filter(t => t.date.slice(0, 7) === m).sort((x, y) => y.date.localeCompare(x.date) || y.amount - x.amount), l = all.filter(t => !t.ok), done = all.filter(t => t.ok);
  const sm = (L, k) => L.filter(t => t.by === k).reduce((q, t) => q + t.amount, 0), ow = (L, k) => L.filter(t => t.by === k).reduce((q, t) => q + t.oth, 0);
  const a = sm(l, 0), b = sm(l, 1), o0 = ow(l, 0), o1 = ow(l, 1), ta = sm(all, 0), tb = sm(all, 1);
  return { own, every, all, l, done, a, b, tot: a + b, o0, o1, dev: Math.round((o0 - o1) * 100) / 100, ta, tb, ttot: ta + tb, me, pt, eq: all.every(t => pc(t) === 50), lastAc: done.map(t => t.at).filter(Boolean).sort().pop() || '' };
}
function casalCats(L, n = 6) {
  const catOf = id => S.own.cat.find(x => x.id === id) || S.pt?.cat.find(x => x.id === id) || { name: 'Sem categoria' }, c = {};
  L.forEach(t => { const o = (c[t.categoryId || '-'] ||= { n: catOf(t.categoryId).name, a: 0, b: 0 }); o[t.by ? 'b' : 'a'] += t.amount; });
  return Object.values(c).map(o => ({ ...o, v: o.a + o.b })).sort((x, y) => y.v - x.v).slice(0, n);
}
const czBar = (Z, a, b, h = 8) => `<div style="display:flex;height:${h}px;border-radius:99px;overflow:hidden;gap:2px">${a ? `<i style="flex:${a};background:${Z.ME}"></i>` : ''}${b ? `<i style="flex:${b};background:${Z.PT}"></i>` : ''}</div>`;
const czLeg = (Z, me, pt) => `<div style="display:flex;gap:16px;font-size:13px;color:${Z.MU};margin-top:8px"><span style="display:inline-flex;align-items:center;gap:6px"><i style="width:10px;height:10px;border-radius:3px;background:${Z.ME}"></i>${esc(me)}</span><span style="display:inline-flex;align-items:center;gap:6px"><i style="width:10px;height:10px;border-radius:3px;background:${Z.PT}"></i>${esc(pt)}</span></div>`;
const czBox = (Z, title, sub, inner, style = '') => Z.W ? sx.card(sx.ch(title, sub) + inner, style) : `<div class="card" style="${style}"><p class="font-semibold">${title}</p>${sub ? `<p class="text-xs text-neutral-400 mb-3">${sub}</p>` : '<div class="mb-2"></div>'}${inner}</div>`;
const czK = (Z, t, v, s, c = Z.TX) => Z.W ? sx.card(`<div style="font-size:14px;color:${Z.MU}">${t}</div><div style="font-size:24px;font-weight:800;color:${c};margin:6px 0 2px;letter-spacing:-.02em">${v}</div><div style="font-size:13px;color:${Z.MU}">${s}</div>`, 'flex:1;min-width:0', 18)
  : `<div class="card !p-3" style="min-width:0"><p class="text-xs text-neutral-400">${t}</p><p class="text-lg font-bold mt-1" style="color:${c};letter-spacing:-.02em">${v}</p><p class="text-[11px] text-neutral-400 mt-0.5">${s}</p></div>`;
const casalBanner = (Z, D) => { if (!D.done.length) return ''; const mine = D.done.some(t => D.own[t.id]); return `<div style="display:flex;align-items:center;gap:10px;padding:11px 14px;border-radius:12px;background:${Z.BLUEBG};color:${Z.BLUE};font-size:13.5px;line-height:19px;margin-bottom:${Z.W ? 16 : 12}px"><span style="flex:none">${sx.ic('check', 16)}</span><span style="flex:1;min-width:0">${D.done.length} ${D.done.length === 1 ? 'despesa acertada' : 'despesas acertadas'}${D.lastAc ? ' em ' + fdate(D.lastAc) : ''}${mine ? '' : ' por ' + esc(D.pt)}: continuam na lista e não entram no saldo.</span>${mine ? `<button type="button" data-a="acundo" style="flex:none;border:0;background:none;color:inherit;font-family:inherit;font-weight:600;font-size:13px;text-decoration:underline;cursor:pointer;padding:6px">Desfazer acerto</button>` : ''}</div>`; };
function casalDesp() {
  const el = $('#cbody'), Z = cz(), D = casalSplit(), { all, l, ta, tb, ttot, dev, me, pt, done, eq } = D, ini = n => (n || '?')[0].toUpperCase(), pc = x => ttot ? Math.round(x / ttot * 100) : 0, col = n => n ? Z.PT : Z.ME, mes = mesNome(S.month);
  if (!all.length) { const none = !D.every.length; return void (el.innerHTML = Z.W ? sx.card(sx.empty('users', none ? 'Nenhuma despesa compartilhada ainda' : `Nada dividido em ${mes}`, none ? `Ao criar uma despesa, ative “Dividir com ${esc(pt)}” e ela aparece aqui para vocês dois.` : 'Troque o mês no topo para ver outros meses ou crie uma despesa dividida.', sx.btn('Nova transação', 'pri', 'plus', 'md', '', 'data-a="new-tx"')), 'min-height:290px;display:flex;align-items:center;justify-content:center', 24) : `<div class="card text-center"><span class="dial-ic" style="width:3.5rem;height:3.5rem;margin:0 auto .6rem">${ic('users', 'w-6 h-6')}</span><p class="font-semibold mb-1">${none ? 'Nenhuma despesa compartilhada ainda' : 'Nada dividido em ' + mes}</p><p class="text-sm text-neutral-400 mb-3">${none ? `Ao criar uma despesa, ative “Dividir com ${esc(pt)}” e ela aparece aqui para vocês dois.` : 'Troque o mês no topo para ver outros meses.'}</p><button class="btn btn-p" data-a="new-tx">Nova transação</button></div>`); }
  const how = eq ? 'divisão meio a meio' : 'conforme a divisão de cada despesa', quit = !l.length && done.length;
  const k4 = dev ? czK(Z, dev > 0 ? `${esc(pt)} deve a ${esc(me)}` : `${esc(me)} deve a ${esc(pt)}`, brl(Math.abs(dev)), how, Z.OK) : czK(Z, quit ? 'Contas acertadas' : 'Contas em dia', brl(0), quit ? 'acerto de ' + fdate(D.lastAc) : how, Z.OK);
  const lim = S.cpAll ? 400 : Z.W ? 12 : 20, moreBtn = all.length > (Z.W ? 12 : 20) ? `<div style="padding:12px 16px;${Z.W ? `border-top:1px solid ${Z.BD}` : 'text-align:center'}"><button type="button" data-a="cpall" style="border:0;background:none;color:${Z.W ? sx.C.ACC : 'rgb(var(--v4))'};font-family:inherit;font-weight:600;font-size:13.5px;cursor:pointer;padding:4px">${S.cpAll ? 'Mostrar menos' : `Ver todas (${all.length})`}</button></div>` : '';
  const catsBox = czBox(Z, 'Quem pagou o quê', 'por categoria', casalCats(all).map(c => `<div style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:6px"><span>${esc(c.n)}</span><b>${brl(c.v)}</b></div>${czBar(Z, c.a, c.b)}</div>`).join('') + czLeg(Z, me, pt), 'flex:1;min-width:0');
  if (Z.W) {
    const tpl = '64px minmax(0,1fr) 130px 96px 60px 116px', row = t => sx.tr([`<span style="color:${Z.MU}">${t.date.slice(8)}/${t.date.slice(5, 7)}</span>`, `<b style="font-weight:600">${esc(t.description)}</b>${t.ok ? ' ' + sx.chip('Acertada', 'ok') : ''}`, esc(casalCats([t], 1)[0].n), sx.chip(`${Math.round((100 - (t.splitPct ?? 50)) * 10) / 10} / ${Math.round((t.splitPct ?? 50) * 10) / 10}`, (t.splitPct ?? 50) === 50 ? 'gray' : 'blue'), sx.avatar(ini(t.by ? pt : me), col(t.by), 26), '>' + `<b>${brl(t.amount)}</b>`], tpl, 48, `cursor:pointer;${t.ok ? 'opacity:.62;' : ''}`, `data-a="cptx" data-id="${t.id}" data-by="${t.by}" tabindex="0" role="button"`);
    el.innerHTML = `${casalBanner(Z, D)}<div style="display:flex;gap:16px">${czK(Z, 'Total compartilhado', brl(ttot), `${all.length} ${all.length === 1 ? 'despesa' : 'despesas'} em ${mes}`)}${czK(Z, esc(me) + ' pagou', brl(ta), pc(ta) + '% do total')}${czK(Z, esc(pt) + ' pagou', brl(tb), pc(tb) + '% do total')}${k4}</div>
    <div style="display:flex;gap:16px;margin-top:16px;align-items:flex-start"><div style="flex:1.6;min-width:0;background:#fff;border:1px solid ${Z.BD};border-radius:14px;overflow:hidden"><div style="padding:16px"><b style="font-size:16px">Despesas compartilhadas</b><div style="font-size:13px;color:${Z.MU}">toque numa despesa para ver, editar ou excluir</div></div>${sx.th(['Data', 'Descrição', 'Categoria', 'Divisão', 'Pagou', '>Valor'], tpl)}${all.slice(0, lim).map(row).join('')}${moreBtn}</div>${catsBox}</div>`;
    return;
  }
  const row = t => `<button type="button" class="card !p-3 w-full text-left flex items-center gap-3" data-a="cptx" data-id="${t.id}" data-by="${t.by}" style="${t.ok ? 'opacity:.62' : ''}">${sx.avatar(ini(t.by ? pt : me), col(t.by), 36)}<span class="flex-1 min-w-0"><span class="block font-medium truncate">${esc(t.description)}</span><span class="block text-xs text-neutral-400 truncate">${t.date.slice(8)}/${t.date.slice(5, 7)} · ${esc(casalCats([t], 1)[0].n)} · ${Math.round((100 - (t.splitPct ?? 50)) * 10) / 10}/${Math.round((t.splitPct ?? 50) * 10) / 10}${t.ok ? ' · Acertada' : ''}</span></span><b class="shrink-0">${brl(t.amount)}</b></button>`;
  el.innerHTML = `${casalBanner(Z, D)}<div class="grid grid-cols-2 gap-2 mb-3">${czK(Z, 'Total em ' + mes, brl(ttot), `${all.length} ${all.length === 1 ? 'despesa' : 'despesas'}`)}${k4}</div>
  <div class="card mb-3"><p class="text-xs text-neutral-400 mb-2">Quem pagou</p>${czBar(Z, ta, tb, 10)}<div class="flex justify-between text-sm mt-2"><span>${esc(me)} <b>${brl(ta)}</b> · ${pc(ta)}%</span><span>${esc(pt)} <b>${brl(tb)}</b> · ${pc(tb)}%</span></div></div>
  <button class="btn btn-p w-full mb-3" data-a="acerto">Acertar contas</button>
  <p class="kick px-1">Despesas compartilhadas</p><div class="flex flex-col gap-2 mb-3">${all.slice(0, lim).map(row).join('')}</div>${moreBtn}${catsBox}`;
}
/* Casal › Painel: resumo do mês, para onde foi o dinheiro e principais gastos das despesas divididas */
function casalPainel() {
  const el = $('#cbody'), Z = cz(), D = casalSplit(), { every, all, ta, tb, ttot, dev, me, pt, l } = D, mes = mesNome(S.month), ini = n => (n || '?')[0].toUpperCase();
  if (!all.length) { const none = !every.length; el.innerHTML = Z.W ? sx.card(sx.empty('pie', none ? 'Nenhuma despesa compartilhada ainda' : `Nada dividido em ${mes}`, none ? `Ao criar uma despesa, ative “Dividir com ${esc(pt)}” e o painel do casal aparece aqui.` : 'Troque o mês no topo para ver outros meses.', sx.btn('Nova transação', 'pri', 'plus', 'md', '', 'data-a="new-tx"')), 'min-height:290px;display:flex;align-items:center;justify-content:center', 24) : `<div class="card text-center"><p class="font-semibold mb-1">${none ? 'Nenhuma despesa compartilhada ainda' : 'Nada dividido em ' + mes}</p><p class="text-sm text-neutral-400 mb-3">${none ? `Ao criar uma despesa, ative “Dividir com ${esc(pt)}” e o painel aparece aqui.` : 'Troque o mês no topo para ver outros meses.'}</p><button class="btn btn-p" data-a="new-tx">Nova transação</button></div>`; return; }
  const hoje = nowDate(), curM = hoje.slice(0, 7), dim = new Date(+S.month.slice(0, 4), +S.month.slice(5), 0).getDate(), dias = S.month === curM ? +hoje.slice(8) : S.month < curM ? dim : 0;
  const pm = addMonths(S.month + '-01', -1).slice(0, 7), pv = every.filter(t => t.date.slice(0, 7) === pm).reduce((q, t) => q + t.amount, 0), dl = pv ? Math.round((ttot - pv) / pv * 100) : null, pc = x => ttot ? Math.round(x / ttot * 100) : 0;
  const top = all.slice().sort((x, y) => y.amount - x.amount).slice(0, 5), cats = casalCats(all), cmax = cats[0]?.v || 1;
  const kf = v => hidden() ? '••' : Math.abs(v) >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0).replace('.', ',') + 'k' : String(Math.round(v));
  const ms = [5, 4, 3, 2, 1, 0].map(i => addMonths(S.month + '-01', -i).slice(0, 7)), by = ms.map(m => { const L = every.filter(t => t.date.slice(0, 7) === m); return { m, a: L.filter(t => !t.by).reduce((q, t) => q + t.amount, 0), b: L.filter(t => t.by).reduce((q, t) => q + t.amount, 0) }; }), mx = Math.max(1, ...by.map(x => x.a + x.b)), H = Z.W ? 130 : 110;
  const bars = by.map(x => { const ha = x.a ? Math.max(4, Math.round(x.a / mx * H)) : 0, hb = x.b ? Math.max(4, Math.round(x.b / mx * H)) : 0, cur = x.m === S.month, t = x.a + x.b; return `<div style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px;opacity:${cur ? 1 : .62}"><span style="font-size:12px;font-weight:${cur ? 700 : 500};color:${cur ? Z.TX : Z.MU}">${t ? kf(t) : '–'}</span><div style="height:${H}px;width:100%;max-width:46px;display:flex;flex-direction:column;justify-content:flex-end;gap:2px">${hb ? `<i style="height:${hb}px;background:${Z.PT};border-radius:6px 6px ${ha ? 2 : 0}px ${ha ? 2 : 0}px"></i>` : ''}${ha ? `<i style="height:${ha}px;background:${Z.ME};border-radius:${hb ? 2 : 6}px ${hb ? 2 : 6}px 0 0"></i>` : ''}</div><span style="font-size:12px;color:${Z.MU}">${MES[+x.m.slice(5) - 1]}</span></div>`; }).join('');
  const k1 = czK(Z, 'Gasto do casal', brl(ttot), dl == null ? `${all.length} ${all.length === 1 ? 'despesa' : 'despesas'} em ${mes}` : `${dl > 0 ? '+' : ''}${dl} % sobre ${MESF[+pm.slice(5) - 1]}`);
  const k2 = czK(Z, 'Média por dia', dias ? brl(ttot / dias) : '–', dias ? `em ${dias} ${dias === 1 ? 'dia' : 'dias'}` : 'mês que ainda não começou');
  const k3 = czK(Z, 'Maior despesa', brl(top[0].amount), esc(top[0].description));
  const k4 = czK(Z, 'Quem pagou mais', esc(ta >= tb ? me : pt), `${pc(Math.max(ta, tb))} % do total`, ta >= tb ? Z.ME : Z.PT);
  const chart = czBox(Z, 'Resumo dos últimos 6 meses', 'quanto o casal dividiu por mês, por quem pagou', `<div style="display:flex;gap:${Z.W ? 14 : 6}px;align-items:flex-end;padding-top:4px">${bars}</div>${czLeg(Z, me, pt)}`, 'flex:1.6;min-width:0');
  const onde = czBox(Z, 'Para onde foi', 'por categoria em ' + esc(mes), cats.map(c => `<div style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;gap:10px;font-size:14px;margin-bottom:6px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.n)} <span style="color:${Z.MU}">· ${pc(c.v)} %</span></span><b>${brl(c.v)}</b></div><div style="width:${Math.max(6, c.v / cmax * 100)}%">${czBar(Z, c.a, c.b)}</div></div>`).join(''), 'flex:1;min-width:0');
  const catOf = t => casalCats([t], 1)[0].n;
  const maiores = czBox(Z, 'Principais gastos', 'as maiores despesas de ' + esc(mes), top.map((t, i) => `<button type="button" data-a="cptx" data-id="${t.id}" data-by="${t.by}" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;cursor:pointer;padding:10px 0;${i ? `border-top:1px solid ${Z.LN}` : ''}">${sx.avatar(ini(t.by ? pt : me), t.by ? Z.PT : Z.ME, 32)}<span style="flex:1;min-width:0"><b style="display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.description)}</b><span style="font-size:12.5px;color:${Z.MU}">${t.date.slice(8)}/${t.date.slice(5, 7)} · ${esc(catOf(t))}${t.ok ? ' · Acertada' : ''}</span></span><b style="flex:none">${brl(t.amount)}</b></button>`).join(''), 'flex:1.6;min-width:0');
  const quem = czBox(Z, 'Quem pagou', 'parte paga em ' + esc(mes), `${czBar(Z, ta, tb, 10)}<div style="display:flex;flex-direction:column;gap:6px;margin-top:10px;font-size:14px"><div style="display:flex;justify-content:space-between"><span>${esc(me)} · ${pc(ta)} %</span><b>${brl(ta)}</b></div><div style="display:flex;justify-content:space-between"><span>${esc(pt)} · ${pc(tb)} %</span><b>${brl(tb)}</b></div></div><div style="margin-top:14px;padding:11px 14px;border-radius:12px;background:${dev ? Z.REDBG : Z.OKBG};color:${dev ? Z.TX : Z.OK};font-size:13.5px;line-height:19px">${dev ? `Saldo em aberto: <b>${esc(dev > 0 ? pt : me)}</b> deve <b>${brl(Math.abs(dev))}</b> a <b>${esc(dev > 0 ? me : pt)}</b>.` : l.length ? 'Os dois pagaram o que deviam.' : 'Contas acertadas.'}</div>${dev ? `<div style="margin-top:12px">${Z.W ? sx.btn('Acertar contas', 'pri', 'check', 'md', 'width:100%', 'data-a="acerto"') : '<button class="btn btn-p w-full" data-a="acerto">Acertar contas</button>'}</div>` : ''}`, 'flex:1;min-width:0');
  el.innerHTML = Z.W ? `<div style="display:flex;gap:16px">${k1}${k2}${k3}${k4}</div><div style="display:flex;gap:16px;margin-top:16px;align-items:stretch">${chart}${onde}</div><div style="display:flex;gap:16px;margin-top:16px;align-items:stretch">${maiores}${quem}</div>`
    : `<div class="grid grid-cols-2 gap-2 mb-3">${k1}${k2}${k3}${k4}</div><div class="flex flex-col gap-3">${chart}${onde}${maiores}${quem}</div>`;
}
/* Pop-up de uma despesa dividida: minha (editar/excluir) ou do parceiro (só leitura) — quadros E3 e E4 do design; no celular, o mesmo conteúdo com as cores do tema escuro */
function casalTx(t) {
  const Z = cz(), { MU, TX, RED, BLUE, BLUEBG } = Z, mine = !t._p, me = myName(), pt = ptName(), payer = mine ? me : pt, pc = t.splitPct ?? 50, o = Math.round(t.amount * pc) / 100, p = Math.round((t.amount - o) * 100) / 100, pOther = Math.round(pc * 10) / 10, pPay = Math.round((100 - pc) * 10) / 10;
  const cn = t.categoryId ? (S.own.cat.find(x => x.id === t.categoryId) || S.pt?.cat.find(x => x.id === t.categoryId) || {}).name : '', an = (S.own.acc.find(x => x.id === t.accountId) || S.pt?.acc.find(x => x.id === t.accountId) || {}).name, ok = acMap()[t.id] || '';
  const mP = mine ? me : pt, mO = mine ? pt : me, cP = mine ? Z.ME : Z.PT, cO = mine ? Z.PT : Z.ME;
  const mp = (nm, pcv, v, c) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:14px;padding:3px 0"><span style="display:flex;align-items:center;gap:8px"><i style="width:10px;height:10px;border-radius:3px;background:${c};display:inline-block"></i>${esc(nm)} · ${pcv} %</span><b>${brl(v)}</b></div>`;
  const note = ok ? `<div style="display:flex;gap:10px;align-items:flex-start;margin-top:14px;padding:12px 14px;border-radius:12px;background:${Z.OKBG};color:${Z.OK};font-size:13.5px;line-height:20px"><span style="flex:none;margin-top:1px">${sx.ic('check', 16)}</span><span>Acertada em ${fdate(ok)}: esta despesa já não entra no saldo.</span></div>`
    : mine ? `<p style="margin:14px 0 0;font-size:13.5px;color:${MU}">${esc(pt)} deve <b style="color:${TX}">${brl(o)}</b> a você por esta despesa. Para mudar a divisão, toque em Editar.</p>`
    : `<div style="display:flex;gap:10px;align-items:flex-start;margin-top:14px;padding:12px 14px;border-radius:12px;background:${BLUEBG};color:${BLUE};font-size:13.5px;line-height:20px"><span style="flex:none;margin-top:1px">${sx.ic('lock', 16)}</span><span>Só quem criou o lançamento pode editar ou excluir. Você vê a sua parte e acompanha o acerto: ${esc(me)} deve <b>${brl(o)}</b> a ${esc(pt)}.</span></div>`;
  const head = `<div style="margin-top:${Z.W ? 18 : 0}px;font-size:13px;color:${MU}">Despesa${cn ? ' · ' + esc(cn) : ''}${Z.W ? '' : ` · criada ${mine ? 'por você' : 'por ' + esc(pt)}`}</div>
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:16px;margin-top:2px"><b style="font-size:${Z.W ? 22 : 18}px;line-height:28px;font-weight:800;min-width:0;overflow:hidden;text-overflow:ellipsis">${esc(t.description)}</b><b style="font-size:${Z.W ? 24 : 18}px;font-weight:800;color:${RED};white-space:nowrap;letter-spacing:-.02em">−${brl(t.amount)}</b></div>
    <div style="font-size:13.5px;color:${MU};margin-top:4px">${fdate(t.date)}${an ? '  ·  ' + esc(an) : ''}  ·  Pago por <b style="color:${TX}">${esc(payer)}</b></div>
    <div style="display:flex;height:10px;border-radius:99px;overflow:hidden;gap:2px;margin:16px 0 10px"><i style="flex:${p || 0.001};background:${cP}"></i><i style="flex:${o || 0.001};background:${cO}"></i></div>${mp(mP, pPay, p, cP)}${mp(mO, pOther, o, cO)}${note}`;
  if (!Z.W) { const f = openModal(mine ? 'Lançamento compartilhado' : 'Lançamento de ' + esc(pt), head, null, true), mf = $('.mfoot', f);
    if (mine) { mf.insertAdjacentHTML('afterbegin', `<button type="button" class="btn" data-a="del-tx" data-id="${t.id}" aria-label="Excluir lançamento" style="color:#fb7185;border-color:rgba(244,63,94,.6)">${sx.ic('trash', 18)}</button>`); mf.insertAdjacentHTML('beforeend', `<button type="button" class="btn btn-p flex-1" data-a="edit-tx" data-id="${t.id}">Editar</button>`); }
    return; }
  const f = openModal('', '', null, true); f.classList.add('wp'); f.style.maxWidth = '560px';
  f.innerHTML = `<div style="display:flex;gap:14px;align-items:flex-start"><div style="flex:1;min-width:0"><h2 style="font-size:20px;line-height:26px;font-weight:800;margin:0">${mine ? 'Lançamento compartilhado' : 'Lançamento de ' + esc(pt)}</h2><div style="font-size:13.5px;color:${MU};margin-top:3px">Criado ${mine ? 'por você' : 'por ' + esc(pt)} em ${fdate(t.date)}</div></div>${sx.ibtn('x', 'Fechar', 'border-color:transparent', 'data-a="drx"')}</div>${head}
    <div style="display:flex;justify-content:${mine ? 'space-between' : 'flex-end'};align-items:center;margin-top:22px;gap:10px">${mine ? sx.ibtn('trash', 'Excluir lançamento', `width:42px;height:42px;color:${RED};border-color:#F1C4CE`, `data-a="del-tx" data-id="${t.id}"`) : ''}<span style="display:flex;gap:10px">${sx.btn('Fechar', 'sec', null, 'md', '', 'data-a="drx"')}${mine ? sx.btn('Editar', 'pri', 'pencil', 'md', '', `data-a="edit-tx" data-id="${t.id}"`) : ''}</span></div>`;
}
function acertoForm() {
  const Z = cz(), { dev, a, b, me, pt, tot, o0, o1, l } = casalSplit(), v = Math.abs(dev), { MU, TX, OK, RED, BD, OKBG } = Z, mes = mesNome(S.month), who = dev > 0 ? pt : me, to = dev > 0 ? me : pt, ini = n => (n || '?')[0].toUpperCase();
  const nota = `${l.length} ${l.length === 1 ? 'despesa dividida' : 'despesas divididas'} · ${brl(tot)} no total. ${esc(me)} pagou ${brl(a)} (parte de ${esc(pt)}: ${brl(o0)}); ${esc(pt)} pagou ${brl(b)} (parte de ${esc(me)}: ${brl(o1)}).`, aviso = `As despesas continuam na lista, marcadas como acertadas. O acerto vale para os dois: ${esc(pt)} também vê estas despesas como acertadas.`;
  if (Z.W) { // quadro E6: quem paga a quem, com o botão de registrar ao lado
    const f = openModal('', '', null, true); f.classList.add('wp'); f.style.maxWidth = '560px';
    f.innerHTML = `<div style="display:flex;gap:14px;align-items:flex-start"><div style="flex:1;min-width:0"><h2 style="font-size:20px;line-height:26px;font-weight:800;margin:0">Acertar contas de ${esc(mes)}</h2><div style="font-size:13.5px;line-height:20px;color:${MU};margin-top:3px">Depois de combinar o pagamento, registre o acerto: o saldo zera e as despesas ficam marcadas como acertadas.</div></div>${sx.ibtn('x', 'Fechar', 'border-color:transparent', 'data-a="drx"')}</div>
      ${dev ? `<div style="margin-top:18px;font-size:13.5px;color:${MU}">Quem deve a quem</div><div style="display:flex;align-items:center;gap:12px;margin-top:8px;padding:12px 14px;border:1px solid ${BD};border-radius:12px">${sx.avatar(ini(who), dev > 0 ? Z.PT : Z.ME, 34)}<div style="flex:1;min-width:0;font-size:14.5px"><b>${esc(who)}</b> paga a <b>${esc(to)}</b></div><b style="font-size:18px;white-space:nowrap">${brl(v)}</b>${sx.btn('Registrar acerto', 'pri', 'check', 'md', '', 'data-acok="1"')}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:12px;padding:11px 14px;border-radius:12px;background:${Z.FILL};font-size:14px"><span style="color:${MU}">Saldo de ${esc(me)} no mês</span><b style="color:${dev > 0 ? OK : RED}">${dev > 0 ? '+' : '−'} ${brl(v)} ${dev > 0 ? 'a receber' : 'a pagar'}</b></div>
      <div style="margin-top:12px;font-size:13px;line-height:19px;color:${MU}">${nota} ${aviso}</div>` : `<div style="margin-top:18px;padding:14px;border-radius:12px;background:${OKBG};color:${OK};font-size:14.5px;font-weight:600">Vocês estão quites${tot ? `: cada um pagou o que devia em ${brl(tot)} de despesas` : ''}.</div>`}
      <div style="display:flex;justify-content:flex-end;margin-top:22px">${sx.btn('Fechar', 'sec', null, 'md', '', 'data-a="drx"')}</div>`;
    const ok = $('[data-acok]', f); if (ok) ok.addEventListener('click', async e => { e.stopPropagation(); await acRegister(l); closeModal(); render(); });
    return;
  }
  const body = !dev ? `<p class="text-sm">Vocês estão quites${tot ? `: cada um pagou o que devia em ${brl(tot)} de despesas` : ''}.</p>`
    : `<p class="text-sm"><b>${esc(who)}</b> deve <b>${brl(v)}</b> a <b>${esc(to)}</b> em ${esc(mes)}.</p><p class="text-xs text-neutral-400">${nota}</p><p class="text-xs text-neutral-400">Depois de combinar o pagamento, registre o acerto. ${aviso}</p>`;
  const f = openModal('Acertar contas', body, dev ? async () => { await acRegister(l); render(); } : null, !dev);
  const sv = $('.mfoot .btn-p', f); if (sv) sv.textContent = 'Registrar acerto';
}
function casalView() {
  const p = S.couple?.partner, tab = p ? (S.cpTab || 'desp') : 'share', W = isWide(), TABS = [['desp', 'Despesas'], ['painel', 'Painel'], ['juntos', 'Objetivos'], ['share', W ? 'Convite e compartilhamento' : 'Convite']], mes = mesNome(S.month);
  const sub = { desp: 'Despesas compartilhadas de ' + mes, painel: 'Resumo, principais gastos e para onde foi', juntos: 'Objetivos e finanças que vocês dividem' }[tab] || 'Convide a pessoa para juntar dinheiro por objetivos';
  $('#view').innerHTML = (W ? sx.pageHead('Casal', p ? sub : 'Convide a pessoa para juntar dinheiro por objetivos', p ? sx.seg(TABS.map(x => x[1]), TABS.findIndex(x => x[0] === tab), 34, i => `data-a="cptab" data-id="${TABS[i][0]}"`) + (tab === 'desp' || tab === 'painel' ? sx.btn('Acertar contas', 'pri', 'check', 'md', '', 'data-a="acerto"') : '') : '')
    : p ? `<div class="flex gap-2 mb-3 overflow-x-auto" style="scrollbar-width:none">${TABS.map(([k, l]) => `<button data-a="cptab" data-id="${k}" class="btn shrink-0 !px-4 ${tab === k ? 'btn-p' : ''}">${l}</button>`).join('')}</div>` : '') + '<div id="cbody"></div>';
  if (tab === 'juntos') return juntos();
  if (tab === 'desp') return casalDesp();
  if (tab === 'painel') return casalPainel();
  $('#cbody').innerHTML = '<div id="sub"></div>'; subCasal();
}
function metasWide() { // Metas no desktop, igual ao design "Nostos · Desktop SaaS": objetivos com anel, aportes, quanto guardar e limites
  const { MU, TX, OK, RED, G, V, A, B, R, BD } = sx.C, COLS = [G, V, B, A], MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], all = objs(), m0 = nowDate().slice(0, 7), mm = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5) - +a.slice(5));
  const tot = all.reduce((q, o) => q + o.saved, 0), k = n => 'R$ ' + Math.round(n).toLocaleString('pt-BR');
  const cap = (() => { const ms = MN(4).slice(0, 3).map(m => { const x = inMonthR(m); return sum(x, 'income') - sum(x, 'expense'); }), av = ms.reduce((q, x) => q + x, 0) / 3, n = all.filter(o => o.due && o.saved < o.target).length || 1; return Math.max(0, av) / n; })();
  const need = o => o.due && o.saved < o.target ? (o.target - o.saved) / Math.max(1, mm(m0, o.due)) : 0;
  const goal = (o, i) => { const p = o.target > 0 ? Math.min(100, Math.round(o.saved / o.target * 100)) : 0, c = COLS[i % COLS.length], done = p >= 100, low = !done && o.due && need(o) > cap && cap > 0, [st, sk] = done ? ['Concluída', 'ok'] : low ? ['Abaixo do ritmo', 'warn'] : ['No ritmo', 'ok'];
    return sx.card(`<div style="display:flex;gap:16px;align-items:center">${sx.ring(p, c, 92)}<div style="min-width:0"><b style="font-size:17px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(o.name)}</b><div style="font-size:13px;color:${MU};margin:2px 0 6px">${o.due ? 'até ' + MES[+o.due.slice(5) - 1] + ' ' + o.due.slice(0, 4) : 'sem prazo'}</div>${sx.chip(st, sk, true)}</div></div><div style="display:flex;justify-content:space-between;font-size:14px;color:${MU};margin:16px 0"><span>Guardado <b style="color:${TX}">${k(o.saved)}</b></span><span>Meta <b style="color:${TX}">${k(o.target)}</b></span></div><div style="display:flex;gap:8px">${sx.btn('Aportar', 'pri', 'plus', 'md', '', `data-a="obj-add" data-id="${o.id}"`)}${sx.btn('Editar', 'sec', 'pencil', 'md', '', `data-a="edit-obj" data-id="${o.id}"`)}${sx.ibtn('trash', 'Excluir objetivo', `color:${R}`, `data-a="del-obj" data-id="${o.id}"`)}</div>`, 'min-width:0;'); };
  const log = all.flatMap(o => (o.log || []).map(x => ({ n: o.name, ...x }))).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5);
  const aportes = sx.card(sx.ch('Aportes recentes') + (log.map(x => `<div style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid #EEF0F6;font-size:14px"><span style="flex:1;font-weight:600">${esc(x.n)}</span><span style="color:${MU};width:60px">${x.d.slice(8)}/${x.d.slice(5, 7)}</span><b style="color:${x.v >= 0 ? OK : RED}">${x.v >= 0 ? '+' : '−'}${brl(Math.abs(x.v))}</b></div>`).join('') || `<p style="font-size:14px;color:${MU};margin:0">Os aportes que você registrar aparecem aqui.</p>`), 'flex:1.1;min-width:0');
  const nd = all.filter(o => need(o) > 0), mx = Math.max(...nd.map(need), 1);
  const guardar = sx.card(sx.ch('Quanto guardar por mês', 'para cumprir os prazos') + (nd.map(o => `<div style="margin-top:14px"><div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:6px"><span>${esc(o.name)}</span><b>${k(need(o))} / mês</b></div>${sx.pbar(need(o) / mx * 100, COLS[all.indexOf(o) % COLS.length])}</div>`).join('') || `<p style="font-size:14px;color:${MU};margin:0">Defina um prazo nos objetivos para ver quanto guardar por mês.</p>`), 'flex:1;min-width:0');
  const by = {}; inMonthR(S.month).filter(t => t.type === 'expense').forEach(t => by[t.categoryId] = (by[t.categoryId] || 0) + t.amount);
  const tpl = 'minmax(0,1fr) 140px 140px 150px 100px';
  const lim = sx.th(['Categoria', '>Limite', '>Gasto', 'Uso', ''], tpl, 'column-gap:16px;') + (S.goal.map(g => { const sp = by[g.categoryId] || 0, p = g.limit ? Math.round(sp / g.limit * 100) : 0, c = p > 100 ? R : p >= 80 ? A : G; return sx.tr([`<b style="font-weight:600">${esc(cat(g.categoryId).name)}</b>`, '>' + k(g.limit), '>' + k(sp), `<div style="display:flex;align-items:center;gap:10px"><div style="flex:1">${sx.pbar(Math.min(100, p), c)}</div><span style="font-size:13px;color:${MU};width:34px">${p}%</span></div>`, `><span style="display:inline-flex;gap:6px;align-items:center;justify-content:flex-end">${sx.btn('Editar', 'ghost', null, 'sm', '', `data-a="edit-goal" data-id="${g.id}"`)}${sx.ibtn('trash', 'Excluir limite', `color:${R}`, `data-a="del-goal" data-id="${g.id}"`)}</span>`], tpl, 50, 'column-gap:16px;'); }).join('') || `<p style="margin:0;padding:20px 16px;font-size:14px;color:${MU}">Nenhum limite definido. Crie um para acompanhar os gastos da categoria.</p>`);
  const P = poupInfo(), dv = devInfo(), IN = sx.IN, fim = (id, v, mn, mx, st = 1, un = '') => `<span style="display:inline-flex;align-items:center;gap:8px"><input id="${id}" type="number" min="${mn}" max="${mx}" step="${st}" value="${v}" style="${IN};width:96px" aria-label="${id === 'mp' ? 'Meta de poupança em %' : id === 'mr' ? 'Meta de reserva em meses' : 'Alerta Real × Projetado em %'}"><span style="font-size:14px;color:${MU}">${un}</span></span>`;
  const pr = P.rec > 0 ? (P.hit ? ['ok', 'Meta batida'] : ['warn', 'Abaixo da meta']) : ['gray', 'Sem receitas'], rs = P.rt ? Math.min(100, Math.round(P.meses / P.rt * 100)) : 0, ra = P.meses >= P.rt ? ['ok', 'Reserva completa'] : ['warn', 'Faltam ' + String(Math.round((P.rt - P.meses) * 10) / 10).replace('.', ',') + ' meses'];
  const reg = (t, sub, ctl, ext) => `<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:10px"><div><b style="font-size:15px">${t}</b><div style="font-size:13px;line-height:18px;color:${MU};margin-top:2px">${sub}</div></div>${ctl}${ext}</div>`;
  const prefs = sx.card(sx.ch('Poupança, reserva e alertas', 'valem para o app todo, inclusive no celular') + `<div style="display:flex;gap:28px;align-items:stretch;margin-top:4px">`
    + reg('Meta de poupança', '% da renda que você quer guardar por mês', fim('mp', P.meta, 0, 100, 1, '%'), `<div style="display:flex;align-items:center;gap:10px">${sx.chip(pr[1], pr[0], true)}<span style="font-size:13px;color:${MU}">${P.rec > 0 ? `você guardou ${Math.round(P.rate)}% em ${ml(S.month)}` : 'registre receitas para medir'}</span></div>`)
    + `<i style="width:1px;background:${BD}"></i>` + reg('Meta de reserva', 'quantos meses de gastos você quer ter guardados', fim('mr', P.rt, 1, 60, 1, 'meses'), `<div>${sx.pbar(rs, P.meses >= P.rt ? G : A)}<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:13px;color:${MU}"><span>hoje cobre <b style="color:${TX}">${hidden() ? '••' : String(Math.round(P.meses * 10) / 10).replace('.', ',')} meses</b></span>${sx.chip(ra[1], ra[0])}</div></div>`)
    + `<i style="width:1px;background:${BD}"></i>` + reg('Alerta Real × Projetado', 'avisa quando lançamentos vencidos e pendentes passam deste % do mês (0 desliga)', fim('dvp', localStorage.devPct ?? 5, 0, 100, 0.5, '%'), `<div style="display:flex;align-items:center;gap:10px">${sx.chip(dv.thr <= 0 ? 'Desligado' : dv.out.length ? dv.out.length + (dv.out.length === 1 ? ' mês em alerta' : ' meses em alerta') : 'Tudo em dia', dv.thr <= 0 ? 'gray' : dv.out.length ? 'warn' : 'ok', true)}${dv.out.length ? sx.link('Ver na DRE', 'data-a="rpgo"') : ''}</div>`) + '</div>', 'margin-top:16px');
  const limc = `<div style="background:#fff;border:1px solid ${BD};border-radius:14px;overflow:hidden;margin-top:16px"><div style="display:flex;justify-content:space-between;align-items:center;padding:16px"><b style="font-size:16px">Limites por categoria</b>${sx.btn('Novo limite', 'sec', 'plus', 'sm', '', 'data-a="new-goal"')}</div>${lim}</div>`;
  $('#view').innerHTML = sx.pageHead('Metas', `${all.length} ${all.length === 1 ? 'meta ativa' : 'metas ativas'} · ${k(tot)} guardados`, sx.btn('Novo objetivo', 'sec', 'plus', 'md', '', 'data-a="new-obj"'))
    + (all.length ? `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px">${all.map(goal).join('')}</div>` : sx.card(sx.empty('target', 'Nenhuma meta ainda', 'Defina quanto quer guardar e até quando.', sx.btn('Nova meta', 'pri', 'plus', 'md', '', 'data-a="new-obj"')), 'min-height:290px;display:flex;align-items:center;justify-content:center', 24))
    + `<div style="display:flex;gap:16px;margin-top:16px">${aportes}${guardar}</div>` + prefs + limc;
}

function metasView() { if (isWide()) return metasWide(); $('#view').innerHTML = '<div id="sub"></div>'; subMetas(); }
function jnBanner() { // aviso no topo de qualquer tela
  const td = jnTodo(), nt = jnNotes(), note = localStorage.cl_note, el = $('#view'), fora = S.view === 'casal' && S.cpTab !== 'share'; document.querySelector('#bottom [data-id=more]')?.classList.toggle('jn-dot', (td.length + nt.length) > 0 && !fora);
  if (note) el.insertAdjacentHTML('afterbegin', `<div class="card !p-3 mb-3 text-sm flex items-center gap-2" style="border-color:rgb(var(--v4)/.6)">${ic('heart', 'w-4 h-4')}<span class="flex-1">${esc(note)}</span><button class="btn !py-1 !px-3 text-xs" data-a="notex">Ok</button></div>`);
  if (!fora && S.view !== 'insights') { if (nt.length) el.insertAdjacentHTML('afterbegin', `<div class="flex flex-col gap-2 mb-3">${nt.slice(0, 2).map(jnNoteCard).join('')}</div>`);
    if (td.length) el.insertAdjacentHTML('afterbegin', `<button data-a="jgo" class="card !p-3 mb-3 text-sm w-full text-left flex items-center gap-2" style="border-color:rgb(var(--v4)/.6)">${ic('heart', 'w-4 h-4')}<span class="flex-1"><b>${td.length}</b> ${td.length > 1 ? 'pedidos aguardando' : 'pedido aguardando'} o seu OK em objetivos</span><span>›</span></button>`); }
}

/* ================= Views ================= */
const card = (l, v, c) => `<div class="card"><p class="text-xs text-slate-500">${l}</p><p class="text-xl font-bold mt-1 ${c}">${brl(v)}</p></div>`;

const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MN = n => Array.from({ length: n }, (_, i) => addMonths(S.month + '-01', -(n - 1 - i)).slice(0, 7));
const ml = m => MES[+m.slice(5) - 1] + '/' + m.slice(2, 4);
// Seletor de mês (popup com ano e grade de meses); pontinho = mês com lançamentos
const MESF = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const FULLM = MESF; // nomes dos meses em minúsculas (as telas do desktop usam este nome)
const mpLabel = () => { const l = $('#mlab'); if (l) l.textContent = (lockedM(S.month) ? '🔒 ' : '') + MESF[+S.month.slice(5) - 1] + ' ' + S.month.slice(0, 4); };
const lockedM = ym => S.rc.some(r => r.id === 'lock:' + ym && r.locked);
const isLk = d => !!d && lockedM(String(d).slice(0, 7));
const lkWarn = d => { alert(`🔒 ${MESF[+String(d).slice(5, 7) - 1]} de ${String(d).slice(0, 4)} está fechado. Destrave o mês (no seletor de mês) para alterar.`); return true; };
const lkTx = t => !!t && isLk(t.date) && lkWarn(t.date);
function mpDraw() {
  const btn = $('#mbtn'); if (btn) btn.setAttribute('aria-expanded', !!S.mpOpen); let box = $('#mpover');
  if (!S.mpOpen) { box?.remove(); return; }
  if (!box) { box = document.createElement('div'); box.id = 'mpover'; box.className = 'fpbd'; box.dataset.a = 'mpx'; document.body.appendChild(box); } // pop-up centralizado, igual ao seletor de data
  const Y = S.mpY, arrow = (d, t) => `<button type="button" data-a="mpy" data-d="${d}" aria-label="${d < 0 ? 'Ano anterior' : 'Próximo ano'}" class="flex items-center justify-center rounded-xl border border-white/10 hover:bg-white/10" style="width:44px;height:44px">${t}</button>`;
  const cells = MESF.map((n, i) => { const ym = Y + '-' + String(i + 1).padStart(2, '0'), on = ym === S.month, has = S.tx.some(t => t.date.startsWith(ym));
    return `<button type="button" data-a="mpm" data-id="${ym}" aria-pressed="${on}" class="flex flex-col items-center justify-center gap-1 rounded-xl text-sm ${on ? 'font-bold text-white' : 'hover:bg-white/10'}" style="height:46px;${on ? 'background:linear-gradient(135deg,#7c5cf0,#5b4bd6)' : 'background:rgb(255 255 255/.04)'}">${n.slice(0, 3)}${lockedM(ym) ? ' 🔒' : ''}<i style="width:5px;height:5px;border-radius:50%;background:${has ? (on ? '#fff' : '#fb923c') : 'transparent'}"></i></button>`; }).join('');
  box.innerHTML = `<div role="dialog" aria-modal="true" aria-label="Escolher mês" class="card" style="display:block;width:min(340px,100%);max-height:100%;overflow-y:auto;padding:.9rem;box-shadow:0 24px 60px -12px rgb(0 0 0/.75)">
    <div class="flex items-center justify-between mb-3">${arrow(-1, '‹')}<b class="text-base">${Y}</b>${arrow(1, '›')}</div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:.4rem">${cells}</div>
    <button type="button" data-a="mlock" class="btn w-full mt-3 inline-flex items-center justify-center gap-2" style="min-height:44px">${ic('lock', 'w-4 h-4')}${lockedM(S.month) ? 'Destravar ' : 'Fechar '}${MESF[+S.month.slice(5) - 1]} ${S.month.slice(0, 4)}</button>
    <p class="text-xs text-neutral-500 mt-3">O ponto laranja marca os meses com lançamentos. O cadeado marca meses fechados.</p>
    <div class="flex items-center justify-between mt-3 pt-3 border-t border-white/10"><button type="button" data-a="mpnow" class="text-sm font-semibold text-violet-400" style="min-height:44px">Mês atual</button><button type="button" data-a="mpc" class="btn btn-p" style="min-height:44px">Fechar</button></div></div>`;
}
const mpSet = ym => { S.month = ym; $('#month').value = ym; S.mpOpen = false; mpDraw(); render(); };
const cardUsedAt = (c, e) => cardTx(c).filter(t => t.date <= e).reduce((s, t) => s + (t.type === 'expense' ? t.amount : -t.amount), 0);
const debtSched = d => { const i = (d.rate || 0) / 100, n = d.n, P = d.principal, pmt = i ? P * i / (1 - Math.pow(1 + i, -n)) : P / n; let B = P;
  return Array.from({ length: n }, (_, k) => { const it = B * i, pr = pmt - it; B = Math.max(0, B - pr); return { m: addMonths(d.start + '-01', k).slice(0, 7), pr, it, bal: B }; }); };
const debtBal = (d, m) => m < d.start ? d.principal : (debtSched(d).filter(x => x.m <= m).pop()?.bal ?? d.principal);
const invAt = e => { if (e >= nowDate() && S.hold.some(h => h.pl)) return sumBy(S.hold, hv); const sn = S.snap.filter(x => x.date <= e).sort((a, b) => b.date.localeCompare(a.date))[0]; if (sn) return sn.total; const cur = sumBy(S.hold, hv); // sem foto da época: valor atual menos os aportes feitos depois (senão o histórico mostra R$ 0 e a variação "no mês" explode)
  return cur > 0 ? Math.max(0, cur - S.tx.filter(t => t.invest && t.date > e).reduce((s, t) => s + t.amount, 0)) : S.tx.filter(t => t.invest && t.date <= e).reduce((s, t) => s + t.amount, 0); };
const hd = (i, t, x = '') => `<div class="flex items-center justify-between mb-3 gap-2"><h3 class="font-semibold text-sm flex items-center gap-2"><span class="text-violet-400">${ic(i, 'w-4 h-4')}</span>${t}</h3>${x}</div>`;
const mk = (id, cfg, pick) => { const el = $('#' + id); if (!el || !window.Chart) return; cfg.options = cfg.options || {};
  if (cfg.type === 'line' && !cfg.options.interaction) cfg.options.interaction = { mode: 'index', intersect: false };
  cfg.options.onClick = cfg.type === 'line' ? undefined : pick ? (e, els, ch) => { if (els.length) pick(els[0].index, ch); } : (e, els, ch) => { if (els.length) mkClick(id, els[0].index, ch.data.labels[els[0].index]); }; // linhas não abrem popup
  S.charts.push(new Chart(el, cfg)); };
const tip = f => ({ callbacks: { label: f } });
const yb = { ticks: { callback: v => brl(v) } };


/* ================= Alertas (sino) e popups de detalhe ================= */
const DIAF = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'], f1g = v => v.toFixed(1).replace('.', ',');
function cashInv() { // faturas que VENCEM no mês selecionado (regime de caixa), seja qual for a competência
  return S.card.flatMap(c => [-2, -1, 0, 1].map(k => addMonths(S.month + '-01', k).slice(0, 7)).filter(m => dueOf(c, m).startsWith(S.month)).map(m => ({ c, m, f: fatura(c, m), p: faturaPaga(c, m), due: dueOf(c, m) }))).filter(x => x.f > .005 || x.p > .005);
}
function cv(c) { // fatura que o cartão tem a pagar no mês selecionado (caixa): a que VENCE nele; sem nenhuma, a do próprio mês
  const l = cashInv().filter(x => x.c.id === c.id).sort((a, b) => b.f - a.f)[0];
  return l ? { m: l.m, f: l.f, due: l.due } : { m: S.month, f: 0, due: dueOf(c, S.month) };
}

/* ================= Insights rápidos (aba "Insights" + resumo ao abrir) ================= */
function insights() {
  const hoje = nowDate(), m0 = hoje.slice(0, 7), dd = +hoje.slice(8), ld = new Date(+m0.slice(0, 4), +m0.slice(5), 0).getDate(), eom = `${m0}-${String(ld).padStart(2, '0')}`, left = ld - dd + 1, out = [];
  const pm = k => addMonths(m0 + '-01', -k).slice(0, 7), exp = (m, upto) => S.tx.filter(t => t.type === 'expense' && t.date.slice(0, 7) === m && +t.date.slice(8) <= upto), tot = l => sumBy(l, amt);
  const add = (id, sev, ico, title, text, rows = [], o = {}) => out.push({ id, sev, ico, title, text, rows, ...o }); // o: v/vs = valor à direita, go = ação do cartão no desktop
  const byC = l => l.reduce((o, t) => (o[t.categoryId] = (o[t.categoryId] || 0) + t.amount, o), {});
  if (S.vm === 'eu') { const cc = ccAlerts(); if (cc.n) add('conc', 'red', 'bank', `${cc.n} ${cc.n > 1 ? 'contas divergem' : 'conta diverge'} do banco`, 'O saldo do app (lançamentos) não bate com o do banco. Abra a Conciliação e lance o que falta.', cc.list.slice(0, 4).map(i => [i.t0.name, (i.diff > 0 ? '+' : '−') + brl(Math.abs(i.diff)), 'text-rose-400']), { v: brl(sumBy(cc.list, i => Math.abs(i.diff || 0))), vs: 'de diferença', go: 'data-a="nav" data-id="bancos"' }); }
  (S.couple?.pending_in || []).forEach(i => add('cp' + i.id, 'amber', 'heart', 'Convite de parceria', `${i.email} convidou você para o modo Casal. Aceite em Configurações → Casal.`, [], { go: 'data-a="nav" data-id="settings"' }));
  // a reserva (contas do tipo Poupança) fica fora do "quanto posso gastar", a menos que a pessoa ligue a chave no pop-up
  const a = alerts(), resA = S.acc.filter(x => x.type === 'Poupança'), resV = sumBy(resA, x => balC(x)), allV = S.acc.reduce((s, x) => s + balC(x), 0), incRes = !resA.length || localStorage.insRes === '1', saldo = incRes ? allV : allV - resV;
  // 1-2) caixa: quanto posso gastar e saldo projetado
  const pOut = S.tx.filter(t => t.type === 'expense' && t.status === 'pending' && !t.cardId && t.date <= eom), pIn = S.tx.filter(t => t.type === 'income' && t.status === 'pending' && t.date <= eom), fts = a.fat.filter(x => x.due <= eom);
  const cOut = tot(pOut) + sumBy(fts, x => x.v), livre = saldo - cOut, proj = livre + tot(pIn);
  add('livre', livre < 0 ? 'red' : 'info', 'wallet', 'Quanto posso gastar até o fim do mês', livre < 0 ? `Seus compromissos do mês passam o saldo em ${brl(-livre)}.` : `${brl(livre)} livres · cerca de ${brl(livre / left)} por dia (${left} dia(s)).`,
    [['Saldo nas contas', brl(saldo)], ['A pagar no mês', '−' + brl(tot(pOut)), 'text-rose-400'], ['Faturas que vencem', '−' + brl(sumBy(fts, x => x.v)), 'text-rose-400'], ['Livre para gastar', brl(livre), livre < 0 ? 'text-rose-400' : 'text-emerald-400'], ['Por dia', brl(livre / left)], ...(resA.length && !incRes ? [['Reserva (não contada)', brl(resV)]] : [])], { v: brl(livre / left), vs: 'por dia', go: 'data-a="glivre"' });
  const evs = [...pOut.map(t => ({ d: t.date, n: t.description, v: -t.amount, id: t.id, k: 'tx' })), ...fts.map(x => ({ d: x.due, n: 'Fatura ' + x.c.name, v: -x.v, c: x.c.id, m: x.m, k: 'fat' })), ...pIn.map(t => ({ d: t.date, n: t.description, v: t.amount, id: t.id, k: 'in' }))].map(e => ({ ...e, dc: e.d < hoje ? hoje : e.d })).sort((x, y) => x.dc.localeCompare(y.dc) || y.v - x.v);
  let run = saldo, neg = null, low = { v: saldo, d: hoje }; evs.forEach(e => { run += e.v; e.run = run; if (run < 0 && !neg) neg = e.dc; if (run < low.v) low = { v: run, d: e.dc }; });
  add('proj', neg ? 'red' : 'info', 'trending', 'Saldo projetado no fim do mês', neg ? `O saldo pode ficar negativo em ${fdate(neg).slice(0, 5)}. Fim do mês: ${brl(proj)}.` : `Deve fechar o mês com ${brl(proj)} nas contas.`,
    [['Saldo hoje', brl(saldo)], ['A receber no mês', '+' + brl(tot(pIn)), 'text-emerald-400'], ['A pagar + faturas', '−' + brl(cOut), 'text-rose-400'], ['Projetado', brl(proj), proj < 0 ? 'text-rose-400' : 'text-emerald-400'], ...(neg ? [['Fica negativo em', fdate(neg)]] : [])], { v: brl(proj), vs: 'no fim do mês', go: 'data-a="gproj"' });
  // 3) ritmo de gastos
  const c1 = byC(exp(m0, dd)), cur = tot(exp(m0, dd)), prev = [1, 2, 3].map(k => exp(pm(k), dd)).filter(l => tot(l) > 0), avg = prev.map(tot), av = avg.length ? avg.reduce((x, y) => x + y, 0) / avg.length : 0;
  let rit = null;
  if (av > 0) {
    const p = (cur / av - 1) * 100, pc = prev.map(byC), ac = id => pc.reduce((s, o) => s + (o[id] || 0), 0) / pc.length, why = [...new Set([...Object.keys(c1), ...pc.flatMap(Object.keys)])].map(id => [id, (c1[id] || 0) - ac(id)]).filter(x => p >= 0 ? x[1] > .5 : x[1] < -.5).sort((x, y) => p >= 0 ? y[1] - x[1] : x[1] - y[1]).slice(0, 3);
    rit = { cur, av, p, why };
    add('ritmo', p > 15 ? 'red' : p < -10 ? 'green' : 'info', 'activity', 'Ritmo de gastos', `Até o dia ${dd} você gastou ${brl(cur)}: ${p >= 0 ? f1g(p) + '% acima' : f1g(-p) + '% abaixo'} da sua média dos últimos meses (${brl(av)}).`, [['Gasto até hoje', brl(cur)], ['Média no mesmo ponto', brl(av)], ['Diferença', (p >= 0 ? '+' : '−') + f1g(Math.abs(p)) + '%', p > 15 ? 'text-rose-400' : '']], { v: brl(cur), vs: 'média ' + brl(av), go: 'data-a="gritmo"' });
  }
  // 4) categoria que mais subiu + maiores gastos
  const c0 = byC(exp(pm(1), dd)), up = Object.keys(c1).map(id => [id, c1[id] - (c0[id] || 0)]).sort((x, y) => y[1] - x[1])[0];
  if (up && up[1] > 0 && (c0[up[0]] || 0) > 0) add('subiu', up[1] / c0[up[0]] > .3 ? 'amber' : 'info', 'up', 'Categoria que mais subiu', `${cat(up[0]).name}: +${brl(up[1])} comparado ao mesmo ponto do mês passado.`, [['Este mês', brl(c1[up[0]])], ['Mês passado', brl(c0[up[0]])], ['Alta', '+' + brl(up[1]), 'text-rose-400']], { v: '+' + brl(up[1]), vs: 'vs. mês passado', go: `data-a="cat" data-c="${up[0]}"` });
  const big = exp(m0, 31).sort((x, y) => y.amount - x.amount).slice(0, 3);
  if (big.length) add('maiores', 'info', 'list', 'Maiores gastos do mês', big.map(t => `${t.description} (${brl(t.amount)})`).join(' · '), big.map(t => [`${fdate(t.date).slice(0, 5)} · ${t.description}`, brl(t.amount)]));
  // 5) fixos e assinaturas detectados
  const g = {}; S.tx.filter(t => t.type === 'expense' && t.date >= addMonths(m0 + '-01', -5).slice(0, 7) + '-01').forEach(t => { const k = t.description.toLowerCase().replace(/\(\d+\/\d+\)/g, '').replace(/[^a-zà-ú]+/g, ' ').trim(); if (k) (g[k] ||= []).push(t); });
  const fx = Object.values(g).filter(l => new Set(l.map(t => t.date.slice(0, 7))).size >= 3 && Math.max(...l.map(amt)) <= Math.min(...l.map(amt)) * 1.15).map(l => { l.sort((x, y) => y.date.localeCompare(x.date)); return { n: l[0].description.replace(/\s*\(\d+\/\d+\)/, ''), v: l[0].amount, d: l[0].date.slice(8) }; }).sort((x, y) => y.v - x.v), T = fx.reduce((s, x) => s + x.v, 0);
  if (fx.length) add('fixos', 'info', 'repeat', 'Gastos fixos e assinaturas', `${fx.length} gasto(s) se repetem todo mês e somam ${brl(T)}/mês.`, fx.slice(0, 8).map(x => [x.n, brl(x.v)]).concat([['Total por mês', brl(T), 'text-rose-400']]), { v: brl(T), vs: 'por mês', go: 'data-a="gfix"' });
  const inc = m => sumBy(S.tx.filter(t => t.type === 'income' && t.status === 'paid' && t.date.slice(0, 7) === m), amt), ims = [1, 2, 3].map(k => inc(pm(k))).filter(v => v > 0), rendaRef = ims.length ? ims.reduce((x, y) => x + y, 0) / ims.length : inc(m0);
  // 6) objetivos
  const mm = (x, y) => (+y.slice(0, 4) - +x.slice(0, 4)) * 12 + (+y.slice(5) - +x.slice(5));
  objs().filter(o => o.saved < o.target).forEach(o => { const falta = o.target - o.saved, n = o.due ? mm(m0, o.due) : 0, p = Math.round(o.saved / o.target * 100);
    add('obj' + o.id, o.due && n <= 0 ? 'red' : o.due && n <= 3 && p < 75 ? 'amber' : 'info', 'target', 'Objetivo: ' + o.name, o.due ? (n <= 0 ? `Prazo (${ml(o.due)}) chegou e faltam ${brl(falta)}.` : `Faltam ${brl(falta)}: guarde ${brl(falta / n)}/mês para chegar em ${ml(o.due)}.`) : `${p}% guardado · faltam ${brl(falta)}.`, [['Meta', brl(o.target)], ['Guardado', brl(o.saved) + ' (' + p + '%)'], ['Falta', brl(falta)], ...(o.due && n > 0 ? [['Por mês até ' + ml(o.due), brl(falta / n)]] : [])], { v: p + '%', vs: 'guardado', go: `data-a="gobj" data-id="${o.id}"` }); });
  // 7) limites por categoria
  S.goal.forEach(gl => { const v = tot(exp(m0, 31).filter(t => t.categoryId === gl.categoryId)), p = v / gl.limit * 100; if (p >= 80) add('lim' + gl.id, p >= 100 ? 'red' : 'amber', 'alert', `Limite de ${cat(gl.categoryId).name}`, `${f1g(p)}% do limite mensal usado (${brl(v)} de ${brl(gl.limit)}).`, [['Gasto', brl(v)], ['Limite', brl(gl.limit)], ['Sobra', brl(Math.max(0, gl.limit - v))]], { v: brl(v), vs: 'de ' + brl(gl.limit), go: `data-a="cat" data-c="${gl.categoryId}"` }); });
  // 8) pendências vencidas e cartões
  const od = a.over.length + a.fOver.length + a.rOver.length; if (od) { const pg = sumBy(a.over, amt) + sumBy(a.fOver, x => x.v), rc = sumBy(a.rOver, amt); add('venc', 'red', 'alert', 'Pendências vencidas', `${od} lançamento(s)/fatura(s) já venceram e não foram baixados.`, [['A pagar vencido', brl(pg), 'text-rose-400'], ['A receber vencido', brl(rc), 'text-emerald-400']], { v: brl(pg > 0 ? pg : rc), vs: pg > 0 ? 'a pagar' : 'a receber', go: 'data-a="gpend"' }); }
  S.card.forEach(c => { const u = used(c), p = c.limit ? u / c.limit * 100 : 0; if (p >= 80) add('lc' + c.id, p >= 100 ? 'red' : 'amber', 'card', `Limite do ${c.name}`, `${Math.round(p)}% do limite usado (${brl(u)} de ${brl(c.limit)}).`, [['Usado', brl(u)], ['Limite', brl(c.limit)], ['Disponível', brl(Math.max(0, c.limit - u))]], { v: brl(u), vs: 'de ' + brl(c.limit), go: `data-a="card" data-id="${c.id}" data-m="${m0}"` }); });
  // 9) patrimônio e backup
  const pat = e => S.acc.reduce((s, x) => s + balC(x, e), 0) + (e === hoje ? sumBy(S.hold, hv) : invAt(e)), pn = pat(hoje), pb = pat(dayStr(30)), patS = [150, 120, 90, 60, 30].map(o => pat(dayStr(o))).concat(pn);
  if (pn !== pb) add('pat', pn > pb ? 'green' : 'info', 'bank', 'Patrimônio em 30 dias', `${pn >= pb ? 'Subiu' : 'Caiu'} ${brl(Math.abs(pn - pb))} (${brl(pb)} → ${brl(pn)}).`, [['Há 30 dias', brl(pb)], ['Hoje', brl(pn)], ['Variação', (pn >= pb ? '+' : '−') + brl(Math.abs(pn - pb)), pn >= pb ? 'text-emerald-400' : 'text-rose-400']], { v: (pn >= pb ? '+' : '−') + brl(Math.abs(pn - pb)), vs: 'em 30 dias', go: 'data-a="gpat"' });
  const lb = localStorage.lastBackup; if (!lb || Date.now() - Date.parse(lb) > 30 * 864e5) add('bkp', 'info', 'download', 'Backup', lb ? 'Seu último backup tem mais de 30 dias.' : 'Você ainda não fez um backup manual.', [['Último backup', lb ? fdate(lb.slice(0, 10)) : 'nunca']], { go: 'data-a="export-json"' });
  const ord = { red: 0, amber: 1, info: 2, green: 3 };
  out.D = { hoje, m0, dd, left, saldo, allV, resV, resNames: resA.map(x => x.name).join(', '), hasRes: resA.length > 0, incRes, livre, livreSem: allV - resV - cOut, livreCom: allV - cOut, proj, neg, low, evs, pOutT: tot(pOut), fatT: sumBy(fts, x => x.v), pInT: tot(pIn), rit, fx, T, rendaRef, pn, pb, patS };
  return out.sort((x, y) => ord[x.sev] - ord[y.sev]);
}
const INS_C = { red: '#fb7185', amber: '#fbbf24', info: '#a78bfa', green: '#34d399' };
const insRow = (x, i) => `<button type="button" data-a="insd" data-i="${i}" class="card w-full text-left flex items-center gap-3" style="padding:.8rem 1rem;box-shadow:inset 4px 0 0 ${INS_C[x.sev]}"><span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background:${INS_C[x.sev]}22;color:${INS_C[x.sev]}">${ic(x.ico, 'w-5 h-5')}</span><span class="min-w-0 flex-1"><span class="block font-semibold text-sm">${esc(x.title)}</span><span class="block text-xs text-neutral-400" style="margin-top:2px">${esc(x.text)}</span></span>${x.v ? `<span class="shrink-0 text-right"><b class="block text-sm">${x.v}</b>${x.vs ? `<span class="block text-[11px] text-neutral-400">${esc(x.vs)}</span>` : ''}</span>` : ''}</button>`;
const INS_G = [['Atenção', x => x.sev === 'red' || x.sev === 'amber'], ['Previsão', x => ['livre', 'proj', 'ritmo', 'pat'].includes(x.id)], ['Planejamento', () => true]]; // cada insight cai no primeiro grupo que o aceita

function insWide() { // Insights no desktop: o que pede atenção, quatro números e seis cartões, igual ao design "Nostos · Desktop SaaS"
  const { MU, OK, OKBG, RED, REDBG, WARN, WARNBG, BLUE, BLUEBG, ACC, ACCBG, B } = sx.C, FULL = MESF.map(x => x.toLowerCase()), cap = s => s[0].toUpperCase() + s.slice(1), mf = m => FULL[+m.slice(5) - 1];
  const per = S.insp === '3' || S.insp === 'a' ? S.insp : 'm', L = per === 'm' ? 1 : per === '3' ? 3 : 12, pmx = k => Array.from({ length: L }, (_, i) => addMonths(S.month + '-01', -(L * k + (L - 1 - i))).slice(0, 7));
  const ms = pmx(0), pms = pmx(1), a = alerts(), hoje = a.hoje, lab = per === 'm' ? 'mês' : per === '3' ? 'trimestre' : 'ano', pr = per === 'm' ? mf(pms[0]) : 'período anterior';
  const lsum = (arr, t) => arr.reduce((q, m) => q + sum(inMonthR(m), t), 0), k = n => Math.round(n).toLocaleString('pt-BR'), R = n => 'R$ ' + k(n), fb = v => brl(v).replace(/,00$/, '');
  const by = arr => { const o = {}; arr.forEach(m => inMonthR(m).filter(t => t.type === 'expense').forEach(t => o[t.categoryId] = (o[t.categoryId] || 0) + t.amount)); return o; };
  const all = S.ins = insights(), D = all.D, hit = 'tabindex="0" role="button"', chev = `<span style="color:${MU};display:flex;flex:none">${sx.ic('arrow', 16)}</span>`, sxi = n => ({ activity: 'chart', repeat: 'swap', download: 'down', trending: 'trend' })[n] || n;
  const ic1 = (icon, c, bg, title, val, sub, txt, tag, tk, extra, go, lk) => sx.card(`<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px"><span style="width:40px;height:40px;border-radius:11px;background:${bg};color:${c};display:flex;align-items:center;justify-content:center;flex:none">${sx.ic(icon, 20)}</span><b style="font-size:16px;flex:1;min-width:0">${title}</b>${sx.chip(tag, tk)}</div><div style="font-size:26px;font-weight:800;letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${val}</div><div style="font-size:13px;color:${MU};margin:2px 0 10px">${sub}</div><p style="font-size:14px;line-height:21px;color:#2B3250;margin:0;flex:1">${txt}</p>${extra ? `<div style="margin-top:12px">${extra}</div>` : ''}<div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center"><span style="font-size:13px;font-weight:600;color:${ACC}">${lk}</span>${chev}</div>`, 'display:flex;flex-direction:column;cursor:pointer;', 20, `${go} ${hit}`);
  // faixa "Precisa de atenção": só o que está vermelho ou amarelo, do mais urgente para o menos
  const att = all.filter(x => x.sev === 'red' || x.sev === 'amber').slice(0, 5), nR = att.filter(x => x.sev === 'red').length;
  const arow = x => { const [bg, c] = x.sev === 'red' ? [REDBG, RED] : [WARNBG, WARN]; return `<div ${x.go || `data-a="insd" data-i="${all.indexOf(x)}"`} ${hit} style="display:grid;grid-template-columns:40px 1fr auto auto;gap:14px;align-items:center;padding:13px 0;border-top:1px solid #EEF0F6;cursor:pointer"><span style="width:40px;height:40px;border-radius:11px;background:${bg};color:${c};display:flex;align-items:center;justify-content:center">${sx.ic(sxi(x.ico), 20)}</span><div style="min-width:0"><div style="font-weight:700;font-size:15px">${esc(x.title)}</div><div style="font-size:13.5px;color:${MU};margin-top:2px">${esc(x.text)}</div></div><div style="text-align:right">${x.v ? `<b style="font-size:15px;white-space:nowrap">${x.v}</b>${x.vs ? `<div style="font-size:12.5px;color:${MU};margin-top:2px;white-space:nowrap">${esc(x.vs)}</div>` : ''}` : ''}</div>${chev}</div>`; };
  const attC = att.length ? sx.card(sx.ch('Precisa de atenção', `${att.length} ${att.length === 1 ? 'item' : 'itens'}, do mais urgente para o menos`, nR ? sx.chip(`${nR} ${nR === 1 ? 'urgente' : 'urgentes'}`, 'red', true) : sx.chip('Atenção', 'warn', true)) + att.map(arow).join(''), 'margin-bottom:16px')
    : sx.card(`<div style="display:flex;align-items:center;gap:14px"><span style="width:40px;height:40px;border-radius:11px;background:${OKBG};color:${OK};display:flex;align-items:center;justify-content:center">${sx.ic('check', 20)}</span><div><b style="font-size:15px">Nada pede atenção agora</b><div style="font-size:13.5px;color:${MU};margin-top:2px">Sem vencidos, limites no fim, metas atrasadas ou contas divergentes.</div></div></div>`, 'margin-bottom:16px');
  // quatro números
  const rec = lsum(ms, 'income'), res = rec - lsum(ms, 'expense'), pres = lsum(pms, 'income') - lsum(pms, 'expense'), dp = pres ? Math.round((res - pres) / Math.abs(pres) * 100) : null;
  const resS = Array.from({ length: 6 }, (_, i) => { const m = addMonths(S.month + '-01', i - 5).slice(0, 7); return lsum([m], 'income') - lsum([m], 'expense'); }), df = D.pn - D.pb, pcp = D.pb ? Math.round(Math.abs(df) / Math.abs(D.pb) * 1000) / 10 : null;
  const kp = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin-bottom:16px">`
    + sx.kpi('Pode gastar por dia', brl(D.livre / D.left), `${D.left} ${D.left === 1 ? 'dia' : 'dias'} até o fim do mês`, D.livre < 0 ? 'red' : 'ok', 'wallet', null, undefined, `data-a="glivre" ${hit}`)
    + sx.kpi('Fecha o mês com', brl(D.proj), D.neg ? `negativo em ${gdm(D.neg)}` : 'nunca fica negativo', D.neg || D.proj < 0 ? 'red' : 'ok', 'trend', [D.saldo, ...D.evs.map(e => e.run)], undefined, `data-a="gproj" ${hit}`)
    + sx.kpi(per === 'm' ? 'Resultado de ' + mf(S.month) : per === '3' ? 'Resultado · 3 meses' : 'Resultado · 12 meses', brl(res), dp == null ? 'sem período anterior' : `${dp >= 0 ? '+' : '−'}${Math.abs(dp)}% vs. ${pr}`, dp == null ? 'gray' : dp >= 0 ? 'ok' : 'red', 'chart', resS, undefined, `data-a="kpi" data-id="mes" ${hit}`)
    + sx.kpi('Patrimônio em 30 dias', (df >= 0 ? '+' : '−') + brl(Math.abs(df)), pcp == null ? 'sem base de 30 dias' : `${df >= 0 ? '+' : '−'}${String(pcp).replace('.', ',')}%`, pcp == null ? 'gray' : df >= 0 ? 'ok' : 'red', 'bank', D.patS, undefined, `data-a="gpat" ${hit}`) + '</div>';
  // 1 maior alta
  const cur = by(ms), pv = [1, 2, 3].map(j => by(pmx(j))), rise = Object.keys(cur).map(id => { const avg = pv.reduce((q, o) => q + (o[id] || 0), 0) / 3; return { id, v: cur[id], avg, p: avg > 0 ? Math.round((cur[id] - avg) / avg * 100) : null }; }).filter(x => x.p != null && x.p > 0).sort((x, y) => y.p - x.p)[0], un = per === 'm' ? 'meses' : per === '3' ? 'trimestres' : 'anos';
  const c1 = ic1('up', WARN, WARNBG, 'Maior alta', rise ? esc(cat(rise.id).name) : 'Sem altas', rise ? `+${rise.p}% vs. média de 3 ${un}` : 'nenhuma categoria subiu', rise ? `${esc(cat(rise.id).name)} subiu ${fb(rise.v - rise.avg)} acima da sua média dos últimos 3 ${un}.` : 'Nenhuma categoria ficou acima da média recente.', rise ? 'Atenção' : 'Estável', rise ? 'warn' : 'gray', '', rise ? `data-a="cat" data-c="${rise.id}"` : 'data-a="nav" data-id="transactions"', rise ? 'Ver ' + esc(cat(rise.id).name) : 'Ver transações');
  // 2 categoria que mais pesa
  const tc = Object.entries(cur).sort((x, y) => y[1] - x[1])[0], td = Object.values(cur).reduce((q, v) => q + v, 0), sh = tc ? Math.round(tc[1] / td * 100) : 0, ps = (() => { const o = by(pms), t = Object.values(o).reduce((q, v) => q + v, 0); return tc && t ? Math.round((o[tc[0]] || 0) / t * 100) : null; })(), dpt = ps == null ? 0 : sh - ps;
  const c2 = ic1('pie', OK, OKBG, 'Categoria que mais pesa', tc ? `${esc(cat(tc[0]).name)} · ${sh}%` : '—', tc ? `${fb(tc[1])} de ${fb(td)}` : 'sem despesas', tc ? `${esc(cat(tc[0]).name)} concentra ${sh}% das saídas${ps == null ? '' : dpt === 0 ? `, igual ao ${lab} anterior` : `, ${dpt > 0 ? 'acima' : 'abaixo'} dos ${ps}% do ${lab} anterior`}.` : 'Sem despesas no período.', !tc ? 'Sem dados' : Math.abs(dpt) < 3 ? 'Estável' : dpt > 0 ? 'Em alta' : 'Em queda', !tc || Math.abs(dpt) < 3 ? 'gray' : dpt > 0 ? 'warn' : 'ok', '', tc ? `data-a="cat" data-c="${tc[0]}"` : 'data-a="nav" data-id="transactions"', tc ? 'Ver ' + esc(cat(tc[0]).name) : 'Ver transações');
  // 3 gastos fixos e assinaturas
  const fx = D.fx, fpc = D.rendaRef > 0 ? Math.round(D.T / D.rendaRef * 100) : null;
  const c3 = ic1('swap', ACC, ACCBG, 'Gastos fixos e assinaturas', fx.length ? `${R(D.T)}/mês` : 'Nenhum', fx.length ? `${fx.length} ${fx.length === 1 ? 'gasto se repete' : 'gastos se repetem'} todo mês` : 'nada se repete 3 meses seguidos', fx.length ? `${fpc != null ? `Eles levam ${fpc}% da sua renda. ` : ''}O maior é ${esc(fx[0].n)}, com ${fb(fx[0].v)}.` : 'Quando um gasto se repetir por 3 meses seguidos, ele aparece aqui.', fx.length ? 'Recorrente' : 'Sem dados', fx.length ? 'acc' : 'gray', '', 'data-a="gfix"', 'Ver os fixos');
  // 4 cartões: tudo o que está em aberto nos cartões (as mesmas faturas da tela Cartões)
  const dd = d => d.slice(8) + '/' + d.slice(5, 7), opn = S.card.flatMap(c => openInv(c).map(x => ({ c, ...x, v: x.f - x.p }))).sort((x, y) => x.due.localeCompare(y.due)), ft = opn.reduce((q, x) => q + x.v, 0), nx1 = opn[0];
  const lim = S.card.reduce((q, c) => q + (c.limit || 0), 0), usedT = S.card.reduce((q, c) => q + used(c), 0), pc = lim ? Math.round(usedT / lim * 100) : 0, top = [...S.card].filter(c => c.limit).sort((x, y) => used(y) / y.limit - used(x) / x.limit)[0];
  const c4 = ic1('card', BLUE, BLUEBG, 'Cartões', brl(ft), S.card.length ? (opn.length ? `${opn.length} ${opn.length === 1 ? 'fatura aberta' : 'faturas abertas'}` : 'nenhuma fatura aberta') : 'nenhum cartão', nx1 ? `A fatura de ${ml(nx1.m).toLowerCase()} do ${esc(nx1.c.name)} (${fb(nx1.v)}) ${nx1.due < hoje ? 'venceu' : 'vence'} em ${dd(nx1.due)}.${top ? ` O ${esc(top.name)} usa ${Math.round(used(top) / top.limit * 100)}% do limite.` : ''}` : S.card.length ? (top ? `Nenhuma fatura em aberto. O ${esc(top.name)} usa ${Math.round(used(top) / top.limit * 100)}% do limite.` : 'Nenhuma fatura em aberto.') : 'Cadastre um cartão para acompanhar as faturas.', 'Info', 'blue', lim ? sx.pbar(pc, B) : '', nx1 ? `data-a="card" data-id="${nx1.c.id}" data-m="${nx1.m}"` : S.card.length ? `data-a="card" data-id="${S.card[0].id}" data-m="${S.month}"` : 'data-a="nav" data-id="cards"', S.card.length ? 'Abrir a fatura' : 'Ver cartões');
  // 5 contas a vencer
  const atr = a.over.length + a.fOver.length, abertos = [...a.over.concat(a.soon, a.later).map(t => ({ d: t.date, n: t.description, v: t.amount })), ...a.fat.map(x => ({ d: x.due, n: 'Fatura ' + x.c.name, v: x.v }))].sort((x, y) => x.d.localeCompare(y.d)), tot4 = abertos.reduce((q, x) => q + x.v, 0), nx = abertos.slice(0, 2), nd = d => Math.round((new Date(d + 'T12:00') - new Date(hoje + 'T12:00')) / 864e5), n15 = abertos.filter(x => nd(x.d) <= 15).length;
  const c5 = ic1('cal', RED, REDBG, 'Contas a vencer', brl(tot4), abertos.length ? `${n15} em 15 dias` : 'nada em aberto', !abertos.length ? 'Nada a pagar em aberto.' : atr ? `${esc(abertos[0].n)} (${dd(abertos[0].d)}) já venceu. Há ${brl(tot4)} a pagar em aberto.` : `${nx.map(x => `${esc(x.n)} (${dd(x.d)})`).join(' e ')} ${nx.length > 1 ? 'vencem' : 'vence'} nos próximos ${Math.max(1, nd(nx[nx.length - 1].d))} dias.`, atr ? 'Urgente' : abertos.length ? 'Em aberto' : 'Em dia', atr ? 'red' : abertos.length ? 'warn' : 'ok', '', 'data-a="gpend"', 'Ver pagamentos');
  // 6 metas (objetivos)
  const ob = objs().filter(o => o.saved < o.target), m0 = hoje.slice(0, 7), mmn = (x, y) => (+y.slice(0, 4) - +x.slice(0, 4)) * 12 + (+y.slice(5) - +x.slice(5)), near = [...ob].filter(o => o.due).sort((x, y) => x.due.localeCompare(y.due))[0], best = [...ob].sort((x, y) => y.saved / y.target - x.saved / x.target)[0];
  const c6 = ic1('target', ACC, ACCBG, 'Metas', ob.length ? `${ob.length} ${ob.length === 1 ? 'objetivo ativo' : 'objetivos ativos'}` : 'Nenhum objetivo', best ? `${esc(best.name)} ${Math.round(best.saved / best.target * 100)}%` : 'defina um objetivo', near ? `A meta “${esc(near.name)}” precisa de ${R((near.target - near.saved) / Math.max(1, mmn(m0, near.due)))} por mês para o prazo.` : best ? `Faltam ${fb(best.target - best.saved)} para “${esc(best.name)}”.` : 'Crie objetivos como reserva, viagem ou entrada de um bem.', 'Planejamento', 'acc', '', ob.length ? `data-a="gobj" data-id="${(near || best).id}"` : 'data-a="nav" data-id="metas"', 'Ver objetivos');
  const bk = all.find(x => x.id === 'bkp'), bkH = bk ? `<div style="margin-top:16px;display:flex;align-items:center;gap:12px;padding:12px 16px;border-radius:12px;background:${WARNBG};color:${WARN};font-size:14px"><span style="display:flex">${sx.ic('down', 18)}</span><span style="flex:1"><b>Backup:</b> ${esc(bk.text)}</span>${sx.btn('Fazer backup', 'sec', null, 'sm', '', 'data-a="export-json"')}</div>` : '';
  const sg = sx.seg([cap(mf(S.month)), '3 meses', '12 meses'], per === 'a' ? 2 : per === '3' ? 1 : 0, 34, i => `data-a="insp" data-id="${['m', '3', 'a'][i]}"`);
  $('#view').innerHTML = sx.pageHead('Insights', 'O que pede atenção hoje, o que vem pela frente e o que mudou', `<div style="text-align:right">${sg}<div style="font-size:12.5px;color:${MU};margin-top:6px">O período vale para Resultado, Maior alta e Categoria. O resto é de hoje.</div></div>`) + attC + kp + `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">${c1 + c2 + c3 + c4 + c5 + c6}</div>` + bkH;
}

function insightsView() {
  if (isWide()) return insWide();
  const l = S.ins = insights(), on = localStorage.insPop !== '0';
  $('#view').innerHTML = `<div class="flex items-center justify-between gap-3 mb-3"><p class="text-xs text-neutral-400">Calculado com os seus lançamentos de hoje. Toque num item para ver os números.</p><button data-a="inspop" class="chip flex items-center gap-2" style="flex:none">${'<span style="width:14px;height:14px;border-radius:50%;border:2px solid ' + (on ? 'rgb(var(--v5))' : 'rgb(var(--mut))') + ';display:inline-flex;align-items:center;justify-content:center">' + (on ? '<i style="width:6px;height:6px;border-radius:50%;background:rgb(var(--v5))"></i>' : '') + '</span>'}Resumo ao abrir</button></div>
   ${l.length ? INS_G.map(([t, f], gi) => { const seen = INS_G.slice(0, gi).map(g => g[1]), rows = l.map((x, i) => [x, i]).filter(([x]) => f(x) && !seen.some(h => h(x))); return rows.length ? `<p class="text-xs font-semibold text-neutral-400" style="margin:${gi ? 18 : 4}px 0 8px">${t}</p><div style="display:grid;grid-template-columns:minmax(0,1fr);gap:12px">${rows.map(([x, i]) => insRow(x, i)).join('')}</div>` : ''; }).join('') : '<p class="text-sm text-neutral-500">Sem insights por enquanto. Lance algumas transações.</p>'}`;
}
function insDetail(i) { const x = S.ins[i]; if (x) dpop(esc(x.title), x.rows.length ? x.rows : [['Resumo', x.text]], null, [], `<p class="text-xs text-neutral-400 mt-3">${esc(x.text)}</p>`); }
function insPopup(force) { // resumo ao abrir: no máx. 3 itens que pedem atenção, 1x por dia
  const ccs = S.vm === 'eu' ? ccAlerts().list.map(i => i.t0.k + ':' + Math.round(i.diff * 100)).join(',') : '', ccNew = !!ccs && localStorage.insCC !== ccs; // divergência nova: avisa mesmo que já tenha mostrado hoje
  if (!force && !ccNew && (localStorage.insPop === '0' || localStorage.insDay === nowDate())) return; const l = insights().filter(x => x.sev === 'red' || x.sev === 'amber').sort((x, y) => (y.id === 'conc') - (x.id === 'conc')).slice(0, 3); if (!l.length) return;
  S.ins = l; localStorage.insDay = nowDate(); localStorage.insCC = ccs;
  openModal('Resumo de hoje', `<div style="display:grid;gap:10px">${l.map(insRow).join('')}</div><button type="button" data-a="nav" data-id="insights" class="btn w-full mt-2">Ver todos os insights</button>`, null, true);
}
function devInfo() { // divergência Realizado × Projetado: pendências já vencidas (deveriam ter virado realizado) por mês
  const thr = +(localStorage.devPct ?? 5), hoje = nowDate(), ms = {};
  S.tx.filter(t => (t.type === 'income' || t.type === 'expense') && t.status === 'pending' && !t.cardId && t.date < hoje).forEach(t => { const m = t.date.slice(0, 7); (ms[m] ||= []).push(t); });
  const out = Object.entries(ms).map(([m, l]) => { const all = S.tx.filter(t => (t.type === 'income' || t.type === 'expense') && t.date.slice(0, 7) === m), base = sumBy(all.filter(t => t.type === 'expense'), amt) || sumBy(all, amt) || 1, v = Math.abs(sumBy(l.filter(t => t.type === 'income'), amt) - sumBy(l.filter(t => t.type === 'expense'), amt)), tot = sumBy(l, amt); return { m, n: l.length, tot, pct: tot / base * 100 }; }).filter(x => thr > 0 && x.pct >= thr).sort((a, b) => b.pct - a.pct);
  return { thr, out };
}
function devBanner() {
  const { thr, out } = devInfo(); if (!out.length) return '';
  const x = out[0];
  return `<div data-a="rpgo" class="cursor-pointer rounded-xl px-4 py-3 text-sm" style="background:rgba(245,158,11,.14);border:1px solid rgba(245,158,11,.4);color:#fcd34d;margin-bottom:16px"><b>Realizado × Projetado:</b> ${out.length} mês(es) com divergência acima de ${String(thr).replace('.', ',')}% — maior em ${ml(x.m)} (${brl(x.tot)} em ${x.n} lançamento(s) vencido(s) ainda pendente(s)). <u>Ver na DRE</u></div>`;
}
const dueOf = (c, m) => { const mm = c.due <= (c.closing || 31) ? addMonths(m + '-01', 1).slice(0, 7) : m; return `${mm}-${String(Math.min(c.due, 28)).padStart(2, '0')}`; };
function alerts() {
  const hoje = nowDate(), d7 = dayStr(-7), m0 = hoje.slice(0, 7), pend = S.tx.filter(t => t.type === 'expense' && t.status === 'pending' && !t.cardId);
  const fat = S.card.flatMap(c => [-1, 0, 1, 2].map(k => { const m = addMonths(m0 + '-01', k).slice(0, 7); return { c, m, v: fatura(c, m) - faturaPaga(c, m), due: dueOf(c, m) }; })) // vencimento pode cair no mês seguinte ao do fechamento
    .filter(x => x.v > .005); // toda fatura em aberto (do mês anterior até 2 meses à frente) aparece na data de VENCIMENTO, mesmo sendo de outra competência
  const rec = S.tx.filter(t => t.type === 'income' && t.status === 'pending');
  return { hoje, d7, over: pend.filter(t => t.date < hoje), soon: pend.filter(t => t.date >= hoje && t.date <= d7), later: pend.filter(t => t.date > d7), fat, fOver: fat.filter(x => x.due < hoje), fSoon: fat.filter(x => x.due >= hoje && x.due <= d7), rOver: rec.filter(t => t.date < hoje), rSoon: rec.filter(t => t.date >= hoje && t.date <= d7), rLater: rec.filter(t => t.date > d7) };
}
function paintBell() {
  const a = alerts(); let red = a.over.length + a.fOver.length + a.rOver.length, amb = a.soon.length + a.fSoon.length + a.rSoon.length;
  if (isWide()) { const rd = nread(), u = bellList().filter(x => !rd.has(x.k)); red = u.filter(x => x.red).length; amb = u.length - red; }
  const n = red + amb;
  $('#bell').innerHTML = ic('bell') + (n ? `<span class="absolute -top-1 -right-1 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full text-[10px] font-bold flex items-center justify-center text-white ${red ? 'bg-rose-500' : 'bg-amber-500'}">${n}</span>` : '');
  $('#bell').title = n ? `${red} atrasado(s) · ${amb} vencendo em 7 dias (pagamentos e recebimentos)` : 'Nada vencendo ou atrasado';
}
const gob = (label, v, o = {}) => `<button type="button" data-a="go" data-v="${v}" data-t="${o.t || ''}" data-c="${o.c || ''}" data-m="${o.m || ''}" class="btn ${o.p ? 'btn-p' : ''} flex-1">${label}</button>`;
const rowTx = t => `<button type="button" data-a="edit-tx" data-id="${t.id}" class="w-full flex items-center gap-3 py-2 text-left border-b border-slate-200 dark:border-bd0"><span class="flex-1 min-w-0"><span class="block text-sm truncate">${esc(t.description)}</span><span class="block text-[11px] text-neutral-500">${fdate(t.date)}</span></span><b class="text-sm">${brl(t.amount)}</b></button>`;
const dpop = (title, stats, list, acts, note = '') => openModal(title, `<div class="grid grid-cols-2 gap-2">${stats.map(([l, v, c]) => `<div class="card !p-3"><p class="text-[11px] text-neutral-400">${l}</p><p class="font-semibold ${c || ''}">${v}</p></div>`).join('')}</div>${note}${list && list.length ? `<p class="text-[11px] text-neutral-400 mt-3">Maiores lançamentos</p><div>${[...list].sort((a, b) => b.amount - a.amount).slice(0, 6).map(rowTx).join('')}</div>` : ''}<div class="flex gap-2 flex-wrap pt-3">${acts.join('')}</div>`, null, true);
const chipCat = (id, v) => `<span class="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full bg-bg2 mr-1 mb-1">${cat(id).icon}${esc(cat(id).name)} ${brl(v)}</span>`;
const sumBy = (l, f) => l.reduce((s, t) => s + f(t), 0), amt = t => t.amount;
function monthDetail(m, k) {
  if (isWide()) return gMonth(m, k === 'in' || k === 'out' || k === 'res' ? k : 'res');
  const l = inMonthR(m), r = sum(l, 'income'), d = sum(l, 'expense'), o = {}, ex = l.filter(t => t.type === 'expense'); ex.forEach(t => o[t.categoryId] = (o[t.categoryId] || 0) + t.amount);
  const top = Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, v]) => chipCat(id, v)).join(''), pd = sum(inMonthR(addMonths(m + '-01', -1).slice(0, 7)), 'expense');
  dpop('Resumo de ' + ml(m), [['Receitas', brl(r), 'text-emerald-400'], ['Despesas', brl(d), 'text-rose-400'], ['Resultado', brl(r - d), r - d >= 0 ? 'text-emerald-400' : 'text-rose-400'], ['Taxa de poupança', r > 0 ? f1g((r - d) / r * 100) + '%' : '—'], ['Aportes', brl(sumBy(l.filter(t => t.invest), amt))], ['Despesas pendentes (fora dos totais)', brl(sumBy(inMonth(m).filter(t => t.type === 'expense' && t.status === 'pending' && !t.cardId), amt))], ['Mês anterior (despesas)', brl(pd)], ['Lançamentos', String(l.length)]], ex,
    [gob('Abrir mês no Dashboard', 'dashboard', { m, p: 1 }), gob('Ver transações', 'transactions', { m })], top ? `<p class="text-[11px] text-neutral-400 mt-3">Categorias que mais pesaram</p><div>${top}</div>` : '');
}
function catDetail(id, m = S.month) {
  if (!id) return monthDetail(m);
  if (isWide()) return gCat(id, m);
  const c = cat(id), l = inMonthR(m).filter(t => t.type === 'expense' && t.categoryId === id), v = sumBy(l, amt), tot = sum(inMonthR(m), 'expense'), pv = sumBy(inMonthR(addMonths(m + '-01', -1).slice(0, 7)).filter(t => t.type === 'expense' && t.categoryId === id), amt), g = S.goal.find(x => x.categoryId === id);
  dpop(`${esc(c.name)} · ${ml(m)}`, [['Total gasto', brl(v), 'text-rose-400'], ['% das despesas', tot ? f1g(v / tot * 100) + '%' : '—'], ['Lançamentos', String(l.length)], ['Mês anterior', pv ? `${brl(pv)} (${v >= pv ? '+' : '−'}${f1g(Math.abs((v / pv - 1) * 100))}%)` : '—'], ...(g ? [['Meta mensal', brl(g.limit)], ['Meta usada', f1g(v / g.limit * 100) + '%', v > g.limit ? 'text-rose-400' : 'text-emerald-400']] : [])], l,
    [gob('Ver todas as transações', 'transactions', { t: 'expense', c: id, m, p: 1 }), `<button type="button" data-a="nav" data-id="metas" class="btn flex-1">Metas</button>`]);
}
function saldoDetail() {
  const a = alerts(), cont = S.acc.reduce((t, x) => t + balC(x), 0), inv = sumBy(S.hold, hv);
  dpop('Saldo por conta', [...S.acc.map(x => [x.name, brl(balC(x))]), ['Total em contas', brl(cont), 'text-violet-300'], ['Investimentos', brl(inv)], ['Patrimônio (contas + investimentos)', brl(cont + inv)], ['Cartões em aberto', brl(sumBy(a.fat, x => x.v)), 'text-rose-400']], null, [gob('Abrir Transferências', 'transfers', { p: 1 }), gob('Abrir Investimentos', 'investments')]);
}
const openTot = cs => cs.reduce((s, c) => s + openInv(c).reduce((q, x) => q + x.f - x.p, 0), 0); // tudo o que está em aberto nos cartões, de qualquer mês
function payPop() {
  const a = alerts(), totF = openTot(S.card), fora = totF - sumBy(a.fat, x => x.v);
  dpop('Contas a pagar e a receber', [['A pagar em atraso', brl(sumBy(a.over, amt) + sumBy(a.fOver, x => x.v)), 'text-rose-400'], ['A pagar em 7 dias', brl(sumBy(a.soon, amt) + sumBy(a.fSoon, x => x.v)), 'text-amber-400'], ['A receber em atraso', brl(sumBy(a.rOver, amt)), 'text-emerald-400'], ['A receber em 7 dias', brl(sumBy(a.rSoon, amt)), 'text-emerald-400'], ['Mais adiante (pagar)', brl(sumBy(a.later, amt) + sumBy(a.fat.filter(x => x.due > a.d7), x => x.v))], ['Faturas abertas (total)', brl(totF)], ...(fora > .005 ? [['Faturas fora do período dos avisos', brl(fora), 'text-amber-400']] : [])], a.over.concat(a.soon, a.rOver, a.rSoon), [gob('Abrir Pagamentos', 'payments', { p: 1 })], '<p class="text-[11px] text-neutral-400 mt-3">Faturas abertas é a soma de todas as faturas em aberto dos cartões, de qualquer mês, igual à tela Cartões. Elas já entram nas linhas acima quando vencem no período dos avisos.</p>');
}
function wkDetail(i, ms = [S.month], suf = ml(S.month)) {
  const l = ms.flatMap(m => inMonth(m)).filter(t => new Date(t.date + 'T12:00:00').getDay() === i);
  dpop(`${DIAF[i]} · ${suf}`, [['Despesas', brl(sum(l, 'expense')), 'text-rose-400'], ['Receitas', brl(sum(l, 'income')), 'text-emerald-400'], ['Lançamentos', String(l.length)]], l.filter(t => t.type === 'expense'), [gob('Ver transações', 'transactions', { t: 'expense', p: 1 })]);
}
const wdDetail = i => wkDetail(i, MN(3), 'últimos 3 meses');
function allocDetail(n) {
  const hs = S.hold.filter(h => h.cls === n), v = sumBy(hs, hv), c = sumBy(hs, hc);
  dpop(n, [['Valor atual', brl(v)], ['Custo', brl(c)], ['Resultado', brl(v - c), v >= c ? 'text-emerald-400' : 'text-rose-400'], ['Ativos', String(hs.length)]], null, [], `<div class="mt-3">${hs.map(h => `<div class="flex justify-between text-sm py-1"><span>${esc(h.ticker)}</span><b>${brl(hv(h))}</b></div>`).join('')}</div>`);
}
function ddDetail(i) {
  const sn = [...S.snap].sort((a, b) => a.date.localeCompare(b.date)), pk = Math.max(...sn.slice(0, i + 1).map(x => x.total)), x = sn[i];
  dpop('Carteira em ' + fdate(x.date), [['Valor', brl(x.total)], ['Topo até então', brl(pk)], ['Queda do topo', pk ? f1g((x.total / pk - 1) * 100) + '%' : '—', x.total < pk ? 'text-rose-400' : 'text-emerald-400']], null, [gob('Abrir Investimentos', 'investments', { p: 1 })]);
}
function debtDetail(m) {
  const rows = S.debt.flatMap(d => { const r = debtSched(d).find(x => x.m === m); return r ? [[d.name + ' · principal', brl(r.pr)], [d.name + ' · juros', brl(r.it), 'text-rose-400'], [d.name + ' · saldo após', brl(r.bal)]] : []; });
  dpop('Dívidas · ' + ml(m), rows.length ? rows : [['Parcelas', 'nenhuma neste mês']], null, [`<button type="button" data-a="nav" data-id="patrimonio" class="btn btn-p flex-1">Abrir dívidas</button>`]);
}
const mkClick = (id, i, lb) => {
  const ms = [...MN(24), ...Array.from({ length: 24 }, (_, k) => addMonths(S.month + '-01', k + 1).slice(0, 7))], m = ms.find(x => ml(x) === lb);
  if (id === 'dp') return m && debtDetail(m); if (id === 'al' || id === 'i1') return allocDetail(lb); if (id === 'dd') return ddDetail(i); if (id === 'wd') return wdDetail(i); if (id === 'wk') return wkDetail(i);
  if (m) monthDetail(m);
};
/* ---- poupança do mês e cobertura da reserva (tela inicial) ---- */
function poupInfo() {
  const l = inMonthR(S.month), rec = sum(l, 'income'), des = sum(l, 'expense'), saved = rec - des, meta = +metaV('poup', 20), rate = rec > 0 ? saved / rec * 100 : 0, alvo = rec * meta / 100;
  const m3 = MN(3).map(m => sum(inMonthR(m), 'expense')).filter(v => v > 0), avg = m3.length ? m3.reduce((a, b) => a + b, 0) / m3.length : des, contas = S.acc.reduce((s, a) => s + balC(a), 0), inv = sumBy(S.hold, hv), guard = contas + inv, rt = +metaV('runway', 12);
  return { rec, des, saved, meta, rate, alvo, hit: rec > 0 && rate >= meta, falta: Math.max(0, alvo - saved), avg, contas, inv, guard, meses: avg ? Math.max(0, guard) / avg : 0, rt, aportes: sumBy(l.filter(t => t.invest), amt) };
}
function poupBlocks() {
  const p = poupInfo(), pc = (a, b) => b > 0 ? Math.max(0, Math.min(100, Math.round(a / b * 100))) : 0;
  const b1 = `<div data-a="poup" class="cursor-pointer"><div class="flex items-center justify-between mb-2"><h3 class="font-semibold text-sm">Meta de poupança</h3><span class="px-2 py-0.5 rounded-full text-[11px] ${p.hit ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}">${p.rec <= 0 ? 'Sem receitas' : p.hit ? 'Meta batida' : 'Meta não batida'}</span></div><p class="text-[11px] text-neutral-400">Guardado em ${ml(S.month)}</p><p class="text-2xl font-bold ${p.saved >= 0 ? '' : 'text-rose-400'}">${brl(p.saved)}</p><div class="h-2 rounded-full bg-slate-200 dark:bg-bg3 mt-2"><div class="h-2 rounded-full ${p.hit ? 'bg-emerald-500' : 'bg-amber-400'}" style="width:${pc(p.saved, p.alvo)}%"></div></div><p class="text-[11px] text-neutral-400 mt-1">${p.rec <= 0 ? 'Registre receitas para medir a meta.' : p.hit ? `${f1g(p.rate)}% da renda guardada · meta ${p.meta}%` : `${f1g(Math.max(0, p.rate))}% da renda · meta ${p.meta}% · faltam ${brl(p.falta)}`}</p></div>`;
  const b2 = `<div data-a="poup" class="cursor-pointer"><div class="flex items-center justify-between mb-2"><h3 class="font-semibold text-sm">Quanto tempo o guardado cobre</h3><span class="text-[11px] text-neutral-400">meta ${p.rt} meses</span></div><p class="text-[11px] text-neutral-400">Se a renda parasse hoje, por quantos meses você sustenta as despesas</p><p class="text-2xl font-bold">${f1g(p.meses)} <span class="text-sm font-normal text-neutral-400">meses</span></p><div class="h-2 rounded-full bg-slate-200 dark:bg-bg3 mt-2"><div class="h-2 rounded-full bg-indigo-500" style="width:${Math.min(100, p.meses / p.rt * 100)}%"></div></div><p class="text-[11px] text-neutral-400 mt-1">contas ${brl(p.contas)} + investimentos ${brl(p.inv)} ÷ despesa média ${brl(p.avg)}/mês (últimos 3 meses)</p></div>`;
  return [b1, b2];
}
const poupWide = () => { const [a, b] = poupBlocks(); return `<div class="card w w6">${a}</div><div class="card w w6">${b}</div>`; };
const poupMobile = () => { const [a, b] = poupBlocks(); return `<div class="card space-y-4">${a}<div class="border-t border-slate-200 dark:border-bd0"></div>${b}</div>`; };
function poupPop() {
  if (isWide()) return gPoup();
  const p = poupInfo();
  dpop('Poupança e reserva', [['Receitas', brl(p.rec), 'text-emerald-400'], ['Despesas', brl(p.des), 'text-rose-400'], ['Guardado no mês', brl(p.saved), p.saved >= 0 ? 'text-emerald-400' : 'text-rose-400'], ['Taxa de poupança', p.rec > 0 ? f1g(p.rate) + '%' : '—'], ['Meta de poupança', p.meta + '%'], ['Aportes no mês', brl(p.aportes)], ['Contas', brl(p.contas)], ['Investimentos', brl(p.inv)], ['Despesa média (3 meses)', brl(p.avg)], ['Cobertura do guardado', f1g(p.meses) + ' meses'], ['Meta de reserva', p.rt + ' meses']], null,
    [`<button type="button" data-a="nav" data-id="metas" class="btn btn-p flex-1">Ajustar metas</button>`, gob('Ver investimentos', 'investments')]);
}

/* ---- KPIs de contas e investimentos (topo da tela inicial) ---- */
function accDetail(id) {
  const a = S.acc.find(x => x.id === id), l = S.tx.filter(t => t.accountId === id || t.toAccountId === id), m = inMonth(S.month).filter(t => t.status === 'paid');
  const ent = sumBy(m.filter(t => (t.accountId === id && t.type === 'income') || (t.toAccountId === id && t.type === 'transfer')), amt), sai = sumBy(m.filter(t => t.accountId === id && (t.type === 'expense' || t.type === 'transfer')), amt);
  dpop(esc(a.name), [['Saldo atual', brl(balance(a))], ['Saldo inicial', brl(a.initial || 0)], ['Entradas em ' + ml(S.month), brl(ent), 'text-emerald-400'], ['Saídas em ' + ml(S.month), brl(sai), 'text-rose-400']], l,
    [`<button type="button" data-a="new-transfer" data-id="${id}" class="btn btn-p flex-1">Transferir daqui</button>`, gob('Ver transações', 'transactions')]);
}
function invDetail() {
  const v = sumBy(S.hold, hv), c = sumBy(S.hold, hc), by = CLS.map(n => [n, sumBy(S.hold.filter(h => h.cls === n), hv)]).filter(x => x[1] > 0);
  dpop('Investimentos', [['Valor atual', brl(v)], ['Custo', brl(c)], ['Resultado', brl(v - c), v >= c ? 'text-emerald-400' : 'text-rose-400'], ['Ativos', String(S.hold.length)]], null, [gob('Abrir Investimentos', 'investments', { p: 1 })],
    `<div class="mt-3">${by.map(x => `<div class="flex justify-between text-sm py-1"><span>${x[0]}</span><b>${brl(x[1])} · ${v ? Math.round(x[1] / v * 100) : 0}%</b></div>`).join('')}</div>`);
}
/* ================= Paletas de cor (variáveis CSS) ================= */
const TH = n => `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--' + n).trim().split(/\s+/).join(',')})`;
const THa = (n, a) => TH(n).replace('rgb(', 'rgba(').replace(')', ',' + a + ')');
const addDays = (d, n) => { const t = new Date(d + 'T12:00:00'); t.setDate(t.getDate() + n); return t.toISOString().slice(0, 10); };

/* ================= Exportar Excel (.xlsx) sem bibliotecas ================= */
const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
  const u16 = n => [n & 255, n >> 8 & 255], u32 = n => [n & 255, n >> 8 & 255, n >> 16 & 255, n >> 24 & 255];
  for (const [name, str] of files) {
    const nb = enc.encode(name), db = enc.encode(str), crc = crc32(db);
    const lh = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0)]);
    parts.push(lh, nb, db);
    cd.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
    off += lh.length + nb.length + db.length;
  }
  const cdLen = cd.reduce((s, x) => s + x.length, 0);
  return new Blob([...parts, ...cd, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(cdLen), ...u32(off), 0, 0])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const XS = { b: 1, date: 2, money: 3, bmoney: 4, pct: 5 }, XNS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', XH = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const xcol = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const xe = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function xsheet(rows, widths = []) {
  const cell = (v, r, c) => { if (v === null || v === undefined || v === '') return ''; const o = typeof v === 'object' ? v : { v }, ref = xcol(c) + (r + 1), s = o.s ? ` s="${XS[o.s]}"` : '';
    return typeof o.v === 'number' ? `<c r="${ref}"${s}><v>${o.v}</v></c>` : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xe(o.v)}</t></is></c>`; };
  return `${XH}<worksheet xmlns="${XNS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i, c)).join('')}</row>`).join('')}</sheetData></worksheet>`;
}
function xlsxBlob(sheets) { // sheets: [[nome, linhas, larguras]]
  const n = sheets.length, st = `${XH}<styleSheet xmlns="${XNS}"><numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;R$&quot; #,##0.00;[Red]-&quot;R$&quot; #,##0.00"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8E4FB"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`;
  return zipStore([
    ['[Content_Types].xml', `${XH}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${XH}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XH}<workbook xmlns="${XNS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xe(s[0])}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XH}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', st], ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, xsheet(s[1], s[2])])]);
}
function exportXlsx(all) {
  const T = { income: 'Receita', expense: 'Despesa', transfer: 'Transferência' }, ser = d => (Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;
  const l = (all ? [...S.tx] : inMonth(S.month)).sort((a, b) => a.date.localeCompare(b.date)), hd = a => a.map(v => ({ v, s: 'b' }));
  const r1 = [hd(['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta', 'Cartão / destino', 'Valor (despesas negativas)', 'Situação']), ...l.map(t => [{ v: ser(t.date), s: 'date' }, T[t.type], t.description, t.type === 'transfer' ? '' : cat(t.categoryId).name, t.accountId ? accName(t.accountId) : '', t.cardId ? cardName(t.cardId) : t.toAccountId ? accName(t.toAccountId) : t.invest ? 'Investimentos' : '', { v: t.amount * (t.type === 'expense' ? -1 : 1), s: 'money' }, t.status === 'paid' ? (t.type === 'income' ? 'Recebido' : 'Pago') : 'Pendente'])];
  const o = {}; l.filter(t => t.type !== 'transfer').forEach(t => { const k = t.type + '|' + t.categoryId; o[k] = o[k] || [0, 0]; o[k][0] += t.amount; o[k][1]++; });
  const r2 = [hd(['Tipo', 'Categoria', 'Total', 'Lançamentos']), ...Object.entries(o).sort((a, b) => a[0].localeCompare(b[0]) || b[1][0] - a[1][0]).map(([k, v]) => [T[k.split('|')[0]], cat(k.split('|')[1]).name, { v: v[0], s: 'money' }, v[1]])];
  const cont = S.acc.reduce((s, a) => s + balC(a), 0), inv = sumBy(S.hold, hv);
  const r3 = [hd(['Conta', 'Tipo', 'Saldo atual']), ...S.acc.map(a => [a.name, a.type, { v: balance(a), s: 'money' }]), [{ v: 'Total em contas', s: 'b' }, '', { v: cont, s: 'bmoney' }], [{ v: 'Investimentos', s: 'b' }, '', { v: inv, s: 'bmoney' }], [{ v: 'Patrimônio (contas + investimentos)', s: 'b' }, '', { v: cont + inv, s: 'bmoney' }]];
  download(`financas_${all ? 'completo' : S.month}.xlsx`, xlsxBlob([['Lançamentos', r1, [12, 14, 34, 22, 20, 22, 24, 12]], ['Resumo por categoria', r2, [14, 28, 16, 14]], ['Contas', r3, [38, 18, 18]]]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/* ================= Lembretes (notificações) ================= */
const NF = () => { try { return { on: false, over: true, today: true, soon: true, rec: true, conc: true, hours: [10, 16, 20], ...JSON.parse(localStorage.notif || '{}') }; } catch { return { on: false, over: true, today: true, soon: true, rec: true, conc: true, hours: [10, 16, 20] }; } };
function reminderBody(c = NF()) {
  const a = alerts(), r = c.rec, od = a.over.length + a.fOver.length + (r ? a.rOver.length : 0);
  const td = a.soon.filter(t => t.date === a.hoje).length + a.fSoon.filter(x => x.due === a.hoje).length + (r ? a.rSoon.filter(t => t.date === a.hoje).length : 0), s7 = a.soon.length + a.fSoon.length + (r ? a.rSoon.length : 0) - td, p = [];
  if (c.over && od) p.push(`${od} vencido${od > 1 ? 's' : ''}`); if (c.today && td) p.push(`${td} vence${td > 1 ? 'm' : ''} hoje`); if (c.soon && s7) p.push(`${s7} nos próximos 7 dias`);
  return p.join(' · ');
}
async function notify(body, go = 'payments') {
  const opt = { body, icon: 'ic-nostos-192.png', badge: 'ic-nostos-192.png', tag: go === 'bancos' ? 'fp-conc' : 'fp-reminder', data: { go } };
  try { const reg = await navigator.serviceWorker.ready; await reg.showNotification('Lembretes financeiros', opt); } catch { try { new Notification('Lembretes financeiros', opt); } catch {} }
}
function checkReminders(force, test) {
  const c = NF(); if (!c.on || !('Notification' in window) || Notification.permission !== 'granted') return;
  const hoje = nowDate(); if (!force && localStorage.lastRem === hoje) return;
  const body = reminderBody(c); if (!body && !test) return;
  notify(body || 'Lembretes ativos: nada vencendo ou atrasado agora.'); localStorage.lastRem = hoje;
}
const syncNotifCfg = () => { try { caches.open('fp-cfg').then(ch => ch.put('notif.json', new Response(JSON.stringify(NF())))); navigator.serviceWorker.ready.then(r => r.periodicSync && NF().on && r.periodicSync.register('fp-reminders', { minInterval: 12 * 3600 * 1000 })).catch(() => {}); } catch {} };
async function nfToggle() { // liga/desliga os lembretes (mesmo fluxo da aba Notificações)
  const n = NF(); n.on = !n.on;
  if (n.on) { const r = await pushOn(); if (r === true) delete localStorage.nerr; else { localStorage.nerr = r; if ('Notification' in window && Notification.permission === 'denied') n.on = false; } }
  localStorage.notif = JSON.stringify(n); syncNotifCfg(); if (n.on) pushSync(); else pushOff();
  if (S.sub === 'notificacoes') subNotif(); else subGeral(); if (n.on) checkReminders(true);
}
function subNotif() {
  const c = NF(), perm = 'Notification' in window ? Notification.permission : 'indisponível', sw = (k, l) => `<label class="flex items-center justify-between py-2"><span class="text-sm">${l}</span><input type="checkbox" data-nf="${k}" ${c[k] ? 'checked' : ''} class="w-5 h-5 accent-violet-500"></label>`;
  $('#sub').innerHTML = `<div class="card max-w-xl"><h3 class="font-semibold mb-1">Lembretes de pagamentos</h3><p class="text-sm text-neutral-400 mb-3">Avisos de contas e faturas vencidas, que vencem hoje e dos próximos 7 dias.</p>
   ${sw('on', 'Ativar lembretes')}<div class="flex gap-2 py-2 flex-wrap">${[[10, 'Manhã'], [16, 'Tarde'], [20, 'Noite']].map(([h, l]) => `<label class="chip ${c.hours.includes(h) ? 'on' : ''}" style="cursor:pointer"><input type="checkbox" data-nh="${h}" ${c.hours.includes(h) ? 'checked' : ''} style="display:none">${l} · ${h}h</label>`).join('')}</div><div class="border-t border-slate-200 dark:border-bd0 my-1"></div>${sw('over', 'Vencidos')}${sw('today', 'Vencem hoje')}${sw('soon', 'Próximos 7 dias')}${sw('rec', 'Incluir recebimentos pendentes')}${sw('conc', 'Divergências na conciliação (saldo do banco x app)')}
   <p class="text-[11px] text-neutral-500 mt-2">Permissão do navegador: <b>${perm}</b></p>${localStorage.nerr ? `<p class="text-[11px] mt-1" style="color:#fb7185">Não consegui ativar o envio em segundo plano: ${esc(localStorage.nerr)}</p>` : ''}<div class="flex gap-2 mt-3"><button class="btn" data-a="nf-test">Enviar notificação de teste</button></div>
   <p class="text-[11px] text-neutral-500 mt-3">Os avisos chegam nos horários marcados (horário de Brasília), mesmo com o app fechado. No iPhone, instale o app na tela de início.</p></div>`;
  $('#sub').onchange = async e => { const k = e.target.dataset.nf, h = e.target.dataset.nh; if (!k && !h) return;
    const n = NF(); if (h) { const hs = new Set(n.hours); e.target.checked ? hs.add(+h) : hs.delete(+h); n.hours = [...hs].sort((a, b) => a - b); } else n[k] = e.target.checked;
    if (k === 'on' && n.on) { const r = await pushOn(); if (r === true) delete localStorage.nerr; else { localStorage.nerr = r; if ('Notification' in window && Notification.permission === 'denied') n.on = false; } } // falha de envio não desliga a preferência: fica ligada e o erro aparece na tela
    localStorage.notif = JSON.stringify(n); syncNotifCfg(); if (n.on && (h || k !== 'on')) pushSync(); if (k === 'on' && !n.on) pushOff(); subNotif(); if (k === 'on' && n.on) checkReminders(true); };
}
/* Web Push: o servidor envia nos horários escolhidos (padrão 10h, 16h e 20h, horário do aparelho), mesmo com o app fechado. */
const b64u = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function pushSync() { // registra/atualiza este aparelho no servidor
  try {
    const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
    if (!sub) { const { key } = await Sync.pushApi('push-key'); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) }); }
    const c = NF(); await Sync.pushApi('push-subscribe', { sub: sub.toJSON(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, hours: c.hours, cfg: { over: c.over, today: c.today, soon: c.soon, rec: c.rec } });
    return true;
  } catch (e) { return e.message || 'Falha ao ativar as notificações.'; }
}
async function pushOn() {
  if (!('Notification' in window) || !('PushManager' in window)) return 'Este navegador não oferece notificações push. No iPhone, instale o app na tela de início.';
  if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') return 'Permissão negada. Libere as notificações deste app nas configurações do navegador ou do Android.';
  return pushSync();
}
async function pushOff() { try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) { await Sync.pushApi('push-subscribe', { off: true, endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); } } catch { } }
// Ao abrir o app: se a preferência está ligada mas a permissão/inscrição se perdeu, reinscreve em silêncio (sem desmarcar o botão).
async function pushHeal() { try { const c = NF(); if (!c.on || !('PushManager' in window) || Notification.permission !== 'granted' || !navigator.onLine) return; const r = await pushSync(); if (r === true) delete localStorage.nerr; else localStorage.nerr = r; } catch { } }

/* ================= Blocos do Dashboard ================= */
function contasSection() {
  const v = S.accv || 'cards', cont = S.acc.reduce((s, a) => s + balC(a), 0), inv = sumBy(S.hold, hv);
  const tg = `<div class="flex gap-1"><button data-a="accv" data-id="cards" class="chip ${v === 'cards' ? 'on' : ''}">Cards</button><button data-a="accv" data-id="tab" class="chip ${v === 'tab' ? 'on' : ''}">Tabela</button></div>`;
  const wd = isWide(), cards = `<div ${wd ? 'class="grid gap-3" style="grid-template-columns:repeat(auto-fill,minmax(11rem,1fr))"' : 'class="flex gap-3 overflow-x-auto snap-x pb-1 -mx-4 px-4"'}>${S.acc.map(a => `<div data-a="acc" data-id="${a.id}" class="card snap-start cursor-pointer ${wd ? '' : 'shrink-0 w-40'}"><span class="w-9 h-9 rounded-xl flex items-center justify-center mb-2 bg-violet-500/15 text-violet-300">${ic('bank', 'w-5 h-5')}</span><p class="text-sm font-medium truncate">${esc(a.name)}</p><p class="text-[11px] text-neutral-400 truncate">${esc(a.type)}</p><p class="text-lg font-bold truncate">${brl(balance(a))}</p></div>`).join('') || '<p class="text-sm text-neutral-500">Nenhuma conta cadastrada.</p>'}</div>`;
  const tr = (n, val, b, id) => `<tr ${id ? `data-a="acc" data-id="${id}"` : ''} class="border-t border-slate-200 dark:border-bd0 ${id ? 'cursor-pointer' : ''} ${b ? 'font-bold' : ''}"><td class="py-2 px-3">${n}</td><td class="py-2 px-3 text-right">${brl(val)}</td></tr>`;
  const tab = `<div class="card !p-0 overflow-hidden"><table class="w-full text-sm"><thead><tr class="text-left text-xs text-neutral-400"><th class="py-2 px-3 font-normal">Conta</th><th class="py-2 px-3 font-normal text-right">Saldo</th></tr></thead><tbody>${S.acc.map(a => tr(esc(a.name), balance(a), 0, a.id)).join('')}${tr('Total em contas', cont, 1)}${tr('Investimentos', inv, 0)}${tr('Patrimônio (contas + investimentos)', cont + inv, 1)}</tbody></table></div>`;
  return `<div><div class="flex items-center justify-between mb-2"><h3 class="font-semibold">Contas</h3>${tg}</div>${v === 'tab' ? tab : cards}</div>`;
}
function heatTile() {
  const Y = +S.month.slice(0, 4), M = +S.month.slice(5), ex = inMonth(S.month).filter(t => t.type === 'expense'), des = sumBy(ex, amt), dim = new Date(Y, M, 0).getDate(), first = new Date(Y, M - 1, 1).getDay();
  const dtot = Array.from({ length: dim }, (_, i) => sumBy(ex.filter(t => +t.date.slice(8) === i + 1), amt)), dmax = Math.max(...dtot, 1), dtop = dtot.indexOf(Math.max(...dtot));
  const dcat = Array.from({ length: dim }, (_, i) => { const o = {}; ex.filter(t => +t.date.slice(8) === i + 1).forEach(t => o[t.categoryId] = (o[t.categoryId] || 0) + t.amount); const e = Object.entries(o).sort((a, b) => b[1] - a[1])[0]; return e ? cat(e[0]).color : null; });
  const cnt = {}; ex.forEach(t => { cnt[t.categoryId] = cnt[t.categoryId] || [0, 0]; cnt[t.categoryId][0]++; cnt[t.categoryId][1] += t.amount; });
  const mu = Object.entries(cnt).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1])[0];
  return `<div class="grid grid-cols-7 gap-1 text-center text-[10px] text-neutral-500 mb-1">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}</div>
   <div class="grid grid-cols-7 gap-1">${'<span></span>'.repeat(first)}${dtot.map((v, i) => `<button data-a="day" data-id="${S.month}-${String(i + 1).padStart(2, '0')}" title="${brl(v)}" class="aspect-square hz rounded-md text-[10px] text-white/90 relative" style="background:rgba(214,69,80,${v ? (.18 + .82 * v / dmax).toFixed(2) : .06})">${i + 1}${dcat[i] ? `<span class="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full" style="background:${dcat[i]}"></span>` : ''}</button>`).join('')}</div>
   <p class="text-[11px] text-neutral-500 mt-2">${des ? `Dia mais caro: ${dtop + 1} (${brl(dtot[dtop])}) · média diária ${brl(des / dim)}. O ponto colorido é a categoria que mais pesou no dia; toque num dia para ver os lançamentos.` : 'Sem despesas neste mês.'}</p>
   ${mu ? `<div data-a="cat" data-c="${mu[0]}" class="flex items-center gap-3 mt-3 p-2.5 rounded-xl bg-bg2/70 cursor-pointer"><span>${cat(mu[0]).icon}</span><div class="flex-1 min-w-0"><p class="text-[11px] text-neutral-400">Categoria mais usada</p><p class="text-sm font-semibold truncate">${esc(cat(mu[0]).name)}</p></div><div class="text-right text-xs"><b>${mu[1][0]} lançamentos</b><p class="text-neutral-400">${brl(mu[1][1])}</p></div></div>` : ''}`;
}
const dreBar = (per, rp) => { const vw = S.dv === 'p' ? 'p' : 'r', sg = (n, items) => `<div class="segc mb-2" style="grid-template-columns:repeat(${n},1fr)">${items.map(([a, id, lb, on, x = '']) => `<button data-a="${a}" data-id="${id}" ${x} class="${on ? 'on' : ''}">${lb}</button>`).join('')}</div>`; // DRE (celular): períodos e visões em dois controles segmentados
  return sg(3, [['dp', 'm', 'Mensal', per === 'm'], ['dp', 't', 'Trimestral', per === 't'], ['dp', 'a', 'Anual', per === 'a']]) + `<div class="mb-3">${sg(3, [['dv', 'r', 'Realizado', !rp && vw === 'r'], ['dv', 'p', 'Projetado', !rp && vw === 'p'], ['dm', 'rp', 'Real × Proj.', !!rp]])}</div>`; };
function psData() {
  const Y = +S.month.slice(0, 4), ps = S.ps || 't', g = ps === 't' ? 4 : 2, sz = 12 / g, inc = Array(g).fill(0), exp = Array(g).fill(0);
  S.tx.filter(t => t.date.startsWith(String(Y)) && (t.type === 'income' || t.type === 'expense') && (t.status !== 'pending' || t.cardId)).forEach(t => { const i = Math.floor((+t.date.slice(5, 7) - 1) / sz); (t.type === 'income' ? inc : exp)[i] += t.amount; });
  return { Y, ps, lab: inc.map((_, i) => ps === 't' ? `${i + 1}º trimestre` : `${i + 1}º semestre`), inc, exp };
}
function periodCard() {
  const d = psData(), ti = sumBy(d.inc, x => x), te = sumBy(d.exp, x => x);
  return `<div class="flex items-center justify-between mb-3 gap-2"><h3 class="font-semibold text-sm">Entradas e saídas · ${d.Y}</h3><div class="flex gap-1"><button data-a="ps" data-id="t" class="chip ${d.ps === 't' ? 'on' : ''}">Trimestral</button><button data-a="ps" data-id="s" class="chip ${d.ps === 's' ? 'on' : ''}">Semestral</button></div></div>
   <div class="h-48"><canvas id="pc1"></canvas></div><p class="text-[11px] text-neutral-500 mt-2">No ano: entradas ${brl(ti)} · saídas ${brl(te)} · resultado ${brl(ti - te)}. Toque numa coluna para ver o detalhe.</p>`;
}
function periodChart() {
  const d = psData();
  mk('pc1', { type: 'bar', data: { labels: d.lab, datasets: [{ label: 'Entradas', data: d.inc, backgroundColor: TH('i5'), borderRadius: 6 }, { label: 'Saídas', data: d.exp, backgroundColor: TH('sec'), borderRadius: 6 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: true, position: 'top', align: 'end', labels: { boxWidth: 8, font: { size: 10 } } }, tooltip: tip(c => ` ${c.dataset.label}: ${brl(c.parsed.y)}`) }, scales: { y: { ticks: { callback: v => Math.abs(v) >= 1000 ? (v / 1000).toFixed(0) + 'K' : v, font: { size: 9 } } } } } },
    i => dpop(`${d.lab[i]} de ${d.Y}`, [['Entradas', brl(d.inc[i]), 'text-emerald-400'], ['Saídas', brl(d.exp[i]), 'text-rose-400'], ['Resultado', brl(d.inc[i] - d.exp[i]), d.inc[i] >= d.exp[i] ? 'text-emerald-400' : 'text-rose-400'], ['Taxa de poupança', d.inc[i] > 0 ? f1g((d.inc[i] - d.exp[i]) / d.inc[i] * 100) + '%' : '—']], null, [gob('Abrir DRE', 'dre', { p: 1 })]));
}


/* ================= Conciliação (Open Finance + conferência manual) ================= */
// Um card por conta/cartão do app. Contas ligadas ao banco comparam o saldo e cruzam os movimentos; contas manuais
// (sem Open Finance) são conferidas com o saldo do extrato que você informa. Nada é classificado sozinho.
// entradas de proventos/rendimentos/JCP já vêm com a categoria Investimentos sugerida
const plGuess = t => t.dir === 'in' && /rendiment|proventos?|dividend|\bjcp\b|juros s\/? ?capital|\bfii\b|cupom/i.test(t.description || '') && S.cat.some(c => c.id === 'cat_investimentos') ? 'cat_investimentos' : '';
const plInbox = () => { try { return JSON.parse(localStorage.pl_inbox); } catch { return null; } };
const plPend = () => { const ib = plInbox(); return ib ? ib.transactions.filter(t => !S.plDone.has(t.id)) : []; };
const rcGet = id => S.rc.find(x => x.id === id);
const normN = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const numBR = s => { s = String(s || '').trim().replace(/[R$\s]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = parseFloat(s); return isNaN(n) ? null : n; };
const locDate = d => new Date(Date.parse(d) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const ccTargets = () => [...S.acc.map(a => ({ k: 'a:' + a.id, kind: 'a', id: a.id, name: a.name, sub: a.type || 'Conta', o: a })), ...S.card.map(c => ({ k: 'c:' + c.id, kind: 'c', id: c.id, name: c.name, sub: 'Cartão de crédito', o: c }))];
const ccBank = (ib, k) => { const m = S.rc.find(x => x.id.startsWith('map:') && x.target === k); return m && ib ? ib.accounts.find(a => a.id === m.id.slice(4)) || null : null; };
const ccTx = t0 => S.tx.filter(t => t0.kind === 'c' ? t.cardId === t0.id : !t.cardId && (t.accountId === t0.id || t.toAccountId === t0.id));
const ccDir = (t, t0) => t0.kind === 'c' ? 'out' : t.type === 'income' ? 'in' : t.type === 'expense' ? 'out' : (t.toAccountId === t0.id ? 'in' : 'out');
const ccSugg = (bt, t0, used) => ccTx(t0).filter(t => !t.pluggyId && !used.has(t.id) && ccDir(t, t0) === bt.dir && Math.abs(t.amount - bt.amount) < .005 && Math.abs((Date.parse(t.date) - Date.parse(bt.date)) / 864e5) <= (t.status === 'pending' ? 15 : 5))
  .sort((a, b) => Math.abs(Date.parse(a.date) - Date.parse(bt.date)) - Math.abs(Date.parse(b.date) - Date.parse(bt.date)))[0];
const ccSuggLink = (ib, t0) => ib && ib.accounts.filter(a => !S.rc.some(m => m.id === 'map:' + a.id) && (t0.kind === 'c') === (a.type === 'CREDIT') && normN(a.name).length > 2 && (normN(a.name).includes(normN(t0.name)) || normN(t0.name).includes(normN(a.name))))[0];
function ccInfo(t0, ib) {
  const bk = ccBank(ib, t0.k), man = rcGet('bal:' + t0.id), pend = bk ? plPend().filter(x => x.accountId === bk.id) : [];
  const r = { t0, bk, man, pend, kind: 'none', app: t0.kind === 'a' ? balance(t0.o) : null, ref: null, refDate: '', diff: null, ok: true, hint: '' };
  r.noBal = !!(t0.kind === 'a' && bk && Math.abs(bk.balance) < .005 && ib.transactions.some(x => x.accountId === bk.id));
  if (t0.kind === 'a' && bk && !r.noBal) {
    r.kind = 'bank'; r.refDate = locDate(ib.updatedAt); r.ref = bk.balance; r.diff = bk.balance - balance(t0.o, r.refDate);
    const ex = pend.filter(x => x.date <= r.refDate).reduce((s, x) => s + (x.dir === 'in' ? x.amount : -x.amount), 0);
    if (Math.abs(r.diff) >= .01 && Math.abs(r.diff - ex) < .01) r.hint = 'Explicada pelos movimentos do banco ainda não lançados.';
  } else if (t0.kind === 'a' && man) { r.kind = 'manual'; r.ref = man.balance; r.refDate = man.date; r.diff = man.balance - balance(t0.o, man.date); }
  else if (bk) r.kind = 'bank';
  if (r.noBal && r.man) { r.hint = ''; }
  if (r.diff != null) { // o app é comparado na data do extrato: o que foi pago com data depois dela só entra no saldo de hoje
    r.app = balance(t0.o, r.refDate);
    const fut = S.tx.filter(t => t.status === 'paid' && t.date > r.refDate && (t.accountId === t0.id || t.toAccountId === t0.id)), ef = t => t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : t.accountId === t0.id ? -t.amount : t.amount;
    if (fut.length && !r.hint && Math.abs(r.diff - fut.reduce((q, t) => q + ef(t), 0)) < .01) r.hint = `Explicada por ${fut.length > 1 ? fut.length + ' lançamentos pagos' : 'um lançamento pago'} com data depois do extrato: ${fut.slice(0, 2).map(t => `${t.description || 'sem descrição'} (${fdate(t.date)})`).join(' e ')}. Corrija a data ou volte para pendente.`;
  }
  r.ok = r.diff == null || Math.abs(r.diff) < .01;
  return r;
}
const ccAll = () => { const ib = plInbox(); return ccTargets().map(t => ccInfo(t, ib)); };
function ccAlerts() { const a = ccAll(), iv = ccInvInfo(), list = [...a, ...(iv ? [iv] : [])].filter(i => i.diff != null && !i.ok); return { n: list.length, list, pend: a.reduce((s, i) => s + i.pend.length, 0) }; }
function paintCC() {
  const n = ccAlerts().n;
  document.querySelectorAll('[data-a="nav"][data-id="bancos"]').forEach(b => { b.querySelector('.ccb')?.remove(); if (n) b.insertAdjacentHTML('beforeend', `<span class="ccb">${n}</span>`); });
}
function ccNotify() {
  const c = NF(); if (!c.on || c.conc === false || !('Notification' in window) || Notification.permission !== 'granted') return;
  const bad = ccAlerts().list; if (!bad.length) return;
  const sig = nowDate() + '|' + bad.map(i => i.t0.k + ':' + Math.round(i.diff * 100)).join(',');
  if (localStorage.lastCC === sig) return; localStorage.lastCC = sig;
  notify('Conciliação: ' + bad.slice(0, 3).map(i => `${i.t0.name} ${i.t0.k === 'inv' ? '' : i.diff > 0 ? '+' : '−'}${brl(Math.abs(i.diff))}`).join(' · ') + (bad.length > 3 ? ' …' : ''), 'bancos');
}

// ---- Investimentos: confere o valor dos ativos no app com o saldo da corretora/extrato, por classe ----
function ccInvRows() {
  return CLS.map(n => { const hs = S.hold.filter(h => h.cls === n), app = sumBy(hs, hv), r = rcGet('inv:' + n);
    return { n, hs, app, r, diff: r ? r.balance - app : null, ok: !r || Math.abs(r.balance - app) < .01 }; }).filter(x => x.hs.length || x.r);
}
function ccInvInfo() {
  const rows = ccInvRows(), chk = rows.filter(x => x.r); if (!rows.length) return null;
  return { t0: { k: 'inv', name: 'Investimentos' }, rows, diff: chk.length ? chk.reduce((s, x) => s + Math.abs(x.diff), 0) : null, ok: chk.every(x => x.ok), nbad: chk.filter(x => !x.ok).length };
}
function ccInvTile() {
  const i = ccInvInfo(); if (!i) return '';
  const bad = i.diff != null && !i.ok, tot = sumBy(S.hold, hv);
  const st = bad ? `<div class="mt-2 rounded-lg px-2 py-1.5 text-xs" style="background:rgba(244,63,94,.16);color:#fda4af">⚠ Divergência de <b>${brl(i.diff)}</b> em ${i.nbad} classe${i.nbad > 1 ? 's' : ''}</div>`
    : i.diff != null ? '<div class="mt-2 text-xs text-emerald-400">✓ Conciliado com a corretora</div>' : '<div class="mt-2 text-xs text-neutral-500">Sem conferência · toque e informe o saldo da corretora</div>';
  return `<div data-a="ccopen" data-id="inv" class="card !p-4 cursor-pointer" style="${bad ? 'border-color:rgba(244,63,94,.7)' : ''}"><div class="flex items-start justify-between gap-2"><div class="flex items-center gap-2 min-w-0"><span class="w-9 h-9 rounded-xl flex items-center justify-center bg-bg2 text-violet-300">${ic('trending')}</span><div class="min-w-0"><p class="font-medium truncate">Investimentos</p><p class="text-[11px] text-neutral-500">Corretoras e ativos</p></div></div>${ccChip('Manual', '#94a3b8')}</div><p class="text-[11px] text-neutral-400 mt-3">Valor no app</p><p class="text-xl font-bold">${brl(tot)}</p>${st}</div>`;
}
function ccInvDetail() {
  const i = ccInvInfo(), rows = i ? i.rows : [], hoje = nowDate(), d0 = rows.find(x => x.r)?.r.date || hoje, bad = i && i.diff != null && !i.ok;
  const tot = sumBy(S.hold, hv), chk = rows.filter(x => x.r), informed = chk.reduce((s, x) => s + x.r.balance, 0), appChk = chk.reduce((s, x) => s + x.app, 0);
  const kpi = (l, v, c = '') => `<div class="card !p-3"><p class="text-[11px] text-neutral-400">${l}</p><p class="text-lg font-bold ${c}">${v}</p></div>`;
  const row = x => `<div class="card !p-3"><div class="flex items-center justify-between gap-2"><p class="font-medium">${x.n} <span class="text-[11px] text-neutral-500">${x.hs.length} ativo${x.hs.length === 1 ? '' : 's'}</span></p><b>${brl(x.app)}</b></div>
    <div class="flex items-center gap-2 mt-2"><input data-ib="${x.n}" inputmode="decimal" class="inp !mt-0 !py-1" placeholder="Saldo na corretora" value="${x.r ? String(x.r.balance).replace('.', ',') : ''}">${x.r ? (x.ok ? '<span class="text-xs text-emerald-400 whitespace-nowrap">✓ confere</span>' : `<span class="text-xs whitespace-nowrap" style="color:#fda4af">${x.diff > 0 ? '+' : '−'}${brl(Math.abs(x.diff))}</span>`) : ''}</div>
    ${x.hs.length ? `<div class="mt-2 space-y-1">${[...x.hs].sort((a, b) => hv(b) - hv(a)).map(h => `<div data-a="edit-hold" data-id="${h.id}" class="flex justify-between text-xs cursor-pointer text-neutral-400"><span>${esc(h.ticker)} · ${h.qty} × ${brl(h.price)}</span><span>${brl(hv(h))}</span></div>`).join('')}</div>` : ''}</div>`;
  ($('#ccR') || $('#view')).innerHTML = `<button data-a="ccback" class="btn mb-3">← Conciliação</button>
   <div class="grid gap-2 mb-3" style="grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr))">${kpi('Valor no app', brl(tot))}${kpi('Informado (classes conferidas)', chk.length ? brl(informed) : '—', chk.length ? '' : 'text-neutral-500')}${kpi('Divergência', chk.length ? (bad ? brl(i.diff) : 'R$ 0,00') : '—', bad ? 'text-rose-400' : chk.length ? 'text-emerald-400' : 'text-neutral-500')}</div>
   ${bad ? '<div class="rounded-lg px-3 py-2 text-sm mb-3" style="background:rgba(244,63,94,.16);color:#fda4af">⚠ O saldo informado difere do valor dos ativos no app. Atualize as cotações e as quantidades (toque no ativo) e confira de novo.</div>' : chk.length ? '<div class="rounded-lg px-3 py-2 text-sm mb-3 text-emerald-400" style="background:rgba(52,211,153,.12)">✓ Investimentos conciliados.</div>' : ''}
   <div class="card !p-3 mb-3"><p class="text-sm font-medium mb-2">Saldo da corretora por classe</p><p class="text-[11px] text-neutral-500 mb-2">Informe, em cada classe, o valor que aparece na corretora/extrato (deixe em branco as que não quer conferir). O app compara com o valor atual dos ativos; atualize as cotações antes.</p><div class="grid gap-2" style="grid-template-columns:1fr auto">${fpick('date', 'id="ccid"', d0, 'inp !mt-0')}<button data-a="ccinvsave" class="btn btn-p">Conferir</button></div></div>
   <div class="space-y-2">${rows.map(row).join('') || '<p class="text-sm text-neutral-500">Nenhum ativo cadastrado ainda.</p>'}</div>
   <p class="text-[11px] text-neutral-500 mt-3">Aportes e resgates feitos a partir de uma conta aparecem na conciliação daquela conta.</p>`;
}

// ---- Horários da consulta ao extrato (3 por dia). O servidor (GitHub Actions) roda de hora em hora e só consulta o banco nos
// horários escolhidos; o app lê o resultado pouco depois de cada horário. ----
const PL_DEF = ['08:00', '13:00', '19:00'];
const plSched = () => { try { const t = JSON.parse(localStorage.pl_sched); if (Array.isArray(t) && t.length) return t; } catch { } return PL_DEF; };
const plSlots = (d = new Date()) => plSched().map(h => { const [a, b] = h.split(':').map(Number), x = new Date(d); x.setHours(a, b + 12, 0, 0); return x; }).sort((a, b) => a - b);
const plNext = () => { const n = new Date(), t = plSlots(n).find(x => x > n) || plSlots(new Date(n.getTime() + 864e5))[0]; return t; };
function plSchedTick() {
  const n = new Date(), pass = plSlots(n).filter(x => x <= n), last = pass.length ? pass[pass.length - 1] : plSlots(new Date(n.getTime() - 864e5)).pop();
  if ((+localStorage.pl_at || 0) >= last.getTime() || Date.now() - (+localStorage.pl_try || 0) < 3e5) return;
  localStorage.pl_try = Date.now(); plFetch('sched');
}
async function bankSyncAll() { // pede ao banco (via servidor) dados novos e devolve um resumo em texto
  if (!Sync.syncBanks || !navigator.onLine) return '';
  try { const n = (await Sync.syncBanks()).itens || []; return n.length ? n.map(x => `${x.banco || 'Banco'}: ${x.erro ? 'falhou' : (x.transactions || 0) + ' movimento(s), ' + (x.investments || 0) + ' investimento(s) · contas: ' + ((x.contas || []).join(', ') || 'nenhuma')}${x.status === 'sem-atualizacao' ? ' (o banco não aceitou atualizar agora; veio o que o Pluggy já tinha)' : ''}`).join('\n') : ''; }
  catch (e) { return 'Banco: não consegui sincronizar agora (' + (e.message || e) + ')'; }
}
const plInvLike = (d, id) => { const t = d.transactions.filter(x => x.accountId === id); return t.length > 0 && t.filter(x => /BOLSA|RENDIMENTOS? DE CLIENTES|APLICA[CÇ]|RESGATE|COMPRA DE|VENDA DE|PROVENTO|DIVIDENDO|JUROS S/i.test(x.description || '')).length / t.length > .3 && !t.some(x => /^pix|compra no|cart[aã]o/i.test(x.description || '')); };
async function bkNow(auto) { // cópia completa dos seus dados guardada na nuvem (mantém só a mais recente)
  if (!Sync.getSession() || !navigator.onLine || !Sync.saveBackup) return false;
  try {
    const snap = await DB.snapshot(), n = DATA_STORES.reduce((t, k) => t + (snap[k] || []).filter(x => !x.deleted).length, 0);
    if (JSON.stringify(snap).length > 6e6) { if (!auto) alert('Seus dados estão grandes demais para o backup em nuvem. Use o backup em arquivo.'); return false; }
    await Sync.saveBackup(snap, n); localStorage.bkAuto = String(Date.now()); return true;
  } catch (e) { console.warn('backup', e); if (!auto) alert('Não consegui salvar o backup: ' + (e.message || e)); return false; }
}
const DATA_STORES = ['transactions', 'accounts', 'categories', 'cards', 'holdings', 'goals', 'assets', 'debts'];
const bkDue = () => Date.now() - (+localStorage.bkAuto || 0) > 7 * 864e5;
async function bkRestore(id) {
  const d = await Sync.getBackup(id); if (!d) { alert('Backup não encontrado.'); return; }
  const now = Date.now(); let n = 0;
  for (const st of DATA_STORES) for (const r of d[st] || []) { await DB.put(st, { ...r, lastModified: now + (n++ % 1000) }, true); }
  await DB.markDirty(); document.dispatchEvent(new Event('db:change')); Sync.sync();
  alert(`Backup restaurado: ${n} registro(s) voltaram como estavam. O que você criou depois continua.`);
}
async function plAutoLink(d) { // liga contas do banco às do app quando só há uma opção óbvia (nome parecido; corrente × investimento pelo tipo de movimento)
  const unl = (() => { try { return JSON.parse(localStorage.plUnl || '[]'); } catch { return []; } })(), used = new Set(S.rc.filter(m => m.id.startsWith('map:')).map(m => m.target));
  let n = 0;
  for (const b of d.accounts.filter(a => a.type !== 'CREDIT' && !S.rc.some(m => m.id === 'map:' + a.id) && !unl.includes(a.id))) {
    const inv = plInvLike(d, b.id), nb = normN(b.name);
    const c = S.acc.filter(a => !used.has('a:' + a.id) && nb.length > 1 && (normN(a.name).includes(nb) || nb.includes(normN(a.name))) && isInvAcc(a) === inv);
    if (c.length !== 1) continue;
    await DB.put('recon', { id: 'map:' + b.id, target: 'a:' + c[0].id }); used.add('a:' + c[0].id); n++;
  }
  if (n) S.rc = await DB.list('recon');
  return n;
}
let plBusy = false;
async function plFetch(force) {
  if (plBusy || !navigator.onLine || (!force && Date.now() - (+localStorage.pl_at || 0) < 6e5)) return;
  plBusy = true;
  try {
    const d = await Sync.fetchInbox();
    if (!d) { localStorage.removeItem('pl_inbox'); if (force === true) alert(Sync.connectBank ? 'Nenhum banco conectado ainda. Use "Conectar banco".' : 'Ainda não existe o arquivo pluggy_inbox.json no repositório de dados. Rode a ação "Pluggy sync" no GitHub (Actions > Pluggy sync > Run workflow).'); paintCC(); if (S.view === 'bancos') render(); return; }
    const old = localStorage.pl_inbox, nw = JSON.stringify(d); localStorage.pl_inbox = nw; localStorage.pl_at = Date.now();
    const nl = await plAutoLink(d);
    paintCC(); ccNotify(); if (old !== nw || nl) { plApply(); render(); }
  } catch (e) { if (force === true) alert('Não consegui buscar os movimentos do banco: ' + (e.message || e)); }
  finally { plBusy = false; }
}
const ccChip = (txt, col) => `<span style="display:inline-block;align-self:flex-start;font-size:11px;font-weight:600;padding:3px 10px;border-radius:99px;white-space:nowrap;background:${col}22;color:${col}">${txt}</span>`;
function bancos() {
  const ib = plInbox(), W = isWide(); if (!S.cc) S.cc = ccTargets()[0]?.k || (ccInvInfo() ? 'inv' : null);
  const t0 = S.cc && ccTargets().find(x => x.k === S.cc);
  if (!t0 && S.cc !== 'inv') S.cc = null;
  const iv = ccInvInfo(), infos = ccAll(), un = ib ? ib.accounts.filter(a => !S.rc.some(m => m.id === 'map:' + a.id)) : [], nDiv = infos.filter(i => i.diff != null && !i.ok).length + (iv && iv.diff != null && !iv.ok ? 1 : 0), nPend = infos.reduce((s, i) => s + i.pend.length, 0);
  const bar = `<div class="flex flex-wrap items-center gap-2 mb-3">${Sync.connectBank ? '<button data-a="bankconnect" class="btn btn-p">Conectar banco</button>' : ''}<button data-a="plfetch" class="btn ${Sync.connectBank ? '' : 'btn-p'}">Sincronizar agora</button><span class="text-[11px] text-neutral-500">${ib ? 'Banco atualizado em ' + new Date(ib.updatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + ' (o Meu Pluggy atualiza a cada 24 h)' : 'Nenhum banco conectado: as contas abaixo são conferidas manualmente.'}</span></div>`;
  const nOk = infos.filter(i => i.diff != null && i.ok).length, nMan = infos.length - nOk - nDiv, big = (n, l, c) => `<span class="inline-flex items-center gap-1.5 text-xs font-semibold" style="padding:6px 12px;border-radius:99px;background:${c}22;color:${c}"><b style="font-size:14px">${n}</b>${l}</span>`;
  const sum = `<div class="flex flex-wrap gap-2 mb-3">${big(nOk, nOk === 1 ? 'conciliada' : 'conciliadas', '#34d399')}${big(nDiv, 'com divergência', '#f59e0b')}${big(Math.max(0, nMan), 'manual', '#94a3b8')}${nPend ? big(nPend, 'a conciliar', '#fbbf24') : ''}</div>`;
  const warn = (ib?.warnings || []).map(w => `<div class="card text-sm mb-2" style="border-color:rgba(245,158,11,.6)">${esc(w)}</div>`).join('');
  const tile = i => {
    const bad = i.diff != null && !i.ok, c = i.t0, isC = c.kind === 'c';
    const st = bad ? `<div class="mt-2 rounded-lg px-2 py-1.5 text-xs" style="background:rgba(244,63,94,.16);color:#fda4af">⚠ Divergência de <b>${brl(Math.abs(i.diff))}</b> · ${i.diff > 0 ? 'o banco tem a mais' : 'o banco tem a menos'}</div>`
      : i.diff != null ? `<div class="mt-2 text-xs text-emerald-400">✓ Conciliado ${i.kind === 'manual' ? 'com o extrato de ' + fdate(i.refDate) : 'com o banco'}</div>`
      : isC ? (i.bk ? '<div class="mt-2 text-xs text-emerald-400">✓ Cartão ligado ao banco</div>' : '<div class="mt-2 text-xs text-neutral-500">Sem vínculo com o banco</div>')
      : i.noBal ? '<div class="mt-2 text-xs" style="color:#fbbf24">O banco não informou o saldo · toque e informe o do extrato</div>' : '<div class="mt-2 text-xs text-neutral-500">Sem conferência · toque para informar o saldo do extrato</div>';
    return `<div data-a="ccopen" data-id="${c.k}" class="card !p-4 cursor-pointer" style="${bad ? 'border-color:rgba(245,158,11,.7);' : ''}${W && S.cc === c.k ? 'outline:2px solid rgb(var(--v5));' : ''}">
     <div class="flex items-start justify-between gap-2"><div class="flex items-center gap-2 min-w-0"><span class="w-9 h-9 rounded-xl flex items-center justify-center bg-bg2 text-violet-300">${ic(isC ? 'card' : 'bank')}</span><div class="min-w-0"><p class="font-medium truncate">${esc(c.name)}</p><p class="text-[11px] text-neutral-500 truncate">${esc(c.sub)}</p></div></div>${bad ? ccChip('Divergência ' + brl(Math.abs(i.diff)), '#f59e0b') : i.diff != null ? ccChip('Conciliada', '#34d399') : i.bk ? ccChip('Open Finance', '#34d399') : ccChip('Manual', '#94a3b8')}</div>
     <div class="flex justify-between mt-3"><div><p class="text-[11px] text-neutral-400">${isC ? 'Fatura de ' + ml(S.month) : 'No app'}</p><p class="text-lg font-bold">${brl(isC ? fatura(c.o, S.month) : i.app)}</p></div>${isC ? '' : `<div class="text-right"><p class="text-[11px] text-neutral-400">No extrato</p><p class="text-lg font-bold ${i.ref == null ? 'text-neutral-500' : ''}">${i.ref == null ? '—' : brl(i.ref)}</p></div>`}</div>${st}
     ${i.pend.length ? `<p class="text-[11px] mt-1" style="color:#fbbf24">${i.pend.length} movimento${i.pend.length > 1 ? 's' : ''} do banco para conciliar</p>` : ''}</div>`;
  };
  const unTile = a => { const cand = ccTargets().filter(t => (t.kind === 'c') === (a.type === 'CREDIT')), sg = cand.find(t => normN(a.name).includes(normN(t.name)) || normN(t.name).includes(normN(a.name)));
    return `<div class="card !p-4" style="border-style:dashed"><div class="flex items-center justify-between gap-2"><div class="min-w-0"><p class="font-medium truncate">${esc(a.name)}</p><p class="text-[11px] text-neutral-500">${a.type === 'CREDIT' ? 'Cartão' : 'Conta'} no banco ${esc(a.number || '')}</p></div>${ccChip('Sem vínculo', '#fbbf24')}</div>
     <p class="text-[11px] text-neutral-400 mt-2">Saldo no banco</p><p class="text-lg font-bold">${brl(a.balance)}</p>
     <p class="text-[11px] text-neutral-400 mt-2">Esta conta do banco corresponde a:</p><div class="flex gap-2 mt-1"><select class="inp !mt-0 !py-1" data-cl="${a.id}"><option value="">Escolha…</option>${opts(cand.map(t => [t.k, t.name]), sg?.k || '')}</select><button data-a="cclink" data-id="${a.id}" class="btn btn-p">Vincular</button></div></div>`; };
  const tiles = `<div class="grid gap-3" style="grid-template-columns:${W ? '1fr' : 'repeat(auto-fill,minmax(15rem,1fr))'}">${infos.map(tile).join('')}${ccInvTile()}</div>`;
  const unH = `${un.length ? `<h3 class="font-semibold mt-6 mb-2">Contas do banco ainda sem vínculo <span class="text-neutral-500 text-sm">(${un.length})</span></h3><div class="grid gap-3" style="grid-template-columns:repeat(auto-fill,minmax(15rem,1fr))">${un.map(unTile).join('')}</div>` : ''}`;
  const note = `<p class="text-[11px] text-neutral-500 mt-4">Toque numa conta para conciliar movimento a movimento. Contas sem Open Finance ficam como <b>Manual</b>: informe o saldo do extrato e confira os lançamentos.</p>`;
  if (!W && S.cc) {
    const mbar = `<div class="flex items-center justify-between gap-2 mb-1"><span class="text-[11px] text-neutral-500">${ib ? 'Banco atualizado às ' + new Date(ib.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Nenhum banco conectado'}</span><span class="flex gap-2">${Sync.connectBank ? '<button data-a="bankconnect" class="btn !py-1" style="min-height:36px">Conectar</button>' : ''}<button data-a="plfetch" class="btn !py-1" style="min-height:36px">Sincronizar</button></span></div>`;
    $('#view').innerHTML = mbar + warn + ccDeck() + '<div id="ccR"></div>' + (un.length ? `<details class="mt-4"><summary class="text-sm font-semibold cursor-pointer">Contas do banco ainda sem vínculo (${un.length})</summary><div class="grid gap-3 mt-2">${un.map(unTile).join('')}</div></details>` : '');
    if (S.cc === 'inv') ccInvDetail(); else if (t0) ccDetail(t0, ib);
    $('#ccR [data-a=ccback]')?.remove(); ccDeckPos(); plFetch(); return;
  }
  if (W) {
    const { MU, TX, ACC, OK } = sx.C, fb = v => brl(v).replace(/,00$/, '');
    const sub = `${ib ? 'Banco atualizado às ' + new Date(ib.updatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + ' · ' : 'Nenhum banco conectado · '}${nOk} ${nOk === 1 ? 'conta conciliada' : 'contas conciliadas'}, ${nDiv} com divergência`;
    const head = sx.pageHead('Conciliação', sub, (Sync.connectBank ? sx.btn('Conectar banco', 'sec', 'link', 'md', '', 'data-a="bankconnect"') : '') + sx.btn('Sincronizar agora', 'pri', 'refresh', 'md', '', 'data-a="plfetch"'));
    if (!ib && !S.ccman) { $('#view').innerHTML = sx.pageHead('Conciliação', 'Cruze o banco com os seus lançamentos') + sx.card(sx.empty('link', 'Nenhum banco conectado', 'Conecte um banco para conciliar saldos.', (Sync.connectBank ? sx.btn('Conectar banco', 'pri', 'link', 'md', '', 'data-a="bankconnect"') : sx.btn('Entrar na conta', 'pri', 'link', 'md', '', 'data-a="gointeg"')) + `<div style="margin-top:14px"><button type="button" data-a="ccman" style="border:0;background:none;color:${ACC};font-weight:600;font-size:13px;cursor:pointer;font-family:inherit">Conferir saldos manualmente</button></div>`), 'min-height:290px;display:flex;align-items:center;justify-content:center', 24); return; }
    const tile = (k, nm, sb, st, sk, bank, app, on, warn) => `<div data-a="ccopen" data-id="${k}" style="min-width:0;background:#fff;border:1.5px solid ${on ? ACC : warn ? '#F2C46B' : sx.C.BD};border-radius:14px;padding:${on || warn ? 15.5 : 16.5}px;cursor:pointer"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div style="min-width:0"><b style="font-size:15px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(nm)}</b><div style="font-size:12.5px;color:${MU};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sb)}</div></div>${sx.chip(st, sk, true)}</div><div style="display:flex;gap:20px;margin-top:14px;font-size:12.5px;color:${MU}"><div>Banco<br><b style="font-size:15px;color:${TX}">${bank}</b></div><div>App<br><b style="font-size:15px;color:${TX}">${app}</b></div></div></div>`;
    const cards = infos.map(i => { const c = i.t0, isC = c.kind === 'c', bad = i.diff != null && !i.ok, np = i.pend.length;
      const [st, sk] = bad ? ['Divergência', 'warn'] : np ? [`${np} ${np > 1 ? 'pendentes' : 'pendente'}`, 'warn'] : i.diff != null ? ['Conciliada', 'ok'] : i.bk ? ['Open Finance', 'ok'] : ['Manual', 'gray'];
      return tile(c.k, c.name, c.sub, st, sk, i.ref == null ? '—' : brl(i.ref), brl(isC ? fatura(c.o, S.month) : i.app), S.cc === c.k, bad || np); }).join('')
      + (iv ? (() => { const bad = iv.diff != null && !iv.ok; return tile('inv', 'Investimentos', 'Carteira', bad ? 'Divergência' : iv.diff != null ? 'Conciliada' : 'Manual', bad ? 'warn' : iv.diff != null ? 'ok' : 'gray', '—', brl(sumBy(S.hold, hv)), S.cc === 'inv', bad); })() : '');
    const dashed = un.length ? `<button type="button" data-a="ccun" style="flex:none;width:150px;border:1.5px dashed #B9BFD6;border-radius:14px;background:transparent;color:${MU};font-size:14px;font-weight:600;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px">${sx.ic('link', 20)}Vincular conta<span style="font-weight:400;font-size:12px">Sem vínculo (${un.length})</span></button>` : '';
    const unBox = S.ccUn && un.length ? `<div class="grid gap-3 mb-3" style="grid-template-columns:repeat(auto-fill,minmax(15rem,1fr));margin-top:14px">${un.map(unTile).join('')}</div>` : '';
    $('#view').innerHTML = head + warn + `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px">${cards}${dashed.replace('flex:none;width:150px;', 'min-height:92px;')}</div>` + unBox + `<div id="ccR"></div>`;
    if (S.cc === 'inv') ccInvDetail(); else if (t0) ccDetail(t0, ib); $('#ccR [data-a=ccback]')?.remove(); plFetch(); return; }
  $('#view').innerHTML = bar + sum + warn + tiles + unH + note;
  plFetch();
}

// ---- Conciliação no celular: cartões de conta (arrastar de lado), abas e vínculo manual × extrato ----
function ccDeck() {
  const infos = ccAll(), iv = ccInvInfo(), ks = [...infos.map(i => i.t0.k), ...(iv ? ['inv'] : [])], act = ks.indexOf(S.cc);
  const one = (k, nm, sub, chip, l1, v1, l2, v2, df, st, stc) => { const on = k === S.cc;
    return `<div data-a="ccopen" data-id="${k}" data-k="${k}" class="${on ? '' : 'card'}" style="flex:none;width:min(300px,80vw);height:156px;box-sizing:border-box;scroll-snap-align:start;border-radius:16px;padding:16px;display:flex;flex-direction:column;justify-content:space-between;cursor:pointer;${on ? 'background:var(--cardg);color:#fff;box-shadow:0 10px 24px rgba(67,56,202,.35)' : 'border:1px solid rgba(148,148,170,.35);opacity:.9'}">
     <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><div style="min-width:0"><div style="font-size:19px;font-weight:700" class="truncate">${esc(nm)}</div><div style="font-size:13px;opacity:.75" class="truncate">${esc(sub)}</div></div><span style="font-size:12px;font-weight:600;padding:3px 8px;border-radius:99px;white-space:nowrap;background:rgba(255,255,255,.18)">${chip}</span></div>
     <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px"><div><div style="font-size:12px;opacity:.75">${l1}</div><div style="font-size:17px;font-weight:700" class="truncate">${v1}</div></div><div><div style="font-size:12px;opacity:.75">${l2}</div><div style="font-size:17px;font-weight:700" class="truncate">${v2}</div></div></div>
     <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;gap:8px"><span class="truncate">${df}</span><span style="font-weight:700;padding:3px 8px;border-radius:99px;white-space:nowrap;background:${on ? 'rgba(0,0,0,.28)' : stc + '22'};color:${on ? '#fff' : stc}">${st}</span></div></div>`; };
  const cards = infos.map(i => { const c = i.t0, isC = c.kind === 'c', n = i.pend.length, bad = i.diff != null && !i.ok;
    return one(c.k, c.name, c.sub, i.bk ? 'Open Finance' : 'Manual', isC ? 'Fatura de ' + ml(S.month) : i.kind === 'bank' ? 'No banco' : 'No extrato', isC ? brl(fatura(c.o, S.month)) : i.ref == null ? '—' : brl(i.ref), isC ? 'A conciliar' : 'No app', isC ? n + ' mov.' : brl(i.app),
      i.diff == null ? 'Sem conferência' : bad ? 'Diferença ' + brl(Math.abs(i.diff)) : 'Conciliada', n ? n + (n > 1 ? ' pendentes' : ' pendente') : bad ? 'Divergente' : 'Em dia', n || bad ? '#fbbf24' : '#34d399'); });
  if (iv) cards.push(one('inv', 'Investimentos', 'Corretoras e ativos', 'Manual', 'Valor no app', brl(sumBy(S.hold, hv)), 'Conferência', iv.diff == null ? '—' : iv.ok ? 'Confere' : brl(iv.diff), iv.diff == null ? 'Sem conferência' : iv.ok ? 'Conciliada' : 'Com divergência', iv.diff != null && !iv.ok ? 'Divergente' : 'Em dia', iv.diff != null && !iv.ok ? '#fbbf24' : '#34d399'));
  return `<div id="ccdeck" style="display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -1rem;padding:4px calc(100vw - min(300px,80vw)) 8px 1rem;scroll-padding:0 1rem;scrollbar-width:none">${cards.join('')}</div>
   <div style="display:flex;justify-content:center;gap:6px;margin:2px 0 12px">${ks.map((_, j) => `<span style="height:6px;width:${j === act ? 18 : 6}px;border-radius:3px;background:${j === act ? 'rgb(var(--v5))' : 'rgb(var(--bd1))'}"></span>`).join('')}</div>`;
}
function ccDeckPos() { const d = $('#ccdeck'); if (!d) return; const k = d.querySelector(`[data-k="${S.cc}"]`); if (k) d.scrollLeft = k.offsetLeft - d.children[0].offsetLeft; }
let ccST; document.addEventListener('scroll', e => { const d = e.target; if (!d || d.id !== 'ccdeck') return; clearTimeout(ccST); ccST = setTimeout(() => { const c = d.children, st = c.length > 1 ? c[1].offsetLeft - c[0].offsetLeft : 1, j = Math.max(0, Math.min(c.length - 1, Math.round(d.scrollLeft / st))), k = c[j]?.dataset.k; if (k && k !== S.cc) { S.cc = k; S.ccPick = null; S.ccPickSel = null; render(); } }, 140); }, true);
document.addEventListener('input', e => { if (e.target.id !== 'ccpq') return; const q = normN(e.target.value); document.querySelectorAll('[data-q]').forEach(r => { r.style.display = !q || r.dataset.q.includes(q) ? '' : 'none'; }); });
function ccMobPane(i, t0, ib, c) {
  const { unm, done, cats } = c, tab = S.ccTab || 'pend', sk = S.ccSk || (S.ccSk = new Set()), MUT = 'color:#7c7a96';
  const ord = [...i.pend.filter(x => !sk.has(x.id)), ...i.pend.filter(x => sk.has(x.id))], bt = ord[0];
  const tg = (t, col) => `<span style="font-size:12px;font-weight:700;color:${col};background:${col}26;padding:3px 8px;border-radius:6px">${t}</span>`;
  const slip = (tag, col, name, meta, amt, inc, extra = '', dashed = false) => `<div class="${dashed ? '' : 'card'}" style="border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:8px;${dashed ? 'border:1px dashed rgba(148,148,170,.55)' : ''}"><div style="display:flex;justify-content:space-between;align-items:center">${tg(tag, col)}<span style="font-size:13px;${MUT}">${meta}</span></div><div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px"><div style="font-size:17px;font-weight:600;min-width:0;word-break:break-word">${name}</div><div style="font-size:22px;font-weight:800;white-space:nowrap" class="${inc ? 'text-emerald-400' : 'text-rose-400'}">${inc ? '+' : '−'}${brl(amt)}</div></div>${extra}</div>`;
  const th = (txt, col) => `<div style="display:flex;align-items:center;gap:10px;height:36px;margin-left:22px"><div style="width:2px;height:100%;background:${col}"></div><div style="font-size:13px;font-weight:600;color:${col}">${txt}</div></div>`;
  const bar = (a, b) => `<div style="position:sticky;bottom:88px;z-index:6;margin-top:auto;padding:14px 0 4px;display:grid;grid-template-columns:1fr 1.7fr;gap:10px;background:linear-gradient(transparent,${document.documentElement.classList.contains('dark') ? 'rgb(var(--bg0))' : '#f8fafc'} 30%)">${a}${b}</div>`;
  const bG = (at, t, d) => `<button ${at} class="btn" style="min-height:52px;border-radius:12px;font-size:15px;font-weight:600"${d ? ' disabled' : ''}>${t}</button>`;
  const bP = (at, t, d) => `<button ${at} class="btn btn-p" style="min-height:52px;border-radius:12px;font-size:16px;font-weight:700"${d ? ' disabled' : ''}>${t}</button>`;
  const lnk = (at, t) => `<button ${at} style="min-height:44px;padding:0 2px;background:none;border:none;font-size:14px;font-weight:700;color:rgb(var(--v3))">${t}</button>`;
  const wrap = x => `<div style="display:flex;flex-direction:column;min-height:52vh">${x}</div>`, BK = '#A8A3C7', AP = '#A78BFA';
  const seg = `<div class="segc mb-3" style="grid-template-columns:repeat(3,1fr)">${[['pend', 'Pendentes', i.pend.length], ['done', 'Casados', done.length], ['app', 'Só no app', unm.length]].map(([k, l, n]) => `<button data-a="cctab" data-id="${k}" class="${tab === k ? 'on' : ''}">${l} <b>${n}</b></button>`).join('')}</div>`;
  const pk = S.ccPick;
  if (pk) { // escolher com qual lançamento (ou movimento do banco) vincular
    const fromB = pk.k === 'b', b0 = fromB ? i.pend.find(x => x.id === pk.id) : null, a0 = fromB ? null : S.tx.find(x => x.id === pk.id);
    if (!(fromB ? b0 : a0)) S.ccPick = null;
    else {
      const dir = fromB ? b0.dir : ccDir(a0, t0), amt0 = fromB ? b0.amount : a0.amount, d0 = fromB ? b0.date : a0.date, inc = dir === 'in';
      const cands = (fromB ? ccTx(t0).filter(t => !t.pluggyId && ccDir(t, t0) === dir) : i.pend.filter(x => x.dir === dir)).map(x => ({ x, d: Math.abs(x.amount - amt0), dd: Math.abs(Date.parse(x.date) - Date.parse(d0)) })).sort((a, b) => a.d - b.d || a.dd - b.dd).slice(0, 15);
      const sel = S.ccPickSel ?? (cands[0] && cands[0].d < .005 ? cands[0].x.id : null);
      const row = ({ x, d }) => { const on = x.id === sel, same = d < .005, near = !same && d / (amt0 || 1) <= .15, bc = same ? '#34d399' : near ? '#fbbf24' : '#A8A3C7';
        const sub = fromB ? `${fdate(x.date)}${x.categoryId ? ' · ' + esc(cat(x.categoryId).name) : ''}${x.status === 'pending' && !x.cardId ? ' · pendente' : ''}` : `${fdate(x.date)}${x.category ? ' · ' + esc(x.category) : ''}`;
        return `<button data-a="ccpicksel" data-id="${x.id}" data-q="${esc(normN(x.description) + ' ' + x.amount.toFixed(2).replace('.', ','))}" style="width:100%;text-align:left;display:flex;align-items:center;gap:12px;min-height:68px;padding:8px 12px;border-radius:12px;margin-top:8px;${on ? 'outline:2px solid rgb(var(--v5));' : ''}" class="card"><span style="width:22px;height:22px;border-radius:50%;flex:none;border:2px solid ${on ? 'rgb(var(--v5))' : 'rgb(var(--mut))'};display:flex;align-items:center;justify-content:center">${on ? '<i style="width:10px;height:10px;border-radius:50%;background:rgb(var(--v5))"></i>' : ''}</span><span style="flex:1;min-width:0"><span style="display:block;font-size:16px;font-weight:600" class="truncate">${esc(x.description)}</span><span style="display:block;font-size:13px;${MUT}">${sub}</span></span><span style="text-align:right"><b style="display:block;font-size:16px" class="${inc ? 'text-emerald-400' : 'text-rose-400'}">${inc ? '+' : '−'}${brl(x.amount)}</b>${tg(same ? 'Mesmo valor' : near ? 'Valor próximo' : 'Outro valor', bc)}</span></button>`; };
      const at = fromB ? `data-a="ccmatch" data-id="${b0.id}" data-t="${sel}"` : `data-a="ccmatch" data-id="${sel}" data-t="${a0.id}"`;
      return { head: '', body: wrap(`${fromB ? slip('Banco', BK, esc(b0.description), fdate(b0.date), b0.amount, inc) : slip('App', AP, esc(a0.description), fdate(a0.date), a0.amount, inc)}
        <div class="card" style="display:flex;align-items:center;gap:8px;min-height:48px;border-radius:12px;padding:0 14px;margin-top:12px"><input id="ccpq" placeholder="Buscar por nome ou valor" autocomplete="off" style="flex:1;background:none;border:0;outline:0;font-size:15px;color:inherit"></div>
        <p style="font-size:13px;margin:14px 0 0;${MUT}">${fromB ? 'Lançamentos do app ainda sem vínculo' : 'Movimentos do banco ainda sem lançamento'}</p>${cands.map(row).join('') || `<p class="text-sm text-neutral-500 mt-3">${fromB ? 'Nenhum lançamento sem vínculo com esta direção.' : 'Nenhum movimento do banco pendente.'}</p>`}
        ${bar(bG('data-a="ccpickx"', 'Cancelar'), bP(at, fromB ? 'Vincular a este' : 'Vincular a este movimento', !sel))}`) };
    }
  }
  let pane;
  if (tab === 'pend') {
    if (!bt) pane = wrap(`<div style="margin-top:12px;display:flex;flex-direction:column;gap:12px"><svg width="56" height="56" viewBox="0 0 64 64" fill="none" aria-hidden="true"><circle cx="32" cy="32" r="30" stroke="#34d399" stroke-width="3"/><path d="M19 33l9 9 17-19" stroke="#34d399" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg><div style="font-size:26px;font-weight:800;line-height:1.15">${esc(t0.name)} casado com o extrato</div><div style="font-size:15px;line-height:1.45;${MUT}">Todos os movimentos do banco têm um lançamento vinculado, lançado ou ignorado.</div></div>`);
    else {
      const inc = bt.dir === 'in', sg = ccSugg(bt, t0, new Set()), pd = sg && sg.status === 'pending' && !sg.cardId, same = sg && sg.date === bt.date;
      const ex = sg ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span style="font-size:13px;${MUT}">${pd ? 'Pendente, vira pago ao vincular' : 'Já pago no app'}</span>${lnk(`data-a="ccpickb" data-id="${bt.id}"`, 'Trocar lançamento')}</div>`
        : `<div style="font-size:13px;${MUT}">Categoria</div><select class="inp w-full !mt-0" data-pc="${bt.id}"><option value="">Escolha…</option>${opts(cats(bt.dir), plGuess(bt))}</select><input type="hidden" data-pd="${bt.id}" value="${t0.k}">${lnk(`data-a="ccpickb" data-id="${bt.id}"`, 'Já lançou no app? Escolher lançamento')}`;
      pane = wrap(`<div style="display:flex;justify-content:space-between;align-items:center;margin-top:2px"><span style="font-size:13px;${MUT}">Movimento ${ord.indexOf(bt) + 1} de ${ord.length} do banco</span><button data-a="ccskip" data-id="${bt.id}" style="min-height:44px;padding:0 4px;background:none;border:none;font-size:14px;font-weight:600;color:rgb(var(--v3))"${ord.length < 2 ? ' disabled' : ''}>Pular</button></div>
        ${slip('Banco', BK, esc(bt.description), fdate(bt.date) + (bt.category ? ' · ' + esc(bt.category) : ''), bt.amount, inc)}
        ${sg ? th(same ? 'Mesmo valor, mesmo dia' : 'Mesmo valor, dia diferente (' + fdate(sg.date) + ')', same ? '#34d399' : '#fbbf24') : th('Nada parecido no app', '#fbbf24')}
        ${sg ? slip('App', AP, esc(sg.description), fdate(sg.date) + (sg.categoryId ? ' · ' + esc(cat(sg.categoryId).name) : ''), sg.amount, inc, ex) : slip('App', AP, 'Novo lançamento', fdate(bt.date), bt.amount, inc, ex, true)}
        ${bar(bG(`data-a="plig" data-id="${bt.id}"`, 'Ignorar'), sg ? bP(`data-a="ccmatch" data-id="${bt.id}" data-t="${sg.id}"`, pd ? 'Vincular e dar baixa' : 'Vincular') : bP(`data-a="plok" data-id="${bt.id}"`, 'Lançar novo'))}`);
    }
  } else if (tab === 'done') {
    const bk = id => ib.transactions.find(x => x.id === id), lk = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/></svg>`;
    pane = `<p style="font-size:13px;margin:0 0 4px;${MUT}">${done.length} ${done.length === 1 ? 'lançamento casado' : 'lançamentos casados'} com o extrato</p>` + (done.slice(0, 30).map(t => { const b = t.pluggyId ? bk(t.pluggyId) : null, inc = ccDir(t, t0) === 'in', col = inc ? 'text-emerald-400' : 'text-rose-400';
      return `<div class="card !p-3" style="display:block;margin-top:8px">${b ? `<div style="display:flex;align-items:center;gap:8px">${tg('Banco', BK)}<span style="font-size:15px;font-weight:600;flex:1;min-width:0" class="truncate">${esc(b.description)}</span><b class="${col}" style="font-size:16px">${inc ? '+' : '−'}${brl(b.amount)}</b></div><div style="display:flex;align-items:center;gap:8px;margin:6px 0 6px 14px">${lk}<span style="font-size:13px;font-weight:600;color:#34d399">Casados</span></div>` : ''}<div style="display:flex;align-items:center;gap:8px">${tg('App', AP)}<span style="font-size:15px;flex:1;min-width:0" class="truncate" data-a="edit-tx" data-id="${t.id}">${esc(t.description)}${b ? '' : ' <span style="font-size:12px;color:#34d399">· conferido</span>'}</span>${b ? '' : `<b class="${col}" style="font-size:16px">${inc ? '+' : '−'}${brl(t.amount)}</b>`}${lnk(`data-a="ccok" data-id="${t.id}"`, b ? 'Desvincular' : 'Desfazer')}</div></div>`; }).join('') || '<p class="text-sm text-neutral-500 mt-3">Nenhum lançamento casado ainda.</p>');
  } else {
    pane = `<p style="font-size:13px;line-height:1.4;margin:0 0 4px;${MUT}">Lançamentos seus que o banco não mostra. Vincule ao extrato ou marque como conferido.</p>` + (unm.map(t => { const inc = ccDir(t, t0) === 'in';
      return `<div class="card !p-3" style="display:block;margin-top:8px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><div class="min-w-0" data-a="edit-tx" data-id="${t.id}"><p style="font-size:16px;font-weight:600" class="truncate">${esc(t.description)}</p><p style="font-size:13px;${MUT}">${fdate(t.date)}${t.status !== 'paid' && !t.cardId ? ' · pendente' : ''}</p></div><b class="${inc ? 'text-emerald-400' : 'text-rose-400'}" style="font-size:17px">${inc ? '+' : '−'}${brl(t.amount)}</b></div><div class="grid grid-cols-2 gap-2 mt-2"><button data-a="ccok" data-id="${t.id}" class="btn" style="min-height:44px;font-weight:600">Conferido</button><button data-a="ccpickt" data-id="${t.id}" class="btn btn-p" style="min-height:44px;font-weight:700">Vincular ao extrato</button></div></div>`; }).join('') || '<p class="text-sm text-neutral-500 mt-3">Todos os lançamentos do período têm correspondência.</p>');
  }
  return { head: `<div class="mb-3">${c.link}</div>`, body: seg + pane };
}
/* Conciliação no desktop: duas colunas (Banco × App) com régua de data e valor para achar os lançamentos mais parecidos e vincular */
let CCX = null;
function ccSim(bt, t) {
  const dd = Math.abs(Math.round((Date.parse(bt.date) - Date.parse(t.date)) / 864e5)), dv = Math.abs(bt.amount - t.amount), pct = bt.amount ? dv / bt.amount * 100 : 100;
  const w = x => new Set(normN(x).split(/\W+/).filter(y => y.length > 2)), A = w(bt.description), B = w(t.description), ov = [...A].filter(y => B.has(y)).length / Math.max(1, Math.min(A.size, B.size));
  return { dd, dv, pct, sc: Math.max(1, Math.min(99, Math.round(88 - Math.min(35, dd * 5) - Math.min(45, pct * 1.5) + ov * 12))) };
}
function ccWide(t0, i, { unm, done, cats, bk, isC, bad, hoje }) {
  const { MU, TX, OK, RED, ACC, BD } = sx.C, D = S.cwD ?? 3, V = S.cwR ?? 5, tot = done.length + i.pend.length;
  const sr = (a, b, c = TX) => `<div style="display:flex;justify-content:space-between;gap:16px"><span style="color:${MU}">${a}</span><b style="color:${c}">${b}</b></div>`;
  const rg = (lb, id, k, min, max, val, txt, ends) => `<div><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px"><span style="color:${MU};font-weight:600">${lb}</span><b id="${id}">${txt}</b></div><input type="range" data-ccr="${k}" min="${min}" max="${max}" step="1" value="${val}" aria-label="${lb}" style="width:100%;accent-color:${ACC};margin:0"><div style="display:flex;justify-content:space-between;font-size:11.5px;color:${MU};margin-top:2px"><span>${ends[0]}</span><span>${ends[1]}</span></div></div>`;
  const conf = `<div style="display:grid;gap:8px;font-size:13px">${sr(i.kind === 'manual' ? 'Saldo do extrato' : 'Saldo no banco', i.ref == null ? '—' : brl(i.ref))}${sr('Saldo no app', brl(i.app))}${sr('Divergência', i.diff == null ? '—' : bad ? brl(Math.abs(i.diff)) : 'R$ 0,00', bad ? RED : i.diff == null ? MU : OK)}<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">${bad ? `<button type="button" data-a="cwdiff" data-id="${t0.k}" style="border:0;background:none;padding:0;cursor:pointer;font-family:inherit">${sx.chip('Com divergência · resolver', 'warn', true)}</button>` : sx.chip(i.diff == null ? 'Sem conferência' : 'Tudo conciliado', i.diff == null ? 'gray' : 'ok', true)}<span style="font-size:12.5px;color:${MU}">${esc(bk.name)} · <button type="button" data-a="ccunlink" data-id="${bk.id}" style="border:0;background:none;padding:0;color:${ACC};font-weight:600;cursor:pointer;font-family:inherit">Desvincular</button></span></div></div>`;
  const noBal = !isC && i.noBal ? `<div style="display:grid;gap:8px;margin-top:12px"><p style="margin:0;font-size:12.5px;color:${MU}">O banco não enviou o saldo desta conta. Informe o do extrato para conferir.</p><div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end">${sx.inp('Saldo do extrato', `<input id="ccbal" inputmode="decimal" placeholder="Ex.: 1.234,56" value="${i.man ? String(i.man.balance).replace('.', ',') : ''}" style="${sx.IN}">`)}${fpick('date', 'id="ccbd"', i.man ? i.man.date : hoje, 'inp')}${sx.btn('Conferir', 'pri', 'check', 'md', '', `data-a="ccsaldo" data-id="${t0.k}"`)}</div></div>` : '';
  const head = `<div style="background:#fff;border:1px solid ${BD};border-radius:14px;padding:16px;margin-top:20px"><div style="display:flex;justify-content:space-between;align-items:center;gap:16px"><div style="min-width:0"><b style="font-size:16px">${esc(t0.name)}</b><div style="font-size:13px;color:${MU}">Cada movimento do banco já mostra o lançamento mais parecido do app. As réguas dizem o que é “parecido”.</div></div><div style="width:200px;flex:none"><div style="font-size:12px;color:${MU};margin-bottom:5px;text-align:right">${done.length} de ${tot} conciliados</div>${sx.pbar(tot ? done.length / tot * 100 : 0, sx.C.G, 6)}</div></div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1.15fr;gap:28px;margin-top:18px;align-items:start"><div>${rg('Data próxima', 'ccDv', 'cwD', 0, 30, D, D === 0 ? 'mesmo dia' : `±${D} ${D === 1 ? 'dia' : 'dias'}`, ['mesmo dia', '30 dias'])}</div><div>${rg('Valor próximo', 'ccVv', 'cwR', 0, 100, V, V === 0 ? 'valor exato' : `±R$ ${V},00`, ['exato', 'R$ 100'])}</div><div>${conf}${noBal}</div></div></div>`;
  const doneRows = done.slice(0, 40).map(t => { const inc = ccDir(t, t0) === 'in'; return `<div style="display:flex;gap:12px;align-items:center;padding:11px 16px;border-top:1px solid #EEF0F6;font-size:14px"><span style="width:46px;flex:none;color:${MU};font-size:13px">${t.date.slice(8, 10)}/${t.date.slice(5, 7)}</span><b style="flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.description)}</b><b style="color:${inc ? OK : RED}">${inc ? '+' : '−'}${brl(t.amount)}</b>${sx.chip('Casado', 'ok', true)}${sx.ibtn('x', 'Desfazer vínculo', 'width:32px;height:32px', `data-a="ccok" data-id="${t.id}"`)}</div>`; }).join('');
  return head + `<div id="ccMain" style="background:#fff;border:1px solid ${BD};border-radius:14px;overflow:hidden;margin-top:16px"></div><div id="ccOnly" style="background:#fff;border:1px solid ${BD};border-radius:14px;overflow:hidden;margin-top:16px"></div>`
    + (done.length ? `<details style="margin-top:16px;background:#fff;border:1px solid ${BD};border-radius:14px;overflow:hidden"><summary style="padding:14px 16px;cursor:pointer;font-weight:700;font-size:15px">Já conciliados <span style="font-weight:400;color:${MU}">· ${done.length} ${done.length === 1 ? 'movimento' : 'movimentos'}</span></summary>${doneRows}</details>` : '');
}
/* Pares banco × app: cada movimento do banco recebe o lançamento mais parecido (um lançamento não serve a dois movimentos) */
function ccPairs() {
  const X = CCX, D = S.cwD ?? 3, VR = S.cwR ?? 5, P = [];
  X.bank.forEach(bt => X.apps.forEach(t => { if (ccDir(t, X.t0) !== bt.dir) return; const s = ccSim(bt, t); if (s.dd <= D && s.dv <= VR + .004) P.push({ bt, t, s }); }));
  P.sort((a, b) => b.s.sc - a.s.sc);
  const ub = new Set(), ut = new Set(), m = new Map();
  P.forEach(p => { if (ub.has(p.bt.id) || ut.has(p.t.id)) return; ub.add(p.bt.id); ut.add(p.t.id); m.set(p.bt.id, p); });
  return { m, ut };
}
const ccChips = s => s.dd === 0 && s.dv < .005 ? sx.chip('Idêntico', 'ok') : (s.dv < .005 ? sx.chip('Mesmo valor', 'ok') : sx.chip('Valor difere ' + brl(s.dv), 'warn')) + (s.dd > 0 ? ' ' + sx.chip(`Data difere ${s.dd} ${s.dd === 1 ? 'dia' : 'dias'}`, 'warn') : '');
function ccPanes() {
  const X = CCX, mEl = $('#ccMain'), oEl = $('#ccOnly'); if (!X || !mEl || !oEl) return;
  const { MU, OK, RED, WARN, WARNBG, OKBG, BD } = sx.C, D = S.cwD ?? 3, VR = S.cwR ?? 5, dm = d => d.slice(8, 10) + '/' + d.slice(5, 7), ell = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
  const { m, ut } = ccPairs(), amtC = (v, inc) => `<b style="color:${inc ? OK : RED};white-space:nowrap">${inc ? '+' : '−'}${brl(v)}</b>`, tpl = 'minmax(0,1fr) 52px minmax(0,1fr) 250px';
  const cell = (d, n, sub, v, inc, extra = '') => `<div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><div style="min-width:0"><div style="font-size:12.5px;color:${MU}">${d}</div><b style="font-weight:600;font-size:14.5px;display:block;${ell}">${esc(n)}</b>${sub ? `<div style="font-size:12px;color:${MU}">${sub}</div>` : ''}${extra}</div>${amtC(v, inc)}</div>`;
  const lk = k => k === 'none' ? `<span style="width:30px;height:30px;border-radius:50%;border:1.5px dashed #B9BFD6;display:flex;align-items:center;justify-content:center;color:${MU};margin:auto">${sx.ic('plus', 14)}</span>` : `<span style="width:30px;height:30px;border-radius:50%;background:${k === 'ok' ? OKBG : WARNBG};color:${k === 'ok' ? OK : WARN};display:flex;align-items:center;justify-content:center;margin:auto">${sx.ic('link', 15)}</span>`;
  const order = [...X.bank].sort((a, b) => (m.has(b.id) - m.has(a.id)) || b.date.localeCompare(a.date));
  const rows = order.map(bt => { const p = m.get(bt.id), inc = bt.dir === 'in', L = cell(dm(bt.date), bt.description, bt.category ? esc(bt.category) : '', bt.amount, inc);
    if (p) { const t = p.t, pend = t.status === 'pending' && !t.cardId; return sx.tr([L, lk(p.s.dv < .005 ? 'ok' : 'warn'), cell(dm(t.date), t.description, pend ? 'pendente: dá baixa como pago ao vincular' : '', t.amount, inc, `<div style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap">${ccChips(p.s)}</div>`), `<span style="display:flex;gap:6px;justify-content:flex-end">${sx.btn('Vincular', 'pri', 'link', 'sm', '', `data-a="ccmatch" data-id="${bt.id}" data-t="${t.id}"`)}${sx.btn('Não é esse', 'ghost', null, 'sm', '', `data-a="cwnot" data-id="${bt.id}"`)}</span>`], tpl, 80, 'column-gap:14px;'); }
    return sx.tr([L, lk('none'), `<div style="border:1.5px dashed #CDD2E3;border-radius:10px;padding:12px 14px;font-size:13.5px;color:${MU};line-height:19px">Nada parecido no app dentro de ±${D} ${D === 1 ? 'dia' : 'dias'} e ±${brl(VR)}. <button type="button" data-a="cwnot" data-id="${bt.id}" style="border:0;background:none;padding:0;font:inherit;font-weight:600;color:${sx.C.ACC};cursor:pointer">Escolher no app</button></div>`, `<span style="display:flex;gap:6px;justify-content:flex-end">${sx.btn('Lançar como…', 'pri', 'plus', 'sm', '', `data-a="cwnew" data-id="${bt.id}"`)}${sx.btn('Ignorar', 'ghost', null, 'sm', '', `data-a="plig" data-id="${bt.id}"`)}</span>`], tpl, 80, 'column-gap:14px;background:#FFFBF1;'); }).join('');
  const nm = m.size, ni = [...m.values()].filter(p => p.s.dv < .005).length;
  mEl.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;padding:14px 16px"><div style="min-width:0"><b style="font-size:16px">Conferir movimentos do banco</b><div style="font-size:13px;color:${MU};margin-top:2px">${X.bank.length ? 'Você só decide: vincular ao lançamento do app ou lançar o que falta.' : 'Tudo o que o banco mostrou já tem lançamento no app, foi lançado ou ignorado.'}</div></div>${nm ? sx.btn(`Vincular os ${nm} ${nm === 1 ? 'parecido' : 'parecidos'}`, 'sec', 'check', 'sm', '', 'data-a="cwbulk"') : ''}</div>${X.bank.length ? sx.th(['No banco (extrato)', '', 'No app (o mais parecido)', '>O que fazer'], tpl, 'column-gap:14px;') + rows : ''}`;
  const only = X.apps.filter(t => !ut.has(t.id));
  oEl.innerHTML = `<div style="padding:14px 16px"><b style="font-size:16px">Só no app</b> <span style="font-size:13px;color:${MU};margin-left:6px">lançamentos sem par no banco</span></div>` + (only.length ? only.slice(0, 40).map(t => { const inc = ccDir(t, X.t0) === 'in', pend = t.status === 'pending' && !t.cardId;
    return sx.tr([`<span style="color:${MU}">${dm(t.date)}</span>`, `<b style="font-weight:600;${ell}display:block">${esc(t.description)}</b>`, pend ? sx.chip('Aguardando banco', 'warn', true) : sx.chip('Sem par no banco', 'gray'), '>' + amtC(t.amount, inc), `<span style="display:flex;gap:6px;justify-content:flex-end">${sx.ibtn('check', 'Marcar como conferido', `color:${OK}`, `data-a="ccok" data-id="${t.id}"`)}${sx.ibtn('pencil', 'Editar', '', `data-a="edit-tx" data-id="${t.id}"`)}${sx.ibtn('trash', 'Excluir', `color:${RED}`, `data-a="del-tx" data-id="${t.id}"`)}</span>`], '60px minmax(0,1fr) 160px 120px 130px', 52); }).join('') : `<p style="margin:0;padding:6px 16px 18px;font-size:14px;color:${MU}">Todos os lançamentos do período têm correspondência.</p>`);
}
async function ccLink(btId, tId) {
  const t = S.tx.find(x => x.id === tId), bt = plInbox()?.transactions.find(x => x.id === btId); if (!t) return;
  const two = t.type === 'transfer' && t.pluggyId && t.pluggyId !== btId;
  await DB.put('transactions', { ...t, ...(two ? { pluggyId2: btId } : { pluggyId: btId }), recon: true, ...(t.status === 'pending' && !t.cardId ? { status: 'paid', date: bt ? bt.date : t.date } : {}) });
}
async function ccBulk() {
  const { m } = ccPairs(), L = [...m.values()]; if (!L.length) return;
  const eq = L.filter(p => p.s.dv < .005 && p.s.dd === 0).length, df = L.length - eq, { MU } = sx.C;
  if (!(await popAsk(`Vincular ${L.length} ${L.length === 1 ? 'movimento' : 'movimentos'}?`, { title: `Vincular ${L.length} ${L.length === 1 ? 'movimento' : 'movimentos'}?`, sub: 'Cada movimento do banco será vinculado ao lançamento do app que mais se parece com ele.', ok: 'Vincular', icon: 'link', detail: `<div style="font-size:13.5px;color:${MU};line-height:20px">${eq} ${eq === 1 ? 'idêntico' : 'idênticos'}${df ? ` · ${df} com pequena diferença de data ou valor` : ''}.<br>Lançamentos pendentes viram pagos na data do banco.</div>` }))) return;
  for (const p of L) await ccLink(p.bt.id, p.t.id);
}
/* "Não é esse": escolher outro lançamento do app (quadro D3) */
let CP = null;
function ccPick3(btId) {
  const X = CCX, bt = X?.bank.find(b => b.id === btId); if (!bt) return;
  const L = X.apps.filter(t => ccDir(t, X.t0) === bt.dir && Math.abs((Date.parse(bt.date) - Date.parse(t.date)) / 864e5) <= 15).map(t => ({ t, s: ccSim(bt, t) })).sort((a, b) => b.s.sc - a.s.sc).slice(0, 6);
  CP = { bt, L, sel: L[0]?.t.id ?? 'none' };
  const f = openModal('', '', null, true); f.classList.add('wp'); f.style.maxWidth = '640px'; ccPick3Paint();
}
const ccBankBox = (bt, t0, MU) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;border-radius:12px;background:#F4F5FA;padding:12px 14px"><div style="min-width:0"><div style="font-size:12.5px;color:${MU}">No banco · ${esc(t0.name)} · ${fdate(bt.date).slice(0, 5)}</div><b style="font-size:14.5px">${esc(bt.description)}</b></div><b style="color:${bt.dir === 'in' ? sx.C.OK : sx.C.RED};white-space:nowrap;font-size:16px">${bt.dir === 'in' ? '+' : '−'}${brl(bt.amount)}</b></div>`;
function ccPick3Paint() {
  const f = $('#modal form'); if (!f || !CP) return; const { MU, TX, OK, RED, ACC, ACCBG, BD } = sx.C, { bt, L, sel } = CP, X = CCX;
  const rad = on => `<span style="display:inline-flex;width:20px;height:20px;border-radius:50%;border:1.5px solid ${on ? ACC : '#B9BFD6'};align-items:center;justify-content:center;flex:none;background:#fff">${on ? `<i style="width:10px;height:10px;border-radius:50%;background:${ACC}"></i>` : ''}</span>`;
  const opt = (id, n, sub, v) => `<button type="button" data-a="cwsel" data-id="${id}" style="display:flex;gap:12px;align-items:center;width:100%;text-align:left;padding:12px 14px;border-radius:12px;border:1.5px solid ${sel === id ? ACC : BD};background:${sel === id ? ACCBG + '88' : '#fff'};cursor:pointer;font-family:inherit;color:${TX}">${rad(sel === id)}<span style="flex:1;min-width:0"><b style="display:block;font-size:14.5px">${n}</b><span style="font-size:13px;color:${MU}">${sub}</span></span>${v ? `<b style="color:${bt.dir === 'in' ? OK : RED};white-space:nowrap">${v}</b>` : ''}</button>`;
  f.innerHTML = `<div style="display:flex;gap:14px;align-items:flex-start"><div style="flex:1;min-width:0"><h2 style="font-size:20px;line-height:26px;font-weight:800;margin:0">Escolher outro lançamento do app</h2><div style="font-size:13.5px;color:${MU};margin-top:3px">Mostramos os mais parecidos dentro de ±15 dias.</div></div>${sx.ibtn('x', 'Fechar', 'border-color:transparent', 'data-a="drx"')}</div><div style="margin-top:16px">${ccBankBox(bt, X.t0, MU)}</div>
    <div style="display:grid;gap:10px;margin-top:16px">${L.map(({ t, s }) => opt(t.id, esc(t.description), `${dm2(t.date)} · ${s.dd === 0 ? 'mesmo dia' : 'data difere ' + s.dd + (s.dd === 1 ? ' dia' : ' dias')} · ${s.dv < .005 ? 'mesmo valor' : 'valor difere ' + brl(s.dv)} · ${s.sc}% parecido`, (bt.dir === 'in' ? '+' : '−') + brl(t.amount))).join('')}${opt('none', 'Nenhum destes', 'Lançar como despesa, receita ou transferência', '')}</div>
    <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:22px">${sx.btn('Cancelar', 'sec', null, 'md', '', 'data-a="drx"')}${sel === 'none' ? sx.btn('Lançar como…', 'pri', 'plus', 'md', '', 'data-a="cwpick"') : sx.btn('Vincular selecionado', 'pri', 'link', 'md', '', 'data-a="cwpick"')}</div>`;
}
const dm2 = d => d.slice(8, 10) + '/' + d.slice(5, 7);
/* "Lançar como…": despesa, receita ou transferência (quadros D1 e D2) */
let CL = null;
const ccWords = /^(compra|debito|credito|pagto|pagamento|recebido|recebida|enviado|enviada|transf|transferencia|boleto|cartao|saque|pix|tarifa|deb|cred|ted|doc)$/;
const ccKw = d => String(d || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z]+/).filter(w => w.length > 2 && !ccWords.test(w))[0] || '';
function ccLaunch(btId) {
  const X = CCX, bt = X?.bank.find(b => b.id === btId); if (!bt) return;
  const others = S.own.acc.filter(a => a.id !== X.t0.id), kw = ccKw(bt.description), canT = X.t0.kind === 'a' && others.length > 0;
  const sug = canT && /\b(ted|doc)\b|transfer[eê]ncia|\btransf\b/i.test(bt.description) ? 'transfer' : bt.dir === 'in' ? 'income' : 'expense';
  const prev = kw ? S.own.tx.filter(t => t.categoryId && t.type === (bt.dir === 'in' ? 'income' : 'expense') && ccKw(t.description) === kw).sort((a, b) => b.date.localeCompare(a.date))[0] : null;
  const nw = w => w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, ''), clean = bt.description.split(/\s+/).filter(w => !ccWords.test(nw(w))).join(' ') || bt.description;
  const tc = x => x.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()), auto = tc(/[a-z]{3}/i.test(clean) ? clean : bt.description), autoT = 'Transferência entre contas';
  CL = { bt, kind: sug, sug, canT, cat: plGuess(bt) || prev?.categoryId || '', desc: sug === 'transfer' ? autoT : auto, auto, autoT, date: bt.date, other: '' };
  const f = openModal('', '', null, true); f.classList.add('wp'); f.style.maxWidth = '620px'; ccLaunchPaint();
}
function ccLaunchRead() { const f = $('#modal form'); if (!f || !CL || !$('#clDesc', f)) return; CL.desc = $('#clDesc', f).value; if ($('#clCat', f)) CL.cat = $('#clCat', f).value; if ($('#clOth', f)) CL.other = $('#clOth', f).value; if ($('#clDate', f)) CL.date = $('#clDate', f).value || CL.date; }
function ccLaunchPaint() {
  const f = $('#modal form'); if (!f || !CL) return; const { MU, TX, ACC, ACCBG, BD, BLUEBG, BLUE } = sx.C, { bt, kind, sug, canT } = CL, X = CCX, t0 = X.t0, out = bt.dir === 'out';
  const K = [['expense', 'Despesa', 'Dinheiro que saiu', 'up', out], ['income', 'Receita', 'Dinheiro que entrou', 'down', !out], ['transfer', 'Transferência', 'Entre suas contas', 'swap', canT]];
  const card = ([k, n, sub, ico, ok]) => `<button type="button" ${ok ? `data-a="cwk" data-id="${k}"` : 'disabled'} style="position:relative;flex:1;text-align:left;border-radius:12px;padding:12px;border:1.5px ${ok ? 'solid' : 'dashed'} ${kind === k ? ACC : BD};background:${kind === k ? ACCBG + '88' : ok ? '#fff' : '#F4F5FA'};cursor:${ok ? 'pointer' : 'not-allowed'};font-family:inherit;color:${ok ? TX : MU}">${sug === k && ok ? `<span style="position:absolute;top:-9px;right:10px">${sx.chip('Sugerido', 'acc')}</span>` : ''}<span style="color:${kind === k ? ACC : MU}">${sx.ic(ico, 20)}</span><div style="font-size:14.5px;font-weight:700;margin-top:6px">${n}</div><div style="font-size:12.5px;color:${MU};line-height:17px;margin-top:2px">${ok ? sub : k === 'transfer' ? 'Precisa de outra conta' : out ? 'Este movimento é de saída' : 'Este movimento é de entrada'}</div></button>`;
  const fl = (l, h) => `<label style="display:block"><span style="display:block;font-size:13px;font-weight:600;margin-bottom:6px">${l}</span>${h}</label>`, lock = (v, ico = 'lock') => `<div class="inp" style="display:flex;align-items:center;gap:8px;color:${MU};background:#F4F5FA">${sx.ic(ico, 16)}${esc(v)}</div>`;
  const oth = S.own.acc.filter(a => a.id !== t0.id), selOth = `<select id="clOth" class="inp"><option value="">Escolha…</option>${opts(oth.map(a => [a.id, a.name]), CL.other)}</select>`;
  const fields = kind === 'transfer'
    ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px">${fl('Sai de', out ? lock(t0.name) : selOth)}${fl('Entra em', out ? selOth : lock(t0.name, 'bank'))}${fl('Descrição', `<input id="clDesc" class="inp" value="${esc(CL.desc)}">`)}${fl('Data', fpick('date', 'id="clDate"', CL.date, 'inp'))}</div><div style="display:flex;gap:10px;align-items:flex-start;margin-top:14px;padding:12px 14px;border-radius:12px;background:${BLUEBG};color:${BLUE};font-size:13.5px;line-height:20px">${sx.ic('info', 18)}<span>Transferência não entra nas despesas nem na DRE. Quando a outra conta mostrar o movimento, vincule ao mesmo lançamento.</span></div>`
    : `<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px">${fl('Descrição', `<input id="clDesc" class="inp" value="${esc(CL.desc)}">`)}${fl('Categoria', `<select id="clCat" class="inp"><option value="">Escolha…</option>${opts(X.cats(bt.dir), CL.cat)}</select>`)}${fl('Data', fpick('date', 'id="clDate"', CL.date, 'inp'))}${fl('Valor (vem do banco)', lock(brl(bt.amount)))}</div>`;
  f.innerHTML = `<div style="display:flex;gap:14px;align-items:flex-start"><div style="flex:1;min-width:0"><h2 style="font-size:20px;line-height:26px;font-weight:800;margin:0">Lançar movimento do banco</h2><div style="font-size:13.5px;color:${MU};margin-top:3px">${sug === 'transfer' ? 'O banco chama de TED, então já sugerimos transferência.' : 'Este movimento existe no banco, mas não no app.'}</div></div>${sx.ibtn('x', 'Fechar', 'border-color:transparent', 'data-a="drx"')}</div><div style="margin-top:16px">${ccBankBox(bt, t0, MU)}</div>
    <div style="margin-top:16px"><div style="font-size:13px;font-weight:600;margin-bottom:8px">Lançar como</div><div style="display:flex;gap:10px">${K.map(card).join('')}</div></div>${fields}
    <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:22px">${sx.btn('Cancelar', 'sec', null, 'md', '', 'data-a="drx"')}${sx.btn('Lançar e vincular', 'pri', 'check', 'md', '', 'data-a="cwgo"')}</div>`;
}
async function ccLaunchGo() {
  ccLaunchRead(); const { bt, kind, cat, desc, date, other } = CL, t0 = CCX.t0;
  if (kind !== 'transfer' && !cat) { alert('Escolha a categoria.'); return; }
  if (kind === 'transfer' && !other) { alert('Escolha a outra conta da transferência.'); return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) { alert('Informe a data do lançamento.'); return; }
  if (isLk(date)) { lkWarn(date); return; }
  const base = { id: uid(), description: desc.trim() || bt.description, amount: bt.amount, date, status: 'paid', pluggyId: bt.id };
  if (kind === 'transfer') await DB.put('transactions', { ...base, type: 'transfer', categoryId: null, accountId: bt.dir === 'out' ? t0.id : other, toAccountId: bt.dir === 'out' ? other : t0.id });
  else await DB.put('transactions', { ...base, type: kind, categoryId: cat, accountId: t0.kind === 'a' ? t0.id : null, toAccountId: null, ...(t0.kind === 'c' ? { cardId: t0.id } : {}) });
  closeModal();
}
/* Saldo diferente do banco (quadro D4) */
async function ccDiff(k) {
  const t0 = ccTargets().find(x => x.k === k), ib = plInbox(); if (!t0) return; const i = ccInfo(t0, ib); if (i.diff == null || i.ok) return;
  const { MU } = sx.C, v = Math.abs(i.diff), exp = i.diff < 0, hoje = nowDate(), dt = i.refDate && i.refDate <= hoje ? i.refDate : hoje;
  const r = await popAsk('Saldo diferente do banco', { title: 'Saldo diferente do banco', sub: `${t0.name} · no app ${brl(i.app)} · no banco ${brl(i.ref)} · diferença ${exp ? '−' : '+'}${brl(v)}`, ok: 'Aplicar', choices: [[`Lançar um ajuste de ${exp ? '−' : '+'}${brl(v)}`, `Cria ${exp ? 'a despesa' : 'a receita'} “Ajuste de saldo” em ${t0.name}, ${dt === hoje ? 'hoje' : 'em ' + fdate(dt)}.`], ['Primeiro conferir os movimentos', 'Fecha este aviso para você revisar a lista do banco.']] });
  if (r !== 0) return;
  if (isLk(dt)) { lkWarn(dt); return; }
  const ty = exp ? 'expense' : 'income'; let c = S.own.cat.find(x => x.type === ty && /^ajuste de saldo$/i.test(x.name));
  if (!c) { c = { id: 'cat_ajuste_' + ty, name: 'Ajuste de saldo', type: ty, icon: 'tag', color: '#8A91AB' }; await DB.put('categories', c); }
  await DB.put('transactions', { id: uid(), type: ty, description: 'Ajuste de saldo', amount: Math.round(v * 100) / 100, date: dt, status: 'paid', categoryId: c.id, accountId: t0.id, toAccountId: null });
}
function ccDetail(t0, ib) {
  CCX = null; const mob = !isWide(), i = ccInfo(t0, ib), bk = i.bk, hoje = nowDate(), isC = t0.kind === 'c', bad = i.diff != null && !i.ok, N = S.plN || 40;
  const used = new Set(), bankAll = bk ? ib.transactions.filter(x => x.accountId === bk.id) : [], from = bankAll.length ? bankAll.reduce((m, x) => x.date < m ? x.date : m, hoje) : '';
  const cats = dir => S.cat.filter(c => c.type === (dir === 'in' ? 'income' : 'expense')).map(c => [c.id, c.name]);
  const pendRows = i.pend.slice(0, N).map(bt => {
    const inc = bt.dir === 'in', sg = ccSugg(bt, t0, used); if (sg) used.add(sg.id);
    return `<div class="card !p-3"><div class="flex items-center gap-3"><div class="flex-1 min-w-0"><p class="text-sm truncate">${esc(bt.description)}</p><p class="text-[11px] text-neutral-500 truncate">${fdate(bt.date)}${bt.category ? ' · ' + esc(bt.category) : ''}</p></div><b class="text-sm ${inc ? 'text-emerald-400' : 'text-rose-400'}">${inc ? '+' : '−'}${brl(bt.amount)}</b></div>
     ${sg ? `<div class="mt-2 rounded-lg px-2 py-1.5 text-xs" style="background:rgba(56,189,248,.12);color:#7dd3fc">Parece com o seu lançamento «${esc(sg.description)}» de ${fdate(sg.date)}${sg.status === 'pending' && !sg.cardId ? ' · <b>pendente: será baixado como pago</b>' : ''}</div><div class="flex flex-wrap gap-2 mt-2"><button data-a="ccmatch" data-id="${bt.id}" data-t="${sg.id}" class="btn btn-p">${sg.status === 'pending' && !sg.cardId ? 'É este · vincular e dar baixa' : 'É este · vincular'}</button></div>` : ''}
     <div class="flex flex-wrap gap-2 mt-2"><select class="inp !mt-0 !w-auto !py-1" data-pc="${bt.id}"><option value="">Categoria…</option>${opts(cats(bt.dir), plGuess(bt))}</select><input type="hidden" data-pd="${bt.id}" value="${t0.k}"><button data-a="plok" data-id="${bt.id}" class="btn ${sg ? '' : 'btn-p'}">Lançar como novo</button><button data-a="plig" data-id="${bt.id}" class="btn">Ignorar</button></div></div>`;
  }).join('');
  const txRow = (t, extra) => { const d = ccDir(t, t0), inc = d === 'in'; return `<div class="card !p-3 flex items-center gap-3"><div class="flex-1 min-w-0 cursor-pointer" data-a="edit-tx" data-id="${t.id}"><p class="text-sm truncate">${esc(t.description)}</p><p class="text-[11px] text-neutral-500">${fdate(t.date)}${t.status !== 'paid' && !t.cardId ? ' · pendente' : ''}</p></div><b class="text-sm ${inc ? 'text-emerald-400' : 'text-rose-400'}">${inc ? '+' : '−'}${brl(t.amount)}</b>${extra}</div>`; };
  const mine = ccTx(t0).filter(t => (t.status === 'paid' || t.cardId) && t.date <= hoje).sort((a, b) => b.date.localeCompare(a.date));
  const bkOf = id => ib?.transactions.find(x => x.id === id)?.accountId, unm = bk ? mine.filter(t => !t.recon && t.date >= from && (!t.pluggyId || (t.type === 'transfer' && !t.pluggyId2 && bkOf(t.pluggyId) !== bk.id))) : [];
  const done = bk ? mine.filter(t => t.pluggyId || t.recon) : [];
  const manual = !bk ? mine.filter(t => t.date >= new Date(Date.parse(hoje) - 90 * 864e5).toISOString().slice(0, 10)) : [];
  const conf = manual.filter(t => t.recon).length;
  const kpi = (l, v, c = '') => `<div class="card !p-3"><p class="text-[11px] text-neutral-400">${l}</p><p class="text-lg font-bold ${c}">${v}</p></div>`;
  const link = bk ? `<p class="text-sm">Ligada a <b>${esc(bk.name)}</b> ${esc(bk.number || '')} <button data-a="ccunlink" data-id="${bk.id}" class="text-xs text-violet-300 underline ml-2">Desvincular</button></p>`
    : (() => { const cand = ib ? ib.accounts.filter(a => !S.rc.some(m => m.id === 'map:' + a.id) && (isC === (a.type === 'CREDIT'))) : [], sg = ccSuggLink(ib, t0); return cand.length ? `<p class="text-[11px] text-neutral-400 mb-1">Vincular a uma conta do banco (Open Finance):</p><div class="flex gap-2"><select class="inp !mt-0 !py-1" id="ccsel"><option value="">Escolha…</option>${opts(cand.map(a => [a.id, a.name + ' ' + (a.number || '')]), sg?.id || '')}</select><button data-a="cclinksel" data-id="${t0.k}" class="btn btn-p">Vincular</button></div>` : `<p class="text-xs text-neutral-500">${isC ? 'Cartão sem Open Finance.' : 'Conta conciliada manualmente.'}</p>`; })();
  let head = mob ? `<div class="mb-3">${link}</div>` : bk ? '' : `<button data-a="ccback" class="btn mb-3">← Conciliação</button>
   <div class="card !p-4 mb-3"><div class="flex items-center gap-2 mb-2"><span class="w-9 h-9 rounded-xl flex items-center justify-center bg-bg2 text-violet-300">${ic(isC ? 'card' : 'bank')}</span><div class="min-w-0 flex-1"><p class="font-semibold truncate">${esc(t0.name)}</p><p class="text-[11px] text-neutral-500">${esc(t0.sub)}</p></div>${bk ? ccChip('Open Finance', '#34d399') : ccChip('Manual', '#94a3b8')}</div>${link}</div>`;
  let body = '';
  if (!isC) body += `${bk ? '' : `<div class="grid gap-2 mb-3" style="grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr))">${kpi('Saldo no app', brl(i.app))}${i.ref == null ? kpi(i.noBal ? 'Saldo no banco' : 'Saldo do extrato', i.noBal ? 'indisponível' : '—', 'text-neutral-500') : kpi(i.kind === 'bank' ? 'Saldo no banco' : 'Saldo do extrato', brl(i.ref))}${kpi('Divergência', i.diff == null ? '—' : bad ? brl(Math.abs(i.diff)) : 'R$ 0,00', bad ? 'text-rose-400' : i.diff == null ? 'text-neutral-500' : 'text-emerald-400')}</div>`}
   ${bk ? '' : bad ? `<div class="rounded-lg px-3 py-2 text-sm mb-3" style="background:rgba(244,63,94,.16);color:#fda4af">⚠ O ${i.kind === 'bank' ? 'banco' : 'extrato'} tem ${brl(Math.abs(i.diff))} ${i.diff > 0 ? 'a mais' : 'a menos'} que o app em ${fdate(i.refDate)}. ${esc(i.hint || 'Confira as listas abaixo: falta lançar algo, há lançamento a mais ou o valor está diferente.')}</div>` : i.diff != null ? `<div class="rounded-lg px-3 py-2 text-sm mb-3 text-emerald-400" style="background:rgba(52,211,153,.12)">✓ Saldo conciliado em ${fdate(i.refDate)}.</div>` : ''}`;
  if (!isC && i.noBal && !i.man) body += `<div class="rounded-lg px-3 py-2 text-sm mb-3" style="background:rgba(251,191,36,.14);color:#fcd34d">O banco (Open Finance) não enviou o saldo desta conta: veio R$ 0,00. Isso é comum no Itaú via Meu Pluggy. Os movimentos continuam sendo conciliados normalmente; para conferir o saldo, informe o do extrato abaixo.</div>`;
  if (!isC && (!bk || i.noBal)) { const m = i.man; body += `<div class="card !p-3 mb-3"><p class="text-sm font-medium mb-2">Saldo do extrato</p><div class="grid gap-2" style="grid-template-columns:1fr 1fr auto"><input id="ccbal" inputmode="decimal" class="inp !mt-0" placeholder="Ex.: 1.234,56" value="${m ? String(m.balance).replace('.', ',') : ''}">${fpick('date', 'id="ccbd"', m ? m.date : hoje, 'inp !mt-0')}<button data-a="ccsaldo" data-id="${t0.k}" class="btn btn-p">Conferir</button></div><p class="text-[11px] text-neutral-500 mt-2">Digite o saldo que aparece no extrato/app do banco e a data dele. O app compara com o saldo dele nessa data.</p></div>`; }
  if (bk && mob) { const r = ccMobPane(i, t0, ib, { unm, done, cats, link }); head = r.head; body += r.body; } else if (bk) { // computador: tabela Banco × App, igual ao design "Nostos · Desktop SaaS", com as ações de cada movimento
    const sh = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), apps = [...unm, ...ccTx(t0).filter(t => t.status === 'pending' && !t.cardId && !t.pluggyId && !t.recon && t.date >= sh(from || hoje, -15) && t.date <= sh(hoje, 15))].sort((x, y) => y.date.localeCompare(x.date));
    CCX = { t0, bank: i.pend.slice(0, 80), apps: apps.slice(0, 150), cats }; body += ccWide(t0, i, { unm, done, cats, bk, isC, bad, hoje });
  } else {
    body += `<h3 class="font-semibold mb-1">Lançamentos para conferir <span class="text-neutral-500 text-sm">(${conf} de ${manual.length} conferidos · últimos 90 dias)</span></h3><p class="text-[11px] text-neutral-500 mb-2">Marque cada lançamento que você já viu no extrato.</p><div class="space-y-2">${manual.map(t => txRow(t, `<button data-a="ccok" data-id="${t.id}" class="btn ${t.recon ? 'btn-p' : ''}">${t.recon ? '✓ Conferido' : 'Conferir'}</button>`)).join('') || '<p class="text-sm text-neutral-500">Nenhum lançamento nos últimos 90 dias.</p>'}</div>`;
  }
  ($('#ccR') || $('#view')).innerHTML = head + body;
  if (CCX) ccPanes();
}

/* ================= DRE (demonstração do resultado) ================= */
const dreOk = t => (S.dv || 'r') === 'p' || t.status === 'paid' || !!t.cardId;
function dre() {
  const Y = +S.month.slice(0, 4), per = S.dp || 'm', mode = S.dm || 'v', vw = S.dv || 'r', f1 = v => v.toFixed(1).replace('.', ',');
  const cols = per === 'm' ? Array.from({ length: 12 }, (_, i) => ({ lb: MES[i], ok: d => d.startsWith(`${Y}-${String(i + 1).padStart(2, '0')}`) }))
    : per === 't' ? [0, 1, 2, 3].map(q => ({ lb: `${q + 1}º tri`, ok: d => d.startsWith(String(Y)) && Math.floor((+d.slice(5, 7) - 1) / 3) === q }))
    : [yrEnd(Y) - 2, yrEnd(Y) - 1, yrEnd(Y)].map(y => ({ lb: String(y), ok: d => d.startsWith(String(y)) }));
  S.dreCols = cols;
  const tx = S.tx.filter(t => (t.type === 'income' || t.type === 'expense') && dreOk(t)), sums = cols.map(c => { const o = { income: {}, expense: {} }; tx.filter(t => c.ok(t.date)).forEach(t => o[t.type][t.categoryId] = (o[t.type][t.categoryId] || 0) + t.amount); return o; });
  const aport = cols.map(c => sumBy(S.tx.filter(t => t.invest && dreOk(t) && c.ok(t.date)), amt)), pend = ty => cols.map(c => sumBy(S.tx.filter(t => t.type === ty && t.status === 'pending' && !t.cardId && c.ok(t.date)), amt)), tot = (i, ty) => Object.values(sums[i][ty]).reduce((a, b) => a + b, 0);
  const ids = ty => [...new Set(sums.flatMap(s => Object.keys(s[ty])))].sort((a, b) => sums.reduce((s, x) => s + (x[ty][b] || 0), 0) - sums.reduce((s, x) => s + (x[ty][a] || 0), 0));
  const rec = cols.map((_, i) => tot(i, 'income')), des = cols.map((_, i) => tot(i, 'expense')), res = rec.map((r, i) => r - des[i]);
  const rows = [{ h: 1, n: 'RECEITAS', v: rec, ty: 'income', col: 'text-emerald-400' }, ...ids('income').map(id => ({ n: cat(id).name, ic: cat(id).icon, v: sums.map(s => s.income[id] || 0), ty: 'income', c: id })),
    { h: 1, n: 'DESPESAS', v: des, ty: 'expense', col: 'text-rose-400', inv: 1 }, ...ids('expense').map(id => ({ n: cat(id).name, ic: cat(id).icon, v: sums.map(s => s.expense[id] || 0), ty: 'expense', c: id, inv: 1 })),
    { h: 1, n: 'RESULTADO', v: res, res: 1 }, { n: 'Aportes em investimentos (memo)', v: aport, memo: 1 }, ...(vw === 'p' ? [{ n: 'Receitas pendentes incluídas (memo)', v: pend('income'), memo: 1 }, { n: 'Despesas pendentes incluídas (memo)', v: pend('expense'), memo: 1 }] : [])];
  S.dreX = { cols, rows, Y, per };
  if (mode === 'rp' && !isWide()) return dreVar({ Y, per, cols });
  if (!isWide() && !S.dfull) return dreM({ Y, per, vw, cols, sums, rec, des, res, ids });
  if (isWide()) { // desktop: igual ao design "Nostos · Desktop SaaS" (real × projetado, mapa de calor, resultado e margem)
    const { MU, TX, OK, RED, ACC, ACCBG, BD } = sx.C, md = mode === 'rp' ? 'v' : mode, cw = S.dcw !== false && md === 'v', f1 = v => v.toFixed(1).replace('.', ','), YY = String(Y).slice(2);
    const idx = +S.month.slice(5) - 1, st = Math.max(0, Math.min(idx - 3, 8)), vc = per === 'a' ? [0, 1, 2] : per === 't' ? [0, 1, 2, 3] : [0, 1, 2, 3].map(j => st + j), sel = per === 'm' ? idx : per === 't' ? Math.floor(idx / 3) : 2; S.dreVc = vc;
    const txP = S.tx.filter(t => t.type === 'income' || t.type === 'expense'), sP = cols.map(c => { const o = { income: {}, expense: {} }; txP.filter(t => c.ok(t.date)).forEach(t => o[t.type][t.categoryId] = (o[t.type][t.categoryId] || 0) + t.amount); return o; }), tP = (i, ty) => Object.values(sP[i][ty]).reduce((x, y) => x + y, 0);
    const pj = (r, i) => r.res ? tP(i, 'income') - tP(i, 'expense') : r.h ? tP(i, r.ty) : r.c ? (sP[i][r.ty][r.c] || 0) : 0, recP = cols.map((_, i) => tP(i, 'income')), desP = cols.map((_, i) => tP(i, 'expense'));
    const sm = (a, f = x => x) => vc.reduce((q, i) => q + f(a[i], i), 0), fm = v => (v < 0 ? '−' : '') + Math.round(Math.abs(v)).toLocaleString('pt-BR'), fz = v => Math.abs(v) < .5 ? '—' : fm(v), R0 = v => 'R$ ' + fm(v);
    const lbl = i => per === 'm' ? `${cols[i].lb.toLowerCase()}/${YY}` : per === 't' ? `${cols[i].lb}/${YY}` : cols[i].lb;
    // categorias que só têm lançamentos pendentes/recorrentes (sem real ainda) entram para a coluna Proj. mostrar o que está a pagar e a receber
    const rowsW = (() => { const mk = (ty, h) => [h, ...[...new Set([...ids(ty), ...sP.flatMap(x => Object.keys(x[ty]))])].sort((x, y) => sP.reduce((q, o) => q + (o[ty][y] || 0), 0) - sP.reduce((q, o) => q + (o[ty][x] || 0), 0)).map(id => ({ n: cat(id).name, ic: cat(id).icon, v: sums.map(o => o[ty][id] || 0), ty, c: id, ...(ty === 'expense' ? { inv: 1 } : {}) }))]; return [...mk('income', rows[0]), ...mk('expense', rows.find(r => r.h && r.ty === 'expense' && !r.res)), ...rows.filter(r => r.res || r.memo)]; })();
    const rws = rowsW.filter(r => !r.memo), hmx = Math.max(0, ...rws.filter(r => r.ty === 'expense' && r.c).flatMap(r => vc.map(i => r.v[i])));
    const dsv = (real, proj, lowGood) => { const d = real - proj; if (Math.abs(d) < .5) return `<span style="color:${MU}">—</span>`; const good = lowGood ? d <= 0 : d >= 0; return `<span style="color:${good ? OK : RED};font-weight:600">${d >= 0 ? '+' : '−'}${proj ? Math.abs(Math.round(d / Math.abs(proj) * 100)) : 0}%</span>`; };
    const tpl = cw ? `minmax(130px,1.5fr) repeat(${vc.length * 2},minmax(54px,1fr)) minmax(64px,1.1fr) minmax(64px,1.1fr) minmax(52px,.8fr)` : md === 'v' ? `minmax(130px,1.5fr) repeat(${vc.length},minmax(70px,1fr)) minmax(80px,1fr)` : `minmax(130px,1.5fr) repeat(${vc.length},minmax(70px,1fr))`, cg = 'column-gap:6px;white-space:nowrap;';
    const top = cw ? `<div style="display:grid;grid-template-columns:${tpl};align-items:center;height:36px;padding:0 16px;background:#F7F8FC;font-size:12px;font-weight:700;color:${TX};${cg}"><span></span>${vc.map(i => `<span style="grid-column:span 2;text-align:center;border-bottom:2px solid ${i === sel ? ACC : BD};padding-bottom:4px">${lbl(i)}</span>`).join('')}<span style="grid-column:span 2;text-align:center;border-bottom:2px solid ${BD};padding-bottom:4px">Total</span><span></span></div>` : '';
    const head = sx.th(cw ? [''].concat(...vc.map(() => ['>Real', '>Proj.']), ['>Real', '>Proj.', '>Desvio']) : ['', ...vc.map(i => '>' + lbl(i)), ...(md === 'v' ? ['>Total'] : [])], tpl, cg);
    const val = (r, i) => { const v = r.v[i], col = r.res ? (v >= 0 ? OK : RED) : r.h ? (r.ty === 'income' ? OK : RED) : TX; let t, c = col;
      if (md === 'v') t = fz(v); else if (md === 'av') t = rec[i] ? f1(v / rec[i] * 100) + '%' : '—';
      else { const p = i ? r.v[i - 1] : 0; if (!i || !p) { t = '—'; c = MU; } else { const x = (v / p - 1) * 100; t = (x >= 0 ? '+' : '−') + f1(Math.abs(x)) + '%'; c = (x >= 0) !== !!r.inv ? OK : RED; } }
      const hb = md !== 'ah' && r.ty === 'expense' && r.c && hmx > 0 && v > 0 ? `background:rgba(240,80,110,${(.06 + .40 * Math.pow(v / hmx, 1.2)).toFixed(2)});border-radius:6px;padding:3px 6px;display:inline-block;` : '';
      return `<span ${r.ty && !r.res ? `class="drc" data-a="dre" data-k="${i}" data-ty="${r.ty}" data-c="${r.c || ''}"` : ''} style=""color:${c};font-weight:${r.h || r.res ? 700 : 500};${hb}${r.ty && !r.res ? 'cursor:pointer;' : ''}">${t}</span>`; };
    const line = r => { const sub = !r.h && !r.res, col = r.res ? null : r.h ? (r.ty === 'income' ? OK : RED) : TX, dk = k => r.ty && !r.res ? `class="drc" data-a="dre" data-k="${k}" data-ty="${r.ty}" data-c="${r.c || ''}"` : '', cs = [`<span ${dk('*')} style="${sub ? 'padding-left:18px;font-weight:500' : 'font-weight:700'}">${esc(r.h && !r.res ? r.n[0] + r.n.slice(1).toLowerCase() : r.res ? 'Resultado' : r.n)}</span>`];
      vc.forEach(i => { cs.push('>' + val(r, i)); if (cw) cs.push(`><span ${dk(i)} style="color:${MU}">${fz(pj(r, i))}</span>`); });
      if (md === 'v') { const tr_ = sm(r.v), tp = vc.reduce((q, i) => q + pj(r, i), 0), cc = r.res ? (tr_ >= 0 ? OK : RED) : col; cs.push(`><b ${dk('*')} style="color:${cc}">${fz(tr_)}</b>`); if (cw) cs.push(`><span ${dk('*')} style="color:${MU}">${fz(tp)}</span>`, '>' + dsv(tr_, tp, !!r.inv)); }
      return sx.tr(cs, tpl, sub ? 42 : r.res ? 48 : 46, (sub ? '' : 'background:#F7F8FC;') + cg); };
    const marg = (a, b) => a ? f1(b / a * 100) + '%' : '—', tR = sm(rec), tD = sm(des), tRes = tR - tD, pR = vc.reduce((q, i) => q + recP[i], 0), pD = vc.reduce((q, i) => q + desP[i], 0);
    const mrow = md !== 'v' ? '' : (() => { const cs = ['<span style="font-weight:700">Margem</span>']; vc.forEach(i => { cs.push(`><b style="color:${res[i] >= 0 ? OK : RED}">${marg(rec[i], res[i])}</b>`); if (cw) cs.push(`><span style="color:${MU}">${marg(recP[i], recP[i] - desP[i])}</span>`); });
      const mt = tR ? tRes / tR * 100 : 0, mp = pR ? (pR - pD) / pR * 100 : 0, dp = mt - mp; cs.push(`><b style="color:${tRes >= 0 ? OK : RED}">${marg(tR, tRes)}</b>`); if (cw) cs.push(`><span style="color:${MU}">${marg(pR, pR - pD)}</span>`, `><span style="color:${dp >= 0 ? OK : RED};font-weight:600">${dp >= 0 ? '+' : '−'}${f1(Math.abs(dp))} pp</span>`); return sx.tr(cs, tpl, 48, cg + 'border-bottom:0'); })();
    const sb = (real, proj, lowGood, pp) => { const d = real - proj, good = lowGood ? d <= 0 : d >= 0, c = Math.abs(d) < .5 ? MU : good ? OK : RED; return `vs. projetado ${pp ? '' : 'R$ '}${pp ? f1(proj) + '%' : fm(proj)} · <span style="color:${c};font-weight:600">${proj ? (pp ? (d >= 0 ? '+' : '−') + f1(Math.abs(d)) + ' pp' : (d >= 0 ? '+' : '−') + f1(Math.abs(d / Math.abs(proj) * 100)) + '%') : '—'}</span>`; };
    const kk = (a, v, s, c) => sx.card(`<div style="font-size:14px;color:${MU}">${a}</div><div style="font-size:24px;font-weight:800;color:${c};margin:6px 0 2px;letter-spacing:-.02em">${v}</div><div style="font-size:13px;color:${MU}">${s}</div>`, 'flex:1;min-width:0', 18);
    const mT = tR ? tRes / tR * 100 : 0, mP = pR ? (pR - pD) / pR * 100 : 0;
    const ks = `<div style="display:flex;gap:16px;margin-bottom:16px">${kk('Receitas', brl(tR), sb(tR, pR), OK)}${kk('Despesas', brl(tD), sb(tD, pD, 1), RED)}${kk('Resultado', brl(tRes), sb(tRes, pR - pD), tRes >= 0 ? OK : RED)}${kk('Margem', tR ? f1(mT) + '%' : '—', pR ? sb(mT, mP, 0, 1).replace('vs. projetado', 'vs. projetada') : '', ACC)}</div>`;
    const ctrl = sx.btn('Exportar Excel', 'sec', 'down', 'md', '', 'data-a="dxl"') + sx.seg(['Valores', '% da receita', 'Variação'], ['v', 'av', 'ah'].indexOf(md), 34, i => `data-a="dm" data-id="${['v', 'av', 'ah'][i]}"`) + sx.seg(['Meses', 'Trimestres', 'Anos'], ['m', 't', 'a'].indexOf(per), 34, i => `data-a="dp" data-id="${['m', 't', 'a'][i]}"`) + (md === 'v' ? `<button type="button" data-a="dcmpw" aria-pressed="${cw}" style="display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 14px;border-radius:10px;border:1.5px solid ${cw ? ACC : BD};background:${cw ? ACCBG : '#fff'};color:${cw ? ACC : TX};font-weight:600;font-size:14px;cursor:pointer;font-family:inherit;white-space:nowrap">${sx.ic('check', 16)}Comparar com projetado</button>` : '');
    const legend = `<div style="display:flex;gap:14px;align-items:center;margin-top:14px;font-size:13px;color:${MU};flex-wrap:wrap"><span>Mapa de calor das despesas (Real):</span><span style="display:inline-block;width:120px;height:10px;border-radius:99px;background:linear-gradient(90deg,rgba(240,80,110,.06),rgba(240,80,110,.46))"></span><span>menor → maior gasto</span><span style="flex:1"></span>${cw ? '<span>Desvio: verde = melhor que o projetado · vermelho = pior</span>' : ''}</div><p style="font-size:12.5px;color:${MU};margin:10px 0 0">Real: o que já foi pago ou recebido, mais as compras no cartão. Projetado: o real mais os lançamentos pendentes. Regime de competência, pela data do lançamento; transferências não entram. O período termina no mês escolhido no topo.</p>`;
    const resRow = rws.find(r => r.res), body = rws.filter(r => !r.res).map(line).join('') + line(resRow);
    $('#view').innerHTML = `<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px 16px;flex-wrap:wrap;margin-bottom:20px"><div style="flex:1 1 300px;min-width:0"><h1 style="margin:0;font-size:24px;line-height:30px;font-weight:800;letter-spacing:-.01em">DRE</h1><p style="margin:4px 0 0;font-size:14px;color:${MU}">Demonstrativo de resultado · real × projetado</p></div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:flex-end">${sx.eyeHtml()}${ctrl}</div></div>` + ks + `<div style="background:#fff;border:1px solid ${BD};border-radius:14px;overflow-x:auto"><div style="min-width:${cw ? 860 : 560}px">${top}${head}${body}${mrow}</div></div>` + legend;
    return;
  }
  const nowI = per === 'm' ? (String(Y) === nowDate().slice(0, 4) ? +nowDate().slice(5, 7) - 1 : 11) : per === 't' ? (String(Y) === nowDate().slice(0, 4) ? Math.floor((+nowDate().slice(5, 7) - 1) / 3) : 3) : 2, vi = per === 'a' ? [0, 1, 2] : Array.from({ length: per === 'm' ? 5 : 4 }, (_, j) => nowI - (per === 'm' ? 4 : 3) + j).filter(i => i >= 0);
  const heat = true, hmax = Math.max(0, ...rows.filter(r => r.ty === 'expense' && r.c).flatMap(r => r.v));
  const heatBg = (r, v) => heat && hmax > 0 && r.ty === 'expense' && r.c && v > 0 ? `background:rgba(244,63,94,${(.03 + .13 * Math.sqrt(v / hmax)).toFixed(2)})` : '';
  const cmp = !!S.dcmp && mode === 'v', txP = S.tx.filter(t => t.type === 'income' || t.type === 'expense'), sumsP = cols.map(c => { const o = { income: {}, expense: {} }; txP.filter(t => c.ok(t.date)).forEach(t => o[t.type][t.categoryId] = (o[t.type][t.categoryId] || 0) + t.amount); return o; }), totP = (i, ty) => Object.values(sumsP[i][ty]).reduce((x, y) => x + y, 0);
  const pv = (r, i) => r.res ? totP(i, 'income') - totP(i, 'expense') : r.h ? totP(i, r.ty) : r.c ? (sumsP[i][r.ty][r.c] || 0) : 0, recP = cols.map((_, i) => totP(i, 'income')), desP = cols.map((_, i) => totP(i, 'expense'));
  const sm = a => a.reduce((x, y) => x + y, 0), smv = a => vi.reduce((x, i) => x + a[i], 0), n0 = v => Math.round(v).toLocaleString('pt-BR');
  const pcell = (r, i) => `<td class="text-right whitespace-nowrap" style="padding:${r.h ? 13 : 10}px 10px;font-size:13px;color:rgb(var(--mut))">${n0(pv(r, i))}</td>`;
  const dsv = (real, proj, lowGood) => { const d = real - proj, pc = proj ? Math.abs(Math.round(d / Math.abs(proj) * 100)) : 0, good = lowGood ? d <= 0 : d >= 0; return `<td class="text-right whitespace-nowrap font-semibold" style="padding:0 14px 0 10px;font-size:13px;color:${Math.abs(d) < .5 ? 'rgb(var(--mut))' : good ? '#34d399' : '#fb7185'}">${Math.abs(d) < .5 ? '—' : (d >= 0 ? '+' : '−') + pc + '%'}</td>`; };
  const ptot = r => { const rv = smv(r.v), pj = vi.reduce((x, i) => x + pv(r, i), 0); return `<td class="text-right whitespace-nowrap" style="padding:0 10px;font-size:13px;color:rgb(var(--mut))">${n0(pj)}</td>${dsv(rv, pj, !!r.inv)}`; };
  const cell = (r, i) => { const v = r.v[i]; let t, cls = r.res ? (v >= 0 ? 'text-emerald-400' : 'text-rose-400') : r.col || '';
    if (mode === 'v') t = n0(v); else if (mode === 'av') t = rec[i] ? f1(v / rec[i] * 100) + '%' : '—';
    else { const p = i ? r.v[i - 1] : 0; if (!i || !p) t = '—'; else { const x = (v / p - 1) * 100; t = (x >= 0 ? '+' : '−') + f1(Math.abs(x)) + '%'; cls = (x >= 0) !== !!r.inv ? 'text-emerald-400' : 'text-rose-400'; } }
    return `<td ${r.ty ? `data-a="dre" data-k="${i}" data-ty="${r.ty}" data-c="${r.c || ''}"` : ''} style="${heatBg(r, v)}" class="text-right whitespace-nowrap ${r.ty ? 'cursor-pointer hover:bg-bg2/60' : ''} ${cls} ${r.h ? 'font-semibold' : ''}" style="${heatBg(r, v)};padding:${r.h ? 13 : 10}px 10px;font-size:14px">${t}</td>`; };
  const trs = rows.filter(r => !r.memo).map(r => `<tr class="border-t border-slate-200 dark:border-bd0 ${r.h ? 'bg-bg2/40' : ''}"><td style="padding:${r.h ? 13 : 10}px 14px${r.h ? '' : ' 10px 30px'};font-size:14px" class="sticky left-0 whitespace-nowrap ${r.h ? 'font-semibold' : ''}"><span class="inline-flex items-center gap-1.5">${esc(r.h ? r.n[0] + r.n.slice(1).toLowerCase() : r.n)}</span></td>${vi.map(i => cell(r, i) + (cmp ? pcell(r, i) : '')).join('')}${mode === 'v' ? `<td class="py-1.5 px-2 text-right whitespace-nowrap font-semibold ${r.res ? (smv(r.v) >= 0 ? 'text-emerald-400' : 'text-rose-400') : r.col || ''}" style="padding-right:14px;font-size:14px;${r.h ? '' : 'color:#f1f5f9'}">${n0(smv(r.v))}</td>` : ''}${cmp ? ptot(r) : ''}</tr>`).join('');
  const marg = res.map((r, i) => rec[i] ? f1(r / rec[i] * 100) + '%' : '—');
  const chip = (a, id, lb, on) => `<button data-a="${a}" data-id="${id}" class="chip ${on ? 'on' : ''}">${lb}</button>`, dotc = on => `<span style="width:14px;height:14px;border-radius:50%;border:2px solid ${on ? 'rgb(var(--v5))' : 'rgb(var(--mut))'};display:inline-flex;align-items:center;justify-content:center">${on ? '<i style="width:6px;height:6px;border-radius:50%;background:rgb(var(--v5))"></i>' : ''}</span>`;
  const tR = smv(rec), tD = smv(des), tRes = tR - tD, tl = per === 'a' ? `(${vi.length} anos)` : per === 't' ? `(${vi.length} tri)` : `(${vi.length} meses)`, kp = (lb, v, c, sub = '') => `<div style="background:rgb(var(--bg1));border:1px solid rgb(var(--bd0));border-radius:16px;padding:14px 16px"><div style="font-size:13px;color:rgb(var(--mut))">${lb}</div><div class="font-bold whitespace-nowrap ${c}" style="font-size:21px;margin-top:3px">${v}</div>${sub ? `<div style="font-size:12px;margin-top:2px">${sub}</div>` : ''}</div>`, pR = vi.reduce((x, i) => x + recP[i], 0), pD = vi.reduce((x, i) => x + desP[i], 0), sb = (real, proj, lowGood) => { const d = real - proj, good = lowGood ? d <= 0 : d >= 0; return `<span style="color:rgb(var(--mut))">vs. projetado R$ ${n0(proj)} · </span><b style="color:${Math.abs(d) < .5 ? 'rgb(var(--mut))' : good ? '#34d399' : '#fb7185'}">${proj ? (d >= 0 ? '+' : '−') + f1(Math.abs(d / Math.abs(proj) * 100)) + '%' : '—'}</b>`; };
  const R0 = v => 'R$ ' + n0(v), kpis = `<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-bottom:16px;flex:none">${kp('Receitas ' + tl, R0(tR), 'text-emerald-400', sb(tR, pR))}${kp('Despesas', R0(tD), 'text-rose-400', sb(tD, pD, 1))}${kp('Resultado', R0(tRes), tRes >= 0 ? 'text-emerald-400' : 'text-rose-400', sb(tRes, pR - pD))}${kp('Margem', tR ? f1(tRes / tR * 100) + '%' : '—', '', pR ? `<span style="color:rgb(var(--mut))">projetada ${f1((pR - pD) / pR * 100)}%</span>` : '')}</div>`;
  const dv = '<span style="width:1px;height:24px;background:rgb(var(--bd0));margin:0 4px"></span>';
  const yn = per === 'a' ? '' : `<div class="flex items-center gap-1" style="border:1px solid rgb(var(--bd0));border-radius:10px;padding:2px 6px;height:34px;background:rgb(var(--bg2))"><button data-a="dyear" data-d="-1" class="px-2" aria-label="Ano anterior">‹</button><b class="text-sm px-1">${Y}</b><button data-a="dyear" data-d="1" class="px-2" aria-label="Próximo ano">›</button></div>`;
  const seg = (id, lb, on) => `<button data-a="dp" data-id="${id}" style="padding:0 12px;height:30px;border-radius:8px;font-size:13px;font-weight:600;${on ? 'background:#8b5cf6;color:#fff' : 'color:rgb(var(--mut))'}">${lb}</button>`;
  const tool = `<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:16px;flex:none"><div><h2 style="font-size:22px;font-weight:800;line-height:1.2">DRE</h2><p style="font-size:14px;color:rgb(var(--mut));margin-top:3px">Demonstrativo de resultado · realizado × projetado</p></div><div style="display:flex;gap:10px;align-items:center"><button data-a="dcmp" aria-pressed="${!!S.dcmp}" class="btn" style="display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 14px;${S.dcmp ? 'border:1.5px solid rgb(var(--v5));background:rgb(var(--v5)/.16);color:rgb(var(--v3))' : ''}">${ic('check', 'w-4 h-4')}Comparar com projetado</button><button data-a="dxl" class="btn" style="display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 14px">${ic('download', 'w-4 h-4')}Exportar Excel</button><div style="display:flex;gap:2px;padding:4px;border-radius:12px;background:rgb(var(--bg1));border:1px solid rgb(var(--bd0))">${seg('m', 'Meses', per === 'm')}${seg('t', 'Trimestres', per === 't')}${seg('a', 'Anos', per === 'a')}</div></div></div>`;
  const tbl = `<div style="background:rgb(var(--bg1));border:1px solid rgb(var(--bd0));border-radius:16px;overflow:hidden;flex:1;min-height:0;overflow-y:auto"><table class="w-full" style="border-collapse:collapse"><thead><tr style="background:rgb(var(--bg2));color:rgb(var(--mut))"><th style="height:36px"></th>${vi.map(i => `<th class="text-right font-medium" style="padding:0 10px;font-size:12px">${per === 'm' ? cols[i].lb.toLowerCase() : cols[i].lb}${cmp ? ' · real' : ''}</th>${cmp ? '<th class="text-right font-medium" style="padding:0 10px;font-size:12px;opacity:.7">proj.</th>' : ''}`).join('')}${mode === 'v' ? `<th class="text-right font-medium" style="padding:0 ${cmp ? 10 : 14}px 0 10px;font-size:12px">Total${cmp ? ' · real' : ''}</th>${cmp ? '<th class="text-right font-medium" style="padding:0 10px;font-size:12px;opacity:.7">proj.</th><th class="text-right font-medium" style="padding:0 14px 0 10px;font-size:12px">desvio</th>' : ''}` : ''}</tr></thead><tbody>${trs}${mode === 'v' ? `<tr class="border-t border-slate-200 dark:border-bd0 bg-bg2/40"><td class="sticky left-0 whitespace-nowrap font-semibold" style="padding:13px 14px;font-size:14px">Margem</td>${vi.map(i => `<td class="text-right font-semibold ${res[i] >= 0 ? 'text-emerald-400' : 'text-rose-400'}" style="padding:0 10px;font-size:14px">${marg[i]}</td>${cmp ? `<td class="text-right" style="padding:0 10px;font-size:13px;color:rgb(var(--mut))">${recP[i] ? f1((recP[i] - desP[i]) / recP[i] * 100) + '%' : '—'}</td>` : ''}`).join('')}<td class="text-right font-semibold" style="padding:0 ${cmp ? 10 : 14}px 0 10px;font-size:14px">${tR ? f1(tRes / tR * 100) + '%' : '—'}</td>${cmp ? (() => { const rp = vi.reduce((x, i) => x + recP[i], 0), dp = vi.reduce((x, i) => x + desP[i], 0), mp = rp ? (rp - dp) / rp * 100 : 0, mr = tR ? tRes / tR * 100 : 0, d = mr - mp; return `<td class="text-right" style="padding:0 10px;font-size:13px;color:rgb(var(--mut))">${rp ? f1(mp) + '%' : '—'}</td><td class="text-right font-semibold" style="padding:0 14px 0 10px;font-size:13px;color:${d >= 0 ? '#34d399' : '#fb7185'}">${(d >= 0 ? '+' : '−') + f1(Math.abs(d))} pp</td>`; })() : ''}</tr>` : ''}</tbody></table></div>`;
  const sec = `<div class="flex flex-wrap items-center gap-2" style="margin-top:12px;flex:none">${yn}${dv}${chip('dm', 'v', 'Valores', mode === 'v')}${chip('dm', 'av', '% da receita', mode === 'av')}${dv}</div>`;
  const vis = `<div class="flex flex-wrap items-center gap-2" style="margin-top:12px;flex:none"><span class="text-xs text-neutral-400">Visão</span>${chip('dv', 'r', 'Realizado', vw === 'r')}${chip('dv', 'p', 'Projetado', vw === 'p')}${dv}<button data-a="dm" data-id="ah" class="chip ${mode === 'ah' ? 'on' : ''}" role="switch" aria-checked="${mode === 'ah'}" style="display:inline-flex;align-items:center;gap:8px">${dotc(mode === 'ah')}AH (variação %)</button>${chip('dm', 'rp', 'Real × Proj.', false)}</div>
   <p class="text-[11px] text-neutral-400 mt-3">${mode === 'av' ? 'Cada linha como % da receita do período.' : mode === 'ah' ? 'Variação % de cada linha contra o período anterior (despesas que sobem aparecem em vermelho).' : 'Valores em R$.'} ${vw === 'r' ? 'Realizado: só o que já foi pago ou recebido (e compras no cartão).' : 'Projetado: realizado + lançamentos pendentes (a pagar e a receber).'} Regime de competência: usa a data do lançamento. Transferências não entram. ${per === 'a' ? 'Anos: ' + cols[0].lb + ' a ' + cols[2].lb + '.' : 'Ano ' + Y + ' (muda com o ano acima).'}</p>
   ${heat ? '<p class="text-[11px] text-neutral-400 mt-3 flex items-center gap-2">Mapa de calor das despesas: <span style="display:inline-block;width:5rem;height:.6rem;border-radius:99px;background:linear-gradient(90deg,rgba(244,63,94,.05),rgba(244,63,94,.45))"></span> quanto mais vermelho, maior o gasto na categoria e período.</p>' : ''}`;
  $('#view').innerHTML = tool + kpis + tbl + sec.replace(`${dv}</div>`, '</div>') + vis;
  if ($('#dre1')) mk('dre1', { type: 'bar', data: { labels: cols.map(c => c.lb), datasets: [{ type: 'line', label: 'Resultado', data: res, borderColor: '#e5e7eb', pointBackgroundColor: '#e5e7eb', pointRadius: 2, borderWidth: 1.5, order: 0 }, { label: 'Receitas', data: rec, backgroundColor: TH('i5'), borderRadius: 4 }, { label: 'Despesas', data: des, backgroundColor: TH('sec'), borderRadius: 4 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: true, position: 'top', align: 'end', labels: { boxWidth: 8, font: { size: 10 } } }, tooltip: tip(c => ` ${c.dataset.label}: ${brl(c.parsed.y)}`) }, scales: { y: { ticks: { callback: v => Math.abs(v) >= 1000 ? (v / 1000).toFixed(0) + 'K' : v, font: { size: 9 } } } } } },
    i => dpop(`DRE ${vw === 'p' ? 'projetada' : 'realizada'} · ${cols[i].lb}${per === 'a' ? '' : ' de ' + Y}`, [['Receitas', brl(rec[i]), 'text-emerald-400'], ['Despesas', brl(des[i]), 'text-rose-400'], ['Resultado', brl(res[i]), res[i] >= 0 ? 'text-emerald-400' : 'text-rose-400'], ['Margem', marg[i]], ['Aportes (memo)', brl(aport[i])]], null, []));
}
const yrEnd = Y => { const e = S.dya; return e && Y >= e - 2 && Y <= e ? e : (S.dya = Y); }; // janela de 3 anos fica parada ao tocar numa barra
function dreM({ Y, per, vw, cols, sums, rec, des, res, ids }) {
  const mi = +S.month.slice(5) - 1, k = per === 'm' ? mi : per === 't' ? Math.floor(mi / 3) : Y - (yrEnd(Y) - 2), f1 = v => v.toFixed(1).replace('.', ','), tg = S.dsec || {};
  const chip = (a, id, lb, on) => `<button data-a="${a}" data-id="${id}" class="chip ${on ? 'on' : ''}">${lb}</button>`;
  const mx = Math.max(1, ...rec, ...des), lbl = per === 'm' ? `${MESF[mi]} ${Y}` : per === 't' ? `${k + 1}º trimestre ${Y}` : cols[k].lb;
  const bars = cols.map((c, i) => `<button data-a="dcol" data-i="${i}" class="flex-1 flex flex-col items-center gap-1" style="min-width:0;min-height:44px"><span class="flex items-end gap-0.5" style="height:64px"><i style="display:block;width:${per === 'm' ? 6 : 14}px;height:${Math.max(2, rec[i] / mx * 64)}px;border-radius:2px;background:${i === k ? '#34d399' : '#2a6b58'}"></i><i style="display:block;width:${per === 'm' ? 6 : 14}px;height:${Math.max(2, des[i] / mx * 64)}px;border-radius:2px;background:${i === k ? '#fb7185' : '#7a3446'}"></i></span><span style="font-size:10px;${i === k ? 'font-weight:700' : 'color:rgb(var(--mut))'}">${c.lb}</span></button>`).join('');
  const sec = (ty, ttl, col, tot) => { const ls = ids(ty).map(id => [id, sums[k][ty][id] || 0]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), open = tg[ty] !== false;
    return `<div><button data-a="dtog" data-id="${ty}" class="w-full flex justify-between items-center" style="min-height:48px"><b style="color:${col}">${ttl}</b><b style="color:${col}">${brl(tot)} ${open ? '⌃' : '⌄'}</b></button>${open ? ls.map(([id, v]) => `<button data-a="dre" data-k="${k}" data-ty="${ty}" data-c="${id}" class="w-full text-left border-t border-slate-200 dark:border-bd0" style="padding:10px 0;min-height:44px"><span class="flex justify-between text-sm"><span>${esc(cat(id).name)}</span><b>${brl(v)}</b></span><span class="flex items-center gap-2 mt-1.5"><span style="flex:1;height:6px;border-radius:4px;background:rgb(var(--bg3))"><span style="display:block;width:${Math.round(v / tot * 100)}%;height:6px;border-radius:4px;background:${cat(id).color || col}"></span></span><span class="text-[11px] text-neutral-400" style="width:34px;text-align:right">${Math.round(v / tot * 100)}%</span></span></button>`).join('') || '<p class="text-sm text-neutral-500 pb-2">Nada neste período.</p>' : ''}</div>`; };
  $('#view').innerHTML = `${dreBar(per, false)}
   <div class="card !p-4 mb-3" style="display:block"><div class="flex items-center justify-between"><button data-a="dstep" data-d="-1" class="ibtn" aria-label="Período anterior">‹</button><div class="text-center"><p class="text-[13px] text-neutral-400">Resultado de ${lbl}</p><p class="whitespace-nowrap ${res[k] >= 0 ? 'text-emerald-400' : 'text-rose-400'}" style="font-size:30px;font-weight:700;letter-spacing:-.5px">${brl(res[k])}</p></div><button data-a="dstep" data-d="1" class="ibtn" aria-label="Próximo período">›</button></div>
    ${rec[k] ? `<div style="display:flex;height:8px;border-radius:6px;overflow:hidden;margin:12px 0 6px;background:#34d399"><div style="width:${Math.min(100, Math.round(des[k] / rec[k] * 100))}%;background:#fb7185"></div></div>` : '<div style="height:12px"></div>'}<p class="text-xs text-neutral-400 text-center">${rec[k] ? 'Margem de ' + f1(res[k] / rec[k] * 100) + '% · ' : ''}Receitas ${brl(rec[k])} · Despesas ${brl(des[k])}</p></div>
   <div class="card !p-3 mb-3" style="display:block"><div class="flex justify-between text-sm mb-2"><b>${per === 'a' ? 'Anos' : Y + (per === 't' ? ' por trimestre' : ' mês a mês')}</b><span class="text-[11px] text-neutral-400">toque numa barra para trocar</span></div><div class="flex items-end">${bars}</div></div>
   <div class="card !p-3 px-4" style="display:block">${sec('income', 'Receitas', '#34d399', rec[k])}<div class="border-t border-slate-200 dark:border-bd0 mt-1"></div>${sec('expense', 'Despesas', '#fb7185', des[k])}</div>
   <div class="flex items-center gap-2 mt-3"><p class="flex-1 text-xs text-neutral-400">Toque numa categoria para ver os lançamentos.</p></div>`;
}
function dreXlsx() {
  const d = S.dreX; if (!d) return; const hd = a => a.map(v => ({ v, s: 'b' }));
  const aoa = [hd(['Linha', ...d.cols.map(c => c.lb), 'Total']), ...d.rows.map(r => [{ v: r.n, s: r.h ? 'b' : undefined }, ...r.v.map(v => ({ v, s: 'money' })), { v: r.v.reduce((a, b) => a + b, 0), s: 'bmoney' }])];
  download(`dre_${d.Y}.xlsx`, xlsxBlob([['DRE', aoa, [34, ...d.cols.map(() => 14), 16]]]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
function dreVarM({ Y, per, cols }) { // celular: cartões em vez de tabela, no estilo da DRE mobile
  const mi = +S.month.slice(5) - 1, k = per === 'm' ? mi : per === 't' ? Math.floor(mi / 3) : Y - (yrEnd(Y) - 2), real = t => t.status === 'paid' || !!t.cardId, hoje = nowDate(), n0 = v => brl(v);
  const base = S.tx.filter(t => (t.type === 'income' || t.type === 'expense') && cols.some(c => c.ok(t.date))), tg = S.dsec || {};
  const L = (ty, id, i) => { const l = base.filter(t => cols[i].ok(t.date) && t.type === ty && (!id || t.categoryId === id)); return { r: sumBy(l.filter(real), amt), p: sumBy(l, amt) }; };
  const R = cols.map((_, i) => L('income', '', i)), D = cols.map((_, i) => L('expense', '', i)), RS = R.map((x, i) => ({ r: x.r - D[i].r, p: x.p - D[i].p }));
  const chip = (a, id, lb, on) => `<button data-a="${a}" data-id="${id}" class="chip ${on ? 'on' : ''}">${lb}</button>`, lbl = per === 'm' ? `${MESF[mi]} ${Y}` : per === 't' ? `${k + 1}º trimestre ${Y}` : cols[k].lb;
  const mx = Math.max(1, ...RS.map(x => Math.abs(x.r)), ...RS.map(x => Math.abs(x.p)));
  const bars = cols.map((c, i) => `<button data-a="dcol" data-i="${i}" class="flex-1 flex flex-col items-center gap-1" style="min-width:0;min-height:44px"><span class="flex items-end gap-0.5" style="height:56px"><i style="display:block;width:${per === 'm' ? 5 : 12}px;height:${Math.max(2, Math.abs(RS[i].r) / mx * 56)}px;border-radius:2px;background:${i === k ? '#34d399' : 'rgba(52,211,153,.35)'}"></i><i style="display:block;width:${per === 'm' ? 5 : 12}px;height:${Math.max(2, Math.abs(RS[i].p) / mx * 56)}px;border-radius:2px;background:${i === k ? '#fbbf24' : 'rgba(251,191,36,.35)'}"></i></span><span class="text-[10px] ${i === k ? 'font-bold' : 'text-neutral-400'}">${per === 'm' ? c.lb.slice(0, 1) : c.lb}</span></button>`).join('');
  const ids = ty => [...new Set(base.filter(t => t.type === ty && cols[k].ok(t.date)).map(t => t.categoryId))].sort((a, b) => L(ty, b, k).p - L(ty, a, k).p);
  const dl = x => { const d = x.p - x.r; return Math.abs(d) < .5 ? '' : `<span class="text-amber-400">${d > 0 ? '+' : '−'}${brl(Math.abs(d))} pendente</span>`; };
  const sec = (ty, ttl, col, tot) => { const open = tg['rp' + ty] !== false, ls = ids(ty);
    return `<div><button data-a="dtog" data-id="rp${ty}" class="w-full flex justify-between items-center" style="min-height:48px"><b style="color:${col}">${ttl}</b><b style="color:${col}">${brl(tot.r)} ${open ? '⌃' : '⌄'}</b></button>${open ? ls.map(id => { const x = L(ty, id, k), p = x.p > 0 ? Math.round(x.r / x.p * 100) : 100; return `<button data-a="dre" data-k="${k}" data-ty="${ty}" data-c="${id}" class="w-full text-left" style="padding:.6rem 0;border-top:1px solid rgb(var(--bd0))"><div class="flex justify-between items-center gap-2"><span class="flex items-center gap-2 min-w-0">${cat(id).icon}<span class="truncate">${esc(cat(id).name)}</span></span><b>${brl(x.r)}</b></div>${Math.abs(x.p - x.r) > .5 ? `<div style="height:5px;border-radius:4px;background:rgba(251,191,36,.35);margin:6px 0 3px;overflow:hidden"><div style="width:${p}%;height:5px;background:${col}"></div></div><p class="text-[11px] flex justify-between"><span class="text-neutral-400">projetado ${brl(x.p)}</span>${dl(x)}</p>` : ''}</button>`; }).join('') : ''}</div>`; };
  const late = base.filter(t => !real(t) && t.date < hoje && cols[k].ok(t.date)), x = RS[k], dif = x.p - x.r;
  $('#view').innerHTML = `${dreBar(per, true)}
   <div class="card !p-4 mb-3" style="display:block"><div class="flex items-center justify-between"><button data-a="dstep" data-d="-1" class="ibtn" aria-label="Período anterior">‹</button><div class="text-center"><p class="text-[13px] text-neutral-400">Realizado × Projetado · ${lbl}</p><p class="whitespace-nowrap ${x.r >= 0 ? 'text-emerald-400' : 'text-rose-400'}" style="font-size:30px;font-weight:700">${brl(x.r)}</p><p class="text-xs text-neutral-400">resultado realizado</p></div><button data-a="dstep" data-d="1" class="ibtn" aria-label="Próximo período">›</button></div>
    <div class="grid grid-cols-2 gap-2 mt-3"><div class="rounded-xl" style="padding:.75rem;background:rgba(251,191,36,.1)"><p class="text-[11px] text-neutral-400">Projetado</p><p class="font-bold text-amber-300">${brl(x.p)}</p></div><div class="rounded-xl" style="padding:.75rem;background:rgb(var(--bg2))"><p class="text-[11px] text-neutral-400">Diferença</p><p class="font-bold ${dif >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${dif >= 0 ? '+' : '−'}${brl(Math.abs(dif))}</p></div></div>
    ${late.length ? `<div class="mt-3 rounded-lg px-3 py-2 text-xs" style="background:rgba(244,63,94,.16);color:#fda4af">⚠ ${late.length} pendente(s) já vencido(s): <b>${brl(sumBy(late, amt))}</b></div>` : ''}</div>
   <div class="card !p-3 mb-3" style="display:block"><div class="flex justify-between text-sm mb-2"><b>${per === 'a' ? 'Anos' : Y}</b><span class="text-[11px] text-neutral-400"><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#34d399"></i> realizado <i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#fbbf24;margin-left:6px"></i> projetado</span></div><div class="flex items-end">${bars}</div></div>
   <div class="card !p-3 px-4" style="display:block">${sec('income', 'Receitas', '#34d399', R[k])}<div class="border-t border-slate-200 dark:border-bd0 mt-1"></div>${sec('expense', 'Despesas', '#fb7185', D[k])}</div>
   <p class="text-[11px] text-neutral-400 mt-3">Realizado: pago/recebido e compras no cartão. Projetado: realizado + pendentes (a pagar e a receber).</p>`;
}
function dreVarW({ Y, per, cols }) { // desktop: Realizado × Projetado em todas as colunas (jan…dez, trimestres ou anos)
  const real = t => t.status === 'paid' || !!t.cardId, base = S.tx.filter(t => (t.type === 'income' || t.type === 'expense') && cols.some(c => c.ok(t.date))), hoje = nowDate();
  const line = (ty, id) => cols.map(c => { const l = base.filter(t => c.ok(t.date) && t.type === ty && (!id || t.categoryId === id)); return { r: sumBy(l.filter(real), amt), p: sumBy(l, amt) }; });
  const ids = ty => [...new Set(base.filter(t => t.type === ty).map(t => t.categoryId))].sort((a, b) => line(ty, b).reduce((x, y) => x + y.p, 0) - line(ty, a).reduce((x, y) => x + y.p, 0));
  const R = line('income'), D = line('expense'), RS = R.map((x, i) => ({ r: x.r - D[i].r, p: x.p - D[i].p })), n0 = v => Math.round(v).toLocaleString('pt-BR');
  const tt = a => ({ r: a.reduce((x, y) => x + y.r, 0), p: a.reduce((x, y) => x + y.p, 0) });
  const mi = +S.month.slice(5) - 1, kc = per === 'm' ? mi : per === 't' ? Math.floor(mi / 3) : Y - (yrEnd(Y) - 2), tone = { RECEITAS: 'text-emerald-400', DESPESAS: 'text-rose-400' };
  const td = (x, i, h, res) => `<td class="py-2 px-2 text-right whitespace-nowrap ${h ? 'font-semibold' : ''} ${i === kc ? 'bg-bg2/60' : ''} ${res ? (x.r >= 0 ? 'text-emerald-400' : 'text-rose-400') : ''}"><div>${n0(x.r)}</div>${Math.abs(x.p - x.r) > .5 ? `<div class="text-[10px] text-amber-400" style="font-weight:500">→ ${n0(x.p)}</div>` : ''}</td>`;
  const tr = (n, a, h, res) => `<tr class="border-t border-slate-200 dark:border-bd0 hover:bg-bg2/30 ${h ? 'bg-bg2/40' : ''}"><td class="py-2 px-3 sticky left-0 bg-white dark:bg-bg1 whitespace-nowrap ${h ? 'font-semibold ' + (tone[n] || '') : 'pl-6 text-neutral-300'}">${n}</td>${a.map((x, i) => td(x, i, h, res)).join('')}${td(tt(a), -1, 1, res)}</tr>`;
  const dfr = RS.map(x => x.p - x.r), dtd = (v, i) => `<td class="py-2 px-2 text-right whitespace-nowrap ${i === kc ? 'bg-bg2/60' : ''} ${Math.abs(v) < .5 ? 'text-neutral-500' : v > 0 ? 'text-emerald-400' : 'text-rose-400'}">${Math.abs(v) < .5 ? '—' : (v > 0 ? '+' : '−') + n0(Math.abs(v))}</td>`;
  const kp = (l, v, c) => `<div class="card !p-3" style="display:block"><p class="text-xs text-neutral-400">${l}</p><p class="text-lg font-bold whitespace-nowrap ${c}">${v}</p></div>`, TT = tt(RS), dT = TT.p - TT.r;
  const chip = (a, id, lb, on) => `<button data-a="${a}" data-id="${id}" class="chip ${on ? 'on' : ''}">${lb}</button>`;
  const late = base.filter(t => !real(t) && t.date < hoje), yn = per === 'a' ? '' : `<div class="flex items-center gap-1" style="border:1px solid rgb(var(--bd0));border-radius:10px;padding:2px 6px;height:34px;background:rgb(var(--bg2))"><button data-a="dyear" data-d="-1" class="px-2" aria-label="Ano anterior">‹</button><b class="text-sm px-1">${Y}</b><button data-a="dyear" data-d="1" class="px-2" aria-label="Próximo ano">›</button></div>`;
  $('#view').innerHTML = `<div class="flex flex-wrap items-center gap-2" style="margin-bottom:16px">${chip('dp', 'm', 'Mensal', per === 'm')}${chip('dp', 't', 'Trimestral', per === 't')}${chip('dp', 'a', 'Anual', per === 'a')}<span style="flex:1"></span><button data-a="dm" data-id="v" class="chip">‹ Voltar à DRE</button>${yn}</div>
   ${late.length ? `<div class="rounded-lg px-3 py-2 text-xs mb-3" style="background:rgba(244,63,94,.16);color:#fda4af">⚠ ${late.length} lançamento(s) pendente(s) com data já vencida, somando <b>${brl(sumBy(late, amt))}</b>.</div>` : ''}
   <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-bottom:16px">${kp('Resultado realizado', 'R$ ' + n0(TT.r), TT.r >= 0 ? 'text-emerald-400' : 'text-rose-400')}${kp('Resultado projetado', 'R$ ' + n0(TT.p), 'text-amber-300')}${kp('Diferença', (dT >= 0 ? '+' : '−') + 'R$ ' + n0(Math.abs(dT)), dT >= 0 ? 'text-emerald-400' : 'text-rose-400')}${kp('Pendentes vencidos', 'R$ ' + n0(sumBy(late, amt)), late.length ? 'text-rose-400' : '')}</div>
   <div class="card !p-0 overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-neutral-400" style="background:rgb(var(--bg2)/.5)"><th class="py-2.5 px-3 text-left font-normal sticky left-0 bg-white dark:bg-bg1">Realizado × Projetado</th>${cols.map(c => `<th class="py-2.5 px-2 text-right ${cols.indexOf(c) === kc ? 'font-bold text-white bg-bg2/60' : 'font-normal'}">${c.lb}</th>`).join('')}<th class="py-2.5 px-3 text-right font-normal">Total</th></tr></thead><tbody>
   ${tr('RECEITAS', R, 1)}${ids('income').map(id => tr(esc(cat(id).name), line('income', id))).join('')}${tr('DESPESAS', D, 1)}${ids('expense').map(id => tr(esc(cat(id).name), line('expense', id))).join('')}${tr('RESULTADO', RS, 1, 1)}<tr class="border-t border-slate-200 dark:border-bd0"><td class="py-2 px-3 sticky left-0 bg-white dark:bg-bg1 whitespace-nowrap text-neutral-400">Diferença (projetado − realizado)</td>${dfr.map(dtd).join('')}${dtd(dT, -1)}</tr></tbody></table></div>
   <p class="text-[11px] text-neutral-400 mt-3">Número de cima: realizado (pago ou recebido, e compras no cartão). Em âmbar: projetado, quando difere (realizado + pendentes a pagar e a receber). Valores em R$.</p>`;
}
function dreVar({ Y, per, cols }) {
  return isWide() ? dreVarW({ Y, per, cols }) : dreVarM({ Y, per, cols }); // Realizado × Projetado: a diferença são os lançamentos ainda pendentes (a receber / a pagar)
  const mi = +S.month.slice(5) - 1, k = per === 'm' ? mi : per === 't' ? Math.floor(mi / 3) : Y - (yrEnd(Y) - 2), col = cols[k], W = isWide(), hoje = nowDate();
  const chip = (a, id, lb, on) => `<button data-a="${a}" data-id="${id}" class="chip ${on ? 'on' : ''}">${lb}</button>`;
  const base = S.tx.filter(t => (t.type === 'income' || t.type === 'expense') && col.ok(t.date)), real = t => t.status === 'paid' || !!t.cardId;
  const line = (ty, id) => { const l = base.filter(t => t.type === ty && (!id || t.categoryId === id)), r = sumBy(l.filter(real), amt), p = sumBy(l, amt); return { r, p, d: p - r }; };
  const ids = ty => [...new Set(base.filter(t => t.type === ty).map(t => t.categoryId))].sort((a, b) => line(ty, b).p - line(ty, a).p);
  const R = line('income'), D = line('expense'), res = { r: R.r - D.r, p: R.p - D.p, d: (R.p - D.p) - (R.r - D.r) };
  const late = base.filter(t => !real(t) && t.date < hoje), lateS = sumBy(late, amt);
  const pc = x => x.r ? f1p(x.d / x.r * 100) : (x.d ? 'novo' : '—'), f1p = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1).replace('.', ',') + '%';
  const nm = v => W ? brl(v) : Math.round(v).toLocaleString('pt-BR'), sg = v => v === 0 ? '—' : (v > 0 ? '+' : '−') + nm(Math.abs(v));
  const cell = (x, good, h) => `<tr class="border-t border-slate-200 dark:border-bd0 ${h ? 'bg-bg2/40 font-semibold' : ''}"><td class="py-2 px-3">${x.n}</td><td class="py-2 px-2 text-right whitespace-nowrap">${nm(x.r)}</td><td class="py-2 px-2 text-right whitespace-nowrap">${nm(x.p)}</td><td class="py-2 px-2 text-right whitespace-nowrap ${x.d === 0 ? 'text-neutral-500' : (x.d > 0) === good ? 'text-emerald-400' : 'text-rose-400'}">${sg(x.d)}</td>${W ? `<td class="py-2 px-3 text-right whitespace-nowrap text-neutral-400">${pc(x)}</td>` : ''}</tr>`;
  const sec = (ty, ttl, tot) => cell({ n: ttl, ...tot }, ty === 'income', 1) + ids(ty).map(id => cell({ n: esc(cat(id).name), ...line(ty, id) }, ty === 'income')).join('');
  const lbl = per === 'm' ? `${MESF[mi]} ${Y}` : per === 't' ? `${k + 1}º trimestre ${Y}` : col.lb;
  $('#view').innerHTML = `${dreBar(per, true)}
   <div class="card !p-4 mb-3" style="display:block"><p class="text-xs text-neutral-400">Realizado × Projetado · ${lbl}</p><div class="flex justify-between gap-3 mt-2"><div><p class="text-[11px] text-neutral-400">Resultado realizado</p><p class="text-lg font-bold ${res.r >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${brl(res.r)}</p></div><div class="text-right"><p class="text-[11px] text-neutral-400">Resultado projetado</p><p class="text-lg font-bold ${res.p >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${brl(res.p)}</p></div></div>
    <p class="text-xs mt-3 text-neutral-400">Projetado = realizado + o que ainda está pendente (a receber e a pagar). A diferença é o que falta acontecer no período.</p>
    ${late.length ? `<div class="mt-3 rounded-lg px-3 py-2 text-xs" style="background:rgba(244,63,94,.16);color:#fda4af">⚠ ${late.length} lançamento(s) pendente(s) com data já vencida, somando <b>${brl(lateS)}</b>.</div>` : ''}</div>
   <div class="card !p-0 overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-neutral-400"><th class="py-2 px-3 text-left font-normal">Linha${W ? '' : ' (R$)'}</th><th class="py-2 px-2 text-right font-normal">Realizado</th><th class="py-2 px-2 text-right font-normal">Projetado</th><th class="py-2 px-2 text-right font-normal">${W ? 'Diferença' : 'Dif.'}</th>${W ? '<th class="py-2 px-3 text-right font-normal">Δ%</th>' : ''}</tr></thead><tbody>${sec('income', 'RECEITAS', R)}${sec('expense', 'DESPESAS', D)}${cell({ n: 'RESULTADO', ...res }, true, 1)}</tbody></table></div>
   <p class="text-[11px] text-neutral-500 mt-2">Verde: a diferença melhora o resultado (receita a receber ou despesa menor). Vermelho: piora o resultado (despesa a pagar).</p>`;
}
function dreModal(k, ty, c) {
  const col = S.dreCols[+k], l = S.tx.filter(t => t.type === ty && dreOk(t) && col.ok(t.date) && (!c || t.categoryId === c));
  txModal(`${c ? cat(c).name : ty === 'income' ? 'Receitas' : 'Despesas'} · ${col.lb}`, l);
}

/* ---- DRE e dia (desktop): ao clicar num valor, o pop-up mostra tudo o que compõe o número, com marcar pago, editar e excluir (quadro B do design) ---- */
let DRB = null;
function dreWide(a) {
  const first = !DRB?.open;
  if (first) { const f = openModal('', '', null, true); f.classList.add('wp'); f.style.maxWidth = '920px'; }
  DRB = { tab: 'all', sel: [], ...a, open: true, back: false }; drRefresh();
}
function drRefresh() {
  const f = $('#modal form'); if (!f || !DRB?.open) return;
  const { MU, TX, OK, RED, WARN, WARNBG, ACC, BD } = sx.C, o = DRB, cols = S.dreCols || [], per = S.dp || 'm', Y = S.month.slice(0, 4), hoje = nowDate();
  const isReal = t => t.status === 'paid' || !!t.cardId, sm = l => l.reduce((q, t) => q + t.amount, 0), c = o.c ? cat(o.c) : null;
  let base, ttl, sub, ico, lim = 0, g = null;
  if (o.day) { base = S.tx.filter(t => t.date === o.day); ttl = fdate(o.day); sub = 'Tudo o que entra e sai neste dia. Marque como pago, edite ou exclua cada lançamento.'; ico = sx.ic('cal', 22); }
  else {
    const ix = o.k === '*' ? (S.dreVc || []) : [+o.k], inC = d => ix.some(i => cols[i] && cols[i].ok(d)), nm = c ? c.name : o.ty === 'income' ? 'Receitas' : 'Despesas';
    base = S.tx.filter(t => t.type === o.ty && inC(t.date) && (!o.c || t.categoryId === o.c));
    const lb = ix.length === 1 ? (per === 'm' ? `${MESF[ix[0]].toLowerCase()} de ${Y}` : per === 't' ? `${ix[0] + 1}º trimestre de ${Y}` : cols[ix[0]].lb) : `${per === 'm' ? cols[ix[0]].lb.toLowerCase() : cols[ix[0]].lb} a ${per === 'm' ? cols[ix[ix.length - 1]].lb.toLowerCase() : cols[ix[ix.length - 1]].lb}${per === 'a' ? '' : ' de ' + Y}`;
    ttl = `${esc(nm)} · ${lb}`; sub = 'Aqui você decide o que fica no orçamento: marque como pago, edite ou exclua cada lançamento.';
    ico = c ? `<span style="color:${c.color}">${sx.ic(catIc(c), 22)}</span>` : sx.ic('list', 22);
    if (o.ty === 'expense' && o.c) { g = S.goal.find(x => x.categoryId === o.c); lim = g ? g.limit * ix.length * (per === 't' ? 3 : per === 'a' ? 12 : 1) : 0; }
  }
  const real = base.filter(isReal), pend = base.filter(t => !isReal(t)), card = base.filter(t => t.cardId), R = sm(real), P = sm(pend), T = R + P;
  const tabs = [['all', 'Todos', base], ['real', 'Realizado', real], ['pend', 'Pendente', pend], ['card', 'Cartão', card]], cur = tabs.find(x => x[0] === o.tab) || tabs[0], list = [...cur[2]].sort(byDesc);
  o.vis = list.map(t => t.id); o.sel = o.sel.filter(i => o.vis.includes(i));
  const stat = (l, v, col = TX, x = '') => `<div style="flex:1;min-width:0;border:1px solid ${BD};border-radius:12px;padding:12px 14px"><div style="font-size:13px;color:${MU}">${l}</div><div style="font-size:20px;font-weight:800;letter-spacing:-.01em;color:${col};margin-top:2px">${v}</div>${x}</div>`;
  const lk = (t, a2, id) => `<button type="button" data-a="${a2}" data-id="${id || ''}" style="border:0;background:none;padding:0;margin-top:2px;font:inherit;font-size:13px;font-weight:600;color:${ACC};cursor:pointer">${t}</button>`;
  const stats = o.day ? stat('Entradas', brl(sm(base.filter(t => t.type === 'income'))), OK) + stat('Saídas', brl(sm(base.filter(t => t.type === 'expense'))), RED) + stat('Pendente', brl(P), WARN, `<div style="font-size:13px;color:${MU};margin-top:2px">${pend.length} ${pend.length === 1 ? 'lançamento' : 'lançamentos'}</div>`)
    : (o.ty === 'expense' && o.c ? stat('Limite da categoria', lim ? brl(lim) : 'Sem limite', lim ? TX : MU, lk(lim ? 'Editar limite' : 'Definir limite', 'drgoal', g?.id)) : '') + stat(o.ty === 'income' ? 'Recebido' : 'Realizado', brl(R)) + stat('Pendente', brl(P), WARN) + stat('Projetado', brl(T), TX, lim ? `<div style="margin-top:2px">${sx.chip(Math.round(T / lim * 100) + '% do limite', T <= lim ? 'ok' : 'red')}</div>` : '');
  const bar = lim ? `<div style="display:flex;height:10px;border-radius:99px;background:#EEF0F6;overflow:hidden;margin:14px 0 4px"><i style="width:${Math.min(100, R / lim * 100)}%;background:${T > lim ? RED : ACC}"></i><i style="width:${Math.max(0, Math.min(100 - R / lim * 100, P / lim * 100))}%;background:repeating-linear-gradient(135deg,#C2AEFF 0 6px,#E3DAFF 6px 12px)"></i></div><div style="display:flex;gap:18px;font-size:12.5px;color:${MU};flex-wrap:wrap"><span>Realizado</span><span>Pendente (listrado)</span><span>${T <= lim ? `Ainda livre: ${brl(lim - T)}` : `Acima do limite em ${brl(T - lim)}`}</span></div>` : '';
  const tpl = '30px 52px minmax(0,1fr) 118px 112px 124px';
  const row = t => { const ro = !S.own.tx.some(x => x.id === t.id), on = o.sel.includes(t.id), sr = (t.description.match(/\((\d+)\/(\d+)\)$/) || [])[0], st = t.cardId ? sx.chip('Na fatura', 'blue', true) : t.status === 'paid' ? sx.chip('Pago', 'ok', true) : sx.chip(t.date < hoje ? 'Atrasado' : 'Pendente', t.date < hoje ? 'red' : 'warn', true);
    const act = ro ? `<span style="color:${MU};display:flex;align-items:center;gap:6px;font-size:12.5px">${sx.ic('lock', 15)}${esc(ptName())}</span>` : (t.cardId || t.type === 'transfer' ? '' : sx.ibtn(t.status === 'paid' ? 'refresh' : 'check', t.status === 'paid' ? 'Voltar para pendente' : 'Marcar como pago', '', `data-a="drpaid" data-id="${t.id}"`)) + sx.ibtn('pencil', 'Editar', '', `data-a="edit-tx" data-id="${t.id}"`) + sx.ibtn('trash', 'Excluir', `color:${RED}`, `data-a="drdel" data-id="${t.id}"`);
    const where = esc(t.cardId ? cardName(t.cardId) + ' · cartão' : t.type === 'transfer' ? 'Transferência' : accName(t.accountId)) + (o.day && t.categoryId ? ' · ' + esc(cat(t.categoryId).name) : '');
    return sx.tr([ro ? '' : `<button type="button" data-a="drsel" data-id="${t.id}" aria-label="Selecionar" style="border:0;background:none;padding:0;cursor:pointer;display:flex">${sx.ck(on)}</button>`, `<span style="color:${MU}">${t.date.slice(8)}/${t.date.slice(5, 7)}</span>`,
      `<div><b style="font-weight:600">${esc(t.description)}</b> ${sr ? '' : t.groupId ? sx.chip('Recorrente', 'gray') : ''}<div style="font-size:12.5px;color:${MU};margin-top:1px">${where}</div></div>`, st, `>${t.type === 'expense' ? '−' : ''}${brl(t.amount)}`, `<span style="display:flex;gap:6px;justify-content:flex-end">${act}</span>`], tpl, 54, on ? 'background:#F7F5FF;' : '');
  };
  const sl = list.filter(t => o.sel.includes(t.id)), bulk = sl.length ? `<span style="display:flex;gap:10px;align-items:center;font-size:14px;flex-wrap:wrap"><b>${sl.length} ${sl.length === 1 ? 'selecionado' : 'selecionados'}</b><span style="color:${MU}">${brl(sm(sl))}</span>${sl.some(t => !isReal(t) && t.type !== 'transfer') ? sx.btn('Marcar como pago', 'sec', 'check', 'sm', '', 'data-a="drbulk" data-id="pay"') : ''}${sx.btn('Excluir', 'dan', 'trash', 'sm', '', 'data-a="drbulk" data-id="del"')}</span>` : `<span style="font-size:13.5px;color:${MU}">Marque os lançamentos para agir em vários de uma vez.</span>`;
  const tb = `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin:18px 0 10px;flex-wrap:wrap">${sx.seg(tabs.map(x => `${x[1]} · ${x[2].length}`), tabs.indexOf(cur), 34, i => `data-a="drtab" data-id="${tabs[i][0]}"`)}<button type="button" data-a="drall" style="border:0;background:none;font:inherit;font-size:13px;font-weight:600;color:${ACC};cursor:pointer">${o.sel.length === o.vis.length && o.vis.length ? 'Limpar seleção' : 'Selecionar todos'}</button></div>`;
  const table = list.length ? `<div style="border:1px solid ${BD};border-radius:12px;overflow:hidden;max-height:min(46vh,420px);overflow-y:auto">${sx.th(['', 'Data', 'Lançamento', 'Situação', '>Valor', ''], tpl)}${list.map(row).join('')}</div>` : `<div style="border:1px dashed #CDD2E3;border-radius:12px;padding:28px;text-align:center;color:${MU};font-size:14px">Nenhum lançamento nesta aba.</div>`;
  const nw = c ? ' em ' + esc(c.name) : '';
  f.innerHTML = `<div style="display:flex;gap:14px;align-items:flex-start"><span style="width:44px;height:44px;border-radius:12px;background:${WARNBG};color:${WARN};display:flex;align-items:center;justify-content:center;flex:none">${ico}</span><div style="flex:1;min-width:0"><h2 style="font-size:20px;line-height:26px;font-weight:800;margin:0">${ttl}</h2><div style="font-size:13.5px;color:${MU};margin-top:3px">${sub}</div></div>${sx.ibtn('x', 'Fechar', 'border-color:transparent', 'data-a="drx"')}</div>
    <div style="margin-top:18px"><div style="display:flex;gap:12px">${stats}</div>${bar}</div>${tb}${table}
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;gap:12px;flex-wrap:wrap">${bulk}<span style="display:flex;gap:10px">${sx.btn('Fechar', 'sec', null, 'md', '', 'data-a="drx"')}${S.vm === 'eu' ? sx.btn('Novo lançamento' + nw, 'pri', 'plus', 'md', '', 'data-a="drnew"') : ''}</span></div>`;
}

const isWide = () => matchMedia('(min-width:768px) and (min-height:600px)').matches;
/* Avisos e confirmações do desktop em pop-up próprio, no lugar da caixa do navegador (o celular continua com a do navegador) */
const nativeAlert = window.alert.bind(window), nativeConfirm = window.confirm.bind(window);
function popAsk(msg, { info = false, title = '', detail = '', choices = null, ok = '', sub = '', icon = '' } = {}) {
  return new Promise(res => {
    const { MU, TX, RED, REDBG, ACC, ACCBG, BD } = sx.C, t = String(msg), q = t.indexOf('?'), head = title || (q > 0 && q < 90 ? t.slice(0, q + 1) : info ? 'Aviso' : 'Confirmar'), body = (sub || (title || info ? t : t.slice(head.length))).trim();
    const V = [['Exclu', 'Excluir'], ['Apag', 'Apagar'], ['Desfaz', 'Desfazer'], ['Desconect', 'Desconectar'], ['Sair', 'Sair'], ['Restaur', 'Restaurar'], ['Ignor', 'Ignorar'], ['Pedir', 'Pedir']].find(([r]) => t.startsWith(r)), danger = !info && !!V && V[0] !== 'Pedir';
    const el = document.createElement('div'); el.id = 'askpop'; const prev = document.activeElement; let sel = 0;
    const rad = on => `<span style="display:inline-flex;width:20px;height:20px;border-radius:50%;border:1.5px solid ${on ? ACC : '#B9BFD6'};align-items:center;justify-content:center;flex:none;background:#fff;margin-top:1px">${on ? `<i style="width:10px;height:10px;border-radius:50%;background:${ACC}"></i>` : ''}</span>`;
    const paint = () => { const d = el.querySelector('[data-opts]'); if (d && choices) d.innerHTML = choices.map((o, i) => `<button type="button" data-ch="${i}" style="display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;padding:12px 14px;border-radius:12px;border:1.5px solid ${i === sel ? ACC : BD};background:${i === sel ? ACCBG + '88' : '#fff'};cursor:pointer;font-family:inherit;color:${TX}">${rad(i === sel)}<span style="min-width:0"><span style="display:block;font-size:14px;font-weight:600">${esc(o[0])}</span>${o[1] ? `<span style="display:block;font-size:13px;color:${MU};margin-top:1px">${esc(o[1])}</span>` : ''}</span></button>`).join(''); };
    el.innerHTML = `<div data-ask="0" data-bd style="position:fixed;inset:0;z-index:3000;background:rgba(14,18,48,.45);display:flex;align-items:center;justify-content:center;padding:16px"><div role="alertdialog" aria-modal="true" aria-label="${esc(head)}" style="width:min(430px,100%);max-height:calc(100dvh - 32px);overflow:auto;background:#fff;border-radius:16px;box-shadow:0 24px 60px rgba(14,18,48,.35);padding:24px;color:${TX}"><div style="display:flex;gap:14px"><span style="width:40px;height:40px;border-radius:12px;background:${danger ? REDBG : ACCBG};color:${danger ? RED : ACC};display:flex;align-items:center;justify-content:center;flex:none">${sx.ic(icon || (danger ? 'trash' : info ? 'info' : 'alert'), 20)}</span><div style="min-width:0"><b style="font-size:17px;line-height:22px;display:block">${esc(head)}</b>${body ? `<p style="margin:6px 0 0;font-size:14px;line-height:20px;color:${MU};white-space:pre-line">${esc(body)}</p>` : danger && !choices ? `<p style="margin:6px 0 0;font-size:14px;line-height:20px;color:${MU}">Essa ação não pode ser desfeita.</p>` : ''}</div></div>${detail ? `<div style="margin-top:14px">${detail}</div>` : ''}${choices ? '<div data-opts style="display:grid;gap:10px;margin-top:16px"></div>' : ''}<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:22px">${info ? '' : sx.btn('Cancelar', 'sec', null, 'md', '', 'data-ask="0"')}${sx.btn(info ? 'Entendi' : ok || (V ? V[1] : 'Confirmar'), 'pri', danger ? 'trash' : null, 'md', danger ? `background:${RED};border-color:${RED}` : '', 'data-ask="1"')}</div></div></div>`;
    document.body.appendChild(el); paint();
    const done = v => { el.remove(); document.removeEventListener('keydown', kd, true); try { prev?.focus?.(); } catch { } res(choices ? (v ? sel : -1) : v); };
    const kd = e => { if (e.key === 'Escape') { e.stopPropagation(); done(info); } else if (e.key === 'Tab') { const b = [...el.querySelectorAll('button')], i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus(); } };
    el.onclick = e => { const c = e.target.closest('[data-ch]'); if (c) { e.stopPropagation(); sel = +c.dataset.ch; paint(); return; } const d = e.target.closest('[data-ask]'); if (!d || (d.hasAttribute('data-bd') && e.target !== d)) return; e.stopPropagation(); done(d.dataset.ask === '1'); };
    document.addEventListener('keydown', kd, true);
    el.querySelector(danger ? 'button[data-ask="0"]' : 'button[data-ask="1"]').focus();
  });
}
const ask = (msg, detail = '') => isWide() ? popAsk(msg, { detail }) : Promise.resolve(nativeConfirm(msg));
const txCard = t => { const { MU, RED, OK, BD } = sx.C; return `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;border:1px solid ${BD};border-radius:12px;padding:12px 14px;background:#FAFBFE"><div style="min-width:0"><b style="font-size:14.5px">${esc(t.description)}</b><div style="font-size:13px;color:${MU};margin-top:2px">${fdate(t.date)} · ${esc(t.cardId ? cardName(t.cardId) : accName(t.accountId))}${t.categoryId ? ' · ' + esc(cat(t.categoryId).name) : ''}</div></div><b style="font-size:15px;white-space:nowrap;color:${t.type === 'income' ? OK : t.type === 'expense' ? RED : MU}">${t.type === 'expense' ? '−' : ''}${brl(t.amount)}</b></div>`; };
/* Exclui um lançamento; se ele faz parte de uma série (fixa ou parcelada), pergunta quantos (quadros A1 e A2 do design) */
async function delTxFlow(t) {
  if (!t || lkTx(t)) return false;
  const ser = t.groupId ? S.tx.filter(x => x.groupId === t.groupId) : [];
  if (ser.length > 1 && isWide()) {
    const nx = ser.filter(x => x.date >= t.date), i = await popAsk('Excluir lançamento recorrente', { title: 'Excluir lançamento recorrente', sub: `${t.description} · ${brl(t.amount)}`, choices: [['Só este lançamento', fdate(t.date)], ['Este e os próximos', `De ${fdate(t.date)} em diante · ${nx.length} ${nx.length === 1 ? 'lançamento' : 'lançamentos'}`], ['Todos da série', `${ser.length} lançamentos`]] });
    if (i < 0) return false;
    const l = i === 0 ? [t] : i === 1 ? nx : ser, lk = l.find(x => isLk(x.date)); if (lk) { lkWarn(lk.date); return false; }
    for (const x of l) await DB.remove('transactions', x.id); return true;
  }
  if (!(await ask('Excluir esta transação?', isWide() ? txCard(t) : ''))) return false;
  await DB.remove('transactions', t.id); return true;
}
window.alert = msg => { if (isWide()) popAsk(msg, { info: true }); else nativeAlert(msg); };

/* Ocultar valores (desktop): troca qualquer "R$ 1.234,56" na tela, em pop-ups e dicas, por "R$ ••••"; gráficos ficam desfocados */
const MONEY = /R\$\s?\d[\d.]*(?:,\d+)?(?:\s?mil)?/, MONEYG = new RegExp(MONEY, 'g'), NUMX = /^\s*(?:[+−-]\d[\d.]*(?:,\d+)?|\d[\d.,]*\s?mil)\s*$/; // valores soltos de gráficos: +320, −640, 6 mil
function maskDom() {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : (MONEY.test(n.nodeValue) || NUMX.test(n.nodeValue)) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT }), l = [];
  for (let n; (n = w.nextNode());) l.push(n);
  l.forEach(n => { n.nodeValue = NUMX.test(n.nodeValue) ? '••••' : n.nodeValue.replace(MONEYG, 'R$ ••••'); });
  document.querySelectorAll('[title*="R$"],[aria-label*="R$"]').forEach(e => ['title', 'aria-label'].forEach(a => { const v = e.getAttribute(a); if (v && v.includes('R$')) e.setAttribute(a, v.replace(MONEYG, 'R$ ••••')); }));
}
let hideT = 0;
function hideApply() { const on = hidden(); document.documentElement.classList.toggle('hv', on); if (on) { cancelAnimationFrame(hideT); hideT = requestAnimationFrame(maskDom); } }
new MutationObserver(() => { if (hidden()) hideApply(); }).observe(document.body, { childList: true, subtree: true, characterData: true });
matchMedia('(min-width:768px) and (min-height:600px)').addEventListener('change', hideApply);
const pubMetas = () => { const a = (S.rcMine || S.rc).find(r => r.id === 'pub:metas'); if (S.vm === 'eu' && !(a && a.poup === (+localStorage.metaPoup || 20) && a.runway === (+localStorage.metaRunway || 12))) DB.put('recon', { id: 'pub:metas', poup: +localStorage.metaPoup || 20, runway: +localStorage.metaRunway || 12, shared: true, lastModified: Date.now() }); }; // metas de poupança/reserva visíveis ao parceiro
const metaV = (k, d) => (S.vm === 'ela' ? S.rc.find(r => r.id === 'pub:metas')?.[k] : localStorage[k === 'poup' ? 'metaPoup' : 'metaRunway']) || d;
const dayStr = off => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4 - off * 864e5).toISOString().slice(0, 10);
function txModal(title, list, head = '') {
  openModal(title, `${head}<div>${[...list].sort(byDesc).map(t => `<button type="button" data-a="edit-tx" data-id="${t.id}" class="w-full flex items-center gap-3 py-2 text-left border-b border-slate-200 dark:border-bd0"><span class="flex-1 min-w-0"><span class="block text-sm truncate">${esc(t.description)}</span><span class="block text-[11px] text-neutral-500">${fdate(t.date)} · ${esc(t.type === 'transfer' ? 'Transferência' : cat(t.categoryId).name)}</span></span><b class="text-sm">${brl(t.amount)}</b></button>`).join('') || '<p class="text-sm text-neutral-500">Nada por aqui.</p>'}</div>`, null, true);
}
const dayModal = d => { const o = {}; S.tx.filter(t => t.date === d && t.type === 'expense').forEach(t => o[t.categoryId] = (o[t.categoryId] || 0) + t.amount);
  const chips = Object.entries(o).sort((a, b) => b[1] - a[1]).map(([id, v]) => `<span class="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full bg-bg2 mr-1 mb-1">${cat(id).icon}${esc(cat(id).name)} ${brl(v)}</span>`).join('');
  txModal(fdate(d), S.tx.filter(t => t.date === d), chips ? `<p class="text-[11px] text-neutral-400">Categorias do dia</p><div class="mb-2">${chips}</div>` : ''); };

/* ---- Dashboard do celular (retrato): uma coluna, números grandes, listas e rolagem horizontal ---- */
function more() {
  const ses = Sync.getSession(), st = Sync.getStatus(), nm = localStorage.nome || (ses?.email || '').split('@')[0] || 'Sua conta';
  const row = (a, id, i, l, col = '') => `<button data-a="${a}" data-id="${id}" class="w-full flex items-center gap-3 px-3 text-left" style="min-height:56px;${col}"><span class="w-9 h-9 rounded-xl flex items-center justify-center bg-bg2 shrink-0" style="${col || 'color:rgb(var(--v4))'}">${ic(i)}</span><span class="flex-1 font-medium">${l}</span>${a === 'nav' ? '<span class="text-neutral-500 text-lg">›</span>' : ''}</button>`;
  $('#view').innerHTML = `<div class="space-y-4">
   <div class="card !p-3 flex items-center gap-3">${avatar(44) || `<span class="w-11 h-11 rounded-full bg-bg2 flex items-center justify-center text-neutral-500">${ic('user', 'w-5 h-5')}</span>`}<div class="flex-1 min-w-0"><p class="font-semibold truncate">${esc(nm)}</p><p class="text-xs text-neutral-400 flex items-center gap-1.5"><i class="inline-block w-2 h-2 rounded-full ${st === 'synced' ? 'bg-emerald-400' : st === 'syncing' ? 'bg-amber-400' : 'bg-neutral-500'}"></i>${(ST[st] || ST.offline)[0]}</p></div><button data-a="sync" class="btn">Sincronizar</button></div>
   <div><p class="kick px-1">Seu dinheiro</p><div class="card !p-1 divide-y divide-slate-200 dark:divide-bd0">${[['insights', 'bulb', 'Insights'], ['cards', 'card', 'Cartões'], ['transfers', 'swap', 'Transferências'], ['investments', 'trending', 'Investimentos'], ['patrimonio', 'bank', 'Patrimônio'], ['bancos', 'bank', 'Conciliação'], ['casal', 'heart', 'Casal'], ['metas', 'target', 'Metas'], ['dre', 'activity', 'DRE']].map(([v, i, l]) => row('nav', v, i, l)).join('')}</div></div>
   <div><p class="kick px-1">Conta e app</p><div class="card !p-1 divide-y divide-slate-200 dark:divide-bd0">${row('nav', 'settings', 'sliders', 'Configurações')}${ses ? row('signout', '', 'logout', 'Sair da conta', 'color:#fb7185') : ''}</div></div></div>`;
}
function homeTop() { // topo do Início (resultado do mês, atalhos e próximos 7 dias), usado no celular e no computador
  const l = inMonthR(S.month), des = sum(l, 'expense'), r0 = sum(l, 'income'), res0 = r0 - des, pp0 = r0 > 0 ? Math.round(res0 / r0 * 100) : 0, a0 = alerts();
  const pi = (k, ico, lb, v) => `<div style="display:flex;align-items:center;gap:10px;min-width:0"><span style="width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;background:${k}22;color:${k}">${ic(ico, 'w-4 h-4')}</span><div style="min-width:0"><p class="text-xs text-neutral-400">${lb}</p><p style="font-size:15px;font-weight:600;white-space:nowrap">${brl(v)}</p></div></div>`;
  const hero = `<div data-a="kpi" data-id="mes" class="card !p-4 cursor-pointer" style="display:block"><p style="font-size:13px" class="text-neutral-400">Resultado de ${MESF[+S.month.slice(5) - 1]}</p><p style="font-size:34px;line-height:1.15;font-weight:700;white-space:nowrap;letter-spacing:-.5px" class="${res0 >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${brl(res0)}</p>${r0 > 0 ? `<div style="display:flex;height:8px;border-radius:6px;overflow:hidden;margin:14px 0 6px;background:#34d399"><div style="width:${Math.min(100, Math.round(des / r0 * 100))}%;background:#fb7185"></div></div><p class="text-xs text-neutral-400">${res0 >= 0 ? 'Você guardou ' + pp0 + '% da renda do mês' : 'Você gastou ' + Math.abs(pp0) + '% a mais do que ganhou'}</p>` : ''}<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:14px">${pi('#34d399', 'down', 'Entradas', r0)}${pi('#fb7185', 'up', 'Saídas', des)}</div></div>`;
  const qk = [['dial', 'income', 'down', 'Receita'], ['dial', 'expense', 'up', 'Despesa'], ['dial', 'transfer', 'swap', 'Transferir'], ['nav', 'cards', 'card', 'Fatura']];
  const quick = `<div class="grid grid-cols-4 gap-2">${qk.map(([a, id, i, lb]) => `<button data-a="${a}" data-id="${id}" class="flex flex-col items-center gap-1.5 text-xs" style="min-height:44px"><span style="width:52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgb(var(--v5)/.18);color:rgb(var(--v4))">${ic(i, 'w-5 h-5')}</span>${lb}</button>`).join('')}</div>`;
  let up = [...a0.over.map(t => ({ d: t.date, n: t.description, s: 'Atrasado · ' + fdate(t.date).slice(0, 5), v: t.amount, red: 1 })), ...a0.fOver.map(x => ({ d: x.due, n: 'Fatura ' + x.c.name, s: 'Atrasada · cartão', v: x.v, red: 1 })), ...a0.rOver.map(t => ({ d: t.date, n: t.description, s: 'A receber atrasado · ' + fdate(t.date).slice(0, 5), v: t.amount, inc: 1 })), ...[...a0.rSoon.map(t => ({ d: t.date, n: t.description, s: 'Receber ' + fdate(t.date).slice(0, 5), v: t.amount, inc: 1 })), ...a0.soon.map(t => ({ d: t.date, n: t.description, s: 'Vence ' + fdate(t.date).slice(0, 5), v: t.amount })), ...a0.fSoon.map(x => ({ d: x.due, n: 'Fatura ' + x.c.name, s: 'Vence ' + fdate(x.due).slice(0, 5) + ' · cartão', v: x.v }))].sort((x, y) => x.d.localeCompare(y.d))]; if (!up.length) up.push(...[...a0.later.map(t => ({ d: t.date, n: t.description, s: 'Vence ' + fdate(t.date).slice(0, 5), v: t.amount })), ...a0.rLater.map(t => ({ d: t.date, n: t.description, s: 'Receber ' + fdate(t.date).slice(0, 5), v: t.amount, inc: 1 }))].sort((x, y) => x.d.localeCompare(y.d)).slice(0, 4)); up.splice(4);
  const upc = `<div class="card !p-3" style="display:block"><div class="flex items-center justify-between"><h3 class="font-semibold">Em aberto · próximos</h3><button data-a="nav" data-id="payments" class="text-xs font-semibold" style="color:rgb(var(--v4));min-height:44px">Ver todos</button></div>${up.map(u => `<div data-a="payd" class="flex items-center gap-3 border-t border-slate-200 dark:border-bd0 cursor-pointer" style="min-height:56px;width:100%"><div class="flex-1 min-w-0"><p class="text-sm font-medium truncate">${esc(u.n)}</p><p class="text-xs ${u.red ? 'text-rose-400' : 'text-neutral-400'}">${esc(u.s)}</p></div><b class="text-sm ${u.inc ? 'text-emerald-400' : 'text-rose-400'}">${u.inc ? '+' : ''}${brl(u.v)}</b></div>`).join('') || '<p class="text-sm text-neutral-500 py-2">Nenhum pagamento em aberto.</p>'}</div>`;
  return { hero, quick, upc, up, res0, r0, des, pp0 };
}
function dashboardM() {
  const l = inMonthR(S.month), des = sum(l, 'expense'), f1 = v => v.toFixed(1).replace('.', ','), pct = (a, b) => b > 0 ? Math.max(0, Math.min(100, Math.round(a / b * 100))) : 0, kf = v => Math.abs(v) >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0).replace('.', ',') + 'K' : v;
  const by = {}; l.filter(t => t.type === 'expense').forEach(t => by[t.categoryId] = (by[t.categoryId] || 0) + t.amount);
  let top = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ id, n: cat(id).name, v, c: cat(id).color })); if (top.length > 5) top = [...top.slice(0, 4), { id: '', n: 'Outras', v: top.slice(4).reduce((s, x) => s + x.v, 0), c: '#78716c' }];
  const PL = { D: 'hoje', S: 'na semana', M: 'no mês', T: 'no trimestre', SM: 'no semestre', A: 'no ano' }, rg = S.range || 'M', days = { D: 2, S: 7, M: 30, T: 90, SM: 180, A: 365 }[rg] || 30, step = days > 90 ? 3 : 1, off = []; for (let o = days - 1; o > 0; o -= step) off.push(o); off.push(0);
  const hd0 = off.map(dayStr), hv0 = hd0.map(e => S.acc.reduce((s, a) => s + balC(a, e), 0)), cur = hv0[hv0.length - 1], d0 = cur - hv0[0], p0 = hv0[0] ? d0 / Math.abs(hv0[0]) * 100 : 0;
  const invNow = sumBy(S.hold, hv), pt0 = hd0.map((e, i) => hv0[i] + (i === hd0.length - 1 ? invNow : invAt(e))), patNow = pt0[pt0.length - 1], dP = patNow - pt0[0], pP = pt0[0] ? dP / Math.abs(pt0[0]) * 100 : 0;
  const seg = S.seg || 'expense', per = S.per || '12M'; let keys, labs, vals;
  if (per === '12M') { keys = MN(12); labs = keys.map(ml); vals = keys.map(m => sum(inMonthR(m), seg)); } else { const n = per === '7D' ? 7 : 30; keys = Array.from({ length: n }, (_, i) => dayStr(n - 1 - i)); labs = keys.map(fdate); vals = keys.map(d => S.tx.filter(t => t.date === d && t.type === seg && (t.status !== 'pending' || t.cardId)).reduce((s, t) => s + t.amount, 0)); }
  const last = vals.length - 1, hl = i => vals.map((_, k) => k === i ? TH('v5') : 'rgba(148,148,170,.3)');
  const chip = (a, id, lb, on) => `<button data-a="${a}" data-id="${id}" class="chip ${on ? 'on' : ''}">${lb}</button>`, sec = (t, x = '') => `<div class="flex items-center justify-between mb-2"><h3 class="font-semibold">${t}</h3>${x}</div>`, lk = (a, id, t) => `<button data-a="${a}" data-id="${id}" class="text-xs text-indigo-300">${t}</button>`;
  const rt = S.tx.filter(t => t.status !== 'pending' || t.cardId).sort(byDesc).slice(0, 5).map(t => { const c = t.type === 'transfer' ? { icon: ic('swap', 'w-5 h-5'), color: '#64748b' } : cat(t.categoryId), col = t.type === 'income' ? 'text-emerald-400' : t.type === 'expense' ? 'text-rose-400' : 'text-neutral-400', sg = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
    return `<div data-a="edit-tx" data-id="${t.id}" class="card !p-3 flex items-center gap-3 mb-2 cursor-pointer"><span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background:${c.color}26">${c.icon}</span><div class="flex-1 min-w-0"><p class="text-sm truncate">${esc(t.description)}</p><p class="text-[11px] text-neutral-500">${fdate(t.date)}</p></div><b class="text-sm ${col}">${sg}${brl(t.amount)}</b></div>`; }).join('');
  const { hero, quick, upc } = homeTop();
  $('#view').innerHTML = `<div class="space-y-4">
   ${hero}${quick}${upc}${devBanner()}
   <div class="card !p-4 text-white" style="background:var(--hero);color:#fff"><div class="flex justify-between items-center"><p class="text-sm text-neutral-300">Patrimônio</p>${lk('nav', 'transfers', 'Contas')}</div>
    <p class="text-4xl font-bold mt-1">${brl(patNow)}</p>
    <p class="text-xs mt-1 ${dP >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${dP >= 0 ? '▲' : '▼'} ${f1(Math.abs(pP))}% · ${brl(Math.abs(dP))} ${PL[rg] || ''}</p>
    <p class="text-[11px] text-neutral-400 mt-1">Contas ${brl(cur)} + investimentos ${brl(invNow)}</p><div class="h-32 mt-3"><canvas id="hb"></canvas></div>
    <div class="grid grid-cols-4 gap-2 mt-3 text-center">${[['D', 'D'], ['S', 'S'], ['M', 'M'], ['A', 'A']].map(([k, n]) => chip('range', k, n, rg === k)).join('')}</div></div>
   ${poupMobile()}
   ${objHome()}
   <div class="card"><div class="grid grid-cols-2 gap-1 mb-3">${chip('seg', 'income', 'Receitas', seg === 'income')}${chip('seg', 'expense', 'Despesas', seg === 'expense')}</div>
    <p id="sbl" class="text-xs text-neutral-400">${labs[last]}</p><p id="sbv" class="text-3xl font-bold">${brl(vals[last])}</p>
    <div class="flex gap-2 my-3">${['7D', '30D', '12M'].map(p => chip('per', p, p, per === p)).join('')}</div><div class="h-44"><canvas id="sb"></canvas></div>
    <div class="flex justify-between items-center mt-2"><span class="text-[11px] text-neutral-500">Toque numa barra para ver o valor</span><button data-a="go" data-v="transactions" data-t="${seg}" class="text-xs text-indigo-300">Ver lançamentos</button></div></div>
   <div class="card">${periodCard()}</div>
   <div>${sec('Cartões', lk('new-card', '', '+ Novo'))}<div class="flex gap-3 overflow-x-auto snap-x -mx-4 px-4" style="padding-top:8px;padding-bottom:14px">${[...S.card].sort((a, b) => cv(b).f - cv(a).f).map((c, i) => `<div data-a="card" data-id="${c.id}" class="snap-start shrink-0 w-64 rounded-2xl p-4 text-white cursor-pointer" style="background:${cardBg(c)};${i === 0 && cv(c).f > .005 ? 'box-shadow:0 0 0 2px rgba(255,255,255,.75)' : ''}"><div class="flex justify-between items-center text-sm"><b>${esc(c.name)}</b>${i === 0 && cv(c).f > .005 ? '<span class="text-[10px] px-2 py-0.5 rounded-full" style="background:rgba(255,255,255,.25)">Maior fatura</span>' : ic('card', 'w-5 h-5')}</div><p class="text-[11px] opacity-70 mt-5">Fatura ${ml(cv(c).m)}</p><p class="text-2xl font-bold">${brl(cv(c).f)}</p><div class="h-1.5 rounded-full bg-white/25 mt-3"><div class="h-1.5 rounded-full bg-white" style="width:${pct(used(c), c.limit)}%"></div></div><div class="flex justify-between text-[11px] opacity-80 mt-1"><span>Limite usado ${pct(used(c), c.limit)}%</span><span>vence ${fdate(cv(c).due).slice(0, 5)}</span></div></div>`).join('')}<div data-a="card-add" class="snap-start shrink-0 w-64 rounded-2xl cursor-pointer" style="border:2px dashed rgba(148,148,170,.45);background:rgb(var(--v5)/.08);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:150px"><span style="width:44px;height:44px;border-radius:50%;background:rgb(var(--v5));color:#fff;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:300">+</span><b style="font-size:17px">Novo cartão</b><span style="font-size:13px;color:#7c7a96">Escolha como adicionar</span></div></div></div>
   ${contasSection()}
   <div>${sec('Metas do mês', lk('nav', 'metas', 'Gerenciar'))}<div class="flex gap-3 overflow-x-auto snap-x pb-1 -mx-4 px-4">${S.goal.map(g => { const sp = by[g.categoryId] || 0, p = pct(sp, g.limit), c = cat(g.categoryId); return `<div data-a="cat" data-c="${g.categoryId}" class="card snap-start shrink-0 w-40 cursor-pointer"><span class="w-9 h-9 rounded-xl flex items-center justify-center mb-2" style="background:${c.color}26">${c.icon}</span><p class="text-sm font-medium truncate">${esc(c.name)}</p><p class="text-[11px] text-neutral-400">${brl(sp)} / ${brl(g.limit)}</p><div class="h-1.5 rounded-full bg-slate-200 dark:bg-bg3 mt-2"><div class="h-1.5 rounded-full" style="width:${p}%;background:${p >= 100 ? '#fb7185' : TH('v5')}"></div></div></div>`; }).join('')}<button data-a="new-goal" class="card snap-start shrink-0 w-40 flex flex-col items-center justify-center gap-1 text-neutral-400 border-dashed">${ic('plus', 'w-6 h-6')}<span class="text-xs">Nova meta</span></button></div></div>
   <div class="card">${sec('Gastos por categoria', `<span class="text-xs text-neutral-400">${ml(S.month)}</span>`)}${top.length ? `<div class="relative h-44"><canvas id="mc"></canvas><div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"><span class="text-[11px] text-neutral-400">Total gasto</span><b class="text-lg">${brl(des)}</b></div></div><div class="mt-3">${top.map(x => `<div data-a="cat" data-c="${x.id}" class="flex items-center gap-3 py-2 cursor-pointer border-t border-slate-200 dark:border-bd0"><span class="w-2.5 h-2.5 rounded-full" style="background:${x.c}"></span><span class="flex-1 text-sm truncate">${esc(x.n)}</span><b class="text-sm">${brl(x.v)}</b><span class="w-10 text-right text-xs text-neutral-400">${pct(x.v, des)}%</span></div>`).join('')}</div>` : '<p class="text-sm text-neutral-500">Sem despesas neste mês.</p>'}</div>
   <div class="card">${sec('Mapa de calor de gastos', `<span class="text-xs text-neutral-400">${ml(S.month)}</span>`)}${heatTile()}</div>
   <div>${sec('Últimas transações', lk('nav', 'transactions', 'Ver todas'))}${rt || '<p class="text-sm text-neutral-500">Sem transações.</p>'}</div></div>`;
  periodChart();
  mk('hb', { type: 'line', data: { labels: hd0.map(d => fdate(d).slice(0, 5)), datasets: [{ label: 'Saldo em contas', data: hv0, borderColor: TH('v5'), backgroundColor: THa('v5',.25), fill: true, tension: .35, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2 }, { label: 'Investimentos', data: pt0.map((v, i) => v - hv0[i]), borderColor: '#34d399', backgroundColor: 'transparent', fill: false, tension: .35, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2 }, { label: 'Patrimônio', data: pt0, borderColor: TH('sec'), backgroundColor: THa('sec',.08), fill: true, tension: .35, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2 }] },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: true, position: 'top', align: 'start', labels: { boxWidth: 8, boxHeight: 8, font: { size: 10 }, color: '#e2e8f0' } }, tooltip: tip(c => ` ${c.dataset.label}: ${brl(c.parsed.y)}`) }, scales: { x: { display: false }, y: { display: false } } } }, i => dayModal(hd0[i]));
  mk('sb', { type: 'bar', data: { labels: per === '12M' ? labs.map(x => x.slice(0, 3)) : keys.map(d => d.slice(8)), datasets: [{ label: seg === 'income' ? 'Receitas' : 'Despesas', data: vals, backgroundColor: hl(last), borderRadius: 6 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: tip(c => ' ' + brl(c.parsed.y)) }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 8, font: { size: 9 } } }, y: { ticks: { callback: kf, font: { size: 9 } } } } } },
    (i, ch) => { ch.data.datasets[0].backgroundColor = hl(i); ch.update(); $('#sbv').textContent = brl(vals[i]); $('#sbl').textContent = labs[i]; });
  if (top.length) mk('mc', { type: 'doughnut', data: { labels: top.map(x => x.n), datasets: [{ data: top.map(x => x.v), backgroundColor: top.map(x => x.c), borderWidth: 0 }] }, options: { maintainAspectRatio: false, cutout: '70%', plugins: { legend: { display: false }, tooltip: tip(c => ` ${c.label}: ${brl(c.parsed)}`) } } },
    i => catDetail(top[i].id));
}


const nwEnd = end => S.acc.reduce((s, a) => s + balC(a, end), 0) + invAt(end) + sumBy(S.asset, x => x.value) - sumBy(S.debt, d => debtBal(d, end.slice(0, 7))) - S.card.reduce((s, c) => s + Math.max(0, cardUsedAt(c, end)), 0);
function nwSeries(p) { // pontos do gráfico de patrimônio: D = 30 dias, S = 12 semanas, M = 12 meses, A = 5 anos
  const hoje = nowDate(), pts = [];
  if (p === 'D') for (let i = 29; i >= 0; i--) pts.push([addDays(hoje, -i), addDays(hoje, -i).slice(8) + '/' + addDays(hoje, -i).slice(5, 7)]);
  else if (p === 'S') for (let i = 11; i >= 0; i--) pts.push([addDays(hoje, -7 * i), 'sem ' + (12 - i)]);
  else if (p === 'A') for (let i = 4; i >= 0; i--) { const y = +hoje.slice(0, 4) - i; pts.push([i ? y + '-12-31' : hoje, String(y)]); }
  else for (let i = 11; i >= 0; i--) { const m = addMonths(hoje.slice(0, 7) + '-01', -i).slice(0, 7); pts.push([i ? addDays(addMonths(m + '-01', 1).slice(0, 10), -1) : hoje, ml(m)]); }
  return pts.map(([d, l]) => ({ l, v: nwEnd(d) }));
}
function homeD(top, des) { // Início no computador, igual ao design: resultado, próximos 7 dias, patrimônio e gastos por categoria
  const { up, res0, r0, pp0 } = homeTop(), pp = S.pp || 'M', ser = nwSeries(pp), cur = ser[ser.length - 1].v, prev = ser[ser.length - 2]?.v ?? cur, dlt = cur - prev;
  const bx = (k, ico, lb, v) => `<div class="flex items-center gap-3" style="flex:1;min-width:0;padding:14px 16px;border-radius:14px;border:1px solid rgb(var(--bd0))"><span style="width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;background:${k}22;color:${k}">${ic(ico, 'w-4 h-4')}</span><div><p class="text-xs text-neutral-400">${lb}</p><p style="font-size:20px;font-weight:700;white-space:nowrap">${brl(v)}</p></div></div>`;
  const M6k = MN(6), pmk = MN(2)[0], lk = inMonthR(S.month), plk = inMonthR(pmk), serk = f => M6k.map(m => f(inMonthR(m)));
  const sal = S.acc.reduce((s, a) => s + balC(a), 0), psal = S.acc.reduce((s, a) => s + balC(a, pmk + '-31'), 0);
  const kpi = (lb, v, pv, inv, vals, k, ico, go) => { const x = pv ? (v - pv) / Math.abs(pv) * 100 : null, good = x === null ? true : (x >= 0) !== inv, mx = Math.max(...vals, 1), mn = Math.min(...vals, 0), rg = mx - mn || 1, pts = vals.map((q, i) => `${i / (vals.length - 1) * 96},${30 - (q - mn) / rg * 26}`).join(' ');
    return `<div data-a="kpi" data-id="${go}" class="card cursor-pointer" style="padding:18px;display:block;min-width:0"><div class="flex items-center justify-between"><span class="text-sm text-neutral-400">${lb}</span><span style="width:30px;height:30px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:${k}22;color:${k}">${ic(ico, 'w-4 h-4')}</span></div><p style="font-size:26px;font-weight:800;letter-spacing:-.02em;margin:10px 0 8px;white-space:nowrap" class="${v < 0 ? 'text-rose-400' : ''}">${brl(v)}</p><div class="flex items-end justify-between"><span class="text-xs ${good ? 'text-emerald-400' : 'text-rose-400'}" style="font-weight:600">${x === null ? '<span class="text-neutral-500" style="font-weight:400">sem mês anterior</span>' : (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1).replace('.', ',') + '% <span class="text-neutral-500" style="font-weight:400">vs. mês anterior</span>'}</span><svg width="96" height="32" viewBox="0 0 96 32"><polyline points="${pts}" fill="none" stroke="${k}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div></div>`; };
  let r6 = 0; const cumk = serk(x => sum(x, 'income') - sum(x, 'expense')).map(v => r6 += v);
  const c1 = `<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;margin-bottom:16px">${kpi('Saldo em contas', sal, psal, false, cumk, TH('v5'), 'wallet', 'saldo')}${kpi('Entradas', r0, sum(plk, 'income'), false, serk(x => sum(x, 'income')), '#34d399', 'down', 'mes')}${kpi('Saídas', des, sum(plk, 'expense'), true, serk(x => sum(x, 'expense')), '#fb7185', 'up', 'mes')}${kpi('Resultado do mês', res0, sum(plk, 'income') - sum(plk, 'expense'), false, serk(x => sum(x, 'income') - sum(x, 'expense')), '#60a5fa', 'chart', 'mes')}</div>`;
  const c2 = `<div class="card" style="padding:18px 20px;display:flex;flex-direction:column"><div class="flex items-center justify-between"><h3 class="font-semibold">Em aberto · próximos</h3><button data-a="nav" data-id="payments" class="text-xs font-semibold" style="color:rgb(var(--v4))">Ver todos</button></div><div style="flex:1">${up.slice(0, 3).map(u => `<div data-a="payd" class="flex items-center gap-3 border-t border-slate-200 dark:border-bd0 cursor-pointer" style="min-height:56px;margin-top:10px"><div class="flex-1 min-w-0"><p class="text-sm font-medium truncate">${esc(u.n)}</p><p class="text-xs ${u.red ? 'text-rose-400' : 'text-neutral-400'}">${esc(u.s)}</p></div><b class="text-sm ${u.inc ? 'text-emerald-400' : 'text-rose-400'}">${u.inc ? '+' : ''}${brl(u.v)}</b></div>`).join('') || '<p class="text-sm text-neutral-500 pt-4">Nenhum pagamento em aberto.</p>'}</div><div class="flex gap-2" style="margin-top:12px"><button data-a="dial" data-id="expense" class="btn btn-p" style="flex:1.2">+ Pagamento</button><button data-a="dial" data-id="income" class="btn" style="flex:1">+ Receita</button><button data-a="dial" data-id="transfer" class="btn" style="flex:1">Transferir</button></div></div>`;
  const pch = (k, l) => `<button data-a="pp" data-id="${k}" class="chip" style="width:38px;height:38px;padding:0;${pp === k ? 'background:rgb(var(--v5));border-color:rgb(var(--v5));color:#fff' : ''}">${l}</button>`;
  const c3 = `<div class="card" style="padding:18px 20px;display:block"><div class="flex justify-between items-start"><div><p class="text-sm text-neutral-400">Patrimônio</p><p style="font-size:30px;font-weight:700;line-height:1.2">${brl(cur)}</p><p class="text-xs ${dlt >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${dlt >= 0 ? '▲' : '▼'} ${prev ? Math.abs(dlt / Math.abs(prev) * 100).toFixed(1).replace('.', ',') + '%' : ''} · ${brl(Math.abs(dlt))} ${{ D: 'no dia', S: 'na semana', M: 'no mês', A: 'no ano' }[pp]}</p></div><div class="flex gap-2">${pch('D', 'D')}${pch('S', 'S')}${pch('M', 'M')}${pch('A', 'A')}</div></div><div style="height:128px;margin-top:8px"><canvas id="ptd"></canvas></div></div>`;
  const tt = top.reduce((s, x) => s + x.v, 0) || 1;
  const c4 = `<div class="card" style="padding:18px 20px;display:block"><h3 class="font-semibold mb-2">Gastos por categoria</h3>${top.map(x => `<div class="flex items-center gap-3 border-t border-slate-200 dark:border-bd0" style="min-height:44px"><i style="width:10px;height:10px;border-radius:50%;background:${x.c};flex:none"></i><span class="flex-1 truncate">${esc(x.n)}</span><b>R$ ${Math.round(x.v).toLocaleString('pt-BR')}</b><span class="text-xs text-neutral-400" style="width:40px;text-align:right">${Math.round(x.v / tt * 100)}%</span></div>`).join('') || '<p class="text-sm text-neutral-500 pt-2">Sem despesas neste mês.</p>'}</div>`;
  S.dd = () => mk('ptd', { type: 'line', data: { labels: ser.map(x => x.l), datasets: [{ data: ser.map(x => x.v), borderColor: TH('v5'), backgroundColor: THa('v5', .12), fill: true, tension: .3, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2.5 }] }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: tip(c => ' ' + brl(c.parsed.y)) }, scales: { x: { display: false }, y: { display: false } } } });
  return `<div style="margin-bottom:16px"><p style="font-size:26px;font-weight:800;letter-spacing:-.02em">Resumo de ${MESF[+S.month.slice(5) - 1].toLowerCase()}</p><p class="text-sm text-neutral-400" style="margin-top:3px">${up.length ? up.length + (up.length === 1 ? ' pagamento em aberto' : ' pagamentos em aberto') : 'Nenhum pagamento em aberto'}</p></div>${c1}<div style="display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:16px;margin-bottom:20px">${c3}${c2}</div>`;
}

/* Filtros em pop-up central (desktop): Categoria e Conta em Transações; contas visíveis em Transferências */
function filterPop(k) {
  const { MU, TX, ACC, ACCBG, BD } = sx.C, conta = k === 'facc', list = conta ? S.acc.map(a => [a.id, a.name, a.type || 'Conta']) : S.cat.map(c => [c.id, c.name, c.type === 'income' ? 'Receita' : 'Despesa']), on = S[k] || '';
  const row = (id, nm, sub) => `<button type="button" data-a="fset" data-f="${k}" data-id="${id}" style="display:flex;align-items:center;gap:12px;width:100%;padding:11px 12px;border:0;border-top:1px solid #EEF0F6;background:${on === id ? ACCBG + '66' : 'transparent'};cursor:pointer;font-family:inherit;text-align:left;color:${TX}"><span style="flex:1;min-width:0"><b style="font-size:14px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(nm)}</b>${sub ? `<span style="font-size:12.5px;color:${MU}">${esc(sub)}</span>` : ''}</span>${on === id ? sx.ic('check', 18, ACC, 2.2) : ''}</button>`;
  openModal(conta ? 'Filtrar por conta' : 'Filtrar por categoria', `<div style="border-bottom:1px solid #EEF0F6;max-height:50vh;overflow:auto;margin:0 -4px">${row('', conta ? 'Todas as contas' : 'Todas as categorias', '')}${list.map(([id, nm, sub]) => row(id, nm, sub)).join('')}</div>`, null, true);
}
function trFilterPop() {
  const { TX, ACC, BD } = sx.C, hid = new Set(S.trhide ||= JSON.parse(localStorage.trhide || '[]'));
  openModal('Filtrar contas', `<p style="font-size:13px;color:rgb(var(--mut));margin:0 0 6px">Marque as contas que aparecem no quadro de transferências.</p><div style="max-height:50vh;overflow:auto;margin:0 -4px">${S.acc.map(a => `<button type="button" data-a="trhid" data-id="${a.id}" style="display:flex;align-items:center;gap:12px;width:100%;padding:11px 12px;border:0;border-top:1px solid #EEF0F6;background:none;cursor:pointer;font-family:inherit;font-size:14px;text-align:left;color:${TX}"><span style="width:20px;height:20px;border-radius:6px;border:1.5px solid ${hid.has(a.id) ? '#C9CEE0' : ACC};background:${hid.has(a.id) ? '#fff' : ACC};color:#fff;display:flex;align-items:center;justify-content:center;flex:none">${hid.has(a.id) ? '' : sx.ic('check', 13, '#fff', 2.4)}</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>${esc(a.name)}</b></span><span style="font-size:12.5px;color:rgb(var(--mut))">${esc(a.type || '')}</span></button>`).join('')}</div><div style="border-top:1px solid ${BD};margin-top:4px;padding-top:8px"><button type="button" data-a="trhall" style="border:0;background:none;color:${ACC};font-weight:600;font-size:14px;cursor:pointer;font-family:inherit;padding:4px 8px">Mostrar todas</button></div>`, null, true);
}
/* ======== Pop-ups do Início no desktop · quadros G1 a G8 (o celular continua com o pop-up antigo, "dpop") ======== */
let NEXTPREV = null; // pop-up do Início que estava aberto quando outro abriu por cima (categoria dentro de Resumo/Semana): Esc volta para ele
let GP = null, LB = null, OPN = null; // GP: pop-up do Início aberto {draw, w, st, open, back}; LB: último botão tocado; OPN: de onde o pop-up abriu (o foco volta para lá)
function gopen(draw, w = 480, st = {}, prev = NEXTPREV) {
  NEXTPREV = null; GP = null; const f = openModal('', '', null, true); f.classList.add('wp'); f.style.maxWidth = w + 'px';
  GP = { draw, w, st, open: true, back: false, prev }; gpaint(); return f;
}
const gnest = () => { if (isWide() && GP?.open) NEXTPREV = { draw: GP.draw, w: GP.w, st: GP.st, prev: GP.prev }; }; // o próximo pop-up abre por cima deste e o Esc volta para ele
function gpaint() { const f = $('#modal form'); if (!f || !GP?.open) return; const sc = f.scrollTop; f.innerHTML = GP.draw(GP.st); f.scrollTop = sc; }
const gHead = (ttl, sub, o = {}) => { const { MU } = sx.C; return `<div style="display:flex;gap:14px;align-items:flex-start">${o.ico || ''}<div style="flex:1;min-width:0"><h2 style="font-size:20px;line-height:26px;font-weight:800;margin:0;display:flex;align-items:center;gap:10px;flex-wrap:wrap">${ttl}</h2>${sub ? `<div style="font-size:13.5px;line-height:20px;color:${MU};margin-top:3px">${sub}</div>` : ''}</div>${o.x || ''}${sx.ibtn('x', 'Fechar', 'border-color:transparent', 'data-a="drx"')}</div>`; };
const gSeg = (items, on, k) => `<div style="display:flex;gap:2px;padding:3px;border-radius:12px;background:#EAECF4;margin-top:16px">${items.map(([v, t]) => `<button type="button" data-a="gst" data-k="${k}" data-v="${v}" style="flex:1;height:36px;border-radius:9px;border:0;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;${v === on ? `background:#fff;color:${sx.C.TX};box-shadow:0 1px 2px rgba(20,26,45,.12)` : `background:transparent;color:${sx.C.MU}`}">${t}</button>`).join('')}</div>`;
const gBig = (v, col, right = '', mt = 18) => { const { MU, TX } = sx.C; return `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:14px;margin-top:${mt}px"><b style="font-size:30px;line-height:36px;font-weight:800;letter-spacing:-.02em;color:${col || TX}">${v}</b>${right}</div>`; };
const gSec = t => `<div style="font-size:13.5px;font-weight:600;color:${sx.C.MU};margin:20px 0 6px">${t}</div>`;
const gFoot = (...b) => `<div style="display:flex;gap:10px;margin-top:22px;align-items:center">${b.join('')}</div>`;
const gGrow = h => h.replace('style="', 'style="flex:1;justify-content:center;');
const gRow = (t, o = {}) => { // lançamento dentro de um pop-up: marcar como pago, editar e excluir (G8)
  const { MU, OK, RED } = sx.C, c = t.type === 'transfer' ? null : cat(t.categoryId), mine = !t._p;
  const sub = [`${t.date.slice(8)}/${t.date.slice(5, 7)}`, o.cat && c ? esc(c.name) : '', o.where ? esc(t.cardId ? cardName(t.cardId) : t.accountId ? accName(t.accountId) : '') : ''].filter(Boolean).join(' · ');
  const col = t.type === 'income' ? OK : t.type === 'expense' ? RED : MU, sg = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
  const act = !mine ? '' : (t.status === 'pending' && !t.cardId && t.type !== 'transfer' ? sx.ibtn('check', t.type === 'income' ? 'Marcar como recebido' : 'Marcar como pago', '', `data-a="gpaid" data-id="${t.id}"`) : '') + sx.ibtn('pencil', 'Editar', '', `data-a="edit-tx" data-id="${t.id}"`) + sx.ibtn('trash', 'Excluir', `color:${RED}`, `data-a="gdel" data-id="${t.id}"`);
  return `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #EEF0F6"><div style="flex:1;min-width:0"><b style="display:block;font-size:14.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.description)}</b><span style="font-size:13px;color:${MU}">${sub}${t.status === 'pending' && !t.cardId ? ' · ' + (t.type === 'income' ? 'a receber' : 'pendente') : ''}</span></div><b style="font-size:14.5px;color:${col};white-space:nowrap">${sg}${brl(t.amount)}</b><span style="display:flex;gap:6px">${act}</span></div>`;
};
const gMonths = (m, n = 6) => Array.from({ length: n }, (_, i) => addMonths(m + '-01', -(n - 1 - i)).slice(0, 7));
const gBars = (vals, labels, cur, col = sx.C.ACC, fmt = v => v) => { // mini gráfico de barras do pop-up; o mês atual fica em destaque
  const { MU, TX } = sx.C, mx = Math.max(...vals.map(Math.abs), 1);
  return `<div style="display:flex;gap:10px;align-items:flex-end;height:104px;margin-top:8px">${vals.map((v, i) => `<div style="flex:1;min-width:0;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:5px"><span style="font-size:11.5px;color:${i === cur ? TX : MU};font-weight:${i === cur ? 700 : 500};white-space:nowrap">${v ? fmt(v) : '–'}</span><i style="display:block;width:100%;max-width:42px;height:${v ? Math.max(5, Math.round(Math.abs(v) / mx * 52)) : 4}px;border-radius:7px;background:${v < 0 ? sx.C.R : i === cur ? col : '#D9D0FF'}"></i><span style="font-size:12px;color:${MU}">${labels[i]}</span></div>`).join('')}</div>`;
};
const gk = v => hidden() ? '••' : Math.abs(v) >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0).replace('.', ',') + ' mil' : String(Math.round(v));
const gMesAno = m => MESF[+m.slice(5) - 1][0].toUpperCase() + MESF[+m.slice(5) - 1].slice(1) + ' de ' + m.slice(0, 4);
const gPct = (a, b) => b > 0 ? Math.round(a / b * 100) : 0;

/* G1 · Resumo do mês: 3 abas (Entradas, Saídas, Resultado) */
function gMonth(m, tab = 'res') {
  gopen(st => {
    const { MU, TX, OK, RED, WARN, WARNBG, BD } = sx.C, t = st.tab, ty = t === 'in' ? 'income' : t === 'out' ? 'expense' : '', pm = addMonths(m + '-01', -1).slice(0, 7), l = inMonthR(m), pl = inMonthR(pm);
    const rec = sum(l, 'income'), des = sum(l, 'expense'), res = rec - des, pr = sum(pl, 'income'), pd = sum(pl, 'expense'), val = t === 'in' ? rec : t === 'out' ? des : res, prev = t === 'in' ? pr : t === 'out' ? pd : pr - pd;
    let dchip = ''; if (prev) { const x = (val - prev) / Math.abs(prev) * 100, good = (x >= 0) !== (t === 'out'); dchip = sx.chip(`${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1).replace('.', ',')}% vs. ${MES[+pm.slice(5) - 1].toLowerCase()}`, good ? 'ok' : 'red'); }
    const pend = inMonth(m).filter(x => (x.type === 'income' || x.type === 'expense') && (!ty || x.type === ty) && x.status === 'pending' && !x.cardId), nl = ty ? l.filter(x => x.type === ty).length : l.length;
    const info = `<div style="font-size:14px;line-height:20px;color:${MU};margin-top:6px">${nl} ${nl === 1 ? 'lançamento' : 'lançamentos'}.${pend.length ? ` ${brl(sumBy(pend, amt))} ${pend.length === 1 ? 'pendente fica' : 'pendentes ficam'} fora do total.` : ''}</div>`;
    let body = '';
    if (ty) {
      const by = {}; l.filter(x => x.type === ty).forEach(x => by[x.categoryId] = (by[x.categoryId] || 0) + x.amount); const cs = Object.entries(by).sort((a, b) => b[1] - a[1]), top = cs.slice(0, 5), mx = top[0]?.[1] || 1;
      body = (top.length ? gSec(ty === 'expense' ? 'Para onde foi' : 'De onde veio') + top.map(([id, v]) => `<div data-a="cat" data-c="${id}" style="padding:6px 0;cursor:pointer"><div style="display:flex;justify-content:space-between;gap:10px;font-size:14.5px;margin-bottom:5px"><span style="display:flex;align-items:center;gap:8px;min-width:0">${sx.dot(cat(id).color || sx.C.V)}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(cat(id).name)}</span></span><span style="white-space:nowrap"><b>${brl(v)}</b> <span style="color:${MU}">· ${gPct(v, val)}%</span></span></div>${sx.pbar(v / mx * 100, cat(id).color || sx.C.V, 6)}</div>`).join('') : `<p style="font-size:14px;color:${MU};margin:18px 0 0">Nada ${ty === 'expense' ? 'gasto' : 'recebido'} neste mês.</p>`)
        + (top.length ? gSec(ty === 'expense' ? 'Maiores saídas' : 'Maiores entradas') + l.filter(x => x.type === ty).sort((a, b) => b.amount - a.amount).slice(0, 3).map(x => gRow(x, { cat: 1 })).join('') : '');
    } else {
      const ms = gMonths(m), rs = ms.map(x => sum(inMonthR(x), 'income') - sum(inMonthR(x), 'expense')), tx = rec > 0 ? Math.round(res / rec * 100) : null, ap = sumBy(l.filter(x => x.invest), amt);
      const ln = (a, b, c = TX) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid #EEF0F6;font-size:14.5px"><span style="color:${MU}">${a}</span><b style="color:${c}">${b}</b></div>`;
      body = gSec('Últimos 6 meses') + gBars(rs, ms.map(x => MES[+x.slice(5) - 1].toLowerCase()), ms.length - 1, sx.C.ACC, v => (v < 0 ? '−' : '') + gk(Math.abs(v))) + gSec('Como chegou neste resultado') + ln('Entradas', brl(rec), OK) + ln('Saídas', brl(des), RED) + ln('Taxa de poupança', tx == null ? '—' : tx + '%') + ln('Aportes em investimentos', brl(ap)) + ln('Despesas pendentes (fora do total)', brl(sumBy(inMonth(m).filter(x => x.type === 'expense' && x.status === 'pending' && !x.cardId), amt)), WARN);
    }
    const q = ty ? `data-t="${ty}"` : '';
    return gHead(gMesAno(m), '') + gSeg([['in', 'Entradas'], ['out', 'Saídas'], ['res', 'Resultado']], t, 'tab') + gBig((t === 'res' && res < 0 ? '−' : '') + brl(Math.abs(val)), t === 'res' ? (res < 0 ? RED : OK) : t === 'out' ? TX : TX, dchip) + info + body
      + gFoot(gGrow(sx.btn('Ver em Transações', 'pri', null, 'md', '', `data-a="go" data-v="transactions" ${q} data-m="${m}"`)), m === S.month ? gGrow(sx.btn('Exportar', 'sec', null, 'md', '', 'data-a="xlsx" data-id="mes"')) : '');
  }, 500, { tab });
}

/* G2 · Categoria: limite com barra, quanto sobra por dia, 6 meses e lançamentos */
function gCat(id, m = S.month) {
  gopen(() => {
    const { MU, TX, OK, RED, G, A, R, WARN } = sx.C, c = cat(id), raw = S.cat.find(x => x.id === id), l = inMonthR(m).filter(t => t.type === 'expense' && t.categoryId === id).sort(byDesc), v = sumBy(l, amt), g = S.goal.find(x => x.categoryId === id), hoje = nowDate(), cur = hoje.slice(0, 7) === m;
    const dim = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), left = cur ? dim - +hoje.slice(8) + 1 : 0, p = g ? Math.round(v / g.limit * 100) : 0, col = p > 100 ? R : p >= 80 ? A : G;
    const ms = gMonths(m), vs = ms.map(x => sumBy(inMonthR(x).filter(t => t.type === 'expense' && t.categoryId === id), amt)), avg = vs.reduce((q, x) => q + x, 0) / vs.length;
    let nota = ''; if (g) { const sob = g.limit - v; nota = sob >= 0 ? `<b style="color:${OK}">Sobram ${brl(sob)}.</b>${cur && left > 0 ? ` Dá ${brl(sob / left).replace(/,\d\d$/, '')} por dia até o fim do mês.` : ''}` : `<b style="color:${RED}">Passou ${brl(-sob)} do limite.</b>`; } else nota = `Sem limite definido para esta categoria.`;
    const ico = `<span style="width:44px;height:44px;border-radius:12px;background:${(raw?.color || '#94A3B8')}26;color:${raw?.color || '#94A3B8'};display:flex;align-items:center;justify-content:center;flex:none">${sx.ic(raw ? catIc(raw) : 'tag', 22)}</span>`;
    return gHead(esc(c.name), gMesAno(m), { ico }) + gBig(brl(v), TX, g ? `<span style="font-size:14px;color:${MU};white-space:nowrap">de ${brl(g.limit)}</span>` : '')
      + (g ? `<div style="margin-top:10px">${sx.pbar(Math.min(100, p), col, 10)}</div>` : '') + `<div style="font-size:14px;line-height:20px;margin-top:8px;color:${MU}">${nota}</div>`
      + gSec(`Últimos 6 meses · média de ${brl(avg).replace(/,\d\d$/, '')}`) + gBars(vs, ms.map(x => MES[+x.slice(5) - 1].toLowerCase()), ms.length - 1, sx.C.ACC, gk)
      + gSec('Lançamentos do mês') + (l.length ? `<div style="max-height:260px;overflow-y:auto">${l.map(t => gRow(t, { where: 1 })).join('')}</div>` : `<p style="font-size:14px;color:${MU};margin:4px 0 0">Nenhum lançamento nesta categoria em ${gMesAno(m).toLowerCase()}.</p>`)
      + gFoot(gGrow(sx.btn(g ? 'Editar limite' : 'Definir limite', 'sec', null, 'md', '', g ? `data-a="edit-goal" data-id="${g.id}"` : `data-a="new-goal" data-id="${id}"`)), gGrow(sx.btn('Ver em Transações', 'pri', null, 'md', '', `data-a="go" data-v="transactions" data-t="expense" data-c="${id}" data-m="${m}"`)));
  }, 500);
}

/* Gastos por semana (card do Início): toca numa barra e abre os dias, as categorias e os maiores gastos daquela semana */
function gWeek(i0, m = S.month) {
  const y = +m.slice(0, 4), mo = +m.slice(5), dim = new Date(y, mo, 0).getDate(), n = Math.ceil(dim / 7), rg = i => [i * 7 + 1, Math.min(dim, i * 7 + 7)], lb = i => { const [a, b] = rg(i); return a === b ? String(a) : `${a}–${b}`; };
  gopen(st => {
    const { MU, TX, ACC } = sx.C, wi = +st.wk, [d0, d1] = rg(wi), dow = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], all = inMonthR(m).filter(t => t.type === 'expense'), dn = t => +t.date.slice(8);
    const l = all.filter(t => dn(t) >= d0 && dn(t) <= d1).sort((a, b) => b.amount - a.amount), tot = sumBy(all, amt), v = sumBy(l, amt), days = d1 - d0 + 1;
    const wks = Array.from({ length: n }, (_, i) => sumBy(all.filter(t => dn(t) >= rg(i)[0] && dn(t) <= rg(i)[1]), amt)), maisCara = v > 0 && v === Math.max(...wks);
    const ds = Array.from({ length: days }, (_, k) => [d0 + k, sumBy(l.filter(t => dn(t) === d0 + k), amt)]), dmx = Math.max(...ds.map(x => x[1]), 1);
    const drow = ([d, x]) => `<div ${x ? `data-a="day" data-id="${m}-${String(d).padStart(2, '0')}" tabindex="0" role="button"` : ''} style="display:grid;grid-template-columns:76px 1fr 96px;gap:10px;align-items:center;padding:6px 0;${x ? 'cursor:pointer' : ''}"><span style="font-size:14px;color:${MU}">${String(d).padStart(2, '0')} · ${dow[new Date(y, mo - 1, d).getDay()]}</span>${sx.pbar(x / dmx * 100, ACC, 6)}<b style="font-size:14px;text-align:right;white-space:nowrap">${x ? brl(x) : '—'}</b></div>`;
    const by = {}; l.forEach(t => by[t.categoryId] = (by[t.categoryId] || 0) + t.amount); const cs = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4), cm = cs[0]?.[1] || 1;
    const nl = l.length, info = v ? `${nl} ${nl === 1 ? 'lançamento' : 'lançamentos'} · média de ${brl(v / days)} por dia (o mês todo: ${brl(tot / dim)}).` : 'Nenhum gasto nesta semana.';
    return gHead(`Dias ${lb(wi)}`, gMesAno(m)) + gSeg(Array.from({ length: n }, (_, i) => [String(i), lb(i)]), String(wi), 'wk')
      + gBig(brl(v), TX, `<span style="display:flex;gap:8px;align-items:center;white-space:nowrap">${maisCara ? sx.chip('Semana mais cara', 'warn') : ''}<span style="font-size:14px;color:${MU}">${gPct(v, tot)}% do mês</span></span>`)
      + `<div style="font-size:14px;line-height:20px;color:${MU};margin-top:6px">${info}</div>`
      + gSec('Dia a dia') + ds.map(drow).join('')
      + (cs.length ? gSec('Para onde foi') + cs.map(([id, x]) => `<div data-a="cat" data-c="${id}" tabindex="0" role="button" style="padding:6px 0;cursor:pointer"><div style="display:flex;justify-content:space-between;gap:10px;font-size:14.5px;margin-bottom:5px"><span style="display:flex;align-items:center;gap:8px;min-width:0">${sx.dot(cat(id).color || sx.C.V)}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(cat(id).name)}</span></span><span style="white-space:nowrap"><b>${brl(x)}</b> <span style="color:${MU}">· ${gPct(x, v)}%</span></span></div>${sx.pbar(x / cm * 100, cat(id).color || sx.C.V, 6)}</div>`).join('') : '')
      + (nl ? gSec('Maiores gastos') + l.slice(0, 3).map(t => gRow(t, { cat: 1 })).join('') : '')
      + gFoot(gGrow(sx.btn('Ver em Transações', 'pri', null, 'md', '', `data-a="go" data-v="transactions" data-t="expense" data-m="${m}"`)));
  }, 500, { wk: String(i0) });
}

/* H · Insights: pop-ups do ritmo, do quanto posso gastar, do saldo no fim do mês, dos fixos, das contas em aberto e do patrimônio */
const gLn = (a, b, c, bold) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid #EEF0F6;font-size:14.5px"><span style="color:${sx.C.MU}">${a}</span><b style="${c ? 'color:' + c + ';' : ''}${bold ? 'font-size:15.5px' : ''}">${b}</b></div>`;
const gBr = (l, v, p, c, at = '') => `<div ${at ? at + ' tabindex="0" role="button"' : ''} style="padding:6px 0;${at ? 'cursor:pointer' : ''}"><div style="display:flex;justify-content:space-between;gap:10px;font-size:14.5px;margin-bottom:5px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${l}</span><b style="white-space:nowrap">${v}</b></div>${sx.pbar(p, c, 9)}</div>`;
const gClose = () => gFoot(gGrow(sx.btn('Fechar', 'sec', null, 'md', '', 'data-a="drx"')));
const gdm = d => d.slice(8) + '/' + d.slice(5, 7);
function gRitmo() {
  gopen(() => {
    const { MU, TX, RED, OK, ACC } = sx.C, D = insights().D, r = D.rit, fm = MESF[+D.m0.slice(5) - 1];
    if (!r) return gHead('Ritmo de gastos', '') + `<p style="font-size:14px;color:${MU};margin:18px 0 0">Ainda não há meses anteriores para comparar.</p>` + gClose();
    const up = r.p >= 0, mx = Math.max(r.cur, r.av, 1), ws = r.why, wm = Math.max(...ws.map(x => Math.abs(x[1])), 1);
    return gHead('Ritmo de gastos', `Até o dia ${D.dd} de ${fm}`) + gBig(`${up ? '+' : '−'}${f1g(Math.abs(r.p))}%`, r.p > 15 ? RED : r.p < -10 ? OK : TX, sx.chip(up ? 'acima da média' : 'abaixo da média', r.p > 15 ? 'red' : r.p < -10 ? 'ok' : 'gray'))
      + '<div style="margin-top:12px">' + gBr(`${cap1(fm)}, até o dia ${D.dd}`, brl(r.cur), r.cur / mx * 100, ACC) + gBr('Média dos meses anteriores', brl(r.av), r.av / mx * 100, '#C9CEE0') + '</div>'
      + (ws.length ? gSec(up ? 'O que puxou a alta' : 'O que ficou abaixo') + ws.map(([id, v]) => gBr(esc(cat(id).name), (v >= 0 ? '+' : '−') + brl(Math.abs(v)), Math.abs(v) / wm * 100, cat(id).color || ACC, `data-a="cat" data-c="${id}"`)).join('') : '')
      + gFoot(...(ws[0] ? [gGrow(sx.btn('Ver ' + esc(cat(ws[0][0]).name), 'sec', null, 'md', '', `data-a="cat" data-c="${ws[0][0]}"`))] : []), gGrow(sx.btn('Ver em Transações', 'pri', null, 'md', '', `data-a="go" data-v="transactions" data-t="expense" data-m="${D.m0}"`)));
  }, 480);
}
const cap1 = s => s[0].toUpperCase() + s.slice(1);
function gLivre() {
  gopen(() => {
    const { MU, TX, RED, OK } = sx.C, D = insights().D, lv = D.livre, fm = MESF[+D.m0.slice(5) - 1], alt = D.incRes ? `Sem ela: ${brl(D.livreSem)} livres · ${brl(D.livreSem / D.left)} por dia` : `Com ela: ${brl(D.livreCom)} livres · ${brl(D.livreCom / D.left)} por dia`;
    return gHead('Pode gastar por dia', 'Até o fim de ' + fm) + gBig(brl(lv / D.left), lv < 0 ? RED : TX, `<span style="font-size:14px;color:${MU};white-space:nowrap">${D.left} ${D.left === 1 ? 'dia restante' : 'dias restantes'}</span>`)
      + gSec('Como chegou nesse valor') + gLn('Saldo nas contas', brl(D.saldo)) + gLn('A pagar no mês', '−' + brl(D.pOutT), RED) + gLn('Faturas que vencem', '−' + brl(D.fatT), RED) + gLn('Livre para gastar', brl(lv), lv < 0 ? RED : OK, true)
      + (D.hasRes ? `<button type="button" data-a="insres" role="switch" aria-checked="${D.incRes}" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:none;border:0;border-top:1px solid #EEF0F6;margin-top:6px;padding:14px 0 0;cursor:pointer;font-family:inherit;color:inherit"><span style="flex:1;min-width:0;font-size:14.5px"><b>Contar a reserva</b> <span style="color:${MU}">(${esc(D.resNames)})</span><span style="display:block;font-size:13px;color:${MU};margin-top:2px">${alt}</span></span>${sx.toggle(D.incRes)}</button>` : '')
      + gFoot(gGrow(sx.btn('Ver pagamentos', 'pri', null, 'md', '', 'data-a="nav" data-id="payments"')));
  }, 480);
}
function gProj() {
  gopen(() => {
    const { MU, TX, RED, OK } = sx.C, D = insights().D, ev = D.evs, low = D.low;
    const rowE = e => `<div ${e.k === 'tx' ? `data-a="gpay" data-id="${e.id}"` : e.k === 'fat' ? `data-a="card" data-id="${e.c}" data-m="${e.m}"` : ''} ${e.k === 'in' ? '' : 'tabindex="0" role="button"'} style="display:grid;grid-template-columns:48px 1fr auto 104px;gap:10px;align-items:center;padding:9px 0;border-top:1px solid #EEF0F6;font-size:14.5px;${e.k === 'in' ? '' : 'cursor:pointer'}"><span style="color:${e.d < D.hoje ? RED : MU}">${gdm(e.d)}</span><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(e.n)}</span><b style="color:${e.v < 0 ? RED : OK};white-space:nowrap">${e.v < 0 ? '−' : '+'}${brl(Math.abs(e.v))}</b><span style="text-align:right;color:${e.run < 0 ? RED : MU};white-space:nowrap">${brl(e.run)}</span></div>`;
    return gHead('Saldo no fim do mês', 'Dia a dia, do que vem pela frente') + gBig(brl(D.proj), D.proj < 0 ? RED : TX, D.neg ? sx.chip('negativo em ' + gdm(D.neg), 'red', true) : sx.chip('nunca fica negativo', 'ok', true))
      + gSec('O que ainda vai acontecer')
      + `<div style="display:grid;grid-template-columns:48px 1fr auto 104px;gap:10px;align-items:center;padding:9px 0;border-top:1px solid #EEF0F6;font-size:14.5px"><span style="color:${MU}">hoje</span><span>Saldo nas contas${D.hasRes && !D.incRes ? ` <span style="color:${MU}">· sem a reserva</span>` : ''}</span><b></b><span style="text-align:right;color:${MU}">${brl(D.saldo)}</span></div>`
      + (ev.length ? ev.map(rowE).join('') : `<p style="font-size:14px;color:${MU};margin:10px 0 0">Nada pendente até o fim do mês.</p>`)
      + (ev.length && low.v < D.saldo ? `<div style="font-size:13.5px;color:${MU};margin-top:12px">Ponto mais baixo: <b style="color:${low.v < 0 ? RED : TX}">${brl(low.v)}</b> em ${gdm(low.d)}.</div>` : '')
      + gFoot(gGrow(sx.btn('Abrir calendário de pagamentos', 'pri', null, 'md', '', 'data-a="nav" data-id="payments"')));
  }, 520);
}
function gFix() {
  gopen(() => {
    const { MU, TX, ACC } = sx.C, D = insights().D, fx = D.fx, T = D.T, pc = D.rendaRef > 0 ? Math.round(T / D.rendaRef * 100) : null, mx = Math.max(...fx.map(x => x.v), 1), top = fx.slice(0, 12), rest = fx.slice(12);
    if (!fx.length) return gHead('Gastos fixos e assinaturas', 'Detectados nos últimos 6 meses') + `<p style="font-size:14px;line-height:21px;color:${MU};margin:18px 0 0">Nada se repete ainda. Um gasto entra aqui quando aparece em 3 meses ou mais, com valor parecido.</p>` + gClose();
    return gHead('Gastos fixos e assinaturas', 'Detectados nos últimos 6 meses') + gBig(`${brl(T)}/mês`, TX, pc != null ? sx.chip(pc + '% da renda', pc > 50 ? 'warn' : 'gray') : '')
      + gSec('O que se repete todo mês') + top.map(x => `<div style="padding:7px 0"><div style="display:flex;justify-content:space-between;gap:10px;font-size:14.5px;margin-bottom:5px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.n)} <span style="color:${MU}">· todo dia ${+x.d}</span></span><b style="white-space:nowrap">${brl(x.v)}</b></div>${sx.pbar(x.v / mx * 100, ACC, 6)}</div>`).join('')
      + (rest.length ? `<div style="font-size:13.5px;color:${MU};padding:6px 0">+ ${rest.length} ${rest.length === 1 ? 'menor' : 'menores'}, somando ${brl(sumBy(rest, x => x.v))}</div>` : '')
      + `<div style="font-size:13.5px;line-height:20px;color:${MU};margin-top:14px">Por ano, são <b style="color:${TX}">${brl(T * 12)}</b>. Entra aqui o gasto que aparece em pelo menos 3 dos últimos 6 meses, com valor parecido.</div>`
      + gFoot(gGrow(sx.btn('Ver nos lançamentos', 'pri', null, 'md', '', 'data-a="go" data-v="transactions" data-t="expense"')));
  }, 480);
}
function gPend() {
  gopen(() => {
    const { MU, TX, RED } = sx.C, a = alerts(), hoje = a.hoje, fatRow = x => `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #EEF0F6"><div data-a="card" data-id="${x.c.id}" data-m="${x.m}" tabindex="0" role="button" style="flex:1;min-width:0;cursor:pointer"><b style="display:block;font-size:14.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Fatura ${esc(x.c.name)}</b><span style="font-size:13px;color:${MU}">${gdm(x.due)} · vencimento</span></div><b style="font-size:14.5px;color:${RED};white-space:nowrap">−${brl(x.v)}</b>${sx.btn('Pagar', 'sec', null, 'sm', '', `data-a="gcpay" data-id="${x.c.id}" data-m="${x.m}"`)}</div>`;
    const items = [...a.over, ...a.soon, ...a.later].map(t => ({ d: t.date, t })).concat(a.fat.map(x => ({ d: x.due, f: x }))).sort((x, y) => x.d.localeCompare(y.d)), tot = sumBy(items, i => i.t ? i.t.amount : i.f.v);
    const od = items.filter(i => i.d < hoje), s7 = items.filter(i => i.d >= hoje && i.d <= a.d7), lt = items.filter(i => i.d > a.d7), rr = a.rOver.slice().sort((x, y) => x.date.localeCompare(y.date));
    const sec = (t, l) => l.length ? gSec(t) + l.map(i => i.t ? gRow(i.t, { cat: 1 }) : fatRow(i.f)).join('') : '';
    return gHead('Contas a vencer', 'Tudo o que está em aberto para pagar') + gBig(brl(tot), TX, od.length ? sx.chip(`${od.length} ${od.length === 1 ? 'atrasada' : 'atrasadas'}`, 'red', true) : sx.chip(items.length ? 'em dia' : 'nada em aberto', 'ok', true))
      + (items.length || rr.length ? sec('Atrasadas', od) + sec('Próximos 7 dias', s7) + sec('Depois', lt) + (rr.length ? gSec('Recebimentos atrasados') + rr.map(t => gRow(t, { cat: 1 })).join('') : '') : `<p style="font-size:14px;color:${MU};margin:14px 0 0">Nada a pagar em aberto.</p>`)
      + gFoot(gGrow(sx.btn('Ver pagamentos', 'pri', null, 'md', '', 'data-a="nav" data-id="payments"')));
  }, 520);
}
function gPat() {
  gopen(() => {
    const { MU, OK, RED, ACC } = sx.C, D = insights().D, df = D.pn - D.pb, up = df >= 0, pc = D.pb ? Math.round(Math.abs(df) / Math.abs(D.pb) * 1000) / 10 : null, lb = [150, 120, 90, 60, 30, 0].map(o => gdm(dayStr(o)));
    return gHead('Patrimônio em 30 dias', `De ${gdm(dayStr(30))} até hoje`) + gBig((up ? '+' : '−') + brl(Math.abs(df)), up ? OK : RED, pc != null ? sx.chip((up ? '+' : '−') + String(pc).replace('.', ',') + '%', up ? 'ok' : 'red') : '')
      + gSec('Últimos 5 meses, de 30 em 30 dias') + gBars(D.patS, lb, 5, ACC, gk)
      + gSec('Os números') + gLn('Há 30 dias', brl(D.pb)) + gLn('Hoje', brl(D.pn)) + gLn('Variação', (up ? '+' : '−') + brl(Math.abs(df)), up ? OK : RED, true)
      + gFoot(gGrow(sx.btn('Ver patrimônio', 'pri', null, 'md', '', 'data-a="nav" data-id="patrimonio"')));
  }, 480);
}

/* G3 · Poupança e reserva: dois blocos com barra, meta editável aqui e os números de apoio recolhidos */
function gPoup() {
  gopen(st => {
    const { MU, TX, OK, RED, G, A, BD, ACC, ACCBG } = sx.C, p = poupInfo(), IN = sx.IN;
    const fi = (id, v, mn, mx, lb) => `<input id="${id}" type="number" min="${mn}" max="${mx}" value="${v}" aria-label="${lb}" style="${IN};width:68px;height:32px;padding:0 8px;font-weight:700;text-align:right">`;
    const box = inner => `<div style="border:1px solid ${BD};border-radius:14px;padding:16px;margin-top:14px">${inner}</div>`;
    const pr = p.rec <= 0 ? ['gray', 'Sem receitas'] : p.hit ? ['ok', 'Meta batida'] : ['warn', 'Meta não batida'];
    const b1 = box(`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:15px">Meta de poupança do mês</b>${sx.chip(pr[1], pr[0])}</div>${gBig((p.saved < 0 ? '−' : '') + brl(Math.abs(p.saved)), p.saved < 0 ? RED : TX, `<span style="font-size:14px;color:${MU};white-space:nowrap">${p.rec > 0 ? 'de ' + brl(p.alvo) : 'sem receitas no mês'}</span>`, 8)}<div style="margin-top:8px">${sx.pbar(p.alvo > 0 ? p.saved / p.alvo * 100 : 0, p.hit ? G : A, 8)}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:12px;font-size:14px;color:${MU}"><span>${p.rec <= 0 ? 'Registre receitas para medir a meta.' : p.hit ? `${f1g(p.rate)}% da renda guardada.` : `Faltam ${brl(p.falta)} para a meta.`}</span><label style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap">${fi('mp', p.meta, 0, 100, 'Meta de poupança em % da renda')}<span>% da renda</span></label></div>`);
    const b2 = box(`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><b style="font-size:15px">Quanto tempo o dinheiro cobre</b><label style="display:inline-flex;align-items:center;gap:6px;font-size:14px;color:${MU};white-space:nowrap">meta de ${fi('mr', p.rt, 1, 60, 'Meta de reserva em meses')} meses</label></div>${gBig(`${f1g(p.meses)} ${p.meses >= .05 && p.meses < 1.05 ? 'mês' : 'meses'}`, TX, '', 8)}<div style="margin-top:8px">${sx.pbar(p.rt ? p.meses / p.rt * 100 : 0, p.meses >= p.rt ? G : ACC, 8)}</div><div style="font-size:14px;line-height:20px;color:${MU};margin-top:10px">${brl(p.guard)} guardados ÷ ${brl(p.avg)} de gasto médio nos últimos 3 meses.</div>`);
    const ln = (a, b, c = TX) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid #EEF0F6;font-size:14px"><span style="color:${MU}">${a}</span><b style="color:${c}">${b}</b></div>`;
    const open = !!st.nums, det = `<button type="button" data-a="gst" data-k="nums" data-v="toggle" aria-expanded="${open}" style="display:flex;justify-content:space-between;align-items:center;width:100%;margin-top:14px;padding:13px 16px;border:0;border-radius:12px;background:#F4F5FA;color:${TX};font-family:inherit;font-size:14.5px;font-weight:600;cursor:pointer;text-align:left">De onde vêm esses números<span style="display:inline-flex;transform:rotate(${open ? 180 : 0}deg)">${sx.ic('cd', 18)}</span></button>`
      + (open ? `<div style="padding:4px 16px 0">${ln('Receitas', brl(p.rec), OK)}${ln('Despesas', brl(p.des), RED)}${ln('Guardado no mês', brl(p.saved), p.saved >= 0 ? OK : RED)}${ln('Taxa de poupança', p.rec > 0 ? f1g(p.rate) + '%' : '—')}${ln('Aportes no mês', brl(p.aportes))}${ln('Contas', brl(p.contas))}${ln('Investimentos', brl(p.inv))}${ln('Despesa média (3 meses)', brl(p.avg))}</div>` : '');
    return gHead('Poupança e reserva', 'Valem para o app todo, inclusive no celular.') + b1 + b2 + det + gFoot(gGrow(sx.btn('Ajustar metas', 'pri', null, 'md', '', 'data-a="nav" data-id="metas"')), gGrow(sx.btn('Ver investimentos', 'sec', null, 'md', '', 'data-a="go" data-v="investments"')));
  }, 520);
}

/* G4 · Objetivo: progresso, quanto guardar por mês, guardar ou retirar */
function gObj(id) {
  const o0 = S.rc.find(x => x.id === id); if (!o0) return;
  gopen(st => {
    const { MU, TX, OK, RED, G, ACC, BD } = sx.C, o = S.rc.find(x => x.id === id); if (!o) { setTimeout(closeModal, 0); return ''; }
    const p = o.target > 0 ? Math.min(100, Math.round(o.saved / o.target * 100)) : 0, falta = Math.max(0, o.target - o.saved), m0 = nowDate().slice(0, 7), n = o.due ? (+o.due.slice(0, 4) - +m0.slice(0, 4)) * 12 + (+o.due.slice(5) - +m0.slice(5)) : 0, need = o.due && falta > 0 ? falta / Math.max(1, n) : 0;
    const txt = falta <= 0 ? `<b style="color:${OK}">Objetivo concluído.</b> Você guardou ${brl(o.saved)}.` : `<b>${p}% guardado.</b> Faltam ${brl(falta)}.${need ? ` Guardando <b>${brl(need).replace(/,\d\d$/, '')} por mês</b> você chega em ${ml(o.due).toLowerCase()}${n < 1 ? ' (prazo vencido ou neste mês)' : ''}.` : ' Defina um prazo para saber quanto guardar por mês.'}`;
    const mode = st.mode || 'in', log = (o.log || []).slice(-3).reverse();
    const ctl = `<div style="background:#F4F5FA;border-radius:14px;padding:12px;margin-top:18px"><div style="display:flex;gap:2px;padding:3px;border-radius:10px;background:#E6E8F2">${[['in', 'Guardar'], ['out', 'Retirar']].map(([v, t]) => `<button type="button" data-a="gst" data-k="mode" data-v="${v}" style="flex:1;height:32px;border-radius:8px;border:0;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;${v === mode ? `background:#fff;color:${TX};box-shadow:0 1px 2px rgba(20,26,45,.12)` : `background:transparent;color:${MU}`}">${t}</button>`).join('')}</div>
      <div style="display:flex;gap:10px;margin-top:10px"><label style="flex:1;display:flex;align-items:center;gap:8px;height:44px;padding:0 12px;border:1px solid #CDD2E3;border-radius:10px;background:#fff;font-size:15px;color:${MU}">R$<input id="gov" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="${need ? need.toFixed(2).replace('.', ',') : '0,00'}" aria-label="Valor" style="flex:1;min-width:0;border:0;outline:0;background:transparent;font-family:inherit;font-size:16px;font-weight:600;color:${TX}"></label>${sx.btn(mode === 'in' ? 'Guardar' : 'Retirar', 'pri', null, 'lg', 'height:44px', `data-a="gobjok" data-id="${id}" data-k="${mode}"`)}</div></div>`;
    return gHead(esc(o.name), `Objetivo${o.due ? ' · até ' + ml(o.due).toLowerCase() : ' · sem prazo'}`) + gBig(brl(o.saved), TX, `<span style="font-size:14px;color:${MU};white-space:nowrap">de ${brl(o.target)}</span>`) + `<div style="margin-top:10px">${sx.pbar(p, p >= 100 ? G : ACC, 10)}</div><div style="font-size:14px;line-height:21px;margin-top:10px">${txt}</div>`
      + (S.vm === 'eu' ? ctl : '') + (log.length ? gSec('Últimos movimentos') + log.map(x => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-top:1px solid #EEF0F6;font-size:14px"><span style="color:${MU}">${fdate(x.d)}</span><b style="color:${x.v >= 0 ? OK : RED}">${x.v >= 0 ? '+' : '−'}${brl(Math.abs(x.v))}</b></div>`).join('') : '')
      + (S.vm === 'eu' ? gFoot(sx.ibtn('trash', 'Excluir objetivo', `width:42px;height:42px;color:${RED};border-color:#F1C4CE`, `data-a="del-obj" data-id="${id}"`), gGrow(sx.btn('Editar objetivo', 'sec', 'pencil', 'md', 'height:42px', `data-a="edit-obj" data-id="${id}"`))) : '');
  }, 480, { mode: 'in' });
}

/* G5 · Pagamento: pop-up curto de um lançamento pendente (conta a pagar ou a receber) */
function gPay(id) {
  if (!S.tx.find(x => x.id === id)) return;
  gopen(st => {
    const { MU, TX, OK, RED, WARN } = sx.C, t = S.tx.find(x => x.id === id); if (!t) { setTimeout(closeModal, 0); return ''; }
    const inc = t.type === 'income', mine = !t._p, hoje = nowDate(), n = Math.round((Date.parse(t.date) - Date.parse(hoje)) / 864e5), paid = t.status === 'paid';
    const [tg, tk] = paid ? [inc ? 'Recebido' : 'Pago', 'ok'] : inc ? (n < 0 ? [`Atrasado ${-n} dia${n < -1 ? 's' : ''}`, 'warn'] : ['A receber', 'ok']) : n < 0 ? [`Atrasado ${-n} dia${n < -1 ? 's' : ''}`, 'red'] : n === 0 ? ['Vence hoje', 'warn'] : [`Vence em ${n} dia${n > 1 ? 's' : ''}`, n <= 3 ? 'warn' : 'gray'];
    const sr = (t.description.match(/\((\d+)\/(\d+)\)$/) || [])[0], rep = sr ? 'parcelado ' + sr : t.groupId ? `todo mês, dia ${+t.date.slice(8)}` : 'não se repete';
    const wd = new Date(t.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long' }).split('-')[0];
    const kv = (a, b) => `<div style="display:flex;justify-content:space-between;gap:14px;padding:12px 0;border-top:1px solid #EEF0F6;font-size:14.5px"><span style="color:${MU}">${a}</span><b style="text-align:right;font-weight:600">${b}</b></div>`;
    const c = t.categoryId ? cat(t.categoryId) : null;
    const date = st.od ? `<div style="display:flex;gap:10px;align-items:center;margin-top:12px;padding:12px;border-radius:12px;background:#F4F5FA"><label style="flex:1;font-size:13.5px;color:${MU}">Pago em<input id="god" type="date" value="${hoje}" style="${sx.IN};margin-top:4px"></label>${sx.btn('Confirmar', 'pri', 'check', 'md', 'margin-top:20px', `data-a="gpayat" data-id="${id}"`)}</div>` : '';
    const acts = !mine ? gFoot(gGrow(sx.btn('Fechar', 'sec', null, 'md', '', 'data-a="drx"')))
      : paid ? gFoot(sx.ibtn('trash', 'Excluir', `width:42px;height:42px;color:${RED};border-color:#F1C4CE`, `data-a="gdel" data-id="${id}"`), gGrow(sx.btn('Editar', 'sec', 'pencil', 'md', 'height:42px', `data-a="edit-tx" data-id="${id}"`)), gGrow(sx.btn('Voltar para pendente', 'sec', 'refresh', 'md', 'height:42px', `data-a="gpaid" data-id="${id}"`)))
      : `<div style="margin-top:20px">${sx.btn(inc ? 'Marcar como recebido' : 'Marcar como pago', 'pri', 'check', 'lg', 'width:100%', `data-a="gpaid" data-x="1" data-id="${id}"`)}</div>${date}<div style="display:flex;gap:10px;margin-top:10px;align-items:center">${gGrow(sx.btn(inc ? 'Receber em outra data' : 'Pagar em outra data', 'sec', null, 'md', 'height:42px', 'data-a="gst" data-k="od" data-v="toggle"'))}${gGrow(sx.btn('Editar', 'sec', 'pencil', 'md', 'height:42px', `data-a="edit-tx" data-id="${id}"`))}${sx.ibtn('trash', 'Excluir', `width:42px;height:42px;color:${RED};border-color:#F1C4CE`, `data-a="gdel" data-id="${id}"`)}</div>`;
    return gHead(esc(t.description), [c?.name, t.cardId ? cardName(t.cardId) : t.accountId ? accName(t.accountId) : ''].filter(Boolean).map(esc).join(' · ')) + `<div style="display:flex;align-items:center;gap:12px;margin-top:16px"><b style="font-size:30px;line-height:36px;font-weight:800;letter-spacing:-.02em;color:${inc ? OK : RED}">${inc ? '+' : '−'}${brl(t.amount)}</b>${sx.chip(tg, tk)}</div>`
      + `<div style="margin-top:14px">${kv(inc ? 'Previsto para' : 'Vencimento', `${wd}, ${fdate(t.date)}`)}${kv(inc ? 'Conta de destino' : 'Conta', esc(t.cardId ? cardName(t.cardId) : accName(t.accountId)))}${kv('Categoria', c ? esc(c.name) : '—')}${kv('Repete', rep)}</div>` + acts;
  }, 460);
}

/* G6 · Fatura do cartão: Pagar fatura em destaque; editar e excluir o cartão ficam no menu de três pontos */
function gCard(id, m0) {
  const c0 = S.card.find(x => x.id === id); if (!c0) return;
  gopen(st => {
    const { MU, TX, OK, RED, WARN, G, A, B, BD, ACC } = sx.C, c = S.card.find(x => x.id === id); if (!c) { setTimeout(closeModal, 0); return ''; }
    const m = st.m, f = fatura(c, m), pg = faturaPaga(c, m), open = Math.max(0, f - pg), s = fst(c, m), pm = addMonths(m + '-01', -1).slice(0, 7), nm = addMonths(m + '-01', 1).slice(0, 7), it = cardTx(c).filter(t => t.type === 'expense' && fMonth(t, c) === m).sort(byDesc);
    const sk = s.t === 'Paga' ? 'ok' : /Vencida/.test(s.t) ? 'red' : s.t === 'Sem compras' ? 'gray' : 'warn', du = dueOf(c, m), pct = c.limit > 0 ? Math.round(f / c.limit * 100) : 0, ut = c.limit > 0 ? Math.round(used(c) / c.limit * 100) : 0;
    const nav = (d, ico) => `<button type="button" data-a="gst" data-k="m" data-v="${d}" aria-label="${d === pm ? 'Fatura anterior' : 'Próxima fatura'}" style="width:34px;height:34px;border:0;border-radius:9px;background:transparent;color:${MU};cursor:pointer;display:inline-flex;align-items:center;justify-content:center">${sx.ic(ico, 18)}</button>`;
    const menu = st.menu ? `<div style="position:absolute;right:0;top:42px;z-index:5;min-width:200px;padding:6px;border:1px solid ${BD};border-radius:12px;background:#fff;box-shadow:0 12px 32px rgba(20,26,45,.18)">${[['new-fatura', 'Lançar fatura', 'plus', TX], ['edit-card', 'Editar cartão', 'pencil', TX], ['del-card', 'Excluir cartão', 'trash', RED]].map(([a, t, i, col]) => `<button type="button" data-a="${a}" data-id="${id}" style="display:flex;align-items:center;gap:10px;width:100%;height:38px;padding:0 10px;border:0;border-radius:8px;background:none;color:${col};font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;text-align:left">${sx.ic(i, 16)}${t}</button>`).join('')}</div>` : '';
    const mb = S.vm === 'eu' ? `<span style="position:relative;flex:none">${sx.ibtn('more', 'Mais ações do cartão', 'border-color:transparent', 'data-a="gst" data-k="menu" data-v="toggle" aria-haspopup="menu"')}${menu}</span>` : '';
    return gHead(`${esc(c.name)} ${sx.chip(s.t, sk)}`, `Fecha dia ${c.closing} · vence dia ${c.due}`, { x: mb })
      + `<div style="display:flex;align-items:center;justify-content:center;gap:6px;margin-top:12px">${nav(pm, 'cl')}<b style="font-size:15px;min-width:150px;text-align:center">${gMesAno(m).toLowerCase()}</b>${nav(nm, 'cr')}</div>`
      + gBig(brl(f), TX, `<span style="font-size:14px;color:${MU};white-space:nowrap">vence ${du.slice(8)}/${du.slice(5, 7)}</span>`) + `<div style="margin-top:10px">${sx.pbar(pct, pct > 90 ? sx.C.R : B, 8)}</div><div style="font-size:14px;color:${MU};margin-top:8px">${pct}% do limite de ${brl(c.limit)}.${pg > .005 ? ` Já pago: ${brl(pg)}.` : ''}${ut > pct ? ` Em uso no total: ${ut}%.` : ''}</div>`
      + gSec('Compras desta fatura') + (it.length ? `<div style="max-height:240px;overflow-y:auto">${it.map(t => gRow(t)).join('')}</div>` : `<p style="font-size:14px;color:${MU};margin:4px 0 0">Sem compras nesta fatura.</p>`)
      + (S.vm === 'eu' ? gFoot(open > .005 ? gGrow(sx.btn('Pagar fatura', 'pri', 'card', 'md', 'height:42px', `data-a="gcpay" data-id="${id}" data-m="${m}"`)) : gGrow(sx.btn('Fatura paga', 'soft', 'check', 'md', 'height:42px;cursor:default', 'disabled')), gGrow(sx.btn('Compra', 'sec', 'plus', 'md', 'height:42px', `data-a="card-buy" data-id="${id}"`))) + `<div style="font-size:13px;color:${MU};margin-top:12px">Editar e excluir o cartão ficam no menu de três pontos, longe do botão principal.</div>` : gFoot(gGrow(sx.btn('Fechar', 'sec', null, 'md', '', 'data-a="drx"'))));
  }, 500, { m: m0 || (() => { const cm = cv(c0); return cm.f > .005 ? cm.m : S.month; })() });
}

/* G7 · Saldo por conta: participação de cada conta, investimentos, patrimônio e atalho para transferir */
function saldoPop() {
  gopen(() => {
    const { MU, TX, RED, ACC, BD, V, B, G, A } = sx.C, cols = [V, B, G, A, '#94A3B8', '#F0506E'], accs = S.acc.filter(a => !isInvAcc(a)), tot = accs.reduce((q, a) => q + balC(a), 0), pos = accs.reduce((q, a) => q + Math.max(0, balC(a)), 0), inv = sumBy(S.hold, hv);
    const colOf = a => cols[accs.indexOf(a) % cols.length];
    const row = a => `<div data-a="acc" data-id="${a.id}" tabindex="0" role="button" style="display:flex;align-items:center;gap:12px;padding:11px 0;border-top:1px solid #EEF0F6;cursor:pointer">${sx.dot(colOf(a))}<div style="flex:1;min-width:0"><b style="font-size:14.5px">${esc(a.name)}</b><div style="font-size:13px;color:${MU}">${esc(a.type || 'Conta')}${pos > 0 && balC(a) > 0 ? ` · ${gPct(balC(a), pos)}% do total` : ''}</div></div><b style="font-size:14.5px;color:${balC(a) < 0 ? RED : TX}">${brl(balC(a))}</b></div>`;
    const sec = (nm, col, l) => l.length ? `<div style="display:flex;align-items:center;gap:8px;margin:16px 0 4px">${sx.avatar((nm[0] || '?').toUpperCase(), col, 24)}<b style="flex:1;min-width:0;font-size:15px">${esc(nm)}</b><b style="font-size:15px">${brl(l.reduce((q, a) => q + balC(a), 0))}</b></div>${l.map(row).join('')}` : '';
    const body = S.vm === 'casal' ? sec(myName(), ACC, accs.filter(a => !a._p)) + sec(ptName(), '#0B7F72', accs.filter(a => a._p)) : accs.map(row).join('');
    const bar = pos > 0 ? `<div style="display:flex;height:10px;border-radius:99px;overflow:hidden;gap:2px;margin-top:16px">${accs.filter(a => balC(a) > 0).map(a => `<i style="flex:${balC(a)};background:${colOf(a)}"></i>`).join('')}</div>` : '';
    const ln = (a, b, c = TX) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;font-size:14.5px"><span style="color:${MU}">${a}</span><b style="color:${c}">${b}</b></div>`;
    return gHead('Saldo por conta', '') + bar + `<div style="margin-top:6px;max-height:300px;overflow-y:auto">${body || `<p style="font-size:14px;color:${MU};padding:12px 0">Nenhuma conta cadastrada.</p>`}</div>`
      + `<div style="display:flex;justify-content:space-between;padding:12px 0 0;margin-top:4px;border-top:2px solid ${BD}"><b>Total em contas</b><b style="color:${ACC}">${brl(tot)}</b></div><div style="background:#F6F7FB;border-radius:12px;padding:6px 14px;margin-top:12px">${ln('Investimentos', brl(inv))}<div style="border-top:1px solid #E6E8F2"></div>${ln('Patrimônio', brl(tot + inv))}</div>`
      + gFoot(...(S.vm === 'eu' ? [gGrow(sx.btn('Nova transferência', 'pri', null, 'md', 'height:42px', 'data-a="dial" data-id="transfer"'))] : []), gGrow(sx.btn('Ver contas', 'sec', null, 'md', 'height:42px', 'data-a="go" data-v="bancos"')));
  }, 480);
}

/* G8 · comportamento comum: Esc fecha, o foco volta para quem abriu, Enter ativa linhas clicáveis */
function focusBack() {
  const o = OPN; OPN = null; if (!o || !isWide()) return; const el = o.el.isConnected ? o.el : $(o.sel); if (!el) return;
  if (!el.matches('button,a,input,select,textarea,[tabindex]')) el.tabIndex = -1; try { el.focus({ preventScroll: true }); } catch { }
}
function setOpener() { // chamado quando um pop-up abre: guarda o item tocado há pouco para devolver o foco quando fechar
  if (!isWide() || !LB || Date.now() - LB.t > 3000) return; const e = LB.el; if (LB.np) { OPN = { el: $('#bell'), sel: '#bell' }; return; } if (!e.isConnected || e.closest('#modal,#askpop')) return; // aberto de dentro de outro pop-up: o foco volta para quem abriu o primeiro
  const q = v => String(v).replace(/["\\]/g, '\\$&'), d = e.dataset;
  OPN = e.closest('#npop') ? { el: $('#bell'), sel: '#bell' } : { el: e, sel: `[data-a="${q(d.a)}"]` + ['id', 'c', 'm', 'v', 'k'].map(k => d[k] != null ? `[data-${k}="${q(d[k])}"]` : '').join('') };
}
document.addEventListener('keydown', e => {
  if (!isWide()) return;
  if (e.key === 'Escape' && !e.defaultPrevented) {
    if (S.mpOpen || $('#catpk') || $('#askpop')) return; if ($('#fpover')) { $('#fpover').remove(); return; }
    if ($('#npop')) { $('#npop').remove(); return; }
    const m = $('#modal'); if (!m || m.classList.contains('hidden') || m.classList.contains('out')) return; const f = $('form', m);
    if (f && !f.classList.contains('ro') && f.dataset.dirty === '1') { popAsk('Descartar as alterações?', { title: 'Descartar as alterações?', sub: 'O que você digitou neste formulário será perdido.', ok: 'Descartar' }).then(ok => { if (ok) closeModal(); }); return; }
    closeModal(); return;
  }
  if (e.key === 'Enter' && e.target.id === 'gov') { e.preventDefault(); $('[data-a="gobjok"]')?.click(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role="button"][data-a]:not(button)')) { e.preventDefault(); e.target.click(); }
});

function dashWide() { // Resumo no desktop: igual ao design "Nostos · Desktop SaaS"
  const { MU, TX, ACC, ACCBG, OK, RED, G, R, V, A, B } = sx.C, fm = v => Math.round(v).toLocaleString('pt-BR'), fb = v => brl(v).replace(/,00$/, '');
  const FULL = MESF.map(x => x.toLowerCase()), MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], mAb = m => MES[+m.slice(5) - 1];
  const pm = MN(2)[0], l = inMonthR(S.month), pl = inMonthR(pm), M6 = MN(6), a = alerts(), hoje = a.hoje, np = S.dwp === 12 ? 12 : 6, MX = MN(np);
  const rec = sum(l, 'income'), des = sum(l, 'expense'), res = rec - des, saldo = S.acc.reduce((s, x) => s + balC(x), 0), prevS = S.acc.reduce((s, x) => s + balC(x, pm + '-31'), 0);
  const ser = (f, ms = M6) => ms.map(m => f(inMonthR(m))), vs = 'vs. ' + mAb(pm);
  const dl = (c, p, inv) => { if (!p) return ['sem mês anterior', 'gray']; const x = (c - p) / Math.abs(p) * 100, g = (x >= 0) !== !!inv; return [`${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1).replace('.', ',').replace(/,0$/, '')}% ${vs}`, g ? 'ok' : 'red']; };
  const dD = dl(saldo, prevS), dE = dl(rec, sum(pl, 'income')), dS = dl(des, sum(pl, 'expense'), true), dR = dl(res, sum(pl, 'income') - sum(pl, 'expense'));
  const pend = a.over.length + a.soon.length + a.later.length + a.fat.length;
  const K = (lb, v, d, ico, sp, sc, id) => sx.kpi(lb, brl(v), d[0], d[1], ico, sp, sc, `data-a="kpi" data-id="${id}" tabindex="0" role="button"`);
  const kpis = `<div style="display:flex;gap:16px">${K('Saldo em contas', saldo, dD, 'wallet', M6.map(m => S.acc.reduce((s, x) => s + balC(x, m + '-31'), 0)), V, 'saldo')}${K('Entradas', rec, dE, 'down', ser(x => sum(x, 'income')), G, 'in')}${K('Saídas', des, dS, 'up', ser(x => sum(x, 'expense')), R, 'out')}${K('Resultado do mês', res, dR, 'trend', ser(x => sum(x, 'income') - sum(x, 'expense')), B, 'res')}</div>`;
  // entradas, saídas e resultado
  const ent = ser(x => sum(x, 'income'), MX), sai = ser(x => sum(x, 'expense'), MX), lg = (c, t) => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${c};margin-right:6px"></i>${t}</span>`;
  const resRow = MX.map((m, i) => { const r = ent[i] - sai[i]; return `<div style="flex:1;text-align:center"><div style="font-size:12px;color:${MU}">${mAb(m)}</div><b style="font-size:${np > 6 ? 12 : 14}px;color:${r >= 0 ? OK : RED}">${r >= 0 ? '+' : '−'}${fm(Math.abs(r))}</b></div>`; }).join('');
  const bars = sx.card(sx.ch('Entradas, saídas e resultado', `Últimos ${np} meses`, sx.seg(['6 meses', '12 meses'], np === 12 ? 1 : 0, 34, i => `data-a="dwp" data-id="${i ? 12 : 6}"`)) + `<div style="height:220px;position:relative"><canvas id="dwb"></canvas></div><div style="display:flex;padding:10px 0 0 40px;border-top:1px solid #EEF0F6;margin-top:6px">${resRow}</div><div style="display:flex;gap:18px;font-size:13px;color:${MU};margin-top:10px">${lg(G, 'Entradas')}${lg(R, 'Saídas')}<span><b style="color:${TX}">Resultado do mês</b> na linha de baixo</span></div>`, 'flex:1.4;min-width:0');
  // evolução patrimonial
  let ns; if (S.dwe === 'a') { const first = S.tx.reduce((m, t) => t.date < m ? t.date : m, hoje).slice(0, 7), n = Math.min(60, Math.max(2, (+hoje.slice(0, 4) - +first.slice(0, 4)) * 12 + (+hoje.slice(5, 7) - +first.slice(5, 7)) + 1)); ns = Array.from({ length: n }, (_, i) => { const m = addMonths(hoje.slice(0, 7) + '-01', -(n - 1 - i)).slice(0, 7); return { m, v: nwEnd(i === n - 1 ? hoje : addDays(addMonths(m + '-01', 1).slice(0, 10), -1)) }; }); }
  else ns = nwSeries('M').map((x, i, ar) => ({ m: addMonths(hoje.slice(0, 7) + '-01', -(ar.length - 1 - i)).slice(0, 7), v: x.v }));
  const cur = ns[ns.length - 1].v, d30 = cur - nwEnd(addDays(hoje, -30));
  const evo = sx.card(sx.ch('Evolução patrimonial', `${S.dwe === 'a' ? 'Tudo' : '12 meses'} · ${brl(cur)}`, sx.seg(['12 meses', 'Tudo'], S.dwe === 'a' ? 1 : 0, 34, i => `data-a="dwe" data-id="${i ? 'a' : 'm'}"`)) + `<div style="height:230px;position:relative"><canvas id="dwn"></canvas></div><div style="font-size:13px;color:${MU};margin-top:8px"><b style="color:${d30 >= 0 ? OK : RED}">${d30 >= 0 ? '+' : '−'}${fb(Math.abs(d30))}</b> nos últimos 30 dias</div>`, 'flex:1;min-width:0');
  // poupança e cobertura
  const p = poupInfo(), pc = p.alvo > 0 ? p.saved / p.alvo * 100 : 0;
  const poup = sx.card(sx.ch('Poupança e cobertura') + `<div data-a="poup" tabindex="0" role="button" style="cursor:pointer"><div style="font-size:13px;color:${MU}">Meta de poupança do mês</div><div style="display:flex;justify-content:space-between;font-size:14px;margin:6px 0"><b style="${p.saved < 0 ? 'color:' + RED : ''}">${brl(p.saved)}</b><span style="color:${MU}">${p.rec > 0 ? 'de ' + brl(p.alvo) : 'sem receitas no mês'}</span></div>${sx.pbar(pc, p.hit ? G : A)}<div style="margin-top:18px;padding:14px;border-radius:12px;background:${ACCBG}"><div style="font-size:13px;color:${MU}">Quanto tempo o dinheiro cobre</div><div style="font-size:26px;font-weight:800;color:${ACC};letter-spacing:-.02em">${f1g(p.meses)} meses</div><div style="font-size:13px;color:${MU}">${brl(p.guard)} guardados ÷ ${brl(p.avg)} de gasto médio</div></div></div>`, 'flex:1;min-width:0');
  // objetivos
  const ob = objs(), oc = [G, V, B], lnk = (t, id) => sx.link(t, `data-a="nav" data-id="${id}"`);
  const objC = sx.card(sx.ch('Meus objetivos', `${ob.length} ${ob.length === 1 ? 'ativo' : 'ativos'}`, lnk('Ver metas', 'metas')) + (ob.slice(0, 3).map((o, i) => { const q = o.target > 0 ? Math.min(100, Math.round(o.saved / o.target * 100)) : 0; return `<div data-a="gobj" data-id="${o.id}" tabindex="0" role="button" style="margin-top:14px;cursor:pointer"><div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:6px"><b>${esc(o.name)}</b><span style="color:${MU}">${q}%</span></div>${sx.pbar(q, q >= 100 ? G : oc[i % 3])}<div style="font-size:12.5px;color:${MU};margin-top:4px">R$ ${fm(o.saved)} de R$ ${fm(o.target)}${o.due ? ' · até ' + ml(o.due).toLowerCase() : ''}</div></div>`; }).join('') || `<p style="font-size:14px;color:${MU};margin-top:14px">Nenhum objetivo ainda. Crie um em Metas.</p>`), 'flex:1;min-width:0');
  // metas de gastos
  const by = {}; l.filter(t => t.type === 'expense').forEach(t => by[t.categoryId] = (by[t.categoryId] || 0) + t.amount);
  const lim = sx.card(sx.ch('Metas de gastos', 'limite por categoria', lnk('Editar', 'metas')) + (S.goal.slice(0, 4).map(g => { const sp = by[g.categoryId] || 0, q = g.limit ? Math.round(sp / g.limit * 100) : 0, c = q > 100 ? R : q >= 80 ? A : G; return `<div data-a="cat" data-c="${g.categoryId}" tabindex="0" role="button" style="margin-top:14px;cursor:pointer"><div style="display:flex;justify-content:space-between;font-size:14px;margin-bottom:6px"><b>${esc(cat(g.categoryId).name)}</b><span style="color:${q > 100 ? RED : MU}">R$ ${fm(sp)} / ${fm(g.limit)}</span></div>${sx.pbar(Math.min(q, 100), c)}</div>`; }).join('') || `<p style="font-size:14px;color:${MU};margin-top:14px">Defina limites por categoria em Metas.</p>`), 'flex:1;min-width:0');
  // próximos pagamentos
  const dm = d => d.slice(8, 10), nd = d => Math.round((new Date(d + 'T12:00') - new Date(hoje + 'T12:00')) / 864e5);
  const up = [...a.over.concat(a.soon, a.later).map(t => ({ d: t.date, n: t.description, sub: cat(t.categoryId).name + (t.accountId ? ' · ' + accName(t.accountId) : ''), v: t.amount, inc: 0, at: `data-a="gpay" data-id="${t.id}" tabindex="0" role="button"` })), ...a.fat.map(x => ({ d: x.due, n: 'Fatura ' + x.c.name, sub: 'Vence dia ' + dm(x.due), v: x.v, inc: 0, at: `data-a="card" data-id="${x.c.id}" data-m="${x.m}" tabindex="0" role="button"` })), ...S.tx.filter(t => t.type === 'income' && t.status === 'pending').map(t => ({ d: t.date, n: t.description, sub: 'Receita', v: t.amount, inc: 1, at: `data-a="gpay" data-id="${t.id}" tabindex="0" role="button"` }))].sort((x, y) => x.d.localeCompare(y.d));
  const prow = u => { const n = nd(u.d), [tg, tk] = u.inc ? ['A receber', 'ok'] : n < 0 ? [`Atrasado ${-n} dia${n < -1 ? 's' : ''}`, 'red'] : n === 0 ? ['Vence hoje', 'warn'] : [`Em ${n} dia${n > 1 ? 's' : ''}`, n <= 1 ? 'warn' : 'gray']; return `<div ${u.at} style="display:flex;align-items:center;gap:12px;padding:11px 0;border-top:1px solid #EEF0F6;cursor:pointer"><div style="width:42px;height:44px;border-radius:10px;background:#F2F3F9;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1;flex:none"><b style="font-size:15px">${dm(u.d)}</b><span style="font-size:11px;color:${MU}">${mAb(u.d.slice(0, 7))}</span></div><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(u.n)}</div><div style="font-size:13px;color:${MU};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(u.sub)}</div></div><div style="text-align:right;flex:none"><b style="font-size:14px;color:${u.inc ? OK : RED}">${u.inc ? '+' : '−'}${brl(u.v)}</b><div style="margin-top:3px">${sx.chip(tg, tk)}</div></div></div>`; };
  const n15 = up.filter(u => nd(u.d) <= 15).length, prox = sx.card(sx.ch('Próximos pagamentos', n15 ? `${n15} nos próximos 15 dias` : 'nada nos próximos 15 dias', lnk('Ver todos', 'payments')) + (up.slice(0, 4).map(prow).join('') || `<p style="font-size:14px;color:${MU}">Nenhum pagamento em aberto.</p>`), 'flex:1;min-width:0');
  // gastos por categoria
  const wkChart = () => { const wk = [0, 0, 0, 0, 0], lb = ['1–7', '8–14', '15–21', '22–28', '29+'], mx = Math.max(...(l.filter(t => t.type === 'expense').forEach(t => { wk[Math.min(4, Math.floor((+t.date.slice(8) - 1) / 7))] += amt(t); }), wk)), kf = v => v ? 'R$ ' + (v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + ' mil' : Math.round(v)) : '—', top = wk.indexOf(mx);
    return `<div style="margin-top:14px;padding-top:14px;border-top:1px solid #EEF0F6"><div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px"><b style="font-size:14px">Gastos por semana</b><span style="font-size:13px;color:${MU}">${mx ? `mais cara: dias ${lb[top]}` : 'sem gastos'}</span></div><div style="display:flex;gap:10px;align-items:flex-end;height:92px">${wk.map((v, i) => `<div ${v ? `data-a="gwk" data-id="${i}" tabindex="0" role="button" title="Ver os dias ${lb[i]}"` : ''} style="flex:1;min-width:0;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;${v ? 'cursor:pointer' : ''}"><span style="font-size:11px;color:${MU};white-space:nowrap">${kf(v)}</span><i style="display:block;width:100%;max-width:44px;height:${v ? Math.max(6, Math.round(v / mx * 46)) : 4}px;border-radius:6px;background:${v && v === mx ? ACC : v ? ACCBG : '#EEF0F6'}"></i><span style="font-size:11.5px;color:${MU}">${lb[i]}</span></div>`).join('')}</div></div>`; };
  const PAL = [V, G, A, B, R, '#94A3B8']; let cs = Object.entries(by).sort((x, y) => y[1] - x[1]).map(([id, v], i) => ({ id, n: cat(id).name, v, c: cat(id).color || PAL[i % PAL.length] })); if (cs.length > 5) cs = [...cs.slice(0, 4), { id: '', n: 'Outros', v: cs.slice(4).reduce((q, x) => q + x.v, 0), c: '#94A3B8' }];
  const catC = sx.card(sx.ch('Gastos por categoria', FULL[+S.month.slice(5) - 1]) + (cs.length ? `<div style="display:flex;gap:20px;align-items:center">${sx.donut(cs.map(x => [x.n, x.v, x.c]), 104, ['Total', fm(des)])}<div style="flex:1;min-width:0">${cs.map(x => `<div ${x.id ? `data-a="cat" data-c="${x.id}" tabindex="0" role="button"` : ''} style="display:flex;align-items:center;gap:10px;padding:3px 0;font-size:14px;${x.id ? 'cursor:pointer' : ''}">${sx.dot(x.c)}<span style="flex:1;min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.n)}</span><span style="display:block;font-size:12.5px;color:${MU}">${Math.round(x.v / des * 100)}%</span></span><b style="white-space:nowrap">R$ ${fm(x.v)}</b></div>`).join('')}</div></div>` : `<p style="font-size:14px;color:${MU}">Sem despesas neste mês.</p>`) + (cs.length ? wkChart() : ''), 'flex:1;min-width:0');
  // mapa de calor
  const Y = +S.month.slice(0, 4), Mo = +S.month.slice(5), dim = new Date(Y, Mo, 0).getDate(), dtot = Array.from({ length: dim }, (_, i) => sumBy(l.filter(t => t.type === 'expense' && +t.date.slice(8) === i + 1), amt)), dmax = Math.max(...dtot, 0), dtop = dtot.indexOf(dmax), HC = ['#EEF0F6', '#E3DAFF', '#C2AEFF', '#7656FF', '#5B3FF5'];
  const off = new Date(Y, Mo - 1, 1).getDay(), cell = (v, i) => { const lv = v ? Math.max(1, Math.min(4, Math.ceil(v / dmax * 4))) : 0, dd = `${S.month}-${String(i + 1).padStart(2, '0')}`; return `<button type="button" data-a="day" data-id="${dd}" title="dia ${i + 1} · ${brl(v)}" aria-label="dia ${i + 1}: ${brl(v)}" style="aspect-ratio:1;border-radius:8px;border:0;padding:7px 0 0 9px;text-align:left;font-size:12px;font-weight:600;cursor:pointer;color:${lv >= 3 ? '#fff' : lv === 2 ? sx.C.TX : MU};background:${HC[lv]};${dd === hoje ? `box-shadow:inset 0 0 0 2px ${sx.C.ACC}` : ''}">${i + 1}</button>`; };
  const heat = sx.card(sx.ch('Mapa de calor de gastos', FULL[Mo - 1]) + `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:5px">${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map(x => `<span style="text-align:center;font-size:12px;font-weight:600;color:${MU};padding-bottom:3px">${x}</span>`).join('')}${'<span></span>'.repeat(off)}${dtot.map(cell).join('')}</div><div style="font-size:13px;color:${MU};margin-top:12px">${dmax > 0 ? `Dia mais caro: ${String(dtop + 1).padStart(2, '0')} (${brl(dmax)})` : 'Sem despesas neste mês.'}</div>`, 'flex:1;min-width:0');
  const g = (c, st = '') => `<div style="display:flex;gap:16px;margin-top:16px;${st}">${c}</div>`;
  $('#view').innerHTML = sx.pageHead(`Resumo de ${FULL[Mo - 1]}`, `Atualizado agora · ${pend} ${pend === 1 ? 'pagamento' : 'pagamentos'} em aberto`, sx.btn('Exportar', 'sec', 'down', 'md', '', 'data-a="xlsx" data-id="mes"')) + kpis + g(bars + evo) + g(poup + objC + lim) + g(prox + catC + heat);
  const kf = v => Math.abs(v) >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0).replace('.', ',') + ' mil' : String(Math.round(v)), GR = '#E9ECF4', tk = { color: MU, font: { size: 11 } };
  mk('dwb', { type: 'bar', data: { labels: MX.map(mAb), datasets: [{ label: 'Entradas', data: ent, backgroundColor: G, borderRadius: 5, maxBarThickness: 24 }, { label: 'Saídas', data: sai, backgroundColor: R, borderRadius: 5, maxBarThickness: 24 }] },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: tip(c => ` ${c.dataset.label}: ${brl(c.parsed.y)}`) }, scales: { x: { grid: { display: false }, ticks: { ...tk, font: { size: 12 } } }, y: { beginAtZero: true, grid: { color: GR }, border: { display: false }, ticks: { ...tk, callback: kf, maxTicksLimit: 5 }, afterFit: s => { s.width = 40; } } } } }, i => monthDetail(MX[i]));
  mk('dwn', { type: 'line', data: { labels: ns.map(x => mAb(x.m)), datasets: [{ label: 'Patrimônio', data: ns.map(x => x.v), borderColor: V, borderWidth: 2.5, tension: .35, fill: true, backgroundColor: c => { const ar = c.chart.chartArea; if (!ar) return 'transparent'; const gr = c.chart.ctx.createLinearGradient(0, ar.top, 0, ar.bottom); gr.addColorStop(0, isWide() ? sx.C.V + '40' : 'rgba(124,92,255,.25)'); gr.addColorStop(1, isWide() ? sx.C.V + '00' : 'rgba(124,92,255,0)'); return gr; }, pointRadius: c => c.dataIndex === ns.length - 1 ? 5 : 0, pointHoverRadius: 5, pointBackgroundColor: '#fff', pointBorderColor: V, pointBorderWidth: 2.5 }] },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, layout: { padding: { right: 8 } }, plugins: { legend: { display: false }, tooltip: tip(c => ` Patrimônio: ${brl(c.parsed.y)}`) }, scales: { x: { grid: { display: false }, ticks: { ...tk, maxTicksLimit: 12, maxRotation: 0 } }, y: { grid: { color: GR }, border: { display: false }, ticks: { display: false, maxTicksLimit: 4 }, afterFit: s => { s.width = 8; } } } } });
}
function dashboard() {
  const year = S.month.slice(0, 4), pm = MN(2)[0], l = inMonthR(S.month), pl = inMonthR(pm), M12 = MN(12), M6 = MN(6), DIA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const rec = sum(l, 'income'), des = sum(l, 'expense'), saldo = S.acc.reduce((s, a) => s + balC(a), 0), prevS = S.acc.reduce((s, a) => s + balC(a, pm + '-31'), 0);
  const f1 = v => v.toFixed(1).replace('.', ','), pct = (a, b) => b > 0 ? Math.max(0, Math.min(100, Math.round(a / b * 100))) : 0, kf = v => Math.abs(v) >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0).replace('.', ',') + 'K' : v;
  const chg = (c, p, inv) => { if (!p) return '<span class="text-neutral-500">sem mês anterior</span>'; const x = (c - p) / Math.abs(p) * 100, g = (x >= 0) !== inv; return `<span class="${g ? 'text-emerald-400' : 'text-rose-400'}">${x >= 0 ? '▲' : '▼'} ${f1(Math.abs(x))}%</span> <span class="text-neutral-500">vs. mês anterior</span>`; };
  const spark = (v, c) => { const mx = Math.max(...v, 1), mn = Math.min(...v, 0), r = mx - mn || 1, p = v.map((x, i) => `${i / (v.length - 1) * 100},${28 - (x - mn) / r * 26}`).join(' '); return `<svg viewBox="0 0 100 30" preserveAspectRatio="none" class="w-full h-10 mt-2"><polygon points="0,30 ${p} 100,30" fill="${c}" fill-opacity=".18"/><polyline points="${p}" fill="none" stroke="${c}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`; };
  const ser = f => M6.map(m => f(inMonthR(m))); let r0 = 0; const cum = ser(x => sum(x, 'income') - sum(x, 'expense')).map(v => r0 += v);
  const stat = (lb, v, d, s, c, go, t) => `<div data-a="kpi" data-id="${go === 'transfers' ? 'saldo' : 'mes'}" class="card k cursor-pointer hover:border-indigo-500"><p class="text-xs text-neutral-400">${lb}</p><p class="text-2xl font-bold mt-1">${brl(v)}</p><p class="text-[11px] mt-1">${d}</p>${spark(s, c)}</div>`;
  const hh = (t, x = '') => `<div class="flex items-center justify-between mb-3 gap-2"><h3 class="font-semibold text-sm">${t}</h3>${x}</div>`;
  const by = {}; l.filter(t => t.type === 'expense').forEach(t => by[t.categoryId] = (by[t.categoryId] || 0) + t.amount);
  let top = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ id, n: cat(id).name, v, c: cat(id).color }));
  if (top.length > 5) top = [...top.slice(0, 4), { id: '', n: 'Outras', v: top.slice(4).reduce((s, x) => s + x.v, 0), c: '#78716c' }];
  const pby = {}; pl.filter(t => t.type === 'expense').forEach(t => pby[t.categoryId] = (pby[t.categoryId] || 0) + t.amount);
  const cs = S.card.map(c => ({ c, u: used(c), v: cv(c), f: cv(c).f })).sort((a, b) => b.f - a.f), cp = cs[0];
  const rings = S.goal.length ? S.goal.slice(0, 4).map(g => [g.categoryId, pct(by[g.categoryId] || 0, g.limit)]) : top.filter(x => x.id).slice(0, 4).map(x => [x.id, pct(x.v, des)]);
  const ring = ([id, p]) => { const c = cat(id), r = 28, L = 2 * Math.PI * r; return `<button data-a="cat" data-c="${id}" class="flex flex-col items-center gap-1"><div class="relative w-16 h-16"><svg viewBox="0 0 72 72" class="w-16 h-16 -rotate-90"><circle cx="36" cy="36" r="${r}" fill="none" stroke-width="7" class="stroke-slate-200 dark:stroke-bg3"/><circle cx="36" cy="36" r="${r}" fill="none" stroke-width="7" stroke-linecap="round" stroke="${c.color}" stroke-dasharray="${L * p / 100} ${L}"/></svg><span class="absolute inset-0 flex items-center justify-center text-xs font-semibold">${p}%</span></div><span class="text-[11px] text-neutral-400 truncate max-w-[72px]">${esc(c.name)}</span>${pby[id] ? `<span class="text-[10px] ${(by[id] || 0) > pby[id] ? 'text-rose-400' : 'text-emerald-400'}">${(by[id] || 0) > pby[id] ? '▲' : '▼'} ${f1(Math.abs(((by[id] || 0) / pby[id] - 1) * 100))}%</span>` : ''}</button>`; };
  const rt = S.tx.filter(t => t.status !== 'pending' || t.cardId).sort(byDesc).slice(0, 5).map(t => { const c = t.type === 'transfer' ? { icon: ic('swap', 'w-5 h-5'), color: '#64748b' } : cat(t.categoryId), col = t.type === 'income' ? 'text-emerald-400' : t.type === 'expense' ? 'text-rose-400' : 'text-neutral-400', sg = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
    return `<div data-a="edit-tx" data-id="${t.id}" class="flex items-center gap-3 py-2 cursor-pointer"><span class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style="background:${c.color}26">${c.icon}</span><div class="flex-1 min-w-0"><p class="text-sm truncate">${esc(t.description)}</p><p class="text-[11px] text-neutral-500">${fdate(t.date)}</p></div><b class="text-sm ${col}">${sg}${brl(t.amount)}</b></div>`; }).join('');
  const al = CLS.map(n => [n, S.hold.filter(h => h.cls === n).reduce((s, h) => s + hv(h), 0)]).filter(x => x[1] > 0), alMax = Math.max(...al.map(x => x[1]), 1);
  const wk = [Array(7).fill(0), Array(7).fill(0)]; l.forEach(t => { const d = new Date(t.date + 'T12:00:00').getDay(); if (t.type === 'income') wk[0][d] += t.amount; else if (t.type === 'expense') wk[1][d] += t.amount; });
  const ym = M12.map(m => inMonthR(m)), dot = (c, n) => `<span class="flex items-center gap-1 text-[11px] text-neutral-400"><span class="w-2 h-2 rounded-full" style="background:${c}"></span>${n}</span>`;
  $('#view').innerHTML = homeD(top, des) + devBanner() + `<div class="dash2"><div class="col">
   <div class="g2">${poupWide()}</div>
   ${objHome()}
   <div class="g2">${stat('Saldo em contas', saldo, chg(saldo, prevS) + `<br><span class="text-neutral-400">Patrimônio:</span> <b>${brl(saldo + sumBy(S.hold, hv))}</b>`, cum, TH('i5'), 'transfers')}${stat('Despesas do mês', des, chg(des, sum(pl, 'expense'), true), ser(x => sum(x, 'expense')), TH('sec'), 'transactions', 'expense')}</div>
   <div>${contasSection()}</div>
   <div class="g2"><div class="card">${hh('Receitas e despesas', `<div class="flex gap-3">${dot(TH('i5'), 'Receitas')}${dot(TH('sec'), 'Despesas')}</div>`)}<div class="h-52"><canvas id="ds"></canvas></div></div><div class="card">${hh('Parâmetros de gasto', `<span class="text-xs text-neutral-400">${S.goal.length ? '% da meta' : '% das despesas'}</span>`)}<div class="flex flex-wrap justify-around gap-3 py-2">${rings.map(ring).join('')}<button data-a="new-goal" class="flex flex-col items-center gap-1"><span class="w-16 h-16 rounded-full border border-dashed border-slate-400 flex items-center justify-center text-neutral-400">${ic('plus', 'w-5 h-5')}</span><span class="text-[11px] text-neutral-400">nova meta</span></button></div></div></div>
   <div class="g2"><div class="card">${periodCard()}</div><div class="card">${hh('Mapa de calor de gastos', `<span class="text-xs text-neutral-400">${ml(S.month)}</span>`)}${heatTile()}</div></div>
  </div><div class="col side">
   <div class="card">${hh('Cartões ativos', `<button data-a="nav" data-id="cards" class="text-xs text-indigo-400">ver todos</button>`)}${cp ? `<div data-a="card" data-id="${cp.c.id}" class="cursor-pointer rounded-xl p-4 text-white" style="background:${cardBg(cp.c)}"><div class="flex justify-between items-center text-xs opacity-90"><span class="font-semibold">${esc(cp.c.name)}</span>${cp.f > .005 ? '<span class="text-[10px] px-2 py-0.5 rounded-full" style="background:rgba(255,255,255,.25)">Maior fatura</span>' : ic('card', 'w-5 h-5')}</div><p class="text-[11px] opacity-70 mt-4">Fatura ${ml(cp.v.m)}</p><p class="text-xl font-bold">${brl(cp.f)}</p><div class="flex justify-between text-[11px] opacity-80 mt-3"><span>Limite usado ${pct(cp.u, cp.c.limit)}%</span><span>vence ${fdate(cp.v.due).slice(0, 5)}</span></div></div>${cs.slice(1, 3).map(x => `<div data-a="card" data-id="${x.c.id}" class="flex justify-between text-xs mt-2 cursor-pointer"><span class="text-neutral-400">${esc(x.c.name)}</span><b>${brl(x.f)}</b></div>`).join('')}` : `<p class="text-sm text-neutral-500">Nenhum cartão cadastrado.</p><button data-a="new-card" class="btn mt-3 !py-1 text-xs">Cadastrar cartão</button>`}</div>
   <div class="card">${hh('Categorias', `<span class="text-xs text-neutral-400">${ml(S.month)}</span>`)}${top.length ? `<div class="relative h-32"><canvas id="ct"></canvas><div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none"><b class="text-sm">${brl(des)}</b><span class="text-[10px] text-neutral-400">despesas</span></div></div><div class="mt-2 space-y-1">${top.map(x => `<div data-a="cat" data-c="${x.id}" class="flex items-center gap-2 text-xs cursor-pointer"><span class="w-2 h-2 rounded-full" style="background:${x.c}"></span><span class="flex-1 truncate">${esc(x.n)}</span><b>${pct(x.v, des)}%</b></div>`).join('')}</div>` : '<p class="text-sm text-neutral-500">Sem despesas neste mês.</p>'}</div>
   <div class="card">${hh('Transações', `<button data-a="nav" data-id="transactions" class="text-xs text-indigo-400">ver todas</button>`)}${rt || '<p class="text-sm text-neutral-500">Sem transações.</p>'}</div>
   <div class="card">${hh('Investimentos', `<button data-a="nav" data-id="investments" class="text-xs text-indigo-400">abrir</button>`)}${al.map(x => `<div class="mb-3"><div class="flex justify-between text-xs mb-1"><span>${x[0]}</span><b>${brl(x[1])}</b></div><div class="h-1.5 rounded-full bg-slate-200 dark:bg-bg3"><div class="h-1.5 rounded-full bg-indigo-500" style="width:${x[1] / alMax * 100}%"></div></div></div>`).join('') || '<p class="text-sm text-neutral-500">Cadastre ativos em Investimentos.</p>'}</div>
  </div></div>`;
  S.dd?.(); S.dd = null; periodChart();
  if (top.length) mk('ct', { type: 'doughnut', data: { labels: top.map(x => x.n), datasets: [{ data: top.map(x => x.v), backgroundColor: top.map(x => x.c), borderWidth: 0 }] }, options: { maintainAspectRatio: false, cutout: '72%', plugins: { legend: { display: false }, tooltip: tip(c => ` ${c.label}: ${brl(c.parsed)}`) }, onClick: (e, el) => { if (el.length) catDetail(top[el[0].index].id); } } });
  mk('ds', { type: 'bar', data: { labels: M12.map(ml), datasets: [{ label: 'Receitas', data: ym.map(x => sum(x, 'income')), backgroundColor: TH('i5'), borderRadius: 4 }, { label: 'Despesas', data: ym.map(x => sum(x, 'expense')), backgroundColor: TH('sec'), borderRadius: 4 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: tip(c => ` ${c.dataset.label}: ${brl(c.parsed.y)}`) }, scales: { x: { ticks: { maxRotation: 0, autoSkip: false, callback(v) { return String(this.getLabelForValue(v)).split('/')[0].slice(0, 3); } } }, y: { ticks: { callback: kf } } }, onClick: (e, el) => { if (el.length) monthDetail(M12[el[0].index]); } } });
  mk('wk', { type: 'bar', data: { labels: DIA, datasets: [{ label: 'Receitas', data: wk[0], backgroundColor: TH('i5') }, { label: 'Despesas', data: wk[1], backgroundColor: TH('sec') }] },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: true, position: 'top', align: 'end', labels: { boxWidth: 8, boxHeight: 8, usePointStyle: true, font: { size: 10 } } }, tooltip: tip(c => ` ${c.dataset.label}: ${brl(c.parsed.y)}`) }, scales: { y: { ticks: { callback: kf } } } } });
}

const nq = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pl = n => `${n} lançamento${n === 1 ? '' : 's'}`;
const bbar = (n, tot, extra = '') => `<div class="bbar card"><div class="flex items-center justify-between"><b class="text-sm">${n} selecionado(s)</b><button data-a="pall" class="text-sm font-semibold" style="color:rgb(var(--v4));min-height:36px;padding:0 4px">${n && n === tot ? 'Limpar seleção' : `Selecionar todos (${tot})`}</button></div>${extra}<div class="bbar-g"><button data-a="pbulk" class="btn ${extra ? '' : 'btn-p'}">Editar</button><button data-a="pdel" class="btn" style="color:#fb7185;border-color:rgba(244,63,94,.5)">Excluir</button><button data-a="psel" class="btn">Cancelar</button></div></div>`;
const serTag = t => { if (!t.groupId) return ''; const l = S.tx.filter(x => x.groupId === t.groupId).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)); return ` <span class="shrink-0 text-[10px] px-1.5 py-0.5 rounded-full align-middle" style="background:rgb(var(--v5)/.2);color:rgb(var(--v4))" title="Lançamento de série (parcelas/recorrência)">↻ ${l.findIndex(x => x.id === t.id) + 1}/${l.length}</span>`; };
const fok = (t, qk, ck) => (!S.frec || t.groupId) && (!S[qk] || nq(t.description).includes(nq(S[qk]))) && (!S[ck] || t.categoryId === S[ck]);
// Barra de busca por descrição + filtro de categoria (estado em S[qk] e S[ck]); serve às abas Transações e Pagamentos.
const fbar = (qk, ck) => { const cur = S[ck] ? cat(S[ck]).name : 'Todas as categorias', open = S.fcOpen === ck, it = (id, n, c) => `<button data-a="fcpick" data-k="${ck}" data-id="${id}" class="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-white/10 ${S[ck] === id ? 'text-violet-400 font-semibold' : ''}">${c ? `<span class="inline-block w-2 h-2 rounded-full mr-2" style="background:${c}"></span>` : ''}${esc(n)}</button>`, g = (t, l) => `<p class="px-3 pt-2 text-[10px] uppercase tracking-wide text-neutral-500">${l}</p>${S.cat.filter(c => c.type === t).map(c => it(c.id, c.name, c.color)).join('')}`;
  return `<div class="flex flex-wrap gap-2 items-center mb-3"><input id="fq" data-k="${qk}" value="${esc(S[qk] || '')}" placeholder="Buscar descrição…" autocomplete="off" class="inp" style="flex:1 1 9rem;width:auto;min-width:0"><div id="fcw" class="relative" style="flex:1 1 9rem;max-width:14rem"><button data-a="fcopen" data-k="${ck}" class="inp text-left flex items-center justify-between gap-2" style="width:100%"><span class="truncate">${esc(cur)}</span><span class="text-neutral-400 text-xs">▾</span></button>${open ? `<div class="absolute right-0 z-30 mt-1 w-56 max-w-[80vw] p-1 rounded-xl border border-white/10 shadow-xl overflow-y-auto" style="max-height:16rem;background:#15131f">${it('', 'Todas as categorias')}${g('expense', 'Despesas')}${g('income', 'Receitas')}</div>` : ''}</div></div>`; };
function txRow(t, mode) {
  const tr = t.type === 'transfer', c = tr ? { icon: ic('swap', 'w-5 h-5'), color: '#64748b', name: 'Transferência' } : cat(t.categoryId), paid = t.status === 'paid';
  const col = t.type === 'income' ? 'text-emerald-600' : t.type === 'expense' ? 'text-rose-600' : 'text-slate-500';
  const sign = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
  return `<div class="card !p-3 flex items-center gap-3">${mode ? `<input type="checkbox" data-a="ptog" data-id="${t.id}" ${S.sel?.has(t.id) ? 'checked' : ''} class="w-5 h-5 shrink-0 accent-violet-500">` : ''}
    <div class="w-10 h-10 rounded-full flex items-center justify-center text-lg shrink-0" style="background:${c.color}22">${c.icon}</div>
    <div data-a="${mode ? 'ptog' : 'edit-tx'}" data-id="${t.id}" class="min-w-0 flex-1 cursor-pointer self-stretch flex flex-col justify-center"><p class="font-medium flex items-center gap-1 min-w-0"><span class="truncate">${esc(t.description)}</span>${serTag(t)}</p>
      <p class="text-xs text-slate-500 truncate">${fdate(t.date)} · ${esc(c.name)} · ${esc(t.cardId && !tr ? cardName(t.cardId) : accName(t.accountId))}${tr ? ' → ' + esc(t.cardId ? cardName(t.cardId) : t.invest ? 'Investimentos' : accName(t.toAccountId)) : ''}</p></div>
    <div class="text-right"><p class="font-semibold ${col}">${sign}${brl(t.amount)}</p>
      ${mode ? '' : `<button data-a="toggle" data-id="${t.id}" style="min-height:32px;padding:.2rem .7rem" class="text-xs rounded-full ${paid ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">${paid ? 'Pago' : 'Pendente'}</button>`}</div>
    ${mode ? '' : `<button data-a="del-tx" data-id="${t.id}" aria-label="Excluir" class="shrink-0 flex items-center justify-center text-neutral-400" style="width:44px;height:44px;margin-right:-.4rem">${ic('trash', 'w-4 h-4')}</button>`}</div>`;
}

function txWide() { // Transações no desktop, igual ao design "Nostos · Desktop SaaS"
  const { MU, TX, ACC, ACCBG, OK, RED, WARN, BD } = sx.C, FULL = MESF.map(x => x.toLowerCase());
  const lb = (S.allm ? S.tx : inMonth(S.month)).filter(t => (!S.facc || t.accountId === S.facc || t.toAccountId === S.facc) && fok(t, 'q', 'fcat')).sort(byDesc), l = lb.filter(t => (!S.ftype || t.type === S.ftype) && (!S.fpend || t.status === 'pending'));
  const sel = (S.sel ||= new Set()); S.pids = l.map(t => t.id); for (const id of [...sel]) if (!S.pids.includes(id)) sel.delete(id);
  const sig = [S.month, S.allm, S.ftype, S.facc, S.fcat, S.q, S.frec, S.tv, S.fpend].join('|'); if (S.tsig !== sig) { S.tsig = sig; S.tpg = 0; } const PS = 10, flat = (S.tv || 'lista') === 'lista', pages = Math.max(1, Math.ceil(l.length / PS)); S.tpg = Math.min(S.tpg || 0, pages - 1);
  const ts = l.find(t => t.id === S.txSel); if (S.txSel && !ts) S.txSel = '';
  const pend = lb.filter(t => t.status === 'pending'), rec = sum(lb, 'income'), des = sum(lb, 'expense'), mes = S.allm ? 'todos os meses' : FULL[+S.month.slice(5) - 1];
  const kb = (a, b, c, id, on) => `<button type="button" data-a="kpf" data-id="${id}" aria-pressed="${on}" style="flex:1;min-width:0;text-align:left;cursor:pointer;border-radius:14px;padding:${on ? 13 : 14}px ${on ? 15 : 16}px;${on ? `border:2px solid ${ACC};background:${ACCBG}66` : `border:1px solid ${BD};background:#fff`};font-family:inherit;color:${TX}"><div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;color:${MU};height:22px"><span>${a}</span>${on ? sx.chip('Filtrando', 'acc') : ''}</div><div style="font-size:22px;font-weight:800;color:${c};margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${b}</div></button>`;
  const kp = `<div style="display:flex;gap:16px">${kb('Todas', `${lb.length} ${lb.length === 1 ? 'lançamento' : 'lançamentos'}`, TX, 'all', !S.ftype && !S.fpend)}${kb('Entradas', brl(rec), OK, 'income', S.ftype === 'income' && !S.fpend)}${kb('Saídas', brl(des), RED, 'expense', S.ftype === 'expense' && !S.fpend)}${kb('Pendentes', `${pend.length} · ${brl(sumBy(pend, amt))}`, WARN, 'pend', !!S.fpend)}</div>`;
  const fsel = (k, lbl, list) => { const on = S[k], nm = on ? list.find(o => o[0] === on)?.[1] : ''; return `<button type="button" data-a="fpop" data-id="${k}" aria-label="${lbl}" style="display:inline-flex;align-items:center;justify-content:center;gap:8px;height:40px;padding:0 14px;border-radius:10px;font-size:14px;font-weight:600;white-space:nowrap;cursor:pointer;font-family:inherit;background:${on ? ACCBG : '#fff'};color:${on ? ACC : TX};border:1px solid ${on ? ACC : BD}">${sx.ic('filter', 16)}${esc(nm || lbl)}</button>`; };
  const sb = `<span style="position:relative;display:inline-block;width:300px;flex:none"><span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:#8A91AB;display:flex">${sx.ic('search', 16)}</span><input id="fq" data-k="q" value="${esc(S.q || '')}" placeholder="Buscar lançamento" autocomplete="off" style="${sx.IN};padding-left:36px"></span>`;
  const tool = `<div style="display:flex;gap:10px;align-items:center;margin:16px 0">${sb}${fsel('fcat', 'Categoria', S.cat.map(c => [c.id, c.name]))}${fsel('facc', 'Conta', S.acc.map(a => [a.id, a.name]))}${sx.btn('Todos os meses', S.allm ? 'soft' : 'sec', 'cal', 'md', '', 'data-a="allm"')}<div style="flex:1"></div>${sx.seg(['Lista', 'Por dia', 'Por categoria'], ['lista', 'dia', 'cat'].indexOf(S.tv || 'lista'), 40, i => `data-a="tview" data-id="${['lista', 'dia', 'cat'][i]}"`)}</div>`;
  const bar = sel.size ? sx.card(`<div style="display:flex;align-items:center;gap:12px"><b style="font-size:14px">${sel.size} selecionado${sel.size === 1 ? '' : 's'}</b>${sx.link(sel.size === l.length ? 'Limpar seleção' : `Selecionar todos (${l.length})`, 'data-a="pall"')}<div style="flex:1"></div>${sx.btn('Editar', 'pri', 'pencil', 'sm', '', 'data-a="pbulk"')}${sx.btn('Excluir', 'dan', 'trash', 'sm', '', 'data-a="pdel"')}${sx.btn('Cancelar', 'sec', null, 'sm', '', 'data-a="tclr"')}</div>`, 'margin-bottom:12px;', 12) : '';
  const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7), stC = t => t.status === 'paid' ? [t.type === 'income' ? 'Recebido' : 'Pago', 'ok'] : ['Pendente', 'warn'];
  const tpl = '24px 52px minmax(120px,1fr) 104px 100px 112px 92px 20px', cl = 'column-gap:12px;white-space:nowrap;';
  const serX = t => { if (!t.groupId) return ''; const q = S.tx.filter(x => x.groupId === t.groupId).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)); return ' ' + sx.chip(`↻ ${q.findIndex(x => x.id === t.id) + 1}/${q.length}`, 'acc'); };
  const row = t => { const tr = t.type === 'transfer', c = tr ? 'Transferência' : cat(t.categoryId).name, [st, sk] = stC(t), on = t.id === S.txSel, vc = t.type === 'income' ? OK : t.type === 'expense' ? RED : MU, sg = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
    return sx.tr([sx.ck(sel.has(t.id), `data-a="ptog" data-id="${t.id}"`), `<span style="color:${MU}">${dm(t.date)}</span>`, `<b style="font-weight:600">${esc(t.description)}</b>${serX(t)}`, esc(c), esc(t.cardId && !tr ? cardName(t.cardId) : accName(t.accountId)), `>` + `<b style="color:${vc}">${sg}${brl(t.amount)}</b>`, sx.chip(st, sk, true), `<span data-a="edit-tx" data-id="${t.id}" style="cursor:pointer;display:flex" title="Editar">${sx.ic('more', 16, MU)}</span>`], tpl, 48, (on ? `background:${ACCBG}55;` : '') + cl + 'cursor:pointer;', `data-a="tsel" data-id="${t.id}"`).replace(/min-width:0;/g, 'min-width:0;overflow:hidden;text-overflow:ellipsis;'); };
  const gh = (a, b) => `<div style="display:flex;justify-content:space-between;align-items:center;height:34px;padding:0 16px;background:#F7F8FC;border-bottom:1px solid #EEF0F6;font-size:12px;font-weight:600;color:${MU}"><span>${a}</span><span>${b}</span></div>`, WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  let body = '';
  if (flat) body = l.slice(S.tpg * PS, S.tpg * PS + PS).map(row).join('');
  else { const g = {}; l.forEach(t => { const k = S.tv === 'dia' ? t.date : (t.type === 'transfer' ? 'Transferência' : cat(t.categoryId).name); (g[k] ||= []).push(t); }); const net = x => x.reduce((q, t) => q + (t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0), 0), keys = Object.keys(g).sort((a, b) => S.tv === 'dia' ? b.localeCompare(a) : Math.abs(net(g[b])) - Math.abs(net(g[a])));
    body = keys.map(k => gh(S.tv === 'dia' ? `${WD[new Date(k + 'T12:00').getDay()]}, ${dm(k)}` : `${esc(k)} · ${g[k].length}`, brl(net(g[k]))) + g[k].map(row).join('')).join(''); }
  const filt = S.fpend ? 'Pendentes' : S.ftype === 'income' ? 'Entradas' : S.ftype === 'expense' ? 'Saídas' : '', shown = flat ? Math.min(PS, l.length - S.tpg * PS) : l.length;
  const pgb = flat && pages > 1 ? `<span style="display:flex;gap:6px;align-items:center"><span>Página ${S.tpg + 1} de ${pages}</span>${sx.btn('Anterior', 'sec', null, 'sm', S.tpg ? '' : 'opacity:.5;pointer-events:none', `data-a="tpg" data-id="${S.tpg - 1}"`)}${sx.btn('Próxima', 'sec', null, 'sm', S.tpg < pages - 1 ? '' : 'opacity:.5;pointer-events:none', `data-a="tpg" data-id="${S.tpg + 1}"`)}</span>` : '';
  const tableT = `<div style="background:#fff;border:1px solid ${BD};border-radius:14px;overflow:hidden;flex:1;min-width:0">${sx.th(['', 'Data', 'Descrição', 'Categoria', 'Conta', '>Valor', 'Status', ''], tpl, cl)}${body || `<p style="margin:0;padding:24px 16px;font-size:14px;color:${MU}">Nenhuma transação com estes filtros.</p>`}<div style="display:flex;justify-content:space-between;align-items:center;min-height:48px;padding:0 16px;font-size:13px;color:${MU}"><span>${shown} de ${l.length} ${l.length === 1 ? 'lançamento' : 'lançamentos'}${filt ? ` · filtro: ${filt}` : ''}</span>${pgb}</div></div>`;
  const table = l.length ? tableT : sx.card(sx.empty('list', filt ? 'Nenhuma transação com estes filtros' : `Nenhuma transação em ${FULLM[+S.month.slice(5) - 1].toLowerCase()}`, filt ? 'Tire algum filtro para ver os lançamentos.' : 'Registre a primeira para ver o resumo do mês.', sx.btn('Nova transação', 'pri', 'plus', 'md', '', 'data-a="new-tx"')), 'flex:1;min-width:0;min-height:290px;display:flex;align-items:center;justify-content:center', 24);
  const insp = !ts ? '' : (() => { const tr = ts.type === 'transfer', c = tr ? 'Transferência' : cat(ts.categoryId).name, [st, sk] = stC(ts), vc = ts.type === 'income' ? OK : ts.type === 'expense' ? RED : TX, sg = ts.type === 'income' ? '+' : ts.type === 'expense' ? '−' : '', rw = (a, b) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:11px 0;border-top:1px solid #EEF0F6;font-size:14px"><span style="color:${MU}">${a}</span><b style="text-align:right">${b}</b></div>`, fm = ts.cardId && !tr ? FULL[+fMonth(ts, S.card.find(x => x.id === ts.cardId) || {}).slice(5) - 1] : '';
    return sx.card(`<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:16px">Detalhe</b>${sx.ibtn('x', 'Fechar', '', `data-a="tsel" data-id="${ts.id}"`)}</div><div style="margin:14px 0 6px">${sx.chip(st, sk, true)}</div><div style="font-size:28px;font-weight:800;color:${vc};letter-spacing:-.02em">${sg}${brl(ts.amount)}</div><div style="font-size:14px;margin:2px 0 14px">${esc(ts.description)}${serX(ts)}</div>` + rw('Data', fdate(ts.date)) + rw('Categoria', esc(c)) + rw(tr ? 'Origem' : ts.cardId ? 'Cartão' : 'Conta', esc(ts.cardId && !tr ? cardName(ts.cardId) : accName(ts.accountId))) + (tr ? rw('Destino', esc(ts.cardId ? cardName(ts.cardId) : accName(ts.toAccountId))) : '') + (fm ? rw('Fatura', fm) : '') + rw('Recorrência', ts.groupId ? 'Sim' : 'Não') + (ts.split ? rw('Dividida', 'Com ' + esc(ts._p ? myName() : ptName())) : '') + (ts.receipt ? rw('Anexo', `<span data-a="rcview" data-id="${ts.id}" style="color:${ACC};cursor:pointer;text-decoration:underline">Ver comprovante</span>`) : '') + `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px">${sx.btn(ts.status === 'paid' ? 'Marcar pendente' : ts.type === 'income' ? 'Marcar recebido' : 'Marcar pago', ts.status === 'paid' ? 'sec' : 'pri', 'check', 'md', 'flex:1 1 100%;padding:0 10px', `data-a="toggle" data-id="${ts.id}"`)}${sx.btn('Editar', 'sec', 'pencil', 'md', 'flex:1', `data-a="edit-tx" data-id="${ts.id}"`)}${sx.ibtn('trash', 'Excluir', `color:${RED}`, `data-a="del-tx" data-id="${ts.id}"`)}</div>`, 'width:300px;flex:none;position:sticky;top:80px;'); })();
  $('#view').innerHTML = sx.pageHead('Transações', `Todos os lançamentos de ${mes}`, sx.btn('Recorrentes', S.frec ? 'soft' : 'sec', 'refresh', 'md', '', 'data-a="frec"') + sx.btn('Importar', 'sec', 'down', 'md', '', 'data-a="import-json"')) + kp + tool + bar + `<div style="display:flex;gap:16px;align-items:flex-start">${table}${insp}</div>`;
}

function txTable(l, mode) { // computador: lista em tabela
  const th = (t, a = '') => `<span class="${a}">${t}</span>`, g = '40px 64px minmax(0,1fr) 140px 120px 120px 90px';
  const row = t => { const tr = t.type === 'transfer', c = tr ? { name: 'Transferência' } : cat(t.categoryId), paid = t.status === 'paid', col = t.type === 'income' ? 'text-emerald-400' : t.type === 'expense' ? 'text-rose-400' : 'text-neutral-400', sg = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '', on = S.sel?.has(t.id);
    return `<div class="items-center border-t border-slate-200 dark:border-bd0" style="display:grid;grid-template-columns:${g};min-height:48px;padding:0 12px;${on || S.txSel === t.id ? 'background:rgb(var(--v5)/.12)' : ''}"><span>${mode ? `<input type="checkbox" data-a="ptog" data-id="${t.id}" ${on ? 'checked' : ''}>` : ''}</span><span class="text-neutral-400 text-xs">${fdate(t.date).replace(/\/(\d\d)(\d\d)$/, '/$2')}</span><span data-a="${mode ? 'ptog' : 'tsel'}" data-id="${t.id}" class="font-medium cursor-pointer self-stretch flex items-center min-w-0"><span class="shrink-0 inline-flex items-center justify-center" style="width:30px;height:30px;border-radius:9px;margin-right:10px;background:${(tr ? '#64748b' : cat(t.categoryId).color)}26">${tr ? ic('swap', 'w-4 h-4') : cat(t.categoryId).icon}</span><span class="truncate">${esc(t.description)}${serTag(t)}</span></span><span class="text-neutral-400 truncate">${esc(c.name)}</span><span class="text-neutral-400 truncate">${esc(t.cardId && !tr ? cardName(t.cardId) : accName(t.accountId))}</span><b class="text-right ${col}">${sg}${brl(t.amount)}</b><span class="text-right"><button ${mode ? '' : `data-a="toggle" data-id="${t.id}"`} class="text-xs font-semibold" style="padding:3px 9px;border-radius:99px;${paid ? 'color:#34d399;background:#34d39922' : 'color:#fbbf24;background:#fbbf2422'}">${paid ? 'Pago' : 'Pendente'}</button></span></div>`; };
  const tb = `<div class="card !p-0 overflow-hidden"><div class="text-xs text-neutral-400 items-center" style="display:grid;grid-template-columns:${g};height:40px;padding:0 12px"><span></span>${th('Data')}${th('Descrição')}${th('Categoria')}${th('Conta')}${th('Valor', 'text-right')}${th('Status', 'text-right')}</div>${l.map(row).join('')}<div class="flex justify-between items-center text-xs text-neutral-400 border-t border-slate-200 dark:border-bd0" style="min-height:44px;padding:0 16px"><span>${l.length} ${l.length === 1 ? 'transação' : 'transações'}</span><span>Entradas <b class="text-emerald-400">${brl(sum(l, 'income'))}</b> · Saídas <b class="text-rose-400">${brl(sum(l, 'expense'))}</b></span></div></div>`;
  const ts = l.find(t => t.id === S.txSel);
  const insp = !ts || mode ? '' : (() => { const tr = ts.type === 'transfer', c = tr ? { name: 'Transferência' } : cat(ts.categoryId), col = ts.type === 'income' ? 'text-emerald-400' : ts.type === 'expense' ? 'text-rose-400' : 'text-neutral-400', sg = ts.type === 'income' ? '+' : ts.type === 'expense' ? '−' : '', paid = ts.status === 'paid',
    rw = (k, v) => `<div class="flex justify-between border-b border-slate-200 dark:border-bd0 text-sm" style="padding:11px 0"><span class="text-neutral-400">${k}</span><b style="font-weight:600;text-align:right">${v}</b></div>`;
    return `<aside class="card" style="width:340px;flex:none;display:block;padding:20px;position:sticky;top:80px"><div class="flex justify-between items-center"><span class="text-sm text-neutral-400">Detalhe da transação</span><button data-a="tsel" data-id="" aria-label="Fechar" class="text-neutral-400" style="width:32px;height:32px">${ic('x', 'w-4 h-4')}</button></div>
     <span class="text-xs font-semibold" style="display:inline-block;margin-top:12px;padding:3px 9px;border-radius:99px;${paid ? 'color:#34d399;background:#34d39922' : 'color:#fbbf24;background:#fbbf2422'}">${paid ? (ts.type === 'income' ? 'Recebido' : 'Pago') : 'Pendente'}</span>
     <p class="${col}" style="font-size:30px;font-weight:800;letter-spacing:-.02em;margin:8px 0 2px">${sg}${brl(ts.amount)}</p><p style="font-size:15px;font-weight:600">${esc(ts.description)}${serTag(ts)}</p>
     <div style="margin-top:14px;border-top:1px solid rgb(var(--bd0))">${rw('Data', fdate(ts.date))}${rw('Categoria', esc(c.name))}${rw(tr ? 'Origem' : ts.cardId ? 'Cartão' : 'Conta', esc(ts.cardId && !tr ? cardName(ts.cardId) : accName(ts.accountId)))}${tr ? rw('Destino', esc(ts.cardId ? cardName(ts.cardId) : accName(ts.toAccountId))) : ''}</div>
     <div class="flex gap-2" style="margin-top:18px"><button data-a="edit-tx" data-id="${ts.id}" class="btn btn-p" style="flex:1;min-height:40px">Editar</button><button data-a="del-tx" data-id="${ts.id}" aria-label="Excluir" class="btn" style="width:44px;min-height:40px;color:#fb7185;border-color:rgba(244,63,94,.5)">${ic('trash', 'w-4 h-4')}</button></div></aside>`; })();
  return `<div style="display:flex;gap:16px;align-items:flex-start"><div style="flex:1;min-width:0">${tb}</div>${insp}</div>`;
}
function transactions() {
  if (isWide()) return txWide();
  const l = (S.allm ? S.tx : inMonth(S.month)).filter(t => (!S.ftype || t.type === S.ftype) && fok(t, 'q', 'fcat')).sort(byDesc);
  const mode = !!S.selMode, sel = (S.sel ||= new Set()); S.pids = l.map(t => t.id); for (const id of [...sel]) if (!S.pids.includes(id)) sel.delete(id); // lote só atua no que está visível
  const bar = mode ? bbar(sel.size, S.pids.length) : '';
  const W = isWide(), chip = (v, lb) => W ? `<button data-a="ftype" data-id="${v}" class="chip ${S.ftype === v ? 'on' : ''}">${lb}</button>` : `<button data-a="ftype" data-id="${v}" class="btn !py-1 text-xs ${S.ftype === v ? 'btn-p' : ''}">${lb}</button>`;
  const seg = `<div class="segc mb-2">${[['', 'Todas'], ['income', 'Receitas'], ['expense', 'Despesas'], ['transfer', 'Transf.']].map(([v, lb]) => `<button data-a="ftype" data-id="${v}" class="${S.ftype === v ? 'on' : ''}">${lb}</button>`).join('')}</div>`;
  $('#view').innerHTML = `${W ? '' : seg}<div class="flex gap-2 flex-wrap mb-3 items-center">${W ? chip('', 'Todas') + chip('income', 'Receitas') + chip('expense', 'Despesas') + chip('transfer', 'Transferências') : ''}${W ? '<span style="width:1px;height:24px;background:rgb(var(--bd0));margin:0 4px"></span>' : ''}<button data-a="allm" class="chip ${S.allm ? 'on' : ''}">Todos os meses</button><button data-a="frec" class="chip ${S.frec ? 'on' : ''}">↻ Recorrentes</button>${W ? `<span style="flex:1"></span>${mode ? '' : `<button data-a="psel" class="btn">Editar em lote</button>`}<button data-a="xlsx" data-id="mes" class="btn">Excel</button>${W ? '' : '<button data-a="new-tx" class="btn btn-p">+ Nova transação</button>'}` : mode ? '' : `<button data-a="psel" class="chip inline-flex items-center gap-1">${ic('list', 'w-3.5 h-3.5')}Editar em lote</button>`}</div>${fbar('q', 'fcat')}${bar}
  ${l.length && isWide() ? txTable(l, mode) : isWide() ? sx.card(sx.empty('list', S.allm || S.q || S.fcat || S.facc || S.frec || S.ftype ? 'Nenhuma transação com estes filtros' : `Nenhuma transação em ${FULLM[+S.month.slice(5) - 1].toLowerCase()}`, S.allm || S.q || S.fcat || S.facc || S.frec || S.ftype ? 'Tire algum filtro para ver os lançamentos.' : 'Registre a primeira para ver o resumo do mês.', sx.btn('Nova transação', 'pri', 'plus', 'md', '', 'data-a="new-tx"')), 'min-height:290px;display:flex;align-items:center;justify-content:center', 24) : `<div class="space-y-2">${l.map(t => txRow(t, mode)).join('') || '<p class="text-center text-slate-500 py-10">Nenhuma transação com estes filtros. Toque em + para adicionar.</p>'}</div>`}`;
}

function accounts() {
  const tot = S.acc.reduce((x, a) => x + balC(a), 0);
  $('#sub').innerHTML = `<div class="flex items-center justify-between gap-2 mb-3"><p class="text-sm text-neutral-400">Saldo total <b class="text-lg ml-1" style="color:rgb(var(--tx))">${brl(tot)}</b></p><button data-a="new-acc" class="btn btn-p">+ Nova conta</button></div>
  <div class="flex flex-col gap-2.5">${S.acc.map(a => { const b = balance(a); return `<div class="card flex items-center gap-3" style="padding:.85rem 1rem"><span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-bg2" style="color:rgb(var(--v4))">${ic('bank', 'w-5 h-5')}</span>
    <div class="flex-1 min-w-0"><p class="font-semibold truncate">${esc(a.name)}</p><p class="text-xs text-slate-500">${esc(a.type)}</p></div>
    <b class="${b < 0 ? 'text-rose-400' : ''}">${brl(b)}</b>
    <button data-a="edit-acc" data-id="${a.id}" aria-label="Editar" class="flex items-center justify-center text-neutral-400" style="width:40px;height:40px">${ic('pencil', 'w-4 h-4')}</button><button data-a="del-acc" data-id="${a.id}" aria-label="Excluir" class="flex items-center justify-center text-neutral-400" style="width:40px;height:40px">${ic('trash', 'w-4 h-4')}</button></div>`; }).join('') || '<p class="text-neutral-500">Nenhuma conta.</p>'}</div>`;
}

function categories() {
  const wide = isWide(), tab = S.ctab || 'expense';
  const chipc = c => `<div class="flex items-center gap-2.5" style="padding:.6rem .75rem;border:1px solid rgb(var(--bd0));border-radius:12px;background:rgb(var(--bg1))"><span class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background:${c.color}33;color:${c.color}">${ic(catIc(c), 'w-4 h-4')}</span><span class="flex-1 truncate">${esc(c.name)}</span><button data-a="edit-cat" data-id="${c.id}" aria-label="Editar" class="flex items-center justify-center text-neutral-400" style="width:36px;height:36px">${ic('pencil', 'w-4 h-4')}</button></div>`;
  const grp = (type, t) => `<h3 class="font-semibold mt-4 mb-2">${t}</h3><div class="grid ${wide ? 'grid-cols-2' : ''} gap-2">${S.cat.filter(c => c.type === type).map(chipc).join('')}</div>`;
  $('#sub').innerHTML = wide ? `<div class="flex justify-end"><button data-a="new-cat" class="btn btn-p">+ Nova categoria</button></div>${grp('expense', 'Despesas')}${grp('income', 'Receitas')}`
    : `<div class="flex items-center gap-1.5 mb-3"><button data-a="ctab" data-id="expense" class="chip ${tab === 'expense' ? 'on' : ''}">Despesas</button><button data-a="ctab" data-id="income" class="chip ${tab === 'income' ? 'on' : ''}">Receitas</button><span style="flex:1"></span><button data-a="new-cat" class="btn btn-p">+ Nova</button></div><div class="flex flex-col gap-2">${S.cat.filter(c => c.type === tab).map(chipc).join('')}</div>`;
}
/* ================= Novas abas ================= */
const cardName = id => S.card.find(c => c.id === id)?.name || '—';
const cardTx = c => S.tx.filter(t => t.cardId === c.id);
const fMonth = (t, c) => +t.date.slice(8) > (c.closing || 31) ? addMonths(t.date, 1).slice(0, 7) : t.date.slice(0, 7); // compra após o fechamento vai p/ a próxima fatura
const used = c => cardTx(c).reduce((s, t) => s + (t.type === 'expense' ? t.amount : -t.amount), 0);
const fatura = (c, m) => cardTx(c).filter(t => t.type === 'expense' && fMonth(t, c) === m).reduce((s, t) => s + t.amount, 0);
const faturaPaga = (c, m) => cardTx(c).filter(t => t.type === 'transfer' && t.ref === m).reduce((s, t) => s + t.amount, 0);
const bar = (p, red) => `<div class="h-2 rounded-full bg-neutral-200 dark:bg-bg2"><div class="h-2 rounded-full ${red ? 'bg-rose-500' : 'bg-violet-500'}" style="width:${p}%"></div></div>`;
const byDesc = (a, b) => b.date.localeCompare(a.date);

const TRCOL = ['#7C5CFF', '#14B87E', '#F5A524', '#3B82F6', '#F0506E'], TRNW = 196, TRNH = 84;
function trPos() { let p = S.trpos; if (!p) { try { p = JSON.parse(localStorage.getItem('trpos') || '{}'); } catch { p = {}; } S.trpos = p; } S.acc.forEach((a, i) => { if (!p[a.id]) p[a.id] = [50 + (i % 2) * 360, 100 + Math.floor(i / 2) * 200]; }); return p; }
function trSave() { try { localStorage.setItem('trpos', JSON.stringify(S.trpos || {})); } catch { } }
function trEdges() { // setas curvas entre os quadros, com o valor em cada uma
  const fl = S.trfl || {}, pos = trPos(), ctr = id => [pos[id][0] + TRNW / 2, pos[id][1] + TRNH / 2], ids = S.acc.map(x => x.id);
  let svg = '<defs>' + TRCOL.map((c, n) => `<marker id="ar${n}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`).join('') + '</defs>', labs = '';
  const edge = (id, o) => { const [cx, cy] = ctr(id), [ox, oy] = ctr(o), dx = ox - cx, dy = oy - cy, t = Math.min(dx ? (TRNW / 2 + 6) / Math.abs(dx) : 1e9, dy ? (TRNH / 2 + 6) / Math.abs(dy) : 1e9); return [cx + dx * t, cy + dy * t]; };
  Object.entries(fl).forEach(([k, v]) => { const [p, q] = k.split('>'); if (!pos[p] || !pos[q]) return; const [x1, y1] = edge(p, q), [x2, y2] = edge(q, p), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, two = fl[q + '>' + p] ? 1 : 0, off = two * 26, mx = (x1 + x2) / 2 + (-dy / L) * off * 2, my = (y1 + y2) / 2 + (dx / L) * off * 2, ci = ids.indexOf(p) % TRCOL.length, c = TRCOL[ci], lx = .25 * x1 + .5 * mx + .25 * x2, ly = .25 * y1 + .5 * my + .25 * y2;
    svg += `<path d="M${x1.toFixed(0)} ${y1.toFixed(0)} Q${mx.toFixed(0)} ${my.toFixed(0)} ${x2.toFixed(0)} ${y2.toFixed(0)}" fill="none" stroke="${c}" stroke-width="2.5" marker-end="url(#ar${ci})"/>`;
    labs += `<span style="position:absolute;left:${(lx - 40).toFixed(0)}px;top:${(ly - 12).toFixed(0)}px;width:80px;text-align:center;padding:3px 0;border-radius:99px;background:#fff;border:1.5px solid ${c};font-size:12px;font-weight:700;color:${['#5B3FF5', '#067A55', '#8F4A05', '#1D5FD0', '#C41E3F'][TRCOL.indexOf(c)] || c};pointer-events:none">R$ ${v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}</span>`; });
  return [svg, labs];
}
function trRedraw() { const [s, l] = trEdges(), a = $('#trsvg'), b = $('#trlabs'); if (a) a.innerHTML = s; if (b) b.innerHTML = l; }
let TRD = null;
document.addEventListener('pointerdown', e => { const n = e.target.closest('[data-trnode]'); if (!n) return; const r = n.parentElement.getBoundingClientRect(), z = S.trz || 1; TRD = { id: n.dataset.trnode, el: n, ox: (e.clientX - r.left) / z - n.offsetLeft, oy: (e.clientY - r.top) / z - n.offsetTop }; try { n.setPointerCapture(e.pointerId); } catch { } n.style.cursor = 'grabbing'; n.style.zIndex = 5; });
document.addEventListener('pointermove', e => { if (!TRD) return; const r = TRD.el.parentElement.getBoundingClientRect(), z = S.trz || 1, x = Math.max(0, Math.round((e.clientX - r.left) / z - TRD.ox)), y = Math.max(0, Math.round((e.clientY - r.top) / z - TRD.oy)); TRD.el.style.left = x + 'px'; TRD.el.style.top = y + 'px'; trPos()[TRD.id] = [x, y]; trRedraw(); });
document.addEventListener('pointerup', () => { if (!TRD) return; TRD.el.style.cursor = 'grab'; TRD.el.style.zIndex = 1; TRD = null; trSave(); });
function trWide() { // Transferências no desktop: formulário, histórico e quadro móvel, igual ao design "Nostos · Desktop SaaS"
  const { MU, BD, ACC, ACCBG } = sx.C, COL = TRCOL;
  const FULL = MESF.map(x => x.toLowerCase()), mes = FULL[+S.month.slice(5) - 1];
  const l = inMonth(S.month).filter(t => t.type === 'transfer').sort(byDesc), dm = d => d.slice(8, 10) + '/' + d.slice(5, 7);
  const nm = t => t.cardId ? cardName(t.cardId) : t.invest ? 'Investimentos' : accName(t.toAccountId);
  const f = S.trf ||= {}, from = f.from && S.acc.some(a => a.id === f.from) ? f.from : S.acc[0]?.id, to = f.to && f.to !== from && S.acc.some(a => a.id === f.to) ? f.to : S.acc.find(a => a.id !== from)?.id;
  const sel = (id, v, ex) => `<select id="${id}" style="${sx.IN}">${S.acc.filter(a => a.id !== ex).map(a => `<option value="${a.id}" ${a.id === v ? 'selected' : ''}>${esc(a.name)} · ${brl(balance(a))}</option>`).join('')}</select>`;
  const form = sx.card(`<b style="font-size:16px">Nova transferência</b><div style="display:grid;gap:14px;margin-top:16px">${sx.inp('De', sel('trf-from', from))}${sx.inp('Para', sel('trf-to', to, from))}<div style="display:flex;gap:12px">${sx.inp('Valor', `<input id="trf-amt" inputmode="decimal" placeholder="R$ 0,00" value="${esc(f.amt || '')}" style="${sx.IN}">`)}${sx.inp('Data', `<input id="trf-date" type="date" value="${f.date || nowDate()}" style="${sx.IN}">`)}</div><div style="display:flex;gap:8px">${[500, 1000, 2000].map(v => `<button type="button" data-a="trq" data-id="${v}" style="border:0;background:none;padding:0;cursor:pointer">${sx.chip('R$ ' + v.toLocaleString('pt-BR'), 'acc')}</button>`).join('')}</div>${sx.btn('Transferir', 'pri', 'swap', 'lg', 'width:100%', 'data-a="trgo"')}</div>`);
  const hist = sx.card(sx.ch('Histórico', mes, sx.link('Ver tudo', 'data-a="trall"')) + (l.map((t, i) => `<div data-a="edit-tx" data-id="${t.id}" style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #EEF0F6;cursor:pointer"><span style="width:32px;height:32px;border-radius:9px;background:${ACCBG};color:${ACC};display:flex;align-items:center;justify-content:center;flex:none">${sx.ic('swap', 16)}</span><div style="flex:1;min-width:0"><div style="font-size:13.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(accName(t.accountId))} → ${esc(nm(t))}</div><div style="font-size:12px;color:${MU}">${dm(t.date)}</div></div><b style="font-size:13.5px">${brl(t.amount)}</b></div>`).join('') || `<p style="font-size:14px;color:${MU};margin:4px 0 0">Nenhuma transferência neste mês.</p>`), 'max-height:340px;overflow:auto;');
  // quadro branco: quadros arrastáveis, zoom, período
  const per = S.trper || 'm', Y = S.month.slice(0, 4), mi = +S.month.slice(5) - 1, inPer = t => { const m = t.date.slice(0, 7); if (per === 'a') return m.slice(0, 4) === Y; if (per === 't') { const d = (+Y * 12 + mi) - (+m.slice(0, 4) * 12 + +m.slice(5) - 1); return d >= 0 && d < 3; } return m === S.month; };
  const hid = new Set(S.trhide ||= JSON.parse(localStorage.trhide || '[]')); const lf = S.tx.filter(t => t.type === 'transfer' && inPer(t) && !hid.has(t.accountId) && !hid.has(t.toAccountId)); const fl = {}; lf.forEach(t => { if (t.accountId && t.toAccountId) { const k = t.accountId + '>' + t.toAccountId; fl[k] = (fl[k] || 0) + t.amount; } }); S.trfl = fl;
  const pos = trPos(), z = S.trz || 1, [esvg, elabs] = trEdges(), inv = new Set(Object.keys(fl).flatMap(k => k.split('>')));
  const node = (a, i) => hid.has(a.id) ? '' : `<div data-trnode="${a.id}" style="position:absolute;left:${pos[a.id][0]}px;top:${pos[a.id][1]}px;width:${TRNW}px;height:${TRNH}px;box-sizing:border-box;padding:12px 14px;border-radius:14px;background:#fff;border:1.5px solid ${inv.has(a.id) ? TRCOL[i % TRCOL.length] + 'aa' : BD};box-shadow:0 4px 14px rgba(14,18,48,.08);cursor:grab;touch-action:none;user-select:none;z-index:1"><div style="display:flex;align-items:center;gap:8px"><i style="width:10px;height:10px;border-radius:3px;background:${TRCOL[i % TRCOL.length]};flex:none"></i><span style="font-size:13px;color:${MU};flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(a.name)}</span><span style="color:#5B6381;letter-spacing:-2px;font-size:14px">⋮⋮</span></div><div style="font-size:19px;font-weight:800;margin-top:6px;white-space:nowrap">${brl(balance(a))}</div></div>`;
  const zb = (v, lbl, aria = '') => `<button type="button" data-a="trz" data-id="${v}" ${aria ? `aria-label="${aria}"` : ''} style="width:30px;height:30px;border:0;background:none;font-size:18px;cursor:pointer;color:${sx.C.TX}">${lbl}</button>`;
  const fo = '';
  const tb = `<div style="position:absolute;left:16px;top:16px;display:flex;gap:8px;align-items:center;z-index:5">${sx.seg(['Mês', '3 meses', 'Ano'], ['m', 't', 'a'].indexOf(per), 34, i => `data-a="trper" data-id="${['m', 't', 'a'][i]}"`)}${sx.btn(hid.size ? `Filtrar contas · ${S.acc.length - hid.size}/${S.acc.length}` : 'Filtrar contas', hid.size ? 'soft' : 'sec', 'filter', 'md', '', 'data-a="trfilt"')}${fo}</div><div style="position:absolute;right:16px;top:16px;display:flex;gap:6px;background:#fff;border:1px solid ${BD};border-radius:10px;padding:4px;align-items:center;z-index:3">${zb('out', '−', 'Diminuir zoom')}<span style="font-size:13px;font-weight:600;width:44px;text-align:center">${Math.round(z * 100)}%</span>${zb('in', '+', 'Aumentar zoom')}<span style="width:1px;height:20px;background:${BD}"></span>${sx.btn('Ajustar', 'ghost', null, 'sm', '', 'data-a="trz" data-id="fit"')}${sx.btn('Organizar', 'ghost', null, 'sm', '', 'data-a="trz" data-id="org"')}</div>`;
  const foot = `<div style="position:absolute;left:16px;bottom:16px;font-size:12.5px;color:${MU};background:#fff;border:1px solid ${BD};border-radius:8px;padding:6px 10px;z-index:3">Arraste os quadros para reorganizar</div>`;
  const mm = `<div id="trmm" style="position:absolute;right:16px;bottom:16px;width:130px;height:84px;border-radius:10px;background:#fff;border:1px solid ${BD};z-index:3;overflow:hidden">${S.acc.map((a, i) => hid.has(a.id) ? '' : `<i style="position:absolute;left:${(pos[a.id][0] / 1400 * 118 + 6).toFixed(0)}px;top:${(pos[a.id][1] / 900 * 72 + 6).toFixed(0)}px;width:20px;height:12px;border-radius:3px;background:${TRCOL[i % TRCOL.length]}55"></i>`).join('')}<i id="trmmv" style="position:absolute;left:6px;top:6px;width:60px;height:40px;border:1.5px solid ${ACC};border-radius:6px"></i></div>`;
  const flow = `<div style="flex:1;min-width:0;border-radius:16px;border:1px solid ${BD};overflow:hidden;position:relative;height:calc(100vh - 150px);min-height:600px;background-color:#FAFBFE"><div id="trscroll" style="position:absolute;inset:0;overflow:auto;background-image:radial-gradient(#CBD0E2 1.2px,transparent 1.2px);background-size:22px 22px"><div id="trstage" style="position:relative;width:1400px;height:900px;transform:scale(${z});transform-origin:0 0"><svg id="trsvg" width="1400" height="900" style="position:absolute;inset:0;pointer-events:none">${esvg}</svg><div id="trlabs">${elabs}</div>${S.acc.map(node).join('')}</div></div>${tb}${foot}${mm}</div>`;
  $('#view').innerHTML = sx.pageHead('Transferências', 'Acompanhe o fluxo do dinheiro entre as suas contas') + `<div style="display:flex;gap:16px;align-items:flex-start"><div style="width:320px;flex:none;display:flex;flex-direction:column;gap:16px">${form}${hist}</div>${flow}</div>`;
  const sc = document.getElementById('trscroll'), vp = document.getElementById('trmmv'), upd = () => { if (!sc || !vp) return; const w = Math.min(1, sc.clientWidth / (1400 * z)), h = Math.min(1, sc.clientHeight / (900 * z)); vp.style.width = Math.max(10, w * 118) + 'px'; vp.style.height = Math.max(8, h * 72) + 'px'; vp.style.left = 6 + sc.scrollLeft / (1400 * z) * 118 + 'px'; vp.style.top = 6 + sc.scrollTop / (900 * z) * 72 + 'px'; };
  if (sc) { sc.addEventListener('scroll', upd, { passive: true }); upd(); }
}
function transfers() {
  if (isWide()) return trWide();
  const l = inMonth(S.month).filter(t => t.type === 'transfer').sort(byDesc);
  $('#view').innerHTML = `<button data-a="new-transfer" class="btn btn-p mb-3">+ Nova transferência</button>
  <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">${S.acc.map(a => `<div data-a="new-transfer" data-id="${a.id}" class="card cursor-pointer hover:border-violet-500"><p class="text-xs text-neutral-400">${esc(a.name)}</p><p class="font-bold">${brl(balance(a))}</p><p class="text-[11px] text-violet-500">Transferir daqui →</p></div>`).join('')}</div>
  <div class="space-y-2">${l.map(t => txRow(t)).join('') || '<p class="text-center text-neutral-500 py-8">Nenhuma transferência neste mês.</p>'}</div>`;
}

function cardPanel(c) {
  const m = S.month, f = fatura(c, m), pg = faturaPaga(c, m), it = cardTx(c).filter(t => t.type === 'expense' && fMonth(t, c) === m).sort(byDesc), pm = addMonths(m + '-01', -1).slice(0, 7), nm = addMonths(m + '-01', 1).slice(0, 7);
  return `<div class="card" style="display:block"><div class="flex flex-wrap items-start justify-between gap-2"><div><p class="text-lg font-bold">${esc(c.name)} · fatura de ${MESF[+m.slice(5) - 1]}</p><p class="text-xs text-neutral-400">Fecha dia ${c.closing} · vence ${fdate(dueOf(c, m)).slice(0, 5)} · limite ${brl(c.limit)}</p><span class="inline-block mt-1 text-[11px] px-2 py-0.5 rounded-full" style="background:${fst(c, m).c}26;color:${fst(c, m).c}">${fst(c, m).t}</span></div><div class="flex gap-2"><button data-a="card-pay" data-id="${c.id}" class="btn btn-p">Pagar fatura</button><button data-a="edit-card" data-id="${c.id}" class="btn">Editar</button></div></div>
   <div class="flex gap-1.5 my-3"><button data-a="mstep" data-d="-1" class="chip">${ml(pm).slice(0, 3)}</button><button class="chip on">${ml(m).slice(0, 3)}</button><button data-a="mstep" data-d="1" class="chip">${ml(nm).slice(0, 3)}</button><span style="flex:1"></span><button data-a="card-buy" data-id="${c.id}" class="chip">+ Compra</button></div>
   ${it.map(t => `<button type="button" data-a="edit-tx" data-id="${t.id}" class="w-full flex justify-between items-center text-left border-t border-slate-200 dark:border-bd0" style="min-height:52px"><span><span class="block text-sm">${esc(t.description)}</span><span class="block text-xs text-neutral-400">${fdate(t.date).slice(0, 5)}</span></span><b>${brl(t.amount)}</b></button>`).join('') || '<p class="text-sm text-neutral-500 py-2">Sem compras nesta fatura.</p>'}
   <div class="flex justify-between items-center border-t border-slate-200 dark:border-bd0 pt-3"><b>Total da fatura</b><b>${brl(f)}</b></div><p class="text-xs text-neutral-400 mt-1">Pago ${brl(pg)}</p><div class="mt-4"><p class="font-semibold text-sm mb-1">Faturas em aberto</p>${invTable(c)}</div><button data-a="del-card" data-id="${c.id}" class="text-xs mt-2" style="color:#fb7185;min-height:44px">Excluir cartão</button></div>`;
}
function cardsMob() { // celular: cartões lado a lado (arrastar), mês, abas Resumo/Compras e barra de ações
  const k = S.cardSel === 'new' ? 'new' : (S.card.find(c => c.id === S.cardSel)?.id || S.card[0]?.id || 'new'), c = k === 'new' ? null : S.card.find(x => x.id === k), m = S.month, MUT = 'color:#7c7a96';
  const deckCard = x => { const u = used(x), p = Math.min(100, Math.round(u / x.limit * 100)) || 0, on = x.id === k, st = fst(x, m);
    return `<div data-a="csel" data-id="${x.id}" data-k="${x.id}" class="text-white" style="flex:none;width:min(300px,80vw);height:164px;box-sizing:border-box;scroll-snap-align:start;border-radius:18px;padding:16px;background:${cardBg(x)};display:flex;flex-direction:column;justify-content:space-between;cursor:pointer;opacity:${on ? 1 : .8};${on ? 'box-shadow:0 10px 24px rgba(67,56,202,.35)' : ''}"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px"><div style="min-width:0"><div style="font-size:19px;font-weight:700" class="truncate">${esc(x.name)}</div><div style="font-size:13px;opacity:.8">Fecha dia ${x.closing}, vence dia ${x.due}</div></div><span style="font-size:12px;font-weight:600;background:rgba(255,255,255,.2);padding:3px 8px;border-radius:99px;white-space:nowrap">${st.t}</span></div><div><div style="font-size:12px;opacity:.8">Fatura ${ml(m)}</div><div style="font-size:26px;font-weight:800;letter-spacing:-.5px">${brl(fatura(x, m))}</div></div><div><div style="height:5px;border-radius:3px;background:rgba(255,255,255,.25)"><div style="width:${x.limit ? p : 0}%;height:5px;border-radius:3px;background:#fff"></div></div><div style="font-size:12px;opacity:.85;margin-top:4px">${x.limit ? 'Limite usado ' + p + '%' : 'Sem limite definido'}</div></div></div>`; };
  const empty = `<div data-a="csel" data-id="new" data-k="new" style="flex:none;width:min(300px,80vw);height:164px;box-sizing:border-box;scroll-snap-align:start;border-radius:18px;border:2px dashed ${k === 'new' ? 'rgb(var(--v5))' : 'rgba(148,148,170,.45)'};background:rgb(var(--v5)/.08);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;cursor:pointer"><span style="width:44px;height:44px;border-radius:50%;background:rgb(var(--v5));color:#fff;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:300">+</span><div style="font-size:17px;font-weight:700">Novo cartão</div><div style="font-size:13px;${MUT}">Escolha como adicionar</div></div>`;
  const ks = [...S.card.map(x => x.id), 'new'];
  const deck = `<div id="cddeck" style="display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -1rem;padding:4px calc(100vw - min(300px,80vw)) 8px 1rem;scroll-padding:0 1rem;scrollbar-width:none">${S.card.map(deckCard).join('')}${empty}</div><div style="display:flex;justify-content:center;gap:6px;margin:2px 0 8px">${ks.map(x => `<span style="height:6px;width:${x === k ? 18 : 6}px;border-radius:3px;background:${x === k ? 'rgb(var(--v5))' : 'rgba(148,148,170,.35)'}"></span>`).join('')}</div>`;
  const opt = (a, t, sub, id = '') => `<button data-a="${a}" ${id ? `data-id="${id}"` : ''} class="card" style="width:100%;text-align:left;display:flex;align-items:center;gap:12px;min-height:72px;padding:12px 14px;border-radius:12px;margin-top:10px"><span style="flex:1"><span style="display:block;font-size:16px;font-weight:700">${t}</span><span style="display:block;font-size:13px;line-height:1.35;margin-top:2px;${MUT}">${sub}</span></span><span style="font-size:20px;${MUT}">›</span></button>`;
  let body;
  if (!c) body = opt('new-card', 'Criar cartão', 'Nome, limite, dia de fechamento e vencimento, cor.') + opt('new-fatura', 'Lançar fatura em aberto', 'Para registrar o que já existe em aberto, inclusive de um cartão à parte.') + opt('nav', 'Importar do banco', 'Cartões conectados pelo Open Finance: vincule em Conciliação.', 'bancos');
  else {
    const f = fatura(c, m), pg = faturaPaga(c, m), st = fst(c, m), tab = S.cardTab || 'res', pm = addMonths(m + '-01', -1).slice(0, 7), nm = addMonths(m + '-01', 1).slice(0, 7), u = used(c);
    const months = `<div class="segc mb-1" style="grid-template-columns:repeat(3,1fr)"><button data-a="mstep" data-d="-1">${ml(pm)}</button><button class="on">${ml(m)}</button><button data-a="mstep" data-d="1">${ml(nm)}</button></div>`;
    const tabs = `<div style="display:flex;gap:22px;border-bottom:1px solid rgba(148,148,170,.25);margin-top:6px">${[['res', 'Resumo'], ['comp', 'Compras']].map(([t, l]) => `<button data-a="cardtab" data-id="${t}" style="min-height:44px;font-size:15px;font-weight:${tab === t ? 700 : 500};${tab === t ? 'box-shadow:inset 0 -3px 0 rgb(var(--v5))' : MUT}">${l}</button>`).join('')}</div>`;
    let pane;
    if (tab === 'res') pane = `<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:14px"><div><div style="font-size:13px;${MUT}">Fatura ${ml(m)}</div><div style="font-size:32px;font-weight:800;letter-spacing:-1px;line-height:1.1">${brl(f)}</div><div style="font-size:13px;margin-top:2px;${MUT}">Fecha dia ${c.closing}, vence ${fdate(dueOf(c, m)).slice(0, 5)}${pg > .005 ? ' · pago ' + brl(pg) : ''}</div></div><span style="font-size:12px;font-weight:700;padding:3px 8px;border-radius:6px;background:${st.c}26;color:${st.c}">${st.t}</span></div>
      ${c.limit ? `<div style="margin-top:12px"><div style="height:6px;border-radius:3px;background:rgba(148,148,170,.25)"><div style="width:${Math.min(100, Math.max(0, Math.round(u / c.limit * 100)))}%;height:6px;border-radius:3px;background:rgb(var(--v5))"></div></div><div style="display:flex;justify-content:space-between;font-size:13px;margin-top:6px;${MUT}"><span>Disponível ${brl(c.limit - u)}</span><span>Limite ${brl(c.limit)}</span></div></div>` : ''}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px"><span style="font-size:15px;font-weight:700">Faturas em aberto</span><button data-a="new-fatura" data-id="${c.id}" style="min-height:44px;font-size:14px;font-weight:700;color:rgb(var(--v3))">+ Lançar fatura</button></div>${invTable(c)}
      <div style="display:flex;gap:16px;margin-top:8px"><button data-a="edit-card" data-id="${c.id}" style="min-height:44px;font-size:14px;font-weight:600;color:rgb(var(--v3))">Editar cartão</button><button data-a="del-card" data-id="${c.id}" style="min-height:44px;font-size:14px;font-weight:600;color:#fb7185">Excluir cartão</button></div>`;
    else { const it = cardTx(c).filter(t => t.type === 'expense' && fMonth(t, c) === m).sort(byDesc);
      pane = `<p style="font-size:13px;margin:12px 0 0;${MUT}">${it.length} ${it.length === 1 ? 'compra' : 'compras'} nesta fatura, total ${brl(f)}</p>` + (it.map(t => `<button type="button" data-a="edit-tx" data-id="${t.id}" class="w-full flex items-center gap-3 text-left" style="min-height:60px;border-top:1px solid rgba(148,148,170,.2)"><span style="flex:1;min-width:0"><span class="block truncate" style="font-size:16px;font-weight:600">${esc(t.description)} ${serTag(t)}</span><span class="block" style="font-size:13px;${MUT}">${fdate(t.date).slice(0, 5)} · ${esc(cat(t.categoryId).name)}</span></span><b style="font-size:16px">${brl(t.amount)}</b></button>`).join('') || '<p class="text-sm text-neutral-500 py-3">Sem compras nesta fatura.</p>'); }
    body = months + tabs + pane + `<div style="position:sticky;bottom:88px;z-index:6;margin-top:auto;padding:14px 0 4px;display:grid;grid-template-columns:1fr;gap:10px;background:linear-gradient(transparent,${document.documentElement.classList.contains('dark') ? 'rgb(var(--bg0))' : '#f8fafc'} 30%)"><button data-a="card-buy" data-id="${c.id}" class="btn btn-p" style="min-height:46px;border-radius:12px;font-size:15px;font-weight:600">+ Compra</button></div>`;
  }
  $('#view').innerHTML = `<div style="display:flex;flex-direction:column;min-height:70vh">${deck}${body}</div>`;
  const d = $('#cddeck'), el = d?.querySelector(`[data-k="${k}"]`); if (d && el) d.scrollLeft = el.offsetLeft - d.children[0].offsetLeft;
}
let cdST; document.addEventListener('scroll', e => { const d = e.target; if (!d || d.id !== 'cddeck') return; clearTimeout(cdST); cdST = setTimeout(() => { const c = d.children, st = c.length > 1 ? c[1].offsetLeft - c[0].offsetLeft : 1, j = Math.max(0, Math.min(c.length - 1, Math.round(d.scrollLeft / st))), k = c[j]?.dataset.k; if (k && k !== (S.cardSel === 'new' ? 'new' : (S.card.find(x => x.id === S.cardSel)?.id || S.card[0]?.id || 'new'))) { S.cardSel = k; render(); } }, 140); }, true);
function cardsDesk() { // computador: baralho de cartões, fatura do cartão escolhido e compras, igual ao design "Nostos · Desktop SaaS"
  const { MU, RED, ACC, BD } = sx.C, k = S.cardSel === 'new' ? 'new' : (S.card.find(c => c.id === S.cardSel)?.id || S.card[0]?.id || 'new'), c = k === 'new' ? null : S.card.find(x => x.id === k), m = S.month, FULLM = MESF.map(x => x.toLowerCase());
  const tot = S.card.reduce((a, x) => a + fatura(x, m), 0), fb = v => brl(v).replace(/,00$/, '');
  const chK = t => t === 'Paga' ? 'ok' : t === 'Vencida' || t === 'Parcial · vencida' ? 'red' : t === 'Sem compras' || t === 'Futura' ? 'gray' : 'warn';
  const dc = x => { const u = used(x), p = x.limit ? Math.max(0, Math.min(100, Math.round(u / x.limit * 100))) : 0, on = x.id === k;
    return `<div data-a="csel" data-id="${x.id}" style="width:300px;flex:none;box-sizing:border-box;padding:18px;border-radius:16px;background:${cardBg(x)};color:#fff;cursor:pointer;${on ? `box-shadow:0 0 0 3px #fff,0 0 0 5px ${ACC}` : ''}"><div style="display:flex;justify-content:space-between;font-size:14px;opacity:.9"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.name)}</span>${sx.ic('card', 20)}</div><div style="font-size:26px;font-weight:800;margin:26px 0 4px">${brl(fatura(x, m))}</div><div style="font-size:12.5px;opacity:.85">${x.limit ? `de ${fb(x.limit)} · ` : ''}fecha dia ${x.closing} · vence dia ${x.due}</div><div style="height:6px;border-radius:99px;background:rgba(255,255,255,.3);margin-top:12px"><div style="width:${p}%;height:6px;border-radius:99px;background:#fff"></div></div></div>`; };
  const nw = `<button type="button" data-a="csel" data-id="new" style="width:150px;flex:none;border:1.5px dashed ${k === 'new' ? ACC : '#B9BFD6'};border-radius:16px;background:transparent;color:${k === 'new' ? ACC : MU};font-size:14px;font-weight:600;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px">${sx.ic('plus', 20)}Novo cartão</button>`;
  const head = sx.pageHead('Cartões', `${S.card.length} ${S.card.length === 1 ? 'cartão' : 'cartões'} · fatura total de ${FULLM[+m.slice(5) - 1]} ${brl(tot)}`, sx.btn('Importar do banco', 'sec', 'down', 'md', '', 'data-a="nav" data-id="bancos"') + sx.btn('Lançar fatura', 'sec', 'plus', 'md', '', 'data-a="new-fatura"'));
  const deck = `<div style="display:flex;gap:16px;overflow-x:auto;padding:6px 8px 10px;margin:-6px -8px 0">${S.card.map(dc).join('')}${nw}</div>`;
  let body;
  if (!S.card.length) body = `<div style="margin-top:20px">${sx.card(sx.empty('card', 'Nenhum cartão cadastrado', 'Cadastre um cartão para acompanhar faturas e limite.', sx.btn('Novo cartão', 'pri', 'plus', 'md', '', 'data-a="new-card"')), 'min-height:290px;display:flex;align-items:center;justify-content:center', 24)}</div>`;
  else if (!c) body = `<div style="margin-top:20px">${sx.card(`<b style="font-size:16px">Adicionar um cartão</b>` + [['new-card', 'Criar cartão', 'Nome, limite, dia de fechamento e vencimento, cor.', 'plus', ''], ['new-fatura', 'Lançar fatura em aberto', 'Para registrar o que já existe em aberto, inclusive de um cartão à parte.', 'plus', ''], ['nav', 'Importar do banco', 'Cartões conectados pelo Open Finance: vincule em Conciliação.', 'down', 'bancos']].map(([a, t, sub, i, id]) => `<button type="button" data-a="${a}" ${id ? `data-id="${id}"` : ''} style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;min-height:64px;border:0;border-top:1px solid #EEF0F6;background:none;cursor:pointer;color:inherit;margin-top:${a === 'new-card' ? 12 : 0}px"><span style="flex:1"><b style="display:block;font-size:14px">${t}</b><span style="font-size:13px;color:${MU}">${sub}</span></span>${sx.ic(i, 16, MU)}</button>`).join(''), 'max-width:560px')}</div>`;
  else {
    const f = fatura(c, m), u = used(c), pm = addMonths(m + '-01', -1).slice(0, 7), nm = addMonths(m + '-01', 1).slice(0, 7), it = cardTx(c).filter(t => t.type === 'expense' && fMonth(t, c) === m).sort(byDesc), m0 = nowDate().slice(0, 7), pu = c.limit ? Math.max(0, Math.min(100, Math.round(u / c.limit * 100))) : 0;
    const tpl = '80px minmax(0,1fr) 150px 100px 120px', parc = t => { if (!t.groupId) return '1/1'; const q = S.tx.filter(x => x.groupId === t.groupId).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)); return `${q.findIndex(x => x.id === t.id) + 1}/${q.length}`; };
    const rows = it.map(t => sx.tr([`<span style="color:${MU}">${fdate(t.date).slice(0, 5)}</span>`, `<b style="font-weight:600">${esc(t.description)}</b>`, esc(cat(t.categoryId).name), '>' + parc(t), '>' + `<b>${brl(t.amount)}</b>`], tpl, 46, 'cursor:pointer;', `data-a="edit-tx" data-id="${t.id}"`).replace(/min-width:0;/g, 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;')).join('');
    const lst = `<div style="background:#fff;border:1px solid ${BD};border-radius:14px;overflow:hidden;flex:1;min-width:0"><div style="padding:16px;font-size:16px;font-weight:700">Lançamentos da fatura</div>${sx.th(['Data', 'Descrição', 'Categoria', '>Parcela', '>Valor'], tpl)}${rows || `<p style="margin:0;padding:20px 16px;font-size:14px;color:${MU}">Sem compras nesta fatura.</p>`}</div>`;
    const fr = mm => { const v = fatura(c, mm), st = fst(c, mm), fut = mm > m0 && v < .005, tx = fut ? 'Futura' : st.t === 'Em aberto' ? 'Aberta' : st.t; return `<div style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-top:1px solid #EEF0F6"><div><div style="font-size:14px;font-weight:600">Fatura ${FULLM[+mm.slice(5) - 1]}</div><div style="font-size:12px;color:${MU}">vence ${fdate(dueOf(c, mm)).slice(0, 5)}</div></div><div style="display:flex;align-items:center;gap:8px"><b style="font-size:14px">${brl(v)}</b>${sx.chip(tx, chK(tx))}</div></div>`; };
    const side = sx.card(sx.ch(`Fatura de ${FULLM[+m.slice(5) - 1]}`, `vence dia ${c.due}`) + `<div style="margin:-4px 0 14px">${sx.seg([ml(pm).slice(0, 3).toLowerCase(), ml(m).slice(0, 3).toLowerCase(), ml(nm).slice(0, 3).toLowerCase()], 1, 30, i => i === 1 ? '' : `data-a="mstep" data-d="${i - 1}"`)}</div>` + `<div style="font-size:28px;font-weight:800;letter-spacing:-.02em">${brl(f)}</div><div style="font-size:13px;color:${MU};margin:4px 0 14px">${c.limit ? `Limite disponível ${brl(Math.max(0, c.limit - u))}` : 'Sem limite cadastrado'}</div>${c.limit ? sx.pbar(pu, pu >= 90 ? sx.C.R : ACC) : ''}<div style="display:flex;flex-direction:column;gap:8px;margin-top:18px">${sx.btn('Pagar fatura', 'pri', 'check', 'md', '', `data-a="card-pay" data-id="${c.id}"`)}${sx.btn('Lançar compra', 'sec', 'plus', 'md', '', `data-a="card-buy" data-id="${c.id}"`)}${sx.btn('Importar fatura', 'sec', 'down', 'md', '', 'data-a="nav" data-id="bancos"')}</div><div style="margin-top:20px"><b style="font-size:14px">Faturas</b>${[pm, m, nm].map(fr).join('')}</div><div style="display:flex;gap:8px;margin-top:16px">${sx.btn('Editar cartão', 'sec', 'pencil', 'sm', 'flex:1', `data-a="edit-card" data-id="${c.id}"`)}${sx.btn('Excluir', 'dan', 'trash', 'sm', '', `data-a="del-card" data-id="${c.id}"`)}</div>`, 'width:340px;flex:none;');
    body = `<div style="display:flex;gap:16px;margin-top:20px;align-items:flex-start">${lst}${side}</div>`;
  }
  $('#view').innerHTML = head + (S.card.length ? deck : '') + body;
}
function cards() {
  const sel = S.card.find(c => c.id === S.cardSel) || S.card[0], wide = isWide();
  const tile = c => { const u = used(c), p = Math.min(100, Math.round(u / c.limit * 100)) || 0, on = sel && c.id === sel.id;
    return `<div data-a="csel" data-id="${c.id}" class="cursor-pointer text-white" style="${wide ? '' : 'flex:none;width:17.5rem;scroll-snap-align:start;'}border-radius:18px;padding:16px;background:${wide && !on ? 'rgb(var(--bg2))' : cardBg(c)};${wide && !on ? `border:1px solid rgb(var(--bd0));box-shadow:inset 5px 0 0 ${c.color != null && CARD_COLORS[c.color] ? CARD_COLORS[c.color][0] : 'rgb(var(--v5))'};` : ''}${on ? 'outline:2px solid rgb(var(--v4));outline-offset:2px' : 'opacity:.85'}"><div class="flex justify-between text-sm"><b>${esc(c.name)}</b>${ic('card', 'w-5 h-5')}</div><p class="text-[11px] opacity-75" style="margin-top:18px">Fatura ${MESF[+S.month.slice(5) - 1]} · <b>${fst(c, S.month).t}</b></p><p style="font-size:26px;font-weight:700">${brl(fatura(c, S.month))}</p><div style="height:6px;border-radius:4px;background:rgba(255,255,255,.3);margin-top:10px"><div style="width:${p}%;height:6px;border-radius:4px;background:#fff"></div></div><div class="flex justify-between text-[11px] opacity-85" style="margin-top:5px"><span>Limite usado ${p}%</span><span>vence dia ${c.due}</span></div></div>`; };
  const wtile = (c, i) => { const u = used(c), p = Math.min(100, Math.round(u / c.limit * 100)) || 0, fs = fst(c, S.month);
    return `<div data-a="card" data-id="${c.id}" role="button" tabindex="0" aria-label="${esc(c.name)}: ver fatura" class="cursor-pointer text-white" style="position:relative;z-index:${i + 1};margin-top:${i ? '-6.3rem' : '0'};min-height:10.8rem;border-radius:22px;padding:16px;background:${cardBg(c)};box-shadow:0 -10px 20px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.25);animation:dpop .42s cubic-bezier(.2,1.3,.4,1) both;animation-delay:${i * 70}ms"><div class="flex items-center justify-between gap-2"><b class="text-base truncate">${esc(c.name)}</b><span style="font-size:20px;font-weight:700">${brl(fatura(c, S.month))}</span></div><div class="flex items-center justify-between text-[11px] opacity-90" style="margin-top:3px"><span>Fatura ${MESF[+S.month.slice(5) - 1]} · <b>${fs.t}</b></span><span>vence dia ${c.due}</span></div><div style="margin-top:34px;display:flex;align-items:center;gap:8px">${ic('card', 'w-5 h-5')}<div style="flex:1;height:6px;border-radius:4px;background:rgba(255,255,255,.3)"><div style="width:${p}%;height:6px;border-radius:4px;background:#fff"></div></div><span class="text-[11px]">Limite ${p}%</span></div></div>`; };
  return wide ? cardsDesk() : cardsMob();
}
function faturaForm(cid) { // lança uma fatura que já existe em aberto (cartão do app ou cartão novo)
  const m0 = nowDate().slice(0, 7), ms = [-2, -1, 0, 1, 2].map(k => addMonths(m0 + '-01', k).slice(0, 7));
  const fm = openModal('Lançar fatura em aberto', `<p class="text-xs text-neutral-400">Registre uma fatura que já existe: ela entra no cartão e em Pagamentos como a pagar, no vencimento do cartão. Não é um gasto novo: use o mês da fatura.</p>
   ${fld('Cartão', `<select name="cardId" class="inp">${opts([...S.card.map(c => [c.id, c.name]), ['__new', '+ Novo cartão']], cid || S.card[0]?.id || '__new')}</select>`)}
   <div id="nwf" class="space-y-3" style="display:none">   ${fld('Nome do cartão', `<input name="newName" class="inp" placeholder="Ex.: Inter papai">`)}
   ${fld('Dia de vencimento', `<input name="newDue" type="number" min="1" max="28" class="inp" placeholder="Ex.: 15">`)}</div>
   ${fld('Fatura de (mês)', fpick('month', 'name="m"', m0))}
   ${fld('Valor em aberto (R$)', `<input name="amount" type="number" step="0.01" min="0.01" required inputmode="decimal" class="inp">`)}`,
    async d => {
      if (!d.m) { alert('Escolha o mês da fatura.'); return false; }
      const amt = parseFloat(d.amount); if (!(amt > 0)) { alert('Informe o valor da fatura.'); return false; }
      let c = S.card.find(x => x.id === d.cardId);
      if (!c) { const nm = (d.newName || '').trim(), dd = +d.newDue; if (!nm || !(dd >= 1 && dd <= 28)) { alert('Para cartão novo, informe o nome e o dia de vencimento (1 a 28).'); return false; }
        c = { id: uid(), name: nm, limit: 0, closing: Math.max(1, dd - 1), due: dd, payAccountId: S.acc[0]?.id || null, color: null }; await DB.put('cards', c); }
      if (isLk(d.m + '-01')) { lkWarn(d.m + '-01'); return false; }
      await DB.put('transactions', { id: uid(), type: 'expense', description: 'Fatura em aberto', amount: amt, date: d.m + '-01', status: 'paid', categoryId: 'cat_outros_d', accountId: null, toAccountId: null, cardId: c.id });
      return true;
    }); const nf = $('#nwf', fm), cs = $('select[name=cardId]', fm), sh = () => { nf.style.display = cs.value === '__new' ? '' : 'none'; };
  sh(); fm.addEventListener('change', sh); fm.addEventListener('click', () => setTimeout(sh, 0));
}
function cardDetail(id, mm) {
  if (isWide()) return gCard(id, mm);
  const c = S.card.find(x => x.id === id), cm = cv(c), m = mm || (cm.f > .005 ? cm.m : S.month), f = fatura(c, m), pg = faturaPaga(c, m), pm = addMonths(m + '-01', -1).slice(0, 7), nm = addMonths(m + '-01', 1).slice(0, 7);
  const it = cardTx(c).filter(t => t.type === 'expense' && fMonth(t, c) === m).sort(byDesc);
  openModal(esc(c.name), `<div class="flex items-center gap-1.5"><button type="button" data-a="cdm" data-id="${id}" data-m="${pm}" class="chip">${ml(pm).slice(0, 3)}</button><button type="button" class="chip on">${ml(m).slice(0, 3)}</button><button type="button" data-a="cdm" data-id="${id}" data-m="${nm}" class="chip">${ml(nm).slice(0, 3)}</button></div><p class="text-[11px] text-neutral-400">Fecha dia ${c.closing} · limite ${brl(c.limit)}</p><p class="text-sm text-neutral-400">Fatura ${m.split('-').reverse().join('/')} · vence ${fdate(dueOf(c, m)).slice(0, 5)} · <b style="color:${fst(c, m).c}">${fst(c, m).t}</b></p>
   <p class="text-2xl font-bold">${brl(f)} <span class="text-xs font-normal text-neutral-400">pago ${brl(pg)}</span></p>
   <div class="grid grid-cols-2 gap-2"><button type="button" data-a="card-buy" data-id="${id}" class="btn btn-p" style="min-height:46px;display:flex;align-items:center;gap:.45rem;justify-content:center">${ic('plus', 'w-4 h-4')} Compra</button><button type="button" data-a="card-pay" data-id="${id}" class="btn" style="min-height:46px;display:flex;align-items:center;gap:.45rem;justify-content:center">${ic('card', 'w-4 h-4')} Pagar fatura</button><button type="button" data-a="edit-card" data-id="${id}" class="btn" style="min-height:46px;display:flex;align-items:center;gap:.45rem;justify-content:center">${ic('pencil', 'w-4 h-4')} Editar</button><button type="button" data-a="del-card" data-id="${id}" class="btn" style="min-height:46px;display:flex;align-items:center;gap:.45rem;justify-content:center;color:#fb7185;border-color:rgba(244,63,94,.5)">${ic('trash', 'w-4 h-4')} Excluir</button></div>
   <div class="mt-3"><div class="flex items-center justify-between mb-1"><p class="font-semibold text-sm">Faturas em aberto</p><button type="button" data-a="new-fatura" data-id="${id}" class="text-xs font-semibold" style="color:rgb(var(--v4));min-height:36px">+ Lançar fatura</button></div>${invTable(c)}</div>
   <p class="font-semibold text-sm mt-3">Compras desta fatura</p><div>${it.map(t => `<button type="button" data-a="edit-tx" data-id="${t.id}" class="w-full flex justify-between py-2 text-sm text-left border-b border-neutral-200 dark:border-bd0"><span>${fdate(t.date)} · ${esc(t.description)}</span><b>${brl(t.amount)}</b></button>`).join('') || '<p class="text-sm text-neutral-500 py-2">Sem compras nesta fatura.</p>'}</div>`, null, true);
}
const CARD_COLORS = [['#8b5cf6', '#d946ef'], ['#2563eb', '#06b6d4'], ['#059669', '#34d399'], ['#ea580c', '#f59e0b'], ['#e11d48', '#fb7185'], ['#334155', '#64748b'], ['#111827', '#374151'], ['#7c2d12', '#c2410c']];
const cardBg = c => c && c.color != null && CARD_COLORS[c.color] ? `linear-gradient(135deg,${CARD_COLORS[c.color][0]},${CARD_COLORS[c.color][1]})` : 'var(--cardg)';
function cardForm(c = {}) {
  openModal(c.id ? 'Editar cartão' : 'Novo cartão', `${fld('Nome', `<input name="name" required class="inp" value="${esc(c.name || '')}">`)}
   ${fld('Limite (R$)', `<input name="limit" type="number" step="0.01" min="0" required class="inp" value="${c.limit ?? ''}">`)}
   ${fld('Dia de fechamento', `<input name="closing" type="number" min="1" max="31" required class="inp" value="${c.closing ?? 25}">`)}
   ${fld('Dia de vencimento', `<input name="due" type="number" min="1" max="31" required class="inp" value="${c.due ?? 5}">`)}
   <div class="block text-sm"><span class="text-slate-500">Cor do cartão</span><div class="flex gap-3 flex-wrap mt-2 p-1">${[['', 'var(--cardg)'], ...CARD_COLORS.map((k, i) => [i, `linear-gradient(135deg,${k[0]},${k[1]})`])].map(([i, bg]) => `<label class="swc" style="background:${bg}"><input type="radio" name="color" value="${i}" ${String(c.color ?? '') === String(i) ? 'checked' : ''}><span></span></label>`).join('')}</div></div>
   ${fld('Conta padrão para pagar a fatura', `<select name="payAccountId" class="inp">${opts(S.acc.map(a => [a.id, a.name]), c.payAccountId)}</select>`)}`,
    d => DB.put('cards', { ...c, id: c.id || uid(), name: d.name.trim(), limit: parseFloat(d.limit), closing: +d.closing, due: +d.due, payAccountId: d.payAccountId, color: d.color === '' || d.color == null ? null : +d.color }).then(() => true));
}
function fst(c, m) { // situação da fatura: Paga / Parcial / Em aberto / Vencida
  const f = fatura(c, m), p = faturaPaga(c, m); if (f <= .005) return { t: 'Sem compras', c: '#94a3b8' };
  if (p >= f - .005) return { t: 'Paga', c: '#34d399' }; const late = dueOf(c, m) < nowDate();
  return p > .005 ? { t: late ? 'Parcial · vencida' : 'Parcial', c: '#fbbf24' } : { t: late ? 'Vencida' : 'Em aberto', c: late ? '#fb7185' : '#fbbf24' };
}
function payEdit(t) { // edita/exclui um pagamento de fatura (transferência conta → cartão)
  openModal('Pagamento de fatura · ' + esc(cardName(t.cardId)), `${fld('Valor (R$)', `<input name="amount" type="number" step="0.01" min="0.01" required class="inp" value="${t.amount}">`)}
   ${fld('Conta de pagamento', `<select name="accountId" class="inp">${opts(S.acc.map(a => [a.id, a.name]), t.accountId)}</select>`)}
   ${fld('Data', fpick('date', 'name="date"', t.date))}
   <button type="button" data-a="del-tx" data-id="${t.id}" class="btn w-full" style="border-color:rgba(244,63,94,.6);color:#fb7185">Excluir pagamento</button>`,
    d => isLk(d.date) ? (lkWarn(d.date), false) : DB.put('transactions', { ...t, amount: parseFloat(d.amount), accountId: d.accountId, date: d.date }).then(() => true));
}
function openInv(c) { // todas as faturas em aberto do cartão, por vencimento
  return [...new Set(cardTx(c).filter(t => t.type === 'expense').map(t => fMonth(t, c)))].map(m => ({ m, f: fatura(c, m), p: faturaPaga(c, m), due: dueOf(c, m) })).filter(x => x.f - x.p > .005).sort((a, b) => a.due.localeCompare(b.due));
}
function invTable(c) {
  const l = openInv(c); if (!l.length) return '<p class="text-sm text-neutral-500 py-2">Nenhuma fatura em aberto. 🎉</p>';
  return `<div class="text-[11px] text-neutral-400 flex gap-2 pb-1" style="padding-right:4.6rem"><span style="flex:1">Fatura (competência)</span><span style="width:3.2rem">Vence</span><span style="width:5.2rem;text-align:right">Em aberto</span></div>`
    + l.map(x => { const st = fst(c, x.m); return `<div class="flex items-center gap-2 border-t border-slate-200 dark:border-bd0" style="padding:.55rem 0"><div style="flex:1;min-width:0"><p class="text-sm">${ml(x.m)}</p><p class="text-[11px]" style="color:${st.c}">${st.t}</p></div><span class="text-xs" style="width:3.2rem">${fdate(x.due).slice(0, 5)}</span><b class="text-sm" style="width:5.2rem;text-align:right">${brl(x.f - x.p)}</b><button type="button" data-a="payinv" data-id="${c.id}" data-m="${x.m}" class="btn btn-p" style="padding:.3rem .7rem;min-height:36px">Pagar</button></div>`; }).join('');
}
function payChoose(id) {
  const c = S.card.find(x => x.id === id); openModal('Faturas em aberto · ' + esc(c.name), `<p class="text-xs text-neutral-400">Escolha qual fatura pagar.</p>${invTable(c)}`, null, true);
}
function payForm(id, m = S.month) {
  const c = S.card.find(x => x.id === id), open = Math.max(0, fatura(c, m) - faturaPaga(c, m));
  openModal('Pagar fatura ' + ml(m) + ' · ' + esc(c.name), `${fld('Valor (R$)', `<input name="amount" type="number" step="0.01" min="0.01" required class="inp" value="${open.toFixed(2)}">`)}
   ${fld('Conta de pagamento', `<select name="accountId" class="inp">${opts(S.acc.map(a => [a.id, a.name]), c.payAccountId)}</select>`)}
   ${fld('Data', `${fpick('date', 'name="date"', nowDate())}`)}`,
    d => isLk(d.date) ? (lkWarn(d.date), false) : DB.put('transactions', { id: uid(), type: 'transfer', description: 'Pagamento fatura ' + c.name, amount: parseFloat(d.amount), date: d.date, accountId: d.cardId && d.type === 'expense' ? null : d.accountId, cardId: d.type === 'expense' && d.cardId ? d.cardId : null, toAccountId: null, categoryId: null, cardId: id, ref: m, status: 'paid' }).then(() => true));
}

function payments() {
  const a = alerts(), f = isWide() ? 'pend' : (S.pf || 'pend'), ty = S.pt || '', hoje = a.hoje, mode = !!S.selMode, sel = (S.sel ||= new Set()), sm = arr => arr.reduce((s, x) => s + (x.v ?? x.amount), 0);
  const fpay = S.tx.filter(t => t.type === 'transfer' && t.cardId && t.date.startsWith(S.month)), doneP = S.tx.filter(t => t.type === 'expense' && t.status === 'paid' && !t.cardId && t.date.startsWith(S.month)), doneR = S.tx.filter(t => t.type === 'income' && t.status === 'paid' && t.date.startsWith(S.month));
  const SET = { over: { p: a.over, fp: a.fOver, r: a.rOver }, soon: { p: a.soon, fp: a.fSoon, r: a.rSoon }, pend: { p: a.over.concat(a.soon, a.later), fp: a.fat, r: a.rOver.concat(a.rSoon, a.rLater) }, done: { p: doneP, fp: [], r: doneR, fpay } };
  const R = SET[f], rows = [];
  const okf = nm => !S.pcat && (!S.pq || nq('fatura ' + nm).includes(nq(S.pq))); // faturas não têm categoria: só aparecem sem filtro de categoria
  if (ty !== 'income') { R.p.filter(t => fok(t, 'pq', 'pcat')).forEach(t => rows.push({ d: t.date, t })); R.fp.filter(x => okf(x.c.name)).forEach(x => rows.push({ d: x.due, x })); (R.fpay || []).filter(t => okf(cardName(t.cardId))).forEach(t => rows.push({ d: t.date, t, fpay: 1 })); }
  if (ty !== 'expense') R.r.filter(t => fok(t, 'pq', 'pcat')).forEach(t => rows.push({ d: t.date, t }));
  if (S.pm === 'mes' && f !== 'done') for (let i = rows.length; i--;) if (!rows[i].d.startsWith(S.month)) rows.splice(i, 1); // só o que vence no mês selecionado
  rows.sort((x, y) => f === 'done' ? y.d.localeCompare(x.d) : x.d.localeCompare(y.d));
  S.pids = rows.filter(r => r.t && !r.fpay).map(r => r.t.id); for (const id of [...sel]) if (!S.pids.includes(id)) sel.delete(id); // lote só atua no que está visível
  const gn = `Realizados em ${ml(S.month)}`, grpOf = d => f === 'done' ? gn : d < hoje ? 'Atrasados' : d <= a.d7 ? 'Vencendo em 7 dias' : 'Mais adiante';
  const GC = { 'Atrasados': 'text-rose-400', 'Vencendo em 7 dias': 'text-amber-400', 'Mais adiante': 'text-neutral-300', [gn]: 'text-emerald-400' }, groups = {};
  rows.forEach(r => (groups[grpOf(r.d)] ||= []).push(r));
  const pill = (txt, inc) => `<span class="shrink-0 text-[10px] px-1.5 py-0.5 rounded-full ${inc ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}">${txt}</span>`;
  const row = r => {
    if (r.x) return `<div data-a="card" data-id="${r.x.c.id}" data-m="${r.x.m}" class="card !p-3 flex items-center gap-3 cursor-pointer hover:border-violet-500"><span class="text-violet-400">${ic('card', 'w-6 h-6')}</span><div class="flex-1 min-w-0"><div class="flex items-center gap-2"><p class="font-medium truncate">Fatura ${esc(r.x.c.name)}</p>${pill('A pagar')}</div><p class="text-xs ${r.x.due < hoje ? 'text-rose-400' : 'text-neutral-500'}">${r.x.due < hoje ? 'Vencida · ' : 'Vence '}${fdate(r.x.due)}</p></div><b>${brl(r.x.v)}</b></div>`;
    const t = r.t;
    if (r.fpay) return `<div data-a="card" data-id="${t.cardId}" class="card !p-3 flex items-center gap-3 cursor-pointer"><span class="text-violet-400">${ic('card', 'w-6 h-6')}</span><div class="flex-1 min-w-0"><div class="flex items-center gap-2"><p class="font-medium truncate">Fatura ${esc(cardName(t.cardId))}</p>${pill('Pago')}</div><p class="text-xs text-neutral-500">${fdate(t.date)}</p></div><b>${brl(t.amount)}</b></div>`;
    const inc = t.type === 'income', done = t.status === 'paid', late = !done && t.date < hoje;
    return `<div class="card !p-3"><div class="flex items-center gap-3">${mode ? `<input type="checkbox" data-a="ptog" data-id="${t.id}" ${sel.has(t.id) ? 'checked' : ''} class="w-5 h-5 shrink-0 accent-violet-500">` : ''}<span class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style="background:${cat(t.categoryId).color}26">${cat(t.categoryId).icon}</span><div data-a="${mode ? 'ptog' : 'edit-tx'}" data-id="${t.id}" class="flex-1 min-w-0 cursor-pointer"><div class="flex items-center gap-2"><p class="font-medium flex items-center gap-1 min-w-0"><span class="truncate">${esc(t.description)}</span>${serTag(t)}</p>${pill(inc ? (done ? 'Recebido' : 'A receber') : (done ? 'Pago' : 'A pagar'), inc)}</div><p class="text-xs ${late ? 'text-rose-400' : 'text-neutral-500'}">${late ? 'Atrasado · ' : ''}${fdate(t.date)} · ${esc(cat(t.categoryId).name)}</p></div><b class="${inc ? 'text-emerald-400' : ''}">${inc ? '+' : ''}${brl(t.amount)}</b></div>
     ${mode ? '' : `<div class="flex items-center justify-end gap-1 mt-2"><button data-a="toggle" data-id="${t.id}" class="btn ${done ? '' : 'btn-p'} !py-1 text-xs">${done ? 'Desfazer' : inc ? 'Receber' : 'Pagar'}</button><button data-a="edit-tx" data-id="${t.id}" aria-label="Editar" class="p-2 text-neutral-400">${ic('pencil', 'w-4 h-4')}</button><button data-a="del-tx" data-id="${t.id}" aria-label="Excluir" class="p-2 text-neutral-400">${ic('trash', 'w-4 h-4')}</button></div>`}</div>`;
  };
  const cd = (id, lb, p, r, lp, lr) => `<button data-a="pf" data-id="${id}" class="card text-left ${f === id ? '!border-violet-500 ring-1 ring-violet-500/40' : ''}"><p class="text-xs font-semibold">${lb}</p><p class="text-[11px] text-neutral-500 mt-1">${lp}</p><p class="font-bold text-rose-400">${brl(p)}</p><p class="text-[11px] text-neutral-500 mt-1">${lr}</p><p class="font-bold text-emerald-400">${brl(r)}</p></button>`;
  const cards = cd('over', 'Em atraso', sm(a.over) + sm(a.fOver), sm(a.rOver), 'A pagar', 'A receber') + cd('soon', 'Vence em 7 dias', sm(a.soon) + sm(a.fSoon), sm(a.rSoon), 'A pagar', 'A receber')
    + cd('pend', 'Pendentes', sm(SET.pend.p) + sm(a.fat), sm(SET.pend.r), 'A pagar', 'A receber') + cd('done', 'Realizados no mês', sm(doneP) + sm(fpay), sm(doneR), 'Pagos', 'Recebidos');
  const per = f === 'done' ? '' : `<div class="segc mb-2" style="grid-template-columns:repeat(2,1fr)">${[['', 'Tudo em aberto'], ['mes', 'Só ' + ml(S.month)]].map(([v, n]) => `<button data-a="pm" data-id="${v}" class="${(S.pm || '') === v ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  const chips = `<div class="segc" style="grid-template-columns:repeat(3,1fr)">${[['', 'Todos'], ['expense', 'A pagar'], ['income', 'A receber']].map(([v, n]) => `<button data-a="pt" data-id="${v}" class="${ty === v ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  const bar = mode ? bbar(sel.size, S.pids.length, `<button data-a="pdone" class="btn btn-p w-full">${f === 'done' ? 'Desfazer pagamento' : 'Marcar pago/recebido'}</button>`) : '';
  const body = [...(f === 'done' ? [gn] : ['Atrasados', 'Vencendo em 7 dias', 'Mais adiante'])].filter(g => groups[g]).map(g => `<p class="text-sm font-semibold ${GC[g]} mt-4 mb-2">${g} · ${groups[g].length}</p><div class="space-y-2">${groups[g].map(row).join('')}</div>`).join('');
  if (isWide()) { // computador: colunas por situação, igual ao design "Nostos · Desktop SaaS"
    const { MU, TX, OK, RED, G, R, V, A } = sx.C, dr = [...doneP.map(t => ({ d: t.date, t })), ...fpay.map(t => ({ d: t.date, t, fpay: 1 })), ...doneR.map(t => ({ d: t.date, t }))].sort((x, y) => y.d.localeCompare(x.d)), pg = x => x.x || x.t;
    const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7), serX = t => { if (!t.groupId) return ''; const q = S.tx.filter(x => x.groupId === t.groupId).sort((p, o) => p.date.localeCompare(o.date) || p.id.localeCompare(o.id)); return ' ' + sx.chip(`↻ ${q.findIndex(x => x.id === t.id) + 1}/${q.length}`, 'acc'); };
    const it = (name, sub, v, vk, extra, click = '', late = false) => `<div ${click} style="padding:12px;border:1px solid ${sx.C.BD};border-radius:12px;background:#fff;margin-top:10px;${click ? 'cursor:pointer' : ''}"><div style="display:flex;justify-content:space-between;gap:10px"><b style="font-size:14px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${name}</b><b style="font-size:14px;color:${vk};white-space:nowrap">${v}</b></div><div style="font-size:13px;color:${late ? RED : MU};margin:3px 0 10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${sub}</div><div style="display:flex;gap:8px;align-items:center">${extra}</div></div>`;
    const kr = r => {
      if (r.x) return it('Fatura ' + esc(r.x.c.name), `${dm(r.x.due)} · Cartão`, '−' + brl(r.x.v), RED, sx.btn('Marcar pago', 'soft', 'check', 'sm', '', `data-a="card" data-id="${r.x.c.id}" data-m="${r.x.m}"`), `data-a="card" data-id="${r.x.c.id}" data-m="${r.x.m}"`, r.x.due < hoje);
      const t = r.t;
      if (r.fpay) return it('Fatura ' + esc(cardName(t.cardId)), `${dm(t.date)} · pago`, '−' + brl(t.amount), RED, sx.chip('Pago', 'ok', true), `data-a="card" data-id="${t.cardId}"`);
      const inc = t.type === 'income', done = t.status === 'paid', late = !done && t.date < hoje, sub = done ? `${dm(t.date)} · ${inc ? 'recebido' : 'pago'}` : inc ? `${dm(t.date)} · a receber` : `${late ? 'venceu ' : ''}${dm(t.date)}${t.accountId ? ' · ' + esc(accName(t.accountId)) : ''}`;
      const act = mode ? sx.ck(sel.has(t.id), `data-a="ptog" data-id="${t.id}"`) : done ? sx.chip(inc ? 'Recebido' : 'Pago', 'ok', true) + sx.btn('Desfazer', 'ghost', null, 'sm', '', `data-a="toggle" data-id="${t.id}"`) : sx.btn(inc ? 'Marcar recebido' : 'Marcar pago', 'soft', 'check', 'sm', '', `data-a="toggle" data-id="${t.id}"`);
      return it(esc(t.description) + serX(t), sub, (inc ? '+' : '−') + brl(t.amount), inc ? OK : RED, act, mode ? `data-a="ptog" data-id="${t.id}"` : `data-a="edit-tx" data-id="${t.id}"`, late);
    };
    const col = (t, c, rs, empty) => `<div style="flex:1;min-width:0;background:#EDEFF6;border-radius:14px;padding:14px"><div style="display:flex;justify-content:space-between;align-items:center"><span style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px"><i style="width:9px;height:9px;border-radius:50%;background:${c}"></i>${t}</span><b style="font-size:14px">${brl(sm(rs.map(pg)))}</b></div>${rs.map(kr).join('') || `<p style="font-size:13px;color:${MU};margin:14px 0 0">${empty}</p>`}</div>`;
    const cols = `<div style="display:flex;gap:16px;align-items:flex-start">${col('Atrasados', R, groups['Atrasados'] || [], 'Nada atrasado.')}${col('Vence em 7 dias', A, groups['Vencendo em 7 dias'] || [], 'Nada vence nos próximos 7 dias.')}${col('Mais adiante', V, groups['Mais adiante'] || [], 'Nada mais adiante.')}${col('Pagos no mês', G, dr, 'Nada realizado neste mês.')}</div>`;
    const tot = `<span style="font-size:14px;color:${MU}">A pagar <b style="color:${TX}">${brl(sm(rows.filter(r => !(r.t && r.t.type === 'income')).map(pg)))}</b> · A receber <b style="color:${OK}">${brl(sm(rows.filter(r => r.t && r.t.type === 'income').map(pg)))}</b></span>`;
    const tools = `<div style="display:flex;gap:10px;align-items:center;margin-bottom:16px;flex-wrap:wrap">${sx.seg(['Tudo em aberto', 'Só ' + ml(S.month).toLowerCase()], (S.pm || '') === 'mes' ? 1 : 0, 40, i => `data-a="pm" data-id="${i ? 'mes' : ''}"`)}${sx.seg(['Todos', 'A pagar', 'A receber'], ['', 'expense', 'income'].indexOf(ty), 40, i => `data-a="pt" data-id="${['', 'expense', 'income'][i]}"`)}${sx.btn('Recorrentes', S.frec ? 'soft' : 'sec', 'refresh', 'md', '', 'data-a="frec"')}${sx.btn('Fatura em aberto', 'sec', 'plus', 'md', '', 'data-a="new-fatura"')}<div style="flex:1"></div>${tot}</div>`;
    const bar2 = mode ? sx.card(`<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><b style="font-size:14px">${sel.size} selecionado${sel.size === 1 ? '' : 's'}</b>${sx.link(sel.size && sel.size === S.pids.length ? 'Limpar seleção' : `Selecionar todos (${S.pids.length})`, 'data-a="pall"')}<div style="flex:1"></div>${sx.btn('Marcar pago/recebido', 'pri', 'check', 'sm', '', 'data-a="pdone"')}${sx.btn('Editar', 'sec', 'pencil', 'sm', '', 'data-a="pbulk"')}${sx.btn('Excluir', 'dan', 'trash', 'sm', '', 'data-a="pdel"')}</div>`, 'margin-bottom:16px;', 12) : '';
    $('#view').innerHTML = sx.pageHead('Pagamentos', 'O que vence, o que já foi pago e o que está por vir', sx.btn(mode ? 'Cancelar seleção' : 'Selecionar vários', mode ? 'soft' : 'sec', 'check', 'md', '', 'data-a="psel"')) + tools + bar2 + cols;
    return;
  }
  $('#view').innerHTML = `<div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">${cards}</div>${per}<div class="mb-2">${chips}</div><div class="flex flex-wrap gap-2 items-center mb-3"><button data-a="frec" class="chip ${S.frec ? 'on' : ''}">↻ Recorrentes</button><button data-a="new-fatura" class="chip">+ Fatura em aberto</button>${mode ? '' : `<button data-a="psel" class="chip ml-auto inline-flex items-center gap-1">${ic('list', 'w-3.5 h-3.5')}Editar em lote</button>`}</div>${fbar('pq', 'pcat')}${bar}${body || `<p class="text-center text-neutral-500 py-10">${S.pq || S.pcat ? 'Nenhum lançamento com estes filtros.' : f === 'done' ? 'Nada realizado neste mês.' : f === 'over' ? 'Nada atrasado.' : f === 'soon' ? 'Nenhum pagamento em aberto.' : 'Nada pendente.'}</p>`}`;
}
function bulkForm() {
  const ids = [...S.sel]; if (!ids.length) return alert('Selecione ao menos um lançamento.');
  const nNext = (() => { const st = new Set(ids); ids.forEach(i => { const t = S.tx.find(x => x.id === i); if (t?.groupId) S.tx.filter(x => x.groupId === t.groupId && x.date > t.date).forEach(x => st.add(x.id)); }); return st.size; })();
  const f = openModal(`Editar ${ids.length} lançamento(s)`, `<p class="text-xs text-neutral-400">Deixe em branco o que não quiser alterar.</p>
   ${fld('Nova data de vencimento', `${fpick('date', 'name="date"', '')}`)}${fld('Ou adiar / antecipar (dias; use − para antecipar)', `<input name="shift" type="number" class="inp" placeholder="ex.: 7 ou -2">`)}
   ${fld('Novo valor (R$)', `<input name="amount" type="number" step="0.01" min="0.01" class="inp" placeholder="deixe em branco para manter">`)}
   ${ids.some(i => S.tx.find(x => x.id === i)?.groupId) ? fld('Aplicar a', `<select name="scope" class="inp"><option value="one">Somente os selecionados · ${pl(ids.length)}</option><option value="next">Selecionados e os próximos da série · ${pl(nNext)}</option></select>`) : ''}
   ${ids.some(i => !S.tx.find(x => x.id === i)?.groupId) ? fld('Repetir ou parcelar', `<select name="recurrence" class="inp"><option value="once">Não, manter como está</option><option value="monthly">Fixa mensal (repete o valor)</option><option value="installment">Parcelada (valor dividido)</option></select>`) + `<div class="nw hidden">${fld('Nº de meses / parcelas', `<input name="count" type="number" min="2" max="360" value="12" class="inp">`)}<p class="text-[11px] text-neutral-500">Cada lançamento avulso selecionado será substituído pela série, a partir da data dele (ou da nova data). Os que já fazem parte de uma série não mudam.</p></div>` : ''}
   ${fld('Categoria', `<select name="categoryId" class="inp"><option value="">— manter —</option><optgroup label="Despesas">${opts(S.cat.filter(c => c.type === 'expense').map(c => [c.id, c.name]))}</optgroup><optgroup label="Receitas">${opts(S.cat.filter(c => c.type === 'income').map(c => [c.id, c.name]))}</optgroup></select>`)}
   ${fld('Conta', `<select name="accountId" class="inp"><option value="">— manter —</option>${opts(S.acc.map(a => [a.id, a.name]))}</select>`)}
   ${fld('Situação', `<select name="status" class="inp"><option value="">— manter —</option><option value="pending">Pendente</option><option value="paid">Pago / recebido</option></select>`)}`,
    async d => { let skip = 0; const cc = S.cat.find(c => c.id === d.categoryId); if (d.date && isLk(d.date)) { lkWarn(d.date); return false; } if (d.shift && ids.some(i => { const t = S.tx.find(x => x.id === i); return t && isLk(addDays(t.date, parseInt(d.shift))); })) { alert('🔒 Algum lançamento iria para um mês fechado.'); return false; }
      const amt = parseFloat(d.amount); if (d.amount && !(amt > 0)) { alert('Informe um valor maior que zero.'); return false; }
      const todo = new Map(); // id -> deslocamento em dias herdado (só para os "próximos" da série)
      for (const id of ids) { todo.set(id, null); if (d.scope === 'next') { const t = S.tx.find(x => x.id === id); if (t?.groupId) S.tx.filter(x => x.groupId === t.groupId && x.date > t.date && !ids.includes(x.id)).forEach(x => { if (!todo.has(x.id)) todo.set(x.id, { from: t }); }); } }
      if ([...todo.keys()].some(i => { const t = S.tx.find(x => x.id === i); return t && isLk(t.date) && (amt || d.date || d.shift || d.status); })) { alert('🔒 Algum lançamento está em mês fechado.'); return false; }
      for (const [id, inh] of todo) { const t = S.tx.find(x => x.id === id); if (!t) continue; const ch = {};
        const base = inh?.from, days = d.date ? Math.round((new Date(d.date + 'T12:00:00') - new Date((base || t).date + 'T12:00:00')) / 864e5) : d.shift ? parseInt(d.shift) : 0;
        if (d.date && !inh) ch.date = d.date; else if (days) ch.date = addDays(t.date, days); // próximos mantêm o mesmo deslocamento
        if (amt) ch.amount = amt;
        if (cc) { if (cc.type === t.type) ch.categoryId = cc.id; else skip++; }
        if (d.accountId && !t.cardId) ch.accountId = d.accountId; if (d.status) ch.status = d.status;
        if (Object.keys(ch).length) await DB.put('transactions', { ...t, ...ch }); }
      if ((d.recurrence || 'once') !== 'once') { const n = Math.max(2, parseInt(d.count) || 2), inst = d.recurrence === 'installment';
        const fut = ids.map(i => S.tx.find(x => x.id === i)).filter(t => t && !t.groupId).map(t => ({ ...t, ...(d.date ? { date: d.date } : d.shift ? { date: addDays(t.date, parseInt(d.shift)) } : {}), ...(amt ? { amount: amt } : {}) }));
        for (const t of fut) for (let i = 0; i < n; i++) if (isLk(addMonths(t.date, i))) { lkWarn(addMonths(t.date, i)); return false; }
        for (const t of fut) { const gid = uid(), ori = S.tx.find(x => x.id === t.id), st = d.status || ori.status, nm = t.description.replace(/ \(\d+\/\d+\)$/, '');
          await DB.remove('transactions', t.id);
          for (let i = 0; i < n; i++) { let a = t.amount; if (inst) { a = Math.round(t.amount / n * 100) / 100; if (i === n - 1) a = Math.round((t.amount - Math.round(t.amount / n * 100) / 100 * (n - 1)) * 100) / 100; }
            await DB.put('transactions', { ...t, id: uid(), groupId: gid, amount: a, date: addMonths(t.date, i), description: inst ? `${nm} (${i + 1}/${n})` : nm, status: i === 0 ? st : 'pending' }); } } }
      if (skip) alert(`${skip} lançamento(s) não receberam a categoria porque ela é de outro tipo (receita × despesa).`); S.sel = new Set(); });
  f.addEventListener('change', () => f.querySelectorAll('.nw').forEach(e => e.classList.toggle('hidden', !f.elements.recurrence || f.elements.recurrence.value === 'once')));
}

const CLS = ['Ações', 'FIIs', 'Cripto', 'Fundos', 'Renda fixa', 'Outros'], CCOL = [TH('v5'), '#eab308', '#a855f7', '#0ea5e9', '#22c55e', '#78716c'];
const hv = h => h.qty * h.price, hc = h => h.qty * h.avg;
function investments() {
  const HD = S.hold.filter(h => !(h.pl && hv(h) === 0)), W = isWide(), tot = HD.reduce((s, h) => s + hv(h), 0), cost = HD.reduce((s, h) => s + hc(h), 0), pl = tot - cost, rt = cost ? pl / cost * 100 : 0, f = v => v.toFixed(1).replace('.', ',') + '%';
  const g = CLS.map((n, i) => [n, HD.filter(h => h.cls === n).reduce((s, h) => s + hv(h), 0), CCOL[i]]).filter(x => x[1] > 0), sn = [...S.snap].sort((a, b) => a.date.localeCompare(b.date)).slice(-24);
  const kp = (l, v, c, sub = '') => `<div class="card !p-3" style="min-width:0"><p class="text-xs text-neutral-400 truncate">${l}</p><p class="font-bold ${c || ''}" style="font-size:19px">${v}</p><p class="text-[11px] text-neutral-500 truncate">${sub}</p></div>`;
  const kpis = `<div class="grid gap-3" style="grid-template-columns:repeat(${W ? 4 : 2},minmax(0,1fr));margin-bottom:16px">${kp('Valor atual', brl(tot), '', HD.length + ' ativo(s)')}${kp('Custo', brl(cost), '', 'preço médio × quantidade')}${kp('Resultado', (pl >= 0 ? '+' : '−') + brl(Math.abs(pl)), pl >= 0 ? 'text-emerald-400' : 'text-rose-400', 'lucro / prejuízo')}${kp('Rentabilidade', (rt >= 0 ? '+' : '−') + f(Math.abs(rt)), rt >= 0 ? 'text-emerald-400' : 'text-rose-400', 'sobre o custo')}</div>`;
  const bar = g.length ? `<div style="display:flex;height:14px;border-radius:99px;overflow:hidden;gap:2px;background:rgb(var(--bd0))">${g.map(x => `<div style="width:${x[1] / tot * 100}%;background:${x[2]}"></div>`).join('')}</div>` : '';
  const alloc = `<div class="card" style="display:block"><h3 class="font-semibold mb-3">Alocação por classe</h3>${g.length ? `${bar}<div class="flex items-center gap-4 mt-4"><div style="width:140px;height:140px;flex:none"><canvas id="i1"></canvas></div><div class="flex-1">${g.map(x => `<div class="flex items-center gap-2 text-sm py-1"><span class="w-2.5 h-2.5 rounded-full" style="background:${x[2]}"></span><span class="flex-1">${x[0]}</span><span class="text-neutral-400">${brl(x[1])}</span><b style="width:3rem;text-align:right">${Math.round(x[1] / tot * 100)}%</b></div>`).join('')}</div></div>` : '<p class="text-sm text-neutral-500">Cadastre ativos para ver a alocação.</p>'}</div>`;
  const evo = `<div class="card" style="display:block"><div class="flex justify-between items-center mb-2"><h3 class="font-semibold">Evolução da carteira</h3><span class="text-xs text-neutral-400">${sn.length} registro(s)</span></div>${sn.length > 1 ? '<div style="height:150px"><canvas id="iev"></canvas></div>' : '<p class="text-sm text-neutral-500">O histórico começa a ser registrado a cada atualização de ativo.</p>'}</div>`;
  const grp = CLS.map(n => [n, HD.filter(h => h.cls === n).sort((a, b) => hv(b) - hv(a))]).filter(x => x[1].length);
  const rowH = h => { const p = hv(h) - hc(h), pp = hc(h) ? p / hc(h) * 100 : 0; return `<div ${h.pl ? '' : `data-a="edit-hold" data-id="${h.id}"`} class="flex items-center gap-3 py-2.5 border-t border-slate-200 dark:border-bd0 ${h.pl ? '' : 'cursor-pointer'}"><span class="w-9 h-9 rounded-xl flex items-center justify-center bg-bg2 text-violet-300 shrink-0 text-xs font-bold">${esc(h.ticker.slice(0, 2))}</span><div class="flex-1 min-w-0"><p class="font-medium truncate">${esc(h.ticker)}${h.pl ? ' <span class="text-[10px] text-violet-300" style="border:1px solid rgb(var(--bd0));border-radius:6px;padding:0 5px">banco</span>' : ''}</p><p class="text-[11px] text-neutral-400">${h.pl && h.qty === 1 && h.name !== h.ticker ? esc(h.name) : `${+h.qty.toFixed(4)} un. · cotação ${brl(h.price)}`}</p></div><div class="text-right"><p class="font-semibold">${brl(hv(h))}</p><p class="text-[11px] ${p >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${p >= 0 ? '+' : '−'}${brl(Math.abs(p))} · ${f(Math.abs(pp))}</p></div></div>`; };
  const lst = `<div class="card" style="display:block"><div class="flex justify-between items-center mb-2"><h3 class="font-semibold">Ativos</h3><button data-a="new-hold" class="btn btn-p">+ Novo ativo</button></div><p class="text-[11px] text-neutral-500 mb-1">Ativos marcados “banco” vêm do Open Finance e atualizam sozinhos; toque nos demais para atualizar a cotação.</p>${grp.map(([n, l]) => `<p class="text-[11px] uppercase tracking-wide text-neutral-400 mt-3 mb-1">${n} · ${brl(sumBy(l, hv))}</p>${l.map(rowH).join('')}`).join('') || '<p class="text-sm text-neutral-500 pt-2">Nenhum ativo cadastrado.</p>'}</div>`;
  if (W) { // desktop: igual ao design "Nostos · Desktop SaaS"
    const { MU, TX, OK, RED, V, G, A, B, BD } = sx.C, PAL = [V, G, A, B, '#F472B6', '#8E96B5'], sg = v => (v >= 0 ? '+' : '−') + 'R$ ' + Math.abs(Math.round(v)).toLocaleString('pt-BR'), cr = v => v >= 0 ? OK : RED, num = v => String(+v.toFixed(3)).replace('.', ',');
    const gw = CLS.map(n => [n, HD.filter(h => h.cls === n).reduce((q, h) => q + hv(h), 0)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map((x, i) => [...x, PAL[i % PAL.length]]);
    const kc = (l, v, c, sub) => sx.card(`<div style="font-size:14px;color:${MU}">${l}</div><div style="font-size:24px;font-weight:800;color:${c};margin:6px 0 2px;letter-spacing:-.02em">${v}</div><div style="font-size:13px;color:${MU}">${sub}</div>`, 'flex:1;min-width:0', 18);
    const ks = `<div style="display:flex;gap:16px">${kc('Valor atual', brl(tot), TX, HD.length + (HD.length === 1 ? ' ativo' : ' ativos'))}${kc('Aplicado', brl(cost), TX, 'custo total')}${kc('Resultado', sg(pl), cr(pl), 'no total')}${kc('Rentabilidade', (rt >= 0 ? '+' : '−') + f(Math.abs(rt)), cr(rt), 'desde o início')}</div>`;
    const al = sx.card(sx.ch('Alocação por classe') + (gw.length ? `<div style="display:flex;gap:22px;align-items:center">${sx.donut(gw, 128, ['Total', tot >= 1e6 ? (tot / 1e6).toFixed(1).replace('.', ',') + ' mi' : (tot / 1000).toFixed(1).replace('.', ',') + ' mil'])}<div style="flex:1;min-width:0">${gw.map(x => `<div style="display:flex;align-items:center;gap:10px;padding:6px 0;font-size:14px"><i style="width:10px;height:10px;border-radius:3px;background:${x[2]}"></i><span style="flex:1">${x[0]}</span><span style="color:${MU}">${Math.round(x[1] / tot * 100)}%</span><b style="width:96px;text-align:right">${brl(x[1])}</b></div>`).join('')}</div></div>` : `<p style="font-size:14px;color:${MU};margin:0">Cadastre ativos para ver a alocação.</p>`));
    const ev = sx.card(sx.ch('Evolução da carteira', sn.length > 1 ? `${sn.length} ${sn.length === 1 ? 'registro' : 'registros'} de atualização` : '') + (sn.length > 1 ? '<div style="height:190px;position:relative"><canvas id="iev"></canvas></div>' : `<p style="font-size:14px;color:${MU};margin:0">O histórico começa a ser registrado a cada atualização de ativo.</p>`));
    const tpl = 'minmax(0,1fr) 80px 120px 110px 70px', cl = 'column-gap:12px;';
    const rows = [...HD].sort((a, b) => hv(b) - hv(a)).map(h => { const p = hv(h) - hc(h); return sx.tr([`<b style="font-weight:600">${esc(h.ticker)}</b> <span style="font-size:12.5px;color:${MU}">${h.cls}${h.pl ? ' · banco' : ''}</span>`, '>' + num(h.qty), `><b>${brl(hv(h))}</b>`, `><span style="color:${cr(p)}">${sg(p)}</span>`, '>' + (tot ? Math.round(hv(h) / tot * 100) : 0) + '%'], tpl, 46, cl + (h.pl ? '' : 'cursor:pointer;'), h.pl ? '' : `data-a="edit-hold" data-id="${h.id}"`); }).join('');
    const lst = `<div style="flex:1.5;min-width:0;background:#fff;border:1px solid ${BD};border-radius:14px;overflow:hidden"><div style="display:flex;justify-content:space-between;align-items:center;padding:16px"><b style="font-size:16px">Ativos</b>${sx.btn('Novo ativo', 'soft', 'plus', 'sm', '', 'data-a="new-hold"')}</div>${sx.th(['Ativo', '>Qtd.', '>Valor', '>Resultado', '>Peso'], tpl, cl)}${rows || `<p style="margin:0;padding:20px 16px;font-size:14px;color:${MU}">Nenhum ativo cadastrado.</p>`}${HD.some(h => h.pl) ? `<p style="margin:0;padding:12px 16px;font-size:12.5px;color:${MU};border-top:1px solid #EEF0F6">Ativos marcados “banco” vêm do Open Finance e atualizam sozinhos; clique nos demais para atualizar a cotação.</p>` : ''}</div>`;
    $('#view').innerHTML = sx.pageHead('Investimentos', `${HD.length} ${HD.length === 1 ? 'ativo' : 'ativos'}${HD.some(h => h.pl) ? ' · banco atualiza sozinho' : ''}${(() => { const q = HD.map(h => h.quoted || '').sort().pop(); return q ? (q === nowDate() ? ' · atualizado hoje' : ' · cotações de ' + fdate(q).slice(0, 5)) : ''; })()}`, sx.btn('Atualizar cotações', 'sec', 'refresh', 'md', '', 'data-a="quotes"')) + ks + (HD.length ? `<div style="display:flex;gap:16px;margin-top:16px;align-items:flex-start"><div style="flex:1;display:flex;flex-direction:column;gap:16px;min-width:0">${al}${ev}</div>${lst}</div>` : `<div style="margin-top:16px">${sx.card(sx.empty('wallet', 'Sem ativos', 'Adicione investimentos para ver a alocação.', sx.btn('Novo ativo', 'pri', 'plus', 'md', '', 'data-a="new-hold"')), 'min-height:290px;display:flex;align-items:center;justify-content:center', 24)}</div>`);
    if (sn.length > 1) mk('iev', { type: 'line', data: { labels: sn.map(x => fdate(x.date).slice(0, 5)), datasets: [{ label: 'Carteira', data: sn.map(x => x.total), borderColor: G, borderWidth: 2.5, tension: .35, fill: true, backgroundColor: c => { const ar = c.chart.chartArea; if (!ar) return 'transparent'; const gr = c.chart.ctx.createLinearGradient(0, ar.top, 0, ar.bottom); gr.addColorStop(0, 'rgba(20,184,126,.25)'); gr.addColorStop(1, 'rgba(20,184,126,0)'); return gr; }, pointRadius: c => c.dataIndex === sn.length - 1 ? 5 : 0, pointHoverRadius: 5, pointBackgroundColor: '#fff', pointBorderColor: G, pointBorderWidth: 2.5 }] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, layout: { padding: { right: 8 } }, plugins: { legend: { display: false }, tooltip: tip(c => ' ' + brl(c.parsed.y)) }, scales: { x: { grid: { display: false }, ticks: { color: MU, font: { size: 11 }, maxTicksLimit: 6, maxRotation: 0 } }, y: { grid: { color: '#E9ECF4' }, border: { display: false }, ticks: { color: MU, font: { size: 11 }, maxTicksLimit: 4, callback: v => Math.abs(v) >= 1000 ? (v / 1000).toFixed(0) + ' mil' : v } } } } });
    return;
  } else $('#view').innerHTML = `<div style="display:grid;gap:12px">${kpis}${alloc}${evo}${lst}</div>`;
  if (window.Chart && g.length) mk('i1', { type: 'doughnut', data: { labels: g.map(x => x[0]), datasets: [{ data: g.map(x => x[1]), backgroundColor: g.map(x => x[2]), borderWidth: 0 }] }, options: { maintainAspectRatio: false, cutout: '68%', plugins: { legend: { display: false } } } });
  if (sn.length > 1) mk('iev', { type: 'line', data: { labels: sn.map(x => W ? ml(x.date.slice(0, 7)).slice(0, 3).toLowerCase() : fdate(x.date).slice(0, 5)), datasets: [{ label: 'Carteira', data: sn.map(x => x.total), borderColor: W ? '#34d399' : TH('v5'), backgroundColor: W ? 'rgba(52,211,153,.18)' : 'rgba(124,92,240,.18)', fill: true, tension: .3, pointRadius: 1.5 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: tip(c => ' ' + brl(c.parsed.y)) }, scales: { x: { grid: { display: !W }, ticks: { maxTicksLimit: 6, font: { size: 9 } } }, y: { display: !W, ticks: { callback: v => Math.abs(v) >= 1000 ? (v / 1000).toFixed(0) + 'K' : v, font: { size: 9 } } } } } });
}
async function quotesUpdate(btn) { // cotação atual de ações, FIIs e cripto (via /api/quotes)
  if (!Sync.getSession()) return alert('Entre na sua conta (Configurações › Bancos e sincronização) para atualizar as cotações.');
  const its = S.hold.filter(h => !h.pl && ['Ações', 'FIIs', 'Cripto'].includes(h.cls)).map(h => ({ id: h.id, ticker: h.ticker, cls: h.cls }));
  if (!its.length) return alert('Não há ativos de Ações, FIIs ou Cripto para atualizar. Renda fixa e fundos são atualizados à mão.');
  const t0 = btn.innerHTML; btn.disabled = true; btn.textContent = 'Atualizando…';
  try {
    const { quotes, failed } = await Sync.pushApi('quotes', { items: its }); let n = 0;
    for (const h of S.hold) { const p = quotes[h.id]; if (p > 0) { await DB.put('holdings', { ...h, price: Math.round(p * 100) / 100, quoted: nowDate() }); n++; } }
    if (n) { await load(); await DB.put('snaps', { id: 's' + nowDate(), date: nowDate(), total: S.hold.reduce((t, x) => t + hv(x), 0) }); await load(); }
    render(); if (failed.length) alert(`${n} ativo(s) atualizado(s). Sem cotação para: ${failed.map(id => S.hold.find(h => h.id === id)?.ticker).join(', ')}.`);
  } catch (e) { alert(e.message || 'Não consegui buscar as cotações agora.'); btn.disabled = false; btn.innerHTML = t0; }
}
function holdForm(h = {}) {
  const nw = !h.id;
  openModal(nw ? 'Novo ativo' : 'Editar ativo', `${fld('Ticker / nome', `<input name="ticker" required class="inp" value="${esc(h.ticker || '')}">`)}
   ${fld('Classe', `<select name="cls" class="inp">${opts(CLS.map(x => [x, x]), h.cls)}</select>`)}
   ${fld('Quantidade', `<input name="qty" type="number" step="any" min="0" required class="inp" value="${h.qty ?? ''}">`)}
   ${fld('Preço médio (R$)', `<input name="avg" type="number" step="any" min="0" required class="inp" value="${h.avg ?? ''}">`)}
   ${fld('Cotação atual (R$)', `<input name="price" type="number" step="any" min="0" required class="inp" value="${h.price ?? ''}">`)}
   ${nw ? fld('Debitar de uma conta? (gera transferência)', `<select name="from" class="inp"><option value="">Não</option>${opts(S.acc.map(a => [a.id, a.name]))}</select>`) : `<button type="button" data-a="del-hold" data-id="${h.id}" class="btn w-full">Excluir ativo</button>`}`,
    async d => {
      const o = { ...h, id: h.id || uid(), ticker: d.ticker.trim().toUpperCase(), cls: d.cls, qty: +d.qty, avg: +d.avg, price: +d.price };
      await DB.put('holdings', o);
      await DB.put('snaps', { id: 's' + nowDate(), date: nowDate(), total: [...S.hold.filter(x => x.id !== o.id), o].reduce((t, x) => t + hv(x), 0) }); // histórico p/ drawdown
      if (nw && d.from) await DB.put('transactions', { id: uid(), type: 'transfer', invest: true, description: 'Aporte ' + o.ticker, amount: Math.round(o.qty * o.avg * 100) / 100, date: nowDate(), accountId: d.from, toAccountId: null, categoryId: null, status: 'paid' });
    });
}

/* ---- Configurações com sub-abas ---- */
function subSeg() { // desktop: senha e sessões
  const ss = Sync.getSession(), { MU, TX } = sx.C, em = ss?.user?.email || ss?.email || '';
  const row = (t, d, r) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 0;border-top:1px solid #EEF0F6"><div><b style="font-size:14px;color:${TX}">${t}</b><div style="font-size:13px;color:${MU}">${d}</div></div>${r}</div>`;
  $('#sub').innerHTML = ss ? `<div style="max-width:620px">${row('Redefinir senha', `Enviamos um link para ${esc(em)}`, sx.btn('Enviar link', 'sec', 'lock', 'md', '', 'data-a="secpw"'))}${row('Sair em todos os aparelhos', 'Encerra a sessão em todos os aparelhos conectados, inclusive este', sx.btn('Sair em todos', 'sec', 'logout', 'md', '', 'data-a="secall"'))}<p id="secmsg" style="font-size:13px;color:${MU};margin:10px 0 0;min-height:18px"></p></div>`
    : `<p style="font-size:14px;color:${MU};margin:0;max-width:520px">Entre na sua conta em <b style="color:${TX}">Bancos e sincronização</b> para proteger o acesso com senha e controlar as sessões.</p>`;
}
function subConta() { // desktop: conta, saída e exclusão dos dados
  const ss = Sync.getSession(), { MU, TX, RED } = sx.C, em = ss?.user?.email || ss?.email || '';
  $('#sub').innerHTML = ss ? `<div style="display:grid;gap:18px;max-width:620px"><div style="display:flex;align-items:center;gap:14px">${localStorage.foto || localStorage.nome ? avatar(56) : `<span style="width:56px;height:56px;border-radius:50%;background:#EEF0F6;color:${MU};display:flex;align-items:center;justify-content:center">${sx.ic('user', 24)}</span>`}<div style="min-width:0"><b style="font-size:16px">${esc(localStorage.nome || 'Sua conta')}</b><div style="font-size:13px;color:${MU};overflow:hidden;text-overflow:ellipsis">${esc(em) || 'Conectado'}</div></div></div>
   <div style="display:flex;gap:10px;flex-wrap:wrap">${sx.btn('Forçar sincronização', 'sec', 'refresh', 'md', '', 'data-a="sync"')}${sx.btn('Sair da conta', 'sec', 'logout', 'md', '', 'data-a="signout"')}</div>
   <div style="border-top:1px solid #EEF0F6;padding-top:18px"><b style="font-size:14px">Excluir minha conta e meus dados</b><p style="font-size:13px;color:${MU};margin:4px 0 12px">Apaga a conta e tudo o que está na nuvem. Isso não pode ser desfeito.</p>${sx.btn('Excluir minha conta', 'dan', 'trash', 'md', '', 'data-a="acctdel"')}</div></div>`
    : `<p style="font-size:14px;color:${MU};margin:0;max-width:520px">Você está usando o Nostos só neste aparelho. Entre na sua conta em <b style="color:${TX}">Bancos e sincronização</b> para guardar os dados na nuvem e usar em outros aparelhos.</p><div style="margin-top:14px">${sx.btn('Ir para Bancos e sincronização', 'pri', 'cloud', 'md', '', 'data-a="sub" data-id="integracoes"')}</div>`;
}
function settings() {
  const T = [['geral', 'Geral', 'sliders', 'Aparência, nome e foto'], ['integracoes', 'Integrações', 'swap', 'Nuvem e bancos'], ['notificacoes', 'Notificações', 'bell', 'Lembretes e avisos'], ['categorias', 'Categorias', 'tag', 'Dos lançamentos'], ['contas', 'Contas', 'wallet', 'Contas e cartões'], ['backup', 'Backup', 'download', 'Exportar e importar']];
  const wide = isWide(), cur = T.find(x => x[0] === S.sub) ? S.sub : (wide ? 'geral' : ''), fn = { geral: subGeral, integracoes: subInteg, casal: subCasal, metas: subMetas, notificacoes: subNotif, menu: subMenu, categorias: categories, contas: accounts, backup: subBackup };
  const row = ([k, l, i, d], on) => `<button data-a="sub" data-id="${k}" class="w-full flex items-center gap-3 text-left px-3 py-3 rounded-xl ${on ? 'bg-bg2' : ''}" style="${on ? 'box-shadow:inset 3px 0 0 var(--v5)' : ''}"><span class="w-9 h-9 rounded-xl flex items-center justify-center bg-bg2 text-violet-300 shrink-0">${ic(i)}</span><span class="flex-1 min-w-0"><span class="block font-medium">${l}</span><span class="block text-[11px] text-neutral-400 truncate">${d}</span></span><span class="text-neutral-500 text-lg">›</span></button>`;
  if (wide) { // desktop: igual ao design "Nostos · Desktop SaaS"
    const { ACC, ACCBG, MU, TX, BD } = sx.C, WN = [['geral', 'Aparência', 'sliders', 'Cor do app, nome e foto'], ['conta', 'Conta e perfil', 'user', 'Sua conta e o acesso a ela'], ['notificacoes', 'Notificações', 'bell', 'Lembretes e avisos'], ['integracoes', 'Bancos e sincronização', 'bank', 'Nuvem e bancos conectados'], ['categorias', 'Categorias', 'tag', 'Categorias dos lançamentos'], ['contas', 'Contas e cartões', 'wallet', 'Contas e cartões cadastrados'], ['backup', 'Dados e backup', 'down', 'Exportar e importar seus dados'], ['seguranca', 'Segurança', 'shield', 'Senha e sessões']], cw = WN.find(x => x[0] === S.sub) || WN[0];
    const nav = sx.card(WN.map(([k, l, i]) => `<button type="button" data-a="sub" data-id="${k}" style="display:flex;align-items:center;gap:12px;height:42px;padding:0 12px;border-radius:10px;border:0;cursor:pointer;font-family:inherit;text-align:left;font-size:14px;font-weight:${k === cw[0] ? 600 : 500};background:${k === cw[0] ? ACCBG : 'transparent'};color:${k === cw[0] ? ACC : '#2B3250'}">${sx.ic(i, 17)}${l}</button>`).join(''), 'width:260px;flex:none;display:flex;flex-direction:column;gap:2px', 10);
    $('#view').innerHTML = sx.pageHead('Configurações', 'Ajustes do app e da sua conta', sx.btn('Salvar alterações', 'pri', 'check', 'md', '', 'data-a="psave"')) + `<div style="display:flex;gap:16px;align-items:flex-start">${nav}<div style="flex:1;min-width:0;background:#fff;border:1px solid ${BD};border-radius:14px;padding:24px">${cw[0] === 'geral' ? '' : `<h2 style="font-size:18px;font-weight:700;margin:0">${cw[1]}</h2><p style="font-size:13px;color:${MU};margin:2px 0 18px">${cw[3]}</p>`}<div id="sub" data-set="${cw[0]}"></div></div></div>`;
    ({ ...fn, conta: subConta, seguranca: subSeg })[cw[0]](); return; }
  if (!cur) { $('#view').innerHTML = `<div class="card !p-2 divide-y divide-slate-200 dark:divide-bd0">${T.map(x => row(x, false)).join('')}</div>` + (Sync.getSession() ? `<div class="card !p-2 mt-4"><button data-a="acctdel" class="w-full flex items-center gap-3 text-left px-3 py-3" style="color:#fb7185"><span class="w-9 h-9 rounded-xl flex items-center justify-center bg-bg2 shrink-0">${ic('user', 'w-5 h-5')}</span><span class="flex-1 font-medium">Excluir minha conta e meus dados</span><span class="text-neutral-500 text-lg">›</span></button></div>` : ''); return; }
  $('#view').innerHTML = `<button data-a="sub" data-id="" class="btn mb-3">← Configurações</button><h2 class="text-lg font-semibold mb-3">${T.find(x => x[0] === cur)[1]}</h2><div id="sub"></div>`; fn[cur]();
}
const PGR = { violeta: ['#6D3BEE', '#A23DE0'], ciano: ['#0891B2', '#22D3EE'], oceano: ['#1D4ED8', '#38BDF8'], azul: ['#4457E0', '#5B7BF0'], inverno: ['#475569', '#94A3B8'], floresta: ['#15803D', '#4ADE80'], carmesim: ['#BE123C', '#FB7185'] };
function aparenciaTop() { // desktop: "Tema de cores", Preferências e Notificações, como no design
  const { ACC, MU, TX } = sx.C, cur = localStorage.pal || 'violeta', snd = localStorage.palsnd !== '0';
  const sw = PALS.map(p => `<button type="button" data-a="pal" data-id="${p[0]}" aria-pressed="${cur === p[0]}" style="border:0;background:none;padding:0;cursor:pointer;font-family:inherit;text-align:center;width:96px"><span style="display:block;height:58px;border-radius:12px;background:linear-gradient(135deg,${PGR[p[0]][0]},${PGR[p[0]][1]});${cur === p[0] ? `outline:2px solid ${ACC};outline-offset:3px` : ''}"></span><span style="display:block;margin-top:8px;font-size:13px;font-weight:${cur === p[0] ? 600 : 500};color:${TX}">${p[0][0].toUpperCase() + p[0].slice(1)}</span></button>`).join('');
  const row = (t, d, right) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 0;border-top:1px solid #EEF0F6"><div><b style="font-size:14px;color:${TX}">${t}</b><div style="font-size:13px;color:${MU}">${d}</div></div>${right}</div>`;
  const h = t => `<h3 style="font-size:16px;font-weight:700;margin:30px 0 10px;color:${TX}">${t}</h3>`;
  return `<h2 style="font-size:18px;font-weight:700;margin:0;color:${TX}">Tema de cores</h2><p style="font-size:13px;color:${MU};margin:2px 0 14px">Escolha a cor do app. Também dá para trocar pela tela de início.</p><div style="display:flex;gap:16px;flex-wrap:wrap;padding:4px">${sw}</div>`
    + h('Preferências') + row('Som ao trocar de cor', 'Gota de água ao mudar o tema', sx.toggle(snd, 'data-a="psnd"'))
    + row('Valores ocultos', 'Troca todos os valores por •••• em todas as telas. Também dá para ligar e desligar pelo olhinho no Início, ao lado de Exportar', sx.toggle(localStorage.hidev === '1', 'data-a="phide"'))
    + h('Notificações') + row('Avisar vencimentos', 'Vencidos, de hoje e dos próximos 7 dias' + (localStorage.nerr ? `<div style="color:${sx.C.RED};margin-top:2px">${esc(localStorage.nerr)}</div>` : ''), sx.toggle(NF().on, 'data-a="pnf"'))
    + h('Perfil e ícone do app');
}
function subGeral() {
  const W = isWide();
  $('#sub').innerHTML = `${W ? aparenciaTop() : ''}<div class="${W ? '' : 'card '}space-y-3" style="max-width:${W ? '620px' : '36rem'};${W ? '' : 'padding:'}">${W ? '' : '<h3 class="font-semibold">Aparência e perfil</h3>'}
   <div class="flex items-center gap-3">${localStorage.foto || localStorage.nome ? avatar(64) : `<span class="w-16 h-16 rounded-full bg-bg2 flex items-center justify-center text-neutral-500">${ic('user', 'w-7 h-7')}</span>`}<div class="flex gap-2 flex-wrap"><label class="btn cursor-pointer">${localStorage.foto ? 'Trocar foto' : 'Adicionar foto'}<input id="fotoIn" type="file" accept="image/*" class="hidden"></label>${localStorage.foto ? '<button type="button" class="btn" data-a="fotodel">Remover</button>' : ''}</div></div>
   ${fld('Seu nome (saudação do painel)', `<input id="nome" class="inp" value="${esc(localStorage.nome || '')}">`)}
   ${W ? '' : `<div><p class="text-sm text-slate-500 mb-2">Paleta de cores</p><div style="display:grid;grid-template-columns:repeat(${W ? 4 : 2},minmax(0,1fr));gap:8px">${PALS.map(p => `<button type="button" data-a="pal" data-id="${p[0]}" class="rounded-xl p-2.5 text-left" style="border:1px solid ${(localStorage.pal || 'violeta') === p[0] ? 'rgb(var(--v5))' : 'rgb(var(--bd0))'}"><span class="flex gap-1 mb-2"><i style="flex:1;height:22px;border-radius:6px;background:${p[5]}"></i><i style="flex:1;height:22px;border-radius:6px;background:${p[3]}"></i></span><span class="text-xs">${p[1]}</span></button>`).join('')}</div></div>`}
   <div><p class="text-sm text-slate-500 mb-2">Ícone do app</p><div style="display:grid;grid-template-columns:repeat(2,${W ? '146px' : 'minmax(0,1fr)'});gap:12px">${[['nostos', 'Nostos escuro'], ['nostos2', 'Nostos claro']].map(([k, n]) => `<button type="button" data-a="icon" data-id="${k}" class="card !p-3 flex flex-col items-center gap-2 ${appIcon() === k ? '!border-violet-500' : ''}"><img src="ic-${k}-192.png" style="width:${W ? 56 : 80}px;height:${W ? 56 : 80}px;border-radius:16px" alt=""><span class="text-sm">${n}</span></button>`).join('')}</div>
   <p class="text-[11px] text-neutral-500 mt-2">Troca o logo do app e o ícone usado na instalação. Se o app já estiver na tela inicial, remova-o e adicione de novo para atualizar o ícone de lá.</p></div></div>`;
  $('#nome').onchange = e => { localStorage.nome = e.target.value.trim(); saveProf(); };
  $('#fotoIn').onchange = async e => { // reduz para 256px quadrado: cabe no localStorage
    const f = e.target.files[0]; if (!f) return;
    try {
      const im = await createImageBitmap(f), m = Math.min(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = 256;
      c.getContext('2d').drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 256, 256);
      localStorage.foto = c.toDataURL('image/jpeg', .85); await saveProf(); render();
    } catch (er) { console.error('foto', er); alert('Não consegui ler essa imagem. Tente outra (JPG ou PNG).'); }
  };
}
const CP_SEC = [['accounts', 'Contas', 'acc'], ['cards', 'Cartões', 'card'], ['goals', 'Limites e metas', 'goal'], ['assets', 'Bens', 'asset'], ['debts', 'Dívidas', 'debt'], ['holdings', 'Investimentos lançados à mão', 'hold'], ['recon', 'Objetivos', 'obj']];
const cpItems = (k, o) => k === 'hold' ? o.hold.filter(h => !h.pl) : k === 'obj' ? (S.rcMine || S.rc).filter(r => r.id.startsWith('obj:') && !r.deleted) : o[k];
function subCasal(skip) {
  const el = $('#sub'); if (!Sync.getSession()) { el.innerHTML = '<div class="card max-w-xl"><p class="text-sm text-slate-500">Entre na sua conta para usar o modo Casal.</p></div>'; return; }
  if (!skip) cpRefresh().then(() => { if (['settings', 'casal'].includes(S.view) && $('#cpbox')) { const k = JSON.stringify([S.couple]); if (k !== el.dataset.k) subCasal(); } });
  const c = S.couple || {}, p = c.partner, pin = c.pending_in || [], pout = c.pending_out || [], o = S.own, ro = S.vm !== 'eu', all = !!p?.i_share_all;
  el.dataset.k = JSON.stringify([S.couple]); S.cpOpen = S.cpOpen || { accounts: true };
  const nm = (x) => esc(x.name || x.ticker || (x.categoryId ? 'Limite: ' + (o.cat.find(k => k.id === x.categoryId)?.name || 'categoria') : 'Item'));
  const tot = CP_SEC.reduce((n, [, , k]) => n + cpItems(k, o).length, 0), on = all ? tot : CP_SEC.reduce((n, [, , k]) => n + cpItems(k, o).filter(x => x.shared).length, 0);
  const av = (t, big) => `<span class="dial-ic" style="${big ? 'width:3.4rem;height:3.4rem;font-size:1.3rem' : ''}"><b>${esc(String(t || '?').slice(0, 1).toUpperCase())}</b></span>`;
  const sec = ([st, label, k]) => {
    const l = cpItems(k, o); if (!l.length) return '';
    const n = all ? l.length : l.filter(x => x.shared).length, open = !!S.cpOpen[st];
    return `<div class="card max-w-xl mb-3 !p-0"><button data-a="cpsec" data-id="${st}" class="w-full flex items-center gap-3 px-4 py-3 text-left" aria-expanded="${open}"><span class="flex-1 font-medium">${label}</span><span class="text-xs ${n ? 'text-violet-300' : 'text-neutral-500'}">${n}/${l.length}</span><span class="text-neutral-500">${open ? '▾' : '▸'}</span></button>${open ? `<div class="px-4 pb-3 border-t border-bd0/40">${all ? '' : `<div class="flex gap-2 py-2"><button class="btn !py-1 text-xs" data-a="shrall" data-st="${st}" data-v="1" ${ro ? 'disabled' : ''}>Marcar todos</button><button class="btn !py-1 text-xs" data-a="shrall" data-st="${st}" data-v="0" ${ro ? 'disabled' : ''}>Limpar</button></div>`}${l.map(x => `<label class="flex items-center gap-3 py-2 text-sm"><input type="checkbox" data-a="shr" data-st="${st}" data-id="${esc(x.id)}" ${x.shared || all ? 'checked' : ''} ${all || ro ? 'disabled' : ''}><span class="truncate flex-1">${nm(x)}</span>${st === 'accounts' || st === 'cards' ? '<span class="text-[11px] text-neutral-500">com lançamentos</span>' : ''}</label>`).join('')}</div>` : ''}</div>`;
  };
  const inv = pin.map(i => `<div class="card max-w-xl mb-4" style="border-color:rgba(167,139,250,.55)"><div class="flex items-center gap-3 mb-2">${av(i.email, true)}<div class="min-w-0"><p class="font-semibold">Convite de parceria</p><p class="text-xs text-neutral-400 truncate">${esc(i.email)}</p></div></div><p class="text-[11px] text-neutral-400 mb-3">Ao aceitar, vocês veem as finanças um do outro <b>somente leitura</b>, mas só o que cada um marcar como compartilhado, e ganham a visão <b>Casal</b> com os dois somados. Você decide o que mostrar e pode desfazer quando quiser.</p><div class="flex gap-2"><button class="btn btn-p flex-1" data-a="cpacc" data-id="${i.id}">Aceitar</button><button class="btn" data-a="cpdec" data-id="${i.id}">Recusar</button></div></div>`).join('');
  const head = !p ? `<div class="card max-w-xl mb-4"><div class="flex justify-center py-2">${av(myName(), true)}</div><p class="text-center font-semibold">Finanças a dois</p><p class="text-center text-xs text-neutral-400 mb-3">Cada um mantém as próprias contas. Vocês escolhem o que mostrar um ao outro e veem tudo somado na visão <b>Casal</b>.</p>
     <div class="flex gap-2"><input id="cpmail" type="email" class="inp flex-1" placeholder="E-mail dela (opcional)" autocomplete="off"><button class="btn btn-p" data-a="cpinv">Convidar</button></div>${pout.map(i => `<div class="flex items-center gap-2 pt-3 text-sm"><span class="flex-1 truncate">Convite ${/@convite\.link$/.test(i.email) ? 'por link' : 'para ' + esc(i.email)} <span class="text-[11px] text-neutral-500">· link vale até ${i.expires ? new Date(i.expires).toLocaleDateString('pt-BR') : '7 dias'}</span></span><button class="btn" data-a="cplink" data-id="${i.id}">Enviar link</button><button class="btn" data-a="cpdec" data-id="${i.id}">Cancelar</button></div>`).join('')}</div>`
  : `<div class="card max-w-xl mb-4 text-center"><div class="flex items-center justify-center gap-3 py-2">${av(myName(), true)}<span class="text-violet-300">${ic('heart', 'w-6 h-6')}</span>${av(ptName(), true)}</div><p class="font-semibold">${esc(myName())} &amp; ${esc(ptName())}</p><p class="text-[11px] text-neutral-500 truncate">${esc(p.email)}</p>
     <p class="text-sm mt-2">${all ? 'Você compartilha <b>tudo</b>' : on ? `Você compartilha <b>${on} de ${tot}</b> itens` : 'Você ainda não compartilha nada'}</p>${p.they_share_all ? `<p class="text-[11px] text-neutral-400 mt-1">${esc(ptName())} compartilhou tudo com você.</p>` : ''}</div>`;
  const mode = p ? `<p class="text-sm font-medium max-w-xl mb-2">O que ${esc(ptName())} pode ver</p><div class="grid gap-2 max-w-xl mb-4" style="grid-template-columns:1fr 1fr">${[['0', 'Só o que eu marcar', 'Você escolhe abaixo, item por item.'], ['1', 'Tudo', 'Todas as suas contas, cartões e metas.']].map(([v, t, d]) => { const sel = (v === '1') === all; return `<button data-a="cpall" data-id="${v}" class="card !p-3 text-left" style="border:2px solid ${sel ? 'rgb(var(--v5))' : 'transparent'}" aria-pressed="${sel}"><span class="flex items-center justify-between"><b class="text-sm">${t}</b>${sel ? '<span class="text-violet-300">✓</span>' : ''}</span><span class="block text-[11px] text-neutral-400 mt-1">${d}</span></button>`; }).join('')}</div>` : '';
  const tail = p ? `<div class="card max-w-xl mb-4"><p class="text-[11px] text-neutral-500 mb-3">🔒 Dados do banco (Open Finance), conferências e histórico de patrimônio nunca são compartilhados. ${ro ? 'Volte para a visão <b>Eu</b> para alterar o que compartilha.' : ''}</p>
     <p class="text-sm font-medium mb-1">Como chamar ${esc(ptName())} neste aparelho</p><div class="flex gap-2 mb-4"><input id="cpname" class="inp flex-1" value="${esc(localStorage.cl_ptn || '')}" placeholder="${esc(p.name || ptName())}"><button class="btn" data-a="cpname">Salvar</button></div>
     <button class="btn" style="border-color:rgba(244,63,94,.6);color:#fb7185" data-a="cpleave">Desfazer parceria</button></div>` : '';
  const msg = S.cpMsg ? `<div class="card max-w-xl mb-4 text-sm" style="border-color:rgba(52,211,153,.5)">${esc(S.cpMsg)}</div>` : ''; S.cpMsg = '';
  el.innerHTML = `<div id="cpbox"></div>${msg}${inv}${head}${mode}${p ? CP_SEC.map(sec).join('') : ''}${tail}`;
}
function subInteg() {
  const ses = Sync.getSession(), ib = plInbox(), st = Sync.getStatus();
  if (!Sync.configured()) { $('#sub').innerHTML = `<div class="card max-w-xl"><h3 class="font-semibold mb-1">Conta e nuvem</h3><p class="text-sm text-slate-500">O login ainda não foi configurado (arquivo <b>config.js</b> sem as chaves do Supabase). Por enquanto os dados ficam só neste aparelho.</p></div>`; return; }
  const TP = { BANK: 'Conta', CREDIT: 'Cartão' };
  const items = (ib?.items || []).map(i => {
    const ac = (ib.accounts || []).filter(a => a.itemId === i.itemId), iv = (ib.investments || []).filter(v => v.itemId === i.itemId);
    const nome = [...new Set(ac.map(a => (a.name || '').split(' ')[0]).filter(Boolean))].join(' + ') || i.connector || 'Banco';
    const lin = ac.map(a => `<div class="flex justify-between text-[12px]"><span class="truncate">${esc(a.name)} <span class="text-neutral-500">· ${TP[a.type] || a.type}${a.number ? ' ' + esc(a.number) : ''}</span></span><span class="tabular-nums">${brl(a.balance)}</span></div>`).join('') + (iv.length ? `<div class="flex justify-between text-[12px]"><span>${iv.length} investimento(s)</span><span class="tabular-nums">${brl(iv.reduce((x, v) => x + v.balance, 0))}</span></div>` : '');
    return `<div class="py-2 border-b border-bd0/40"><div class="flex items-center gap-2"><div class="flex-1 min-w-0"><div class="text-sm font-medium truncate">${esc(nome)} <span class="text-[11px] text-neutral-500 font-normal">via ${esc(i.connector || 'Open Finance')}</span></div><div class="text-[11px] text-neutral-500">${i.consentExpiresAt ? 'Autorização até ' + new Date(i.consentExpiresAt).toLocaleDateString('pt-BR') : ''}${i.lastUpdatedAt ? ' · atualizado ' + new Date(i.lastUpdatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''}</div></div><button class="btn" data-a="bankdel" data-id="${esc(i.itemId)}">Desconectar</button></div><div class="mt-1 space-y-0.5">${lin}</div></div>`;
  }).join('');
  $('#sub').innerHTML = `<div class="card max-w-xl mb-4"><h3 class="font-semibold mb-1">Conta</h3><div id="gst" class="text-xs mb-3 p-2 rounded-lg bg-bg2/60"></div>
   <p class="text-sm mb-1">${ses ? 'Entrou como <b>' + esc(ses.email || '') + '</b>' : 'Você não está logada(o).'}</p>
   <p class="text-[11px] text-neutral-500 mb-3">Seus dados são sincronizados na sua conta e só você os vê. O app continua funcionando offline.</p>
   <div class="flex gap-2 flex-wrap"><button class="btn" data-a="sync">Forçar sincronização</button><button class="btn" data-a="signout">Sair</button></div></div>
   <div class="card max-w-xl mb-4"><h3 class="font-semibold mb-1">Bancos conectados (Open Finance)</h3>${items || '<p class="text-sm text-slate-500 mb-2">Nenhum banco conectado.</p>'}<div class="pt-3"><button class="btn btn-p" data-a="bankconnect">Conectar banco</button></div>
   <div class="mt-4 pt-3 border-t border-bd0/40"><p class="text-sm font-medium mb-1">Já conectou no Pluggy antes?</p><p class="text-[11px] text-neutral-500 mb-2">Se aparecer ITEM_USER_ALREADY_EXISTS, a conexão já existe na sua conta Pluggy. Cole aqui o ID do item (formato 8-4-4-4-12, em dashboard.pluggy.ai &gt; Items ou no segredo PLUGGY_ITEM_IDS do app antigo) para vinculá-la, sem novo login.</p><div class="flex gap-2"><input id="itemId" class="inp flex-1" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" autocomplete="off" spellcheck="false"><button class="btn" data-a="bankimport">Vincular</button></div></div></div>
   <div class="card max-w-xl"><h3 class="font-semibold mb-1">Privacidade (LGPD)</h3><p class="text-[11px] text-neutral-500 mb-2">Você pode apagar a conta e TODOS os dados (inclusive no servidor e as conexões bancárias). Não dá para desfazer. Antes, use Exportar backup se quiser guardar uma cópia.</p><button class="btn" style="border-color:rgba(244,63,94,.6)" data-a="acctdel">Excluir minha conta e meus dados</button></div>`;
  DB.queue().then(q => { $('#gst').innerHTML = `Situação: <b>${(ST[st] || ST.offline)[0]}</b> · ${q.length} alteração(ões) aguardando envio${st === 'error' && Sync.getErr() ? `<br><span class="text-rose-400">Último erro: ${esc(Sync.getErr())}</span>` : ''}`; });
  { const t = plSched(), at = +localStorage.pl_at, nx = plNext();
    $('#sub').insertAdjacentHTML('beforeend', `<div class="card max-w-xl mt-4"><h3 class="font-semibold mb-1">Consulta do extrato bancário</h3>
     <p class="text-sm text-slate-500 mb-3">Escolha em que horários o banco é consultado (Open Finance), de <b>1 a 3 vezes por dia</b>. Deixe em branco os que não quiser usar. Horário de Brasília.</p>
     <div class="grid grid-cols-3 gap-3" style="align-items:end">${[0, 1, 2].map(i => fld(`${i + 1}ª consulta${i ? ' (opcional)' : ''}`, `<input id="pst${i}" type="time" ${i ? '' : 'required'} class="inp" value="${t[i] || ''}">`)).join('')}</div>
     <div class="flex gap-2 flex-wrap items-center pt-3"><button class="btn btn-p" data-a="plsched">Salvar horários</button><button class="btn" data-a="plsched" data-id="padrao">Restaurar padrão</button></div>
     <p class="text-[11px] text-neutral-400 mt-3">Próxima leitura no app: <b>${nx.toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</b> · última: ${at ? new Date(at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca'}<br>O servidor confere a cada hora cheia e consulta no horário escolhido (precisão de hora); o app lê o resultado cerca de 12 minutos depois. O Meu Pluggy só renova os dados do banco a cada 24 h, então consultar mais vezes busca o que já estiver disponível.</p></div>`); }
}
function subMetas() {
  const l = inMonth(S.month), r = sum(l, 'income'), d = sum(l, 'expense'), mp = +metaV('poup', 20), real = r > 0 ? Math.round((r - d) / r * 100) : 0, ok = r > 0 && real >= mp;
  $('#sub').innerHTML = `<div class="card max-w-xl mb-3" style="display:block"><h3 class="font-semibold">Meta de poupança</h3><p class="text-xs text-slate-500 mt-1 mb-3">% da renda que você quer guardar por mês</p>
   <div class="flex items-center gap-3"><div class="flex items-center gap-1"><input id="mp" type="number" min="0" max="100" class="inp" style="width:5.5rem" value="${mp}"><span class="text-sm text-neutral-400">%</span></div><div class="flex-1">${ok ? `<div class="h-2 rounded-full bg-neutral-200 dark:bg-bg2"><div class="h-2 rounded-full" style="width:100%;background:#34d399"></div></div>` : bar(Math.min(100, Math.round(Math.max(0, real) / mp * 100)), false)}</div></div>
   <p class="text-xs mt-2 ${ok ? 'text-emerald-400' : 'text-neutral-400'}">${r > 0 ? (ok ? 'Meta batida' : 'Abaixo da meta') + ' · você guardou ' + real + '% em ' + ml(S.month) : 'Registre receitas para medir a meta.'}</p>
   <div class="mt-3 max-w-xs">${fld('Alerta Real × Proj. (% de divergência; 0 desliga)', `<input id="dvp" type="number" min="0" max="100" step="0.5" class="inp" value="${localStorage.devPct ?? 5}">`)}</div>
   <div class="mt-3 max-w-xs">${fld('Meta de reserva (meses)', `<input id="mr" type="number" min="1" max="60" class="inp" value="${metaV('runway', 12)}">`)}</div></div>
   ${isWide() ? '' : objCard()}
   <div class="card max-w-xl" style="display:block"><div class="flex items-center justify-between mb-1"><h3 class="font-semibold">Limites por categoria</h3><button data-a="new-goal" class="btn btn-p">+ Nova meta</button></div><p class="text-xs text-neutral-500 mb-1">Limite mensal de gastos por categoria. O progresso usa o mês do filtro.</p>
   ${S.goal.map(g => { const sp = l.filter(t => t.type === 'expense' && t.categoryId === g.categoryId).reduce((x, t) => x + t.amount, 0), p = Math.min(100, Math.round(sp / g.limit * 100)) || 0;
    return `<div class="border-t border-slate-200 dark:border-bd0" style="padding:.75rem 0"><div class="flex items-center justify-between flex-wrap gap-x-2"><span class="flex items-center gap-2">${cat(g.categoryId).icon} ${esc(cat(g.categoryId).name)}</span><span class="text-sm text-neutral-400">${brl(sp)} / ${brl(g.limit)}<button data-a="edit-goal" data-id="${g.id}" class="inline-flex items-center justify-center align-middle" style="width:36px;height:36px">${ic('pencil', 'w-4 h-4')}</button><button data-a="del-goal" data-id="${g.id}" class="inline-flex items-center justify-center align-middle" style="width:36px;height:36px">${ic('trash', 'w-4 h-4')}</button></span></div><div class="mt-2">${bar(p, p >= 100)}</div></div>`; }).join('') || '<p class="text-neutral-500 py-2">Nenhuma meta criada.</p>'}</div>`;
}
const objs = () => S.rc.filter(r => r.id.startsWith('obj:') && !r.deleted).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
function objRows() {
  const l = objs(), m0 = nowDate().slice(0, 7), mm = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5) - +a.slice(5));
  const row = o => { const p = o.target > 0 ? Math.min(100, Math.round(o.saved / o.target * 100)) : 0, falta = Math.max(0, o.target - o.saved), n = o.due ? Math.max(1, mm(m0, o.due)) : 0, ok = falta <= 0;
    return `<div class="border-t border-slate-200 dark:border-bd0" style="padding:.85rem 0"><div class="flex items-center gap-2"><div class="flex-1 min-w-0"><p class="font-semibold truncate">${esc(o.name)}</p><p class="text-[11px] text-neutral-400">${o.due ? 'até ' + ml(o.due) : 'sem prazo'} · meta ${brl(o.target)}</p></div><button data-a="obj-add" data-id="${o.id}" class="btn" style="padding:.35rem .7rem">+ Guardar</button><button data-a="edit-obj" data-id="${o.id}" aria-label="Editar" class="p-1.5">${ic('pencil', 'w-4 h-4')}</button></div>
      <div style="height:8px;border-radius:6px;background:rgb(var(--bd0));margin:10px 0 6px;overflow:hidden"><div style="width:${p}%;height:8px;background:${ok ? '#34d399' : 'rgb(var(--v5))'}"></div></div>
      <p class="text-xs ${ok ? 'text-emerald-400' : 'text-neutral-400'}">${ok ? 'Objetivo alcançado 🎉' : `${brl(o.saved)} guardados (${p}%) · faltam ${brl(falta)}${n ? ` · ${brl(falta / n)}/mês até o prazo` : ''}`}</p></div>`; };
  return l.map(row).join('') || '<p class="text-sm text-neutral-500 pt-2">Nenhum objetivo ainda.</p>';
}
function objCard() {
  return `<div class="card max-w-xl mb-3" style="display:block"><div class="flex items-center justify-between mb-1"><h3 class="font-semibold">Objetivos</h3><button data-a="new-obj" class="btn btn-p">+ Novo objetivo</button></div><p class="text-xs text-neutral-500 mb-1">Viagem, reserva de emergência, entrada de um bem… defina o valor, o prazo e acompanhe quanto já guardou.</p>${objRows()}</div>`;
}
const objPop = () => openModal('Objetivos', `<div style="margin-top:.25rem">${objRows()}</div><button type="button" data-a="new-obj" class="btn btn-p w-full">+ Novo objetivo</button>`, null, true);

/* ---- seletor de data/mês no padrão do app (substitui o calendário nativo do navegador) ---- */
const WD = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'], p2 = n => String(n).padStart(2, '0');
const fplab = (t, v) => !v ? (t === 'month' ? 'Sem prazo' : 'Selecionar') : t === 'month' ? `${MESF[+v.slice(5) - 1].slice(0, 3)}/${v.slice(0, 4)}` : fdate(v);
const fpick = (t, idn, v = '', cls = 'inp') => `<div class="fp" data-t="${t}"><input type="hidden" ${idn} value="${v}"><button type="button" data-a="fpo" class="${cls}" style="text-align:left;display:flex;align-items:center;justify-content:space-between;cursor:pointer"><span>${fplab(t, v)}</span><span class="text-neutral-400">▾</span></button><div class="fppop"></div></div>`;
let FPR = null; // o calendário é um pop-up no <body>: não fica preso dentro do formulário
function fpDraw(root) {
  const t = root.dataset.t, v = $('input', root).value, open = root.dataset.open === '1'; let pop = $('#fpover'); if (!open) { pop?.remove(); FPR = null; return; }
  if (!pop) { pop = document.createElement('div'); pop.id = 'fpover'; pop.className = 'fpbd'; pop.dataset.a = 'fpx'; document.body.appendChild(pop); } FPR = root;
  const Y = +root.dataset.y, M = +root.dataset.mo, arrow = (d, x) => `<button type="button" data-a="fpy" data-d="${d}" class="flex items-center justify-center rounded-xl" style="width:40px;height:40px;border:1px solid rgb(var(--bd0))">${x}</button>`;
  const cell = (on, lb, val, extra = '') => `<button type="button" data-a="fps" data-v="${val}" class="rounded-xl text-sm ${on ? 'font-bold text-white' : ''}" style="height:${t === 'month' ? 44 : 38}px;${on ? 'background:linear-gradient(135deg,#7c5cf0,#5b4bd6)' : 'background:rgb(255 255 255/.04)'}${extra}">${lb}</button>`;
  let head, grid, foot;
  if (t === 'month') {
    head = `${arrow(-1, '‹')}<b>${Y}</b>${arrow(1, '›')}`;
    grid = `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:.4rem">${MESF.map((n, i) => cell(v === Y + '-' + p2(i + 1), n.slice(0, 3), Y + '-' + p2(i + 1))).join('')}</div>`;
    foot = `<button type="button" data-a="fps" data-v="" class="text-sm text-neutral-400" style="min-height:40px">Limpar</button><button type="button" data-a="fpn" class="text-sm font-semibold text-violet-400" style="min-height:40px">Este mês</button>`;
  } else {
    const first = new Date(Y, M - 1, 1).getDay(), nd = new Date(Y, M, 0).getDate(), days = [...Array(first).fill('<span></span>'), ...Array.from({ length: nd }, (_, i) => { const d = Y + '-' + p2(M) + '-' + p2(i + 1); return cell(v === d, i + 1, d, d === nowDate() && v !== d ? ';box-shadow:inset 0 0 0 1px rgb(var(--v5))' : ''); })];
    head = `${arrow(-1, '‹')}<b>${MESF[M - 1]} ${Y}</b>${arrow(1, '›')}`;
    grid = `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:.25rem" class="text-center text-[11px] text-neutral-400">${WD.map(x => `<span>${x}</span>`).join('')}${days.join('')}</div>`;
    foot = `<span></span><button type="button" data-a="fpn" class="text-sm font-semibold text-violet-400" style="min-height:40px">Hoje</button>`;
  }
  pop.innerHTML = `<div class="card" style="display:block;width:min(340px,100%);padding:.9rem"><div class="flex items-center justify-between mb-3">${head}</div>${grid}<div class="flex items-center justify-between mt-3 pt-2 border-t border-slate-200 dark:border-bd0">${foot}</div></div>`;
}
function fpAct(b, a) {
  const root = b.closest('.fp') || FPR, inp = $('input', root), t = root.dataset.t;
  const setv = v => { inp.value = v; $('button span', root).textContent = fplab(t, v); root.dataset.open = '0'; fpDraw(root); inp.dispatchEvent(new Event('change', { bubbles: true })); };
  if (a === 'fpo') { const o = root.dataset.open !== '1', v = inp.value || nowDate(); root.dataset.open = o ? '1' : '0'; root.dataset.y = v.slice(0, 4); root.dataset.mo = +v.slice(5, 7); fpDraw(root); }
  else if (a === 'fpy') { const d = +b.dataset.d; if (t === 'month') root.dataset.y = +root.dataset.y + d; else { let M = +root.dataset.mo + d, Y = +root.dataset.y; if (M < 1) { M = 12; Y--; } if (M > 12) { M = 1; Y++; } root.dataset.mo = M; root.dataset.y = Y; } fpDraw(root); }
  else if (a === 'fps') setv(b.dataset.v);
  else if (a === 'fpn') setv(t === 'month' ? nowDate().slice(0, 7) : nowDate());
}
function objHome() { // só o objetivo com prazo mais próximo; toque abre o popup com todos
  const all = objs(), o = all.find(x => x.saved < x.target) || all[0], more = all.length - 1;
  const p = o && o.target > 0 ? Math.min(100, Math.round(o.saved / o.target * 100)) : 0;
  const body = !o ? '<p class="text-sm text-neutral-500 py-2">Defina objetivos como viagem ou reserva de emergência e acompanhe o progresso aqui.</p>'
    : `<div class="cursor-pointer" style="padding:.55rem 0"><div class="flex justify-between text-sm gap-2"><span class="truncate">${esc(o.name)}</span><b>${p}%</b></div><div style="height:6px;border-radius:5px;background:rgb(var(--bd0));margin:6px 0 3px;overflow:hidden"><div style="width:${p}%;height:6px;background:${p >= 100 ? '#34d399' : 'rgb(var(--v5))'}"></div></div><p class="text-[11px] text-neutral-400">${brl(o.saved)} de ${brl(o.target)}${o.due ? ' · até ' + ml(o.due) : ''}${more > 0 ? ` · +${more} objetivo(s)` : ''}</p></div>`;
  return `<div data-a="obj-pop" class="card cursor-pointer" style="display:block"><div class="flex items-center justify-between mb-1"><h3 class="font-semibold">Objetivos</h3></div>${body}</div>`;
}
function objForm(o = {}) {
  const f = openModal(o.id ? 'Editar objetivo' : 'Novo objetivo', `${fld('Nome', `<input name="name" required class="inp" placeholder="Ex.: Viagem, Reserva de emergência" value="${esc(o.name || '')}">`)}
   ${fld('Valor do objetivo (R$)', `<input name="target" type="number" step="0.01" min="1" required class="inp" value="${o.target ?? ''}">`)}
   ${fld('Já guardado (R$)', `<input name="saved" type="number" step="0.01" min="0" class="inp" value="${o.saved ?? 0}">`)}
   ${fld('Prazo (opcional)', `${fpick('month', 'name="due"', o.due || '')}`)}
   ${o.id ? `<button type="button" data-a="del-obj" data-id="${o.id}" class="btn w-full" style="border-color:rgba(244,63,94,.6);color:#fb7185">Excluir objetivo</button>` : ''}`,
    d => DB.put('recon', { id: o.id || 'obj:' + uid(), name: d.name.trim(), target: parseFloat(d.target), saved: parseFloat(d.saved) || 0, due: d.due || '' }).then(() => { if (S.view === 'metas') subMetas(); return true; }));
}
function objAdd(o) {
  openModal('Guardar em ' + esc(o.name), `<p class="text-xs text-neutral-400">Faltam ${brl(Math.max(0, o.target - o.saved))}. Use valor negativo para retirar.</p>${fld('Valor (R$)', `<input name="v" type="number" step="0.01" required class="inp">`)}`,
    d => DB.put('recon', { ...o, saved: Math.max(0, o.saved + parseFloat(d.v)), log: [...(o.log || []), { d: nowDate(), v: parseFloat(d.v) }].slice(-30) }).then(() => { if (S.view === 'metas') render(); return true; }));
}
function goalForm(g = {}) {
  const f = openModal(g.id ? 'Editar meta' : 'Nova meta', `${fld('Categoria', `<select name="categoryId" class="inp">${opts(S.cat.filter(c => c.type === 'expense').map(c => [c.id, c.name]), g.categoryId)}</select>`)}
   ${fld('Limite mensal (R$)', `<input name="limit" type="number" step="0.01" min="1" required class="inp" value="${g.limit ?? ''}">`)}`,
    d => DB.put('goals', { ...g, id: g.id || uid(), categoryId: d.categoryId, limit: parseFloat(d.limit) }).then(() => true));
  if (g.id) wideTrash(f, 'del-goal', g.id, 'Excluir limite');
}
async function bkPaint() {
  const el = $('#bklist'); if (!el) return;
  if (!Sync.getSession()) { el.textContent = 'Entre na sua conta para usar o backup em nuvem.'; return; }
  try { const l = await Sync.listBackups(); $('#bklist') && ($('#bklist').innerHTML = l.length ? l.map(x => `<div class="flex items-center gap-2 py-2 border-b border-bd0/40"><span class="flex-1">${new Date(x.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} <span class="text-[11px] text-neutral-500">· ${x.n_records} registros</span></span><button class="btn !py-1 text-xs" data-a="bkrest" data-id="${x.id}">Restaurar</button></div>`).join('') : 'Nenhum backup ainda. O primeiro é feito sozinho em breve.'); }
  catch (e) { el.textContent = 'Não consegui carregar os backups agora.'; }
}
function subBackup() {
  const lb = localStorage.lastBackup;
  $('#sub').innerHTML = `<div class="card max-w-xl mb-3" style="display:block"><h3 class="font-semibold">Exportar</h3><p class="text-xs text-slate-500 mt-1 mb-3">Guarde uma cópia dos seus dados antes de mudanças grandes.</p>
   <div class="flex gap-2 flex-wrap"><button class="btn btn-p" data-a="export-json">Backup completo (JSON)</button>${isWide() ? '<button class="btn" data-a="xlsx" data-id="mes">Excel do mês</button><button class="btn" data-a="xlsx" data-id="all">Excel completo</button>' : ''}</div>
   <p class="text-xs text-slate-500 mt-3">Último backup: ${lb ? new Date(lb).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca neste aparelho'}</p></div>
   <div class="card max-w-xl mb-3" id="bkcloud" style="display:block"><h3 class="font-semibold">Backups automáticos (nuvem)</h3><p class="text-xs text-slate-500 mt-1 mb-3">Uma cópia por semana, guardada na sua conta: a nova substitui a anterior, então fica sempre só a mais recente. Restaurar traz de volta o que foi apagado ou alterado por engano.</p><div id="bklist" class="text-sm text-neutral-400">Carregando…</div><button class="btn mt-3" data-a="bknow">Fazer backup agora</button></div>
   <div class="card max-w-xl" style="display:block"><h3 class="font-semibold">Importar</h3><p class="text-xs text-slate-500 mt-1 mb-3">Restaura de um arquivo JSON. A importação mescla com os dados atuais (o registro mais recente vence).</p><button class="btn" data-a="import-json">Escolher arquivo…</button></div>`;
  bkPaint();
}
/* ================= Busca, patrimônio e menu ================= */
const appIcon = () => localStorage.appIcon === 'nostos2' ? 'nostos2' : 'nostos';
async function applyIcon() {
  const k = appIcon(), set = (sel, href) => { const e = document.querySelector(sel); if (e) e.href = href; };
  set('link[rel="icon"]', `ic-${k}-192.png`); set('link[rel="apple-touch-icon"]', `ic-${k}-180.png`);
  document.querySelectorAll('.app-logo').forEach(i => { i.src = `ic-${k}-192.png`; });
  if (k === 'nostos') return set('link[rel="manifest"]', 'manifest.json');
  try { // manifesto dinâmico: nome e ícone usados na INSTALAÇÃO acompanham a escolha
    const m = await (await fetch('manifest.json')).json(), abs = u => new URL(u, location.href).href;
    m.start_url = abs(m.start_url); m.scope = abs(m.scope);
    m.icons = [192, 512].map(z => ({ src: abs(`ic-${k}-${z}.png`), sizes: `${z}x${z}`, type: 'image/png', purpose: 'any' }));
    m.icons.push({ src: abs(`ic-${k}-m512.png`), sizes: '512x512', type: 'image/png', purpose: 'maskable' });
    set('link[rel="manifest"]', URL.createObjectURL(new Blob([JSON.stringify(m)], { type: 'application/manifest+json' })));
  } catch {}
}
const closeDrawer = () => { $('#side').classList.remove('open'); $('#scrim').classList.add('hidden'); };
function openSearchW() { // desktop: busca no estilo do design (transações, "ir para" e ações)
  const { MU, TX, ACC, ACCBG } = sx.C, f = openModal('Buscar', `<div class="sch-h">${sx.ic('search', 20)}<input id="q" placeholder="Buscar transações, contas, cartões" autocomplete="off"><kbd>Esc</kbd></div><div id="qres"></div>`, null, true);
  f.classList.add('sch'); let on = 0;
  const hd = t => `<div style="padding:14px 20px 6px;font-size:12px;font-weight:700;color:${MU}">${t}</div>`, it = (icn, lb, rt, at, i) => `<button type="button" ${at} data-i="${i}" class="sch-i" style="display:flex;align-items:center;gap:14px;width:calc(100% - 16px);margin:0 8px;height:48px;padding:0 12px;border:0;border-radius:10px;background:${i === on ? ACCBG : 'transparent'};color:${TX};font-size:15px;font-family:inherit;cursor:pointer;text-align:left"><span style="color:${i === on ? ACC : MU};display:flex">${sx.ic(icn, 18)}</span><b style="flex:1;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${lb}</b><span style="font-size:13px;color:${MU};white-space:nowrap">${rt}</span></button>`;
  const run = () => { const q = $('#q').value.trim().toLowerCase(), tx = q ? S.tx.filter(t => t.description.toLowerCase().includes(q)).sort(byDesc).slice(0, 6) : [], go = NAV.filter(n => n[0] !== 'dashboard' || true).filter(n => !q || n[2].toLowerCase().includes(q)).slice(0, q ? 4 : 5), ac = [['plus', 'Nova transação', 'tx'], ['swap', 'Nova transferência', 'tr']].filter(a => !q || a[1].toLowerCase().includes(q)); let i = 0;
    const html = (tx.length ? hd('Transações') + tx.map(t => it('list', esc(t.description), `${fdate(t.date).slice(0, 5)} · ${t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}${brl(t.amount)}`, `data-a="edit-tx" data-id="${t.id}"`, i++)).join('') : '') + (go.length ? hd('Ir para') + go.map(n => it(n[1], n[2], 'Aba', `data-a="nav" data-id="${n[0]}"`, i++)).join('') : '') + (ac.length ? hd('Ações') + ac.map(a => it(a[0], a[1], '', `data-a="sgo" data-id="${a[2]}"`, i++)).join('') : '');
    $('#qres').innerHTML = (html || `<p style="padding:20px;margin:0;font-size:14px;color:${MU}">Nada encontrado para “${esc(q)}”.</p>`) + (q || tx.length ? '' : `<p style="padding:8px 20px 14px;margin:0;font-size:12.5px;color:${MU}">A busca vale para todas as datas.</p>`); };
  $('#q').oninput = () => { on = 0; run(); }; run(); $('#q').focus();
  $('#q').onkeydown = e => { const n = document.querySelectorAll('#qres .sch-i').length; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : n - 1)) % Math.max(1, n); run(); } else if (e.key === 'Enter') { e.preventDefault(); document.querySelector('#qres .sch-i[data-i="' + on + '"]')?.click(); } };
}
const nread = () => { try { return new Set(JSON.parse(localStorage.nread || '[]')); } catch { return new Set(); } };
const markRead = ks => { const r = nread(); ks.forEach(k => r.add(k)); localStorage.nread = JSON.stringify([...r].slice(-300)); paintBell(); };
function bellList() { // vencimentos e recebimentos, do mais antigo ao mais novo
  const { OK, OKBG, RED, REDBG, WARN, WARNBG, BLUE, BLUEBG } = sx.C, a = alerts(), hj = a.hoje, dd = d => Math.round((Date.parse(d) - Date.parse(hj)) / 864e5), rel = d => { const n = dd(d); return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : n > 0 ? `em ${n} dias` : `há ${-n} dias`; };
  return [...a.over.map(t => ({ k: 'o' + t.id + t.date, red: 1, d: t.date, i: 'cal', bg: REDBG, c: RED, t: `${t.description} venceu`, s: `${brl(t.amount)} · ${t.cardId ? cardName(t.cardId) : accName(t.accountId)}`, at: `data-a="gpay" data-id="${t.id}"` })),
    ...a.fOver.map(x => ({ k: 'fo' + x.c.id + x.m, red: 1, d: x.due, i: 'card', bg: REDBG, c: RED, t: `Fatura ${x.c.name} venceu`, s: brl(x.v), at: `data-a="card" data-id="${x.c.id}" data-m="${x.m}"` })),
    ...a.rOver.map(t => ({ k: 'ro' + t.id + t.date, red: 1, d: t.date, i: 'up', bg: WARNBG, c: WARN, t: `${t.description} a receber`, s: `${brl(t.amount)} · atrasado`, at: `data-a="gpay" data-id="${t.id}"` })),
    ...a.soon.map(t => ({ k: 's' + t.id + t.date, d: t.date, i: 'cal', bg: WARNBG, c: WARN, t: `${t.description} vence ${rel(t.date)}`, s: `${brl(t.amount)} · ${t.cardId ? cardName(t.cardId) : accName(t.accountId)}`, at: `data-a="gpay" data-id="${t.id}"` })),
    ...a.fSoon.map(x => ({ k: 'fs' + x.c.id + x.m, d: x.due, i: 'card', bg: BLUEBG, c: BLUE, t: `Fatura ${x.c.name} vence ${rel(x.due)}`, s: brl(x.v), at: `data-a="card" data-id="${x.c.id}" data-m="${x.m}"` })),
    ...a.rSoon.map(t => ({ k: 'rs' + t.id + t.date, d: t.date, i: 'up', bg: OKBG, c: OK, t: `${t.description} a receber ${rel(t.date)}`, s: brl(t.amount), at: `data-a="gpay" data-id="${t.id}"` }))].sort((x, y) => x.d.localeCompare(y.d));
}
function bellPop() { // desktop: notificações em pop-over (vencimentos e recebimentos)
  if ($('#npop')) return $('#npop').remove();
  const { MU, TX, BD } = sx.C, rd = nread(), all = bellList().filter(x => !rd.has(x.k)), L = all.slice(0, 8), nu = all.length; // lida sai do sino
  const row = x => `<button type="button" ${x.at} data-k="${x.k}" style="display:flex;gap:14px;width:100%;padding:14px 20px;border:0;border-top:1px solid #EEF0F6;background:${rd.has(x.k) ? '#fff' : '#F6F4FF'};text-align:left;cursor:pointer;font-family:inherit;color:${TX}"><span style="width:36px;height:36px;border-radius:10px;background:${x.bg};color:${x.c};display:flex;align-items:center;justify-content:center;flex:none">${sx.ic(x.i, 18)}</span><span style="min-width:0"><b style="display:block;font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.t)}</b><span style="display:block;font-size:13px;color:${MU}">${esc(x.s)}</span></span></button>`;
  document.body.insertAdjacentHTML('beforeend', `<div id="npop"><div data-a="npx" style="position:fixed;inset:0;z-index:440;background:rgba(14,18,48,.38)"></div><div role="dialog" aria-label="Notificações" style="position:fixed;top:68px;right:32px;width:400px;max-height:calc(100vh - 100px);overflow-y:auto;z-index:450;background:#fff;border:1px solid ${BD};border-radius:16px;box-shadow:0 18px 50px rgba(20,26,45,.22);color:${TX}"><div style="display:flex;justify-content:space-between;align-items:center;padding:18px 20px 14px"><b style="font-size:16px">Notificações</b><button type="button" data-a="${nu ? 'nread' : 'bellgo'}" style="border:0;background:none;color:${MU};font-size:13px;font-weight:600;cursor:pointer;font-family:inherit">${nu ? 'Marcar como lidas' : 'Ver pagamentos'}</button></div>${L.map(row).join('') || `<p style="margin:0;padding:18px 20px 22px;border-top:1px solid #EEF0F6;font-size:14px;color:${MU}">Nada novo por aqui. Tudo em dia.</p>`}</div></div>`);
}
function openSearch() {
  if (isWide()) return openSearchW();
  openModal('Buscar transação', `<input id="q" placeholder="Digite parte da descrição..." class="inp" autocomplete="off"><div id="qres" class="max-h-[55vh] overflow-y-auto"></div>`, null, true);
  const run = () => { const q = $('#q').value.trim().toLowerCase(), r = q ? S.tx.filter(t => t.description.toLowerCase().includes(q)).sort(byDesc).slice(0, 60) : [];
    $('#qres').innerHTML = r.map(t => `<button type="button" data-a="edit-tx" data-id="${t.id}" class="w-full flex items-center gap-3 py-2 text-left border-b border-slate-200 dark:border-bd0"><span class="flex-1 min-w-0"><span class="block text-sm truncate">${esc(t.description)}</span><span class="block text-[11px] text-neutral-500">${fdate(t.date)} · ${esc(t.type === 'transfer' ? 'Transferência' : cat(t.categoryId).name)}</span></span><b class="text-sm ${t.type === 'income' ? 'text-emerald-400' : t.type === 'expense' ? 'text-rose-400' : ''}">${brl(t.amount)}</b></button>`).join('') || `<p class="text-sm text-neutral-500 py-3">${q ? 'Nada encontrado.' : 'A busca vale para todas as datas.'}</p>`; };
  $('#q').oninput = run; run(); $('#q').focus();
}
function patrimonio() {
  const m = nowDate().slice(0, 7), W = isWide(), kf = v => Math.abs(v) >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0).replace('.', ',') + 'k' : String(v);
  const nwAt = ym => { const e = addMonths(ym + '-01', 1).slice(0, 10), end = addDays(e, -1); return S.acc.reduce((s, a) => s + balC(a, end), 0) + invAt(end) + sumBy(S.asset, x => x.value) - sumBy(S.debt, d => debtBal(d, ym)) - S.card.reduce((s, c) => s + Math.max(0, cardUsedAt(c, end)), 0); };
  const cont = S.acc.reduce((s, a) => s + balC(a), 0), inv = sumBy(S.hold, hv), bens = sumBy(S.asset, x => x.value), dv = sumBy(S.debt, d => debtBal(d, m)), cart = S.card.reduce((s, c) => s + Math.max(0, used(c)), 0), liq = cont + inv + bens - dv - cart;
  const pos = [['Contas', Math.max(0, cont), '#8b5cf6'], ['Investimentos', inv, '#34d399'], ['Bens', bens, '#fbbf24']], tot = pos.reduce((s, x) => s + x[1], 0) || 1;
  const bar = `<div style="display:flex;height:${W ? 14 : 12}px;border-radius:99px;overflow:hidden;gap:2px;background:rgb(var(--bd0))">${pos.map(x => `<div style="width:${x[1] / tot * 100}%;background:${x[2]}"></div>`).join('')}</div><div class="flex flex-wrap mt-3 text-xs" style="gap:6px 16px">${pos.map(x => `<span class="flex items-center gap-1.5"><i style="width:9px;height:9px;border-radius:50%;background:${x[2]}"></i><span class="text-neutral-400">${x[0]}</span> <b>${brl(x[1])}</b></span>`).join('')}</div>`;
  const kp = (l, v, c, sub, a = '') => `<div ${a} class="card !p-3 ${a ? 'cursor-pointer' : ''}" style="min-width:0"><p class="text-xs text-neutral-400 truncate">${l}</p><p class="font-bold ${c}" style="font-size:19px">${brl(v)}</p><p class="text-[11px] text-neutral-500 truncate">${sub}</p></div>`;
  const kpis = `<div class="grid gap-3" style="grid-template-columns:repeat(${W ? 'auto-fit,minmax(10.5rem' : '2,minmax(0'},1fr))">${W ? kp('Patrimônio líquido', liq, liq >= 0 ? 'text-emerald-400' : 'text-rose-400', 'contas + invest. + bens − dívidas') : ''}${kp('Saldo em contas', cont, '', `${S.acc.length} conta(s)`, 'data-a="kpi" data-id="saldo"')}${kp('Investimentos', inv, '', `${S.hold.length} ativo(s)`, 'data-a="inv"')}${kp('Bens', bens, '', `${S.asset.length} item(ns)`)}${kp('Dívidas', dv, 'text-rose-400', `${S.debt.length} contrato(s)`)}${kp('Cartões em aberto', cart, 'text-rose-400', `${S.card.length} cartão(ões)`, 'data-a="payd"')}</div>`;
  const ico = (i, c = '') => `<span class="w-9 h-9 rounded-xl flex items-center justify-center bg-bg2 text-violet-300 shrink-0">${ic(i)}</span>`;
  const row = (n, sub, v, kk, id, i, extra = '', neg = false) => `<div class="flex items-center gap-3 py-2.5 border-t border-slate-200 dark:border-bd0">${ico(i)}<div class="flex-1 min-w-0"><p class="font-medium truncate">${esc(n)}</p><p class="text-[11px] text-neutral-400">${sub}</p>${extra}</div><b class="${neg ? 'text-rose-400' : ''}">${brl(v)}</b><button data-a="edit-${kk}" data-id="${id}" aria-label="Editar" class="p-1.5">${ic('pencil', 'w-4 h-4')}</button><button data-a="del-${kk}" data-id="${id}" aria-label="Excluir" class="p-1.5">${ic('trash', 'w-4 h-4')}</button></div>`;
  const pg = d => { const sc = debtSched(d), done = sc.filter(x => x.m <= m).length; return Math.min(100, Math.round(done / (d.n || 1) * 100)); };
  const bensH = S.asset.map(a => row(a.name, esc(a.type || 'Bem'), a.value, 'asset', a.id, /ve[ií]culo|carro|moto/i.test(a.type || '') ? 'card' : 'bank')).join('') || '<p class="text-sm text-neutral-500 pt-2">Imóveis, veículos e outros bens entram no patrimônio líquido.</p>';
  const dvH = S.debt.map(d => row(d.name, `${d.n}x · ${d.rate}% a.m. · saldo atual`, debtBal(d, m), 'debt', d.id, 'bank', `<div class="mt-1.5" style="height:6px;border-radius:4px;background:rgb(var(--bd0))"><div style="width:${pg(d)}%;height:6px;border-radius:4px;background:rgb(var(--v5))"></div></div><p class="text-[10px] text-neutral-500 mt-0.5">${pg(d)}% amortizado</p>`, true)).join('') || '<p class="text-sm text-neutral-500 pt-2">Alimentam o gráfico de amortização e reduzem o patrimônio líquido.</p>';
  const hero = `<div class="card !p-4" style="background:var(--hero);color:#fff"><p class="text-xs" style="opacity:.8">Patrimônio líquido</p><p class="font-bold" style="font-size:30px;line-height:1.2">${brl(liq)}</p><div class="mt-3">${bar}</div></div>`;
  const evo = `<div class="card"><div class="flex justify-between items-center mb-2"><b class="text-sm">Evolução do patrimônio líquido</b><span class="text-xs text-neutral-400">12 meses</span></div><div style="height:${W ? 170 : 110}px"><canvas id="ptev"></canvas></div></div>`;
  const comp = `<div class="card"><b class="text-sm">Composição</b><div class="mt-3">${bar}</div><div class="flex justify-between mt-3 pt-3 border-t border-slate-200 dark:border-bd0 text-sm"><span class="text-neutral-400">Dívidas e cartões</span><b class="text-rose-400">− ${brl(dv + cart)}</b></div></div>`;
  const lists = `<div class="grid gap-4" style="grid-template-columns:repeat(${W ? 2 : 1},minmax(0,1fr))"><div class="card"><div class="flex justify-between items-center"><b>Bens</b><button data-a="new-asset" class="btn btn-p !py-1 text-xs">+ Bem</button></div>${bensH}</div><div class="card"><div class="flex justify-between items-center"><b>Dívidas e financiamentos</b><button data-a="new-debt" class="btn btn-p !py-1 text-xs">+ Dívida</button></div>${dvH}</div></div>`;
  if (W) { // desktop: igual ao design "Nostos · Desktop SaaS"
    const { MU, TX, OK, RED, WARN, WARNBG, REDBG, V, G, A, BD, ACC } = sx.C, GR = '#E9ECF4', k0 = v => (v < 0 ? '−' : '') + brl(Math.abs(v));
    const d30 = addDays(nowDate(), -30), liq30 = S.acc.reduce((q, a) => q + balC(a, d30), 0) + invAt(d30) + bens - sumBy(S.debt, d => debtBal(d, d30.slice(0, 7))) - S.card.reduce((q, c) => q + Math.max(0, cardUsedAt(c, d30)), 0), dl = liq - liq30;
    const kc = (lb, v, c, sub, at = '') => sx.card(`<div style="font-size:14px;color:${MU}">${lb}</div><div style="font-size:24px;font-weight:800;margin:8px 0 4px;color:${c};letter-spacing:-.02em">${v}</div><div style="font-size:13px;color:${MU}">${sub}</div>`, 'flex:1;min-width:0;' + (at ? 'cursor:pointer;' : ''), 18, at);
    const hero = `<div style="flex:1;min-width:0;border-radius:14px;padding:18px;background:linear-gradient(135deg,#4F35E0,#8B3FE8);color:#fff"><div style="font-size:14px;opacity:.85">Patrimônio líquido</div><div style="font-size:26px;font-weight:800;margin:8px 0 4px;letter-spacing:-.02em">${k0(liq)}</div><div style="font-size:13px;opacity:.85">${dl >= 0 ? '+' : '−'}R$ ${Math.abs(Math.round(dl)).toLocaleString('pt-BR')} em 30 dias</div></div>`;
    const ks = `<div style="display:flex;gap:16px">${hero}${kc('Contas', k0(cont), TX, `${S.acc.length} ${S.acc.length === 1 ? 'conta' : 'contas'}`, 'data-a="kpi" data-id="saldo"')}${kc('Investimentos', k0(inv), OK, `${S.hold.length} ${S.hold.length === 1 ? 'ativo' : 'ativos'}`, 'data-a="inv"')}${kc('Bens', k0(bens), WARN, `${S.asset.length} ${S.asset.length === 1 ? 'item' : 'itens'}`)}${kc('Dívidas', (dv ? '−' : '') + brl(dv), RED, `${S.debt.length} ${S.debt.length === 1 ? 'financiamento' : 'financiamentos'}`)}</div>`;
    const pc = [V, G, A], cmp = pos.map((x, i) => `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #EEF0F6;font-size:14px"><i style="width:10px;height:10px;border-radius:3px;background:${pc[i]}"></i><span style="flex:1">${x[0]}</span><b>${Math.round(x[1] / tot * 100)}%</b></div>`).join('') + (dv + cart ? `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #EEF0F6;font-size:14px;color:${MU}"><i style="width:10px;height:10px;border-radius:3px;background:${RED}"></i><span style="flex:1">Dívidas e cartões</span><b style="color:${RED}">−${brl(dv + cart)}</b></div>` : '');
    const evo = sx.card(sx.ch('Evolução do patrimônio líquido', S.pte === 'all' ? 'Desde o primeiro lançamento' : '12 meses', sx.seg(['12 meses', 'Tudo'], S.pte === 'all' ? 1 : 0, 34, i => `data-a="pte" data-id="${i ? 'all' : '12'}"`)) + `<div style="height:230px;position:relative"><canvas id="ptev"></canvas></div>`, 'flex:1.5;min-width:0');
    const comp = sx.card(sx.ch('Composição') + `<div style="display:flex;height:14px;border-radius:99px;overflow:hidden;gap:2px;margin-bottom:14px;background:${GR}">${pos.map((x, i) => `<i style="width:${x[1] / tot * 100}%;background:${pc[i]}"></i>`).join('')}</div>${cmp}`, 'flex:1;min-width:0');
    const li = (t, add, body) => sx.card(sx.ch(t, '', `<button type="button" data-a="${add}" aria-label="Adicionar" style="border:0;background:none;color:${MU};cursor:pointer;padding:4px">${sx.ic('plus', 18)}</button>`) + body, 'flex:1;min-width:0');
    const ir = (n, sub, v, bg, co, kk, id, i, neg, extra = '') => `<div data-a="edit-${kk}" data-id="${id}" style="display:flex;align-items:center;gap:12px;padding:10px 0;border-top:1px solid #EEF0F6;cursor:pointer"><span style="width:36px;height:36px;border-radius:10px;background:${bg};color:${co};display:flex;align-items:center;justify-content:center;flex:none">${sx.ic(i, 17)}</span><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(n)}</div><div style="font-size:12.5px;color:${MU}">${sub}</div>${extra}</div><b style="color:${neg ? RED : TX};white-space:nowrap">${neg ? '−' : ''}${brl(v)}</b><button type="button" data-a="del-${kk}" data-id="${id}" aria-label="Excluir" style="border:0;background:none;color:${MU};cursor:pointer;padding:4px">${sx.ic('trash', 16)}</button></div>`;
    const bI = S.asset.map(a => ir(a.name, esc(a.type || 'Bem'), a.value, WARNBG, WARN, 'asset', a.id, /ve[ií]culo|carro|moto/i.test(a.type || '') ? 'car' : 'bank', false)).join('') || `<p style="font-size:14px;color:${MU};margin:0">Imóveis, veículos e outros bens entram no patrimônio líquido.</p>`;
    const dI = S.debt.map(d => { const done = debtSched(d).filter(x => x.m <= m).length; return ir(d.name, `${d.n}x · ${String(d.rate).replace('.', ',')}% a.m. · parcela ${Math.min(done, d.n)}/${d.n}`, debtBal(d, m), REDBG, RED, 'debt', d.id, 'bank', true, `<div style="margin-top:6px">${sx.pbar(pg(d), ACC, 6)}</div>`); }).join('') || `<p style="font-size:14px;color:${MU};margin:0">Dívidas e financiamentos reduzem o patrimônio líquido e entram no gráfico de amortização.</p>`;
    $('#view').innerHTML = sx.pageHead('Patrimônio', 'Tudo o que você tem e deve, num só lugar') + ks + `<div style="display:flex;gap:16px;margin-top:16px">${evo}${comp}</div><div style="display:flex;gap:16px;margin-top:16px">${li('Bens', 'new-asset', bI)}${li('Dívidas', 'new-debt', dI)}</div>`;
    const first = S.tx.reduce((q, t) => t.date < q ? t.date : q, nowDate()).slice(0, 7), nM = S.pte === 'all' ? Math.max(12, Math.min(60, (+m.slice(0, 4) - +first.slice(0, 4)) * 12 + (+m.slice(5) - +first.slice(5)) + 1)) : 12;
    const ms2 = Array.from({ length: nM }, (_, i) => addMonths(m + '-01', i - (nM - 1)).slice(0, 7)), v2 = ms2.map(nwAt);
    mk('ptev', { type: 'line', data: { labels: ms2.map(ml), datasets: [{ label: 'Patrimônio líquido', data: v2, borderColor: V, borderWidth: 2.5, tension: .35, fill: true, backgroundColor: c => { const ar = c.chart.chartArea; if (!ar) return 'transparent'; const gr = c.chart.ctx.createLinearGradient(0, ar.top, 0, ar.bottom); gr.addColorStop(0, isWide() ? sx.C.V + '40' : 'rgba(124,92,255,.25)'); gr.addColorStop(1, isWide() ? sx.C.V + '00' : 'rgba(124,92,255,0)'); return gr; }, pointRadius: c => c.dataIndex === v2.length - 1 ? 5 : 0, pointHoverRadius: 5, pointBackgroundColor: '#fff', pointBorderColor: V, pointBorderWidth: 2.5 }] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, layout: { padding: { right: 8 } }, plugins: { legend: { display: false }, tooltip: tip(c => ' ' + brl(c.parsed.y)) }, scales: { x: { grid: { display: false }, ticks: { color: MU, font: { size: 11 }, maxTicksLimit: 12, maxRotation: 0 } }, y: { grid: { color: GR }, border: { display: false }, ticks: { color: MU, font: { size: 11 }, maxTicksLimit: 4, callback: kf } } } } });
    return;
  } else $('#view').innerHTML = `<div class="space-y-3">${hero}${kpis}${evo}${lists}</div>`;
  const ms = Array.from({ length: 12 }, (_, i) => addMonths(m + '-01', i - 11).slice(0, 7)), vals = ms.map(nwAt);
  mk('ptev', { type: 'line', data: { labels: ms.map(ml), datasets: [{ label: 'Patrimônio líquido', data: vals, borderColor: TH('v5'), backgroundColor: THa('v5', .2), fill: true, tension: .35, pointRadius: 0, pointHoverRadius: 4, borderWidth: 2.5 }] },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false }, tooltip: tip(c => ' ' + brl(c.parsed.y)) }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: W ? 12 : 4, font: { size: 9 } } }, y: { display: W, ticks: { callback: kf, font: { size: 9 } } } } } });
}
function assetForm(a = {}) {
  openModal(a.id ? 'Editar bem' : 'Novo bem', `${fld('Nome', `<input name="name" required class="inp" value="${esc(a.name || '')}">`)}${fld('Tipo', `<select name="type" class="inp">${opts(['Imóvel', 'Veículo', 'Outro'].map(x => [x, x]), a.type)}</select>`)}${fld('Valor atual (R$)', `<input name="value" type="number" step="0.01" min="0" required class="inp" value="${a.value ?? ''}">`)}`,
    d => DB.put('assets', { ...a, id: a.id || uid(), name: d.name.trim(), type: d.type, value: parseFloat(d.value) }).then(() => true));
}
function debtForm(x = {}) {
  openModal(x.id ? 'Editar dívida' : 'Nova dívida', `${fld('Nome', `<input name="name" required class="inp" value="${esc(x.name || '')}">`)}${fld('Valor financiado (R$)', `<input name="principal" type="number" step="0.01" min="1" required class="inp" value="${x.principal ?? ''}">`)}
   ${fld('Juros ao mês (%)', `<input name="rate" type="number" step="0.01" min="0" required class="inp" value="${x.rate ?? 1}">`)}${fld('Nº de parcelas', `<input name="n" type="number" min="1" max="600" required class="inp" value="${x.n ?? 12}">`)}${fld('Mês da 1ª parcela', `${fpick('month', 'name="start"', x.start || nowDate().slice(0, 7))}`)}`,
    d => DB.put('debts', { ...x, id: x.id || uid(), name: d.name.trim(), principal: parseFloat(d.principal), rate: parseFloat(d.rate), n: +d.n, start: d.start }).then(() => true));
}
function subMenu() {
  const cur = bnav();
  $('#sub').innerHTML = `<div class="card max-w-xl"><h3 class="font-semibold mb-1">Barra inferior</h3><p class="text-sm text-neutral-500 mb-3">Celular na vertical: escolha de 2 a 5 atalhos. O menu completo fica no botão no canto superior esquerdo.</p>${NAV.map(([v, i, l]) => `<label class="flex items-center gap-3 py-2"><input type="checkbox" data-bn="${v}" ${cur.includes(v) ? 'checked' : ''}>${ic(i, 'w-4 h-4')}<span>${l}</span></label>`).join('')}</div>`;
  $('#sub').onchange = e => { const v = e.target.dataset.bn; if (!v) return; let c = bnav(); c = e.target.checked ? [...c, v] : c.filter(x => x !== v);
    if (c.length < 2 || c.length > 5) { alert('Escolha de 2 a 5 itens.'); return subMenu(); }
    localStorage.bnav = JSON.stringify(NAV.map(n => n[0]).filter(x => c.includes(x))); buildNav(); render(); };
}

/* ================= Modal e formulários ================= */
function openModal(title, body, onSubmit, ro) {
  if (DRB?.open) { DRB.open = false; DRB.back = true; }
  if (GP?.open) { GP.open = false; GP.back = true; } // abriu outro pop-up por cima de um pop-up do Início: volta para ele ao fechar
  if ($('#modal').classList.contains('hidden')) setOpener(); // abriu outro pop-up por cima do pop-up da DRE: volta para ele quando fechar
  const m = $('#modal'); clearTimeout(modalT); m.classList.remove('out');
  m.innerHTML = `<form class="bg-white dark:bg-bg1 w-full rounded-2xl p-5 overflow-y-auto space-y-3" style="max-height:calc(100dvh - 2rem);max-width:28rem;box-shadow:0 24px 60px rgba(0,0,0,.5)">
    <h2 class="text-lg font-semibold">${title}</h2>${body}
    <div class="flex gap-2 pt-2 mfoot"><button type="button" data-a="close" class="btn flex-1">${ro ? 'Fechar' : 'Cancelar'}</button>${ro ? '' : '<button class="btn btn-p flex-1">Salvar</button>'}</div></form>`;
  m.classList.remove('hidden');
  const f = $('form', m); if (ro) f.classList.add('ro'); f.addEventListener('input', () => { f.dataset.dirty = '1'; });
  f.onsubmit = async e => { e.preventDefault(); if (onSubmit && (await onSubmit(Object.fromEntries(new FormData(f)))) !== false) closeModal(); };
  selEnhance(f); return f;
}
/* Desktop: lixeira no rodapé do formulário, ao lado de Cancelar/Salvar (no celular o formulário não muda) */
function wideTrash(f, a, id, label = 'Excluir') { if (!isWide() || !id) return; const mf = $('.mfoot', f), at = $('[data-a=rcpick]', mf), h = sx.ibtn('trash', label, `color:${sx.C.RED};flex:none;${at ? '' : 'margin-right:auto;'}`, `data-a="${a}" data-id="${id}"`); at ? at.insertAdjacentHTML('afterend', h) : mf.insertAdjacentHTML('afterbegin', h); }
/* Seletor de categoria com insígnias: troca o <select name=categoryId> nativo por um botão que abre um pop-up com os ícones */
let CATSEL = null;
const catBadge = (id, sm) => { const c = S.cat.find(x => x.id === id), z = sm ? 36 : 52, bx = `width:${z}px;height:${z}px;min-width:${z}px;border-radius:9999px;display:flex;align-items:center;justify-content:center`, ik = sm ? 'w-4 h-4' : 'w-6 h-6'; return c ? `<span style="${bx};background:${c.color}2e;box-shadow:inset 0 0 0 1.5px ${c.color}66;color:${c.color}">${ic(catIc(c), ik)}</span>` : `<span style="${bx};background:rgb(var(--bg2));color:#94a3b8">${ic('tag', ik)}</span>`; };
function selIconName(sel, v) { // símbolo de cada opção, conforme o campo
  const n = sel.name, m = { type: { income: 'up', expense: 'down', transfer: 'swap' }, status: { pending: 'calendar', paid: 'check' }, scope: { one: 'pencil', next: 'repeat' }, recurrence: { once: 'calendar', monthly: 'repeat', installment: 'card' } }[n];
  if (!v && n !== 'cardId') return 'minus';
  if (m) return m[v] || 'tag';
  if (n === 'categoryId') return null;
  if (n === 'icon') return v;
  if (n === 'cardId') return v ? 'card' : 'wallet';
  if (n === 'cls') return 'trending';
  const a = S.acc.find(x => x.id === v); if (a) return ({ 'Carteira': 'wallet', 'Poupança': 'banknote', 'Investimentos': 'trending', 'Cartão de crédito': 'card' })[a.type] || 'bank';
  if (S.card.some(x => x.id === v)) return 'card';
  return 'tag';
}
const selLead = (sel, v, sm) => { const nm = selIconName(sel, v); return nm === null ? catBadge(v, sm) : `<span style="width:${sm ? 30 : 46}px;height:${sm ? 30 : 46}px;min-width:${sm ? 30 : 46}px;border-radius:9999px;background:${sm ? 'rgb(var(--v5)/.2);color:rgb(var(--v4))' : 'rgb(var(--v5));color:#fff'};display:flex;align-items:center;justify-content:center">${ic(nm, sm ? 'w-4 h-4' : 'w-6 h-6')}</span>`; };
function selEnhance(root) { // no celular, troca <select> nativo por botão que abre um menu flutuante com símbolos (mesmo estilo do botão +)
  if (isWide()) return;
  root.querySelectorAll('select.inp:not([data-cp]):not([data-native])').forEach(sel => {
    sel.dataset.cp = '1'; sel.style.display = 'none';
    const b = document.createElement('button'); b.type = 'button'; b.className = sel.className + ' flex items-center gap-3 text-left'; b.dataset.a = 'catop'; b.setAttribute('aria-haspopup', 'dialog'); sel.after(b); b._sel = sel;
    const paint = () => { const o = sel.selectedOptions[0]; b.disabled = sel.disabled; b.innerHTML = `${selLead(sel, o?.value || '', true)}<span class="flex-1 truncate">${esc(o?.textContent || 'Selecionar')}</span><svg class="w-4 h-4 shrink-0 text-neutral-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>`; };
    sel.addEventListener('change', paint); new MutationObserver(paint).observe(sel, { childList: true }); paint();
  });
}
function catOpen(sel) {
  CATSEL = sel; $('#catpk')?.remove(); const d = document.createElement('div'); d.id = 'catpk';
  const ttl = sel.closest('label')?.querySelector('span')?.textContent?.trim() || 'Escolher'; let n = 0;
  const item = o => { const on = o.value === sel.value; return `<button type="button" role="menuitem" data-a="catpk" data-v="${esc(o.value)}" class="dial-it" style="--i:${Math.min(n++, 9)};width:min(24rem,92vw);${on ? 'border-color:rgb(var(--v5));border-width:2px' : ''}">${selLead(sel, o.value)}<span class="flex-1 text-left leading-tight">${esc(o.textContent)}</span>${on ? `<span style="color:rgb(var(--v4))">${ic('check', 'w-5 h-5')}</span>` : ''}</button>`; };
  const head = lb => `<p class="selpk-h" style="--i:${Math.min(n++, 9)}">${esc(lb)}</p>`;
  const loose = [...sel.children].filter(x => x.tagName === 'OPTION'), groups = [...sel.children].filter(x => x.tagName === 'OPTGROUP');
  d.innerHTML = `<div class="dial-bg" data-a="catx" style="z-index:450"></div><div class="dial-items selpk-items" data-a="catx" role="menu" aria-label="${esc(ttl)}"><p class="selpk-h" style="--i:0">${esc(ttl)}</p>${loose.map(item).join('')}${groups.map(g => head(g.label) + [...g.children].map(item).join('')).join('')}</div><div class="selpk-foot"><button type="button" data-a="catx" class="dial-it" style="--i:0;width:min(24rem,92vw);justify-content:center;font-weight:700"><span style="width:40px;height:40px;border-radius:9999px;background:rgba(148,148,170,.2);display:flex;align-items:center;justify-content:center">${ic('x', 'w-5 h-5')}</span><span>Fechar</span></button></div>`;
  document.body.appendChild(d);
}
let modalT;
const closeModal = () => { $('#fpover')?.remove(); const m = $('#modal'); if (m.classList.contains('hidden')) return; const again = !!(DRB?.back || GP?.back || GP?.prev); if (DRB?.open) DRB = null; else if (DRB?.back) { const o = DRB; DRB = null; setTimeout(() => dreWide({ k: o.k, ty: o.ty, c: o.c, day: o.day, tab: o.tab }), 200); } if (GP?.open) { const pv = GP.prev; GP = null; if (pv) setTimeout(() => gopen(pv.draw, pv.w, pv.st, pv.prev), 200); } else if (GP?.back) { const o = GP; GP = null; setTimeout(() => gopen(o.draw, o.w, o.st, o.prev), 200); } m.classList.add('out'); clearTimeout(modalT); modalT = setTimeout(() => { m.classList.add('hidden'); m.classList.remove('out'); if (!again) focusBack(); }, 170); };

/* Comprovante: imagem reduzida (JPEG até 1280 px) ou PDF pequeno, guardado dentro da própria transação */
function rcPrep(fl) {
  const rd = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Não consegui ler o arquivo.')); r.readAsDataURL(f); });
  if (fl.type === 'application/pdf') return fl.size > 3e5 ? Promise.reject(new Error('O PDF passa de 300 KB. Anexe uma foto ou um PDF menor.')) : rd(fl).then(data => ({ name: fl.name, type: fl.type, data }));
  if (!/^image\//.test(fl.type)) return Promise.reject(new Error('Anexe uma imagem ou um PDF.'));
  return rd(fl).then(src => new Promise((ok, no) => { const im = new Image(); im.onerror = () => no(new Error('Não consegui abrir esta imagem.')); im.onload = () => { const z = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * z); c.height = Math.round(im.height * z); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok({ name: fl.name, type: 'image/jpeg', data: c.toDataURL('image/jpeg', .72) }); }; im.src = src; }));
}
function txForm(t = {}) {
  const isNew = !t.id, type = t.type || 'expense'; let rc = t.receipt || null;
  const f = openModal(isNew ? 'Nova transação' : 'Editar transação', `${isNew || isWide() ? '' : `<button type="button" data-a="del-tx" data-id="${t.id}" class="text-xs" style="color:#fb7185;float:right;margin-top:-2.1rem">Excluir</button>`}
    <div class="grid grid-cols-3 gap-1">${[['expense', 'Despesa'], ['income', 'Receita'], ['transfer', 'Transferência']].map(([v, l]) =>
      `<label class="text-center"><input type="radio" name="type" value="${v}" class="peer hidden" ${v === type ? 'checked' : ''}><span class="block py-2 rounded-lg border border-slate-300 dark:border-bd1 cursor-pointer text-sm peer-checked:bg-violet-500 peer-checked:text-white">${l}</span></label>`).join('')}</div>
    <div class="txfull">${fld('Valor (R$)', `<input name="amount" type="number" step="0.01" min="0.01" required class="inp" placeholder="0,00" value="${t.amount ?? ''}">`)}</div>
    ${fld('Descrição', `<input name="description" required class="inp" value="${esc(t.description || '')}">`)}
    ${fld('Data', `${fpick('date', 'name="date"', t.date || nowDate())}`)}
    <div class="cw">${fld('Categoria', `<select name="categoryId" class="inp"></select>`)}</div>
    ${fld('Conta / carteira', `<select name="accountId" class="inp">${opts(S.own.acc.map(a => [a.id, a.name]), t.accountId)}</select>`)}
    <div class="tw hidden">${fld('Conta de destino', `<select name="toAccountId" class="inp">${opts(S.own.acc.map(a => [a.id, a.name]), t.toAccountId)}</select>`)}</div>
    <div class="xw hidden">${fld('Pagar com cartão de crédito', `<select name="cardId" class="inp"><option value="">Não, usar a conta</option>${opts(S.own.card.map(c => [c.id, c.name]), t.cardId)}</select>`)}</div>
    ${isWide() ? `<div><label class="txtg"><input type="checkbox" id="stT" ${(t.status || 'paid') === 'paid' ? 'checked' : ''}><span class="tgl"></span><span>Já foi pago</span></label><input type="hidden" name="status" value="${t.status || 'paid'}"></div>` : fld('Status', `<select name="status" class="inp">${opts([['paid', 'Pago'], ['pending', 'Pendente']], t.status || 'paid')}</select>`)}
    ${S.couple?.partner ? `<div class="spw txfull">${isWide() ? `<label class="txtg"><input type="checkbox" id="spT" ${t.split ? 'checked' : ''}><span class="tgl"></span><span>Dividir com ${esc(ptName())}</span></label>` : `<label class="flex items-center gap-2 text-sm"><input type="checkbox" id="spT" ${t.split ? 'checked' : ''}> Dividir com ${esc(ptName())}</label>`}<input type="hidden" name="split" value="${t.split ? 1 : 0}"><input type="hidden" name="splitMode" value="${t.splitMode || 'eq'}"><input type="hidden" name="splitPct" value="${t.splitPct ?? 50}"><div id="spBox" style="${t.split ? '' : 'display:none;'}margin-top:12px;border:1px solid ${cz().BD};border-radius:12px;padding:${isWide() ? 14 : 12}px;background:${cz().BOX}"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap"><span id="spSeg"></span><span style="font-size:13px;color:${cz().MU}">Pago por <b style="color:${cz().TX}">${esc(myName())}</b></span></div><div id="spIn" style="margin-top:8px"></div><div id="spPrev" style="margin-top:10px;font-size:13px"></div></div></div>` : ''}
    ${isNew || !t.groupId ? `${fld(isNew ? 'Recorrência' : 'Parcelar ou repetir este lançamento', `<select name="recurrence" class="inp">${opts([['once', isNew ? 'Única' : 'Não, manter como está'], ['monthly', 'Fixa mensal'], ['installment', 'Parcelada (valor total dividido)']], 'once')}</select>`)}
      <div class="nw hidden">${fld('Nº de meses / parcelas', `<input name="count" type="number" min="2" max="360" value="12" class="inp">`)}</div>${isNew ? '' : '<p class="nw hidden text-[11px] text-neutral-500">Este lançamento será substituído pelas parcelas, a partir da data acima.</p>'}` : `<p class="text-xs text-neutral-400">↻ Este lançamento faz parte de uma série de ${S.tx.filter(x => x.groupId === t.groupId).length} (${serTag(t).replace(/<[^>]+>/g, '').trim().replace('↻ ', '')}).</p>${fld('Aplicar alterações a', `<select name="scope" class="inp"><option value="one">Somente este · 1 lançamento</option><option value="next">Este e os próximos da série · ${pl(1 + S.tx.filter(x => x.groupId === t.groupId && x.date > t.date).length)}</option></select>`)}<button type="button" data-a="delgrp" data-id="${t.groupId}" class="btn w-full" style="border-color:rgba(244,63,94,.6);color:#fb7185">Excluir a série inteira (${S.tx.filter(x => x.groupId === t.groupId).length} lançamentos)</button>`}`,
    async d => {
      const amount = parseFloat(d.amount), tr = d.type === 'transfer';
      { const n0 = (d.recurrence || 'once') === 'once' ? 1 : Math.max(2, parseInt(d.count) || 2); for (let i = 0; i < n0; i++) if (isLk(addMonths(d.date, i))) { lkWarn(addMonths(d.date, i)); return false; } if (!isNew && isLk(t.date)) { lkWarn(t.date); return false; } }
      if (tr && d.accountId === d.toAccountId) { alert('Escolha contas diferentes para a transferência.'); return false; }
      const split = d.type === 'expense' && (d.split === undefined ? !!t.split : d.split === '1'), sw = d.splitMode !== undefined, sp = sw ? (d.splitMode === 'eq' ? 50 : parseFloat(d.splitPct)) : (t.splitPct ?? null);
      if (split && sw && !(sp > 0 && sp <= 100)) { alert(`A parte de ${ptName()} precisa ficar entre 0 e o valor total da despesa.`); return false; }
      const cc = d.type === 'expense' && d.cardId ? d.cardId : null, base = { split: split || null, splitMode: split ? (sw ? d.splitMode : t.splitMode || null) : null, splitPct: split ? sp : null, type: d.type, description: d.description.trim(), accountId: cc ? null : d.accountId, cardId: cc, toAccountId: tr ? d.toAccountId : null, categoryId: tr ? null : d.categoryId, status: cc ? 'paid' : d.status };
      if (!isNew && (d.recurrence || 'once') === 'once') {
        if (t.groupId && d.scope === 'next') {
          const fol = S.tx.filter(x => x.groupId === t.groupId && x.date > t.date), days = Math.round((new Date(d.date + 'T12:00:00') - new Date(t.date + 'T12:00:00')) / 864e5), nm = base.description.replace(/ \(\d+\/\d+\)$/, '');
          if (fol.some(x => isLk(x.date))) { alert('🔒 Algum lançamento seguinte está em mês fechado.'); return false; }
          for (const x of fol) { const suf = (x.description.match(/ \(\d+\/\d+\)$/) || [''])[0]; await DB.put('transactions', { ...x, type: base.type, split: base.split, splitMode: base.splitMode, splitPct: base.splitPct, accountId: base.accountId, cardId: base.cardId, toAccountId: base.toAccountId, categoryId: base.categoryId, amount, date: days ? addDays(x.date, days) : x.date, description: nm + suf }); }
        }
        return void await DB.put('transactions', { ...t, ...base, amount, date: d.date, receipt: rc });
      }
      if (!isNew) await DB.remove('transactions', t.id); // virou série: troca o lançamento único pelas parcelas
      const n = d.recurrence === 'once' ? 1 : Math.max(2, parseInt(d.count) || 2), gid = uid(), inst = d.recurrence === 'installment';
      for (let i = 0; i < n; i++) {
        let a = amount;
        if (inst) { a = Math.round(amount / n * 100) / 100; if (i === n - 1) a = Math.round((amount - Math.round(amount / n * 100) / 100 * (n - 1)) * 100) / 100; }
        await DB.put('transactions', { ...base, ...(i === 0 && rc ? { receipt: rc } : {}), id: uid(), groupId: n > 1 ? gid : null, amount: a, date: addMonths(d.date, i),
          description: inst ? `${base.description} (${i + 1}/${n})` : base.description, status: i === 0 ? d.status : 'pending' });
      }
    });
  const upd = rb => {
    const ty = f.elements.type.value, tr = ty === 'transfer';
    $('.cw', f).classList.toggle('hidden', tr); $('.tw', f).classList.toggle('hidden', !tr); $('.xw', f).classList.toggle('hidden', ty !== 'expense'); $('.spw', f)?.classList.toggle('hidden', ty !== 'expense');
    if (rb) f.elements.categoryId.innerHTML = opts(S.cat.filter(c => c.type === ty).map(c => [c.id, c.name]), t.categoryId);
    if (f.elements.recurrence) f.querySelectorAll('.nw').forEach(e => e.classList.toggle('hidden', f.elements.recurrence.value === 'once'));
  };
  if (isWide()) { f.classList.add('txm'); f.insertAdjacentHTML('afterbegin', `<button type="button" class="txx" data-a="close" aria-label="Fechar">${sx.ic('x', 18)}</button>`); const sv = $('.mfoot .btn-p', f); if (sv) sv.innerHTML = `${sx.ic('check', 16)}${isNew ? 'Salvar transação' : 'Salvar alterações'}`;
    const mf = $('.mfoot', f), pk = () => { const b = $('[data-a=rcpick]', f); b.innerHTML = rc ? `${sx.ic('x', 16)}<span style="max-width:${isWide() ? 96 : 170}px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(rc.name)}</span>` : `${sx.ic('plus', 16)}${isWide() ? 'Comprovante' : 'Anexar comprovante'}`; b.title = rc ? 'Remover o comprovante' : ''; };
    mf.insertAdjacentHTML('afterbegin', `<input type="file" id="rcF" accept="image/*,application/pdf" class="hidden"><button type="button" data-a="rcpick" class="btn" style="margin-right:auto"></button>`); pk();
    $('[data-a=rcpick]', f).onclick = e => { e.stopPropagation(); if (rc) { rc = null; pk(); } else $('#rcF', f).click(); };
    if (!isNew) wideTrash(f, 'del-tx', t.id);
    $('#rcF', f).onchange = async e => { const fl = e.target.files[0]; e.target.value = ''; if (!fl) return; try { rc = await rcPrep(fl); pk(); } catch (x) { alert(x.message || 'Não consegui anexar este arquivo.'); } }; }
  f.addEventListener('change', e => { if (e.target.id === 'stT') f.elements.status.value = e.target.checked ? 'paid' : 'pending'; if (e.target.id === 'spT') f.elements.split.value = e.target.checked ? 1 : 0; upd(e.target.name === 'type'); }); upd(true);
  if (S.couple?.partner) { // divisão: igual, porcentagem ou valor em R$, uma linha por pessoa (quadros E1 e E2 do design); a parte da outra pessoa é o que fica salvo. No celular usa as cores do tema escuro
    const Z = cz(), { MU, TX, RED, OK, OKBG, REDBG } = Z, ACC = Z.ME, c2 = Z.PT, pt = ptName(), me = myName(), E = n => f.elements[n], M = [['eq', 'Igual'], ['pct', 'Porcentagem'], ['val', 'Valor em R$']], st = { mode: t.splitMode || 'eq', pct: t.splitPct ?? 50, val: 0 };
    const amt = () => parseFloat(E('amount').value) || 0, r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10, oth = () => st.mode === 'val' ? st.val : r2(amt() * (st.mode === 'eq' ? 50 : st.pct) / 100);
    st.val = r2((parseFloat(t.amount) || 0) * st.pct / 100);
    const sync = () => { E('splitMode').value = st.mode; E('splitPct').value = st.mode === 'eq' ? 50 : st.mode === 'val' ? (amt() > 0 ? Math.round(st.val / amt() * 1e6) / 1e4 : 0) : st.pct; };
    const pr = v => String(v).replace('.', ',');
    const fill = skip => { const a = amt(), o = oth(), m = r2(a - o), pc = st.mode === 'val', ps = a > 0 ? [r1(m / a * 100), r1(o / a * 100)] : [0, 0], vals = st.mode === 'eq' ? [50, 50] : pc ? [m, o] : [r1(100 - st.pct), st.pct], side = pc ? ps.map(x => pr(x) + ' %') : [brl(m), brl(o)];
      ['me', 'pt'].forEach((k, i) => { const el = $('#spI_' + k, f); if (el && el !== skip) el.value = vals[i]; $('#spR_' + k, f).textContent = a > 0 ? side[i] : '—'; }); };
    const prev = skip => { const a = amt(), o = oth(), ok = a > 0 && o > 0 && o <= a; sync(); fill(skip);
      $('#spPrev', f).innerHTML = a <= 0 ? `<span style="color:${MU}">Informe o valor da despesa para ver a divisão.</span>` : ok ? `<div style="display:flex;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:10px;background:${OKBG};color:${OK};font-weight:600"><span>Total distribuído</span><span>100 % · ${brl(a)}</span></div>` : `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 8px 8px 12px;border-radius:10px;background:${REDBG};color:${RED};font-weight:600"><span>${o <= 0 ? `A parte de ${esc(pt)} precisa ser maior que ${brl(0)}.` : `Passou ${brl(r2(o - a))} do valor de ${brl(a)}.`}</span><button type="button" data-spm="eq" style="height:30px;padding:0 10px;border-radius:8px;border:0;background:${Z.WHITE};color:${TX};font:600 13px inherit;cursor:pointer;white-space:nowrap">Dividir meio a meio</button></div>`; };
    const row = (k, nm, col) => { const pc = st.mode === 'pct', ro = st.mode === 'eq'; return `<div style="display:flex;align-items:center;gap:12px;padding:8px 0;border-top:1px solid ${Z.LN}">${sx.avatar((nm[0] || '?').toUpperCase(), col, 28)}<b style="flex:1;min-width:0;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(nm)}</b><span style="position:relative;display:inline-flex;align-items:center"><input id="spI_${k}" data-sp="${k}" aria-label="Parte de ${esc(nm)}" type="number" step="${pc ? '0.1' : '0.01'}" min="0" ${st.mode === 'pct' ? 'max="100"' : ''} ${ro ? 'readonly tabindex="-1"' : ''} class="inp" style="width:${Z.W ? 120 : 104}px;min-width:0;height:38px;text-align:right;${pc || ro ? 'padding-right:28px' : 'padding-left:34px'};${ro ? `background:${Z.FILL}` : ''}"><span style="position:absolute;${pc || ro ? 'right:11px' : 'left:11px'};font-size:13px;color:${MU};pointer-events:none">${pc || ro ? '%' : 'R$'}</span></span><span id="spR_${k}" style="width:${Z.W ? 92 : 74}px;text-align:right;font-size:${Z.W ? 13 : 12}px;color:${MU}"></span></div>`; };
    const paint = () => { $('#spSeg', f).innerHTML = Z.W ? sx.seg(M.map(x => x[1]), M.findIndex(x => x[0] === st.mode), 32, i => `data-spm="${M[i][0]}"`) : `<span class="flex gap-2">${M.map(x => `<button type="button" class="chip ${x[0] === st.mode ? 'on' : ''}" data-spm="${x[0]}">${x[1]}</button>`).join('')}</span>`; $('#spIn', f).innerHTML = row('me', me, ACC) + row('pt', pt, c2); prev(); };
    f.addEventListener('click', e => { const b = e.target.closest('[data-spm]'); if (!b) return; e.stopPropagation(); const a = amt(); if (st.mode === 'val') st.pct = a > 0 ? Math.round(st.val / a * 1e4) / 100 : st.pct; else st.val = r2(a * (st.mode === 'eq' ? 50 : st.pct) / 100); st.mode = b.dataset.spm; if (st.mode === 'eq') st.pct = 50; paint(); });
    f.addEventListener('input', e => { const k = e.target.dataset?.sp; if (k) { const v = parseFloat(e.target.value) || 0, a = amt(); if (st.mode === 'pct') st.pct = k === 'pt' ? v : r2(100 - v); else st.val = k === 'pt' ? v : r2(a - v); } if (k || e.target.name === 'amount') prev(k ? e.target : null); });
    f.addEventListener('change', e => { if (e.target.id === 'spT') $('#spBox', f).style.display = e.target.checked ? '' : 'none'; });
    paint(); } // só recria as categorias ao trocar o TIPO (antes resetava a escolha)
}

function accForm(a = {}) {
  openModal(a.id ? 'Editar conta' : 'Nova conta', `
    ${fld('Nome', `<input name="name" required class="inp" value="${esc(a.name || '')}">`)}
    ${fld('Tipo', `<select name="type" class="inp">${opts(['Conta Corrente', 'Carteira', 'Poupança', 'Investimentos', 'Cartão de crédito'].map(x => [x, x]), a.type)}</select>`)}
    ${fld('Saldo inicial (R$)', `<input name="initial" type="number" step="0.01" class="inp" value="${a.initial ?? 0}">`)}`,
    d => DB.put('accounts', { ...a, id: a.id || uid(), name: d.name.trim(), type: d.type, initial: parseFloat(d.initial) || 0 }).then(() => true));
}
function catForm(c = {}) {
  openModal(c.id ? 'Editar categoria' : 'Nova categoria', `
    ${fld('Nome', `<input name="name" required class="inp" value="${esc(c.name || '')}">`)}
    ${fld('Ícone', `<select name="icon" class="inp">${opts(CATIC, catIc(c))}</select>`)}
    <label class="flex items-center gap-2 text-sm"><input type="checkbox" name="passive" ${c.passive ? 'checked' : ''}> Renda passiva (dividendos, juros, aluguéis)</label>
    ${fld('Cor', `<input name="color" type="color" class="inp !h-10 !p-1" value="${c.color || '#10b981'}">`)}
    ${fld('Tipo', `<select name="type" class="inp">${opts([['expense', 'Despesa'], ['income', 'Receita']], c.type)}</select>`)}${c.id ? `<button type="button" data-a="del-cat" data-id="${c.id}" class="btn w-full" style="border-color:rgba(244,63,94,.6);color:#fb7185">Excluir categoria</button>` : ''}`,
    d => DB.put('categories', { ...c, id: c.id || uid(), name: d.name.trim(), icon: d.icon, color: d.color, type: d.type, passive: !!d.passive }).then(() => true));
}

/* ================= Backup ================= */

/* ================= Eventos ================= */
const delGuard = (id, what) => S.tx.some(t => t.accountId === id || t.toAccountId === id || t.categoryId === id) ? (alert(`Não é possível excluir: ${what} possui transações.`), true) : false;

const DIALW = [['obj', 'Meta', 'target'], ['card', 'Cartão', 'card'], ['hold', 'Ativo', 'trending'], ['asset', 'Bem', 'bank'], ['debt', 'Dívida', 'bank']];
const DIAL = [['expense', 'Despesa', 'trendingdown'], ['income', 'Receita', 'trending'], ['transfer', 'Transferência', 'swap']];
const closeDial = () => { const d = $('#dial'); if (d) d.remove(); document.body.classList.remove('dial-open'); };
function openDial() {
  document.body.classList.add('dial-open');
  const d = document.createElement('div'); d.id = 'dial';
  d.innerHTML = `<div class="dial-bg" data-a="dialx"></div><div class="dial-items" role="menu">${(isWide() ? DIAL.concat(DIALW) : DIAL).slice().reverse().map(([k, l, i], n) => `<button role="menuitem" data-a="dial" data-id="${k}" class="dial-it" style="--i:${n}"><span class="dial-ic">${ic(i, 'w-5 h-5')}</span>${l}</button>`).join('')}</div>`;
  document.body.appendChild(d);
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const { a, id } = b.dataset; LB = { el: b, t: Date.now(), np: !!b.closest('#npop') };
  if (b.dataset.k && b.closest('#npop')) markRead([b.dataset.k]);
  if (a !== 'new-tx') closeDial();
  const tx = S.tx.find(x => x.id === id);
  if (S.vm !== 'eu' && !(S.vm === 'casal' && /^(edit-tx|del-tx|delgrp)$/.test(a) && !tx?._p) && /^(new-|edit-|del-|qa-|card-buy|card-pay|obj-add|pbulk|pdel|pdone|payd|payinv|plok|plig|plold|plmore|cc(saldo|invsave|link|linksel|unlink|match|ok)|import-json|acctdel|bank(connect|del|import)|accv|fotodel)/.test(a)) { alert('Visão somente leitura. Volte para "Eu" para lançar ou editar.'); return; }
  switch (a) {
    case 'vso': openVsw(); break;
    case 'vswx': closeVsw(); break;
    case 'wsw': if (S.couple?.partner) openVsw(); else { S.view = 'casal'; render(); scrollTo(0, 0); } break;
    case 'vm': closeVsw(); S.vm = id; localStorage.cl_vm = id; applyView(); render(); ptLoad().then(() => { applyView(); render(); }); break;
    case 'cpinv': { const em = ($('#cpmail')?.value || '').trim(); try { const iid = await Sync.coupleInvite(em, localStorage.nome || ''); await cpRefresh(); render(); await invShare(iid); } catch (e) { alert(e.message || e); } render(); break; }
    case 'cplink': { const o = (S.couple?.pending_out || []).find(x => x.id === id); try { const iid = o ? await Sync.coupleInvite(o.email, localStorage.nome || '') : id; await invShare(iid); } catch (e) { alert(e.message || e); } break; }
    case 'cptab': S.cpTab = id; casalView(); break;
    case 'acerto': acertoForm(); break;
    case 'acundo': await acUndo(); render(); break;
    case 'cpall': S.cpAll = !S.cpAll; casalView(); break;
    case 'cptx': { const t = (b.dataset.by === '1' ? S.pt?.tx : S.own.tx)?.find(x => x.id === id); if (t) casalTx(t); break; }
    case 'rcview': { const r = S.tx.find(x => x.id === id)?.receipt; if (r) { const b = await (await fetch(r.data)).blob(); window.open(URL.createObjectURL(b), '_blank'); } break; }
    case 'jgo': closeVsw(); S.cpTab = 'juntos'; S.view = 'casal'; render(); scrollTo(0, 0); break;
    case 'notex': localStorage.removeItem('cl_note'); render(); break;
    case 'jnew': jnNew(); break;
    case 'jok': jnRun(() => Sync.jointAnswer(id, true)); break;
    case 'jno': jnNo(id); break;
    case 'jdis': jnRun(() => Sync.jointDismiss(id)); break;
    case 'jre': { const i = S.jn?.list.find(x => x.id === id); if (i) { await Sync.jointDismiss(id).catch(() => { }); jnNew({ t: i.title, v: String(i.target).replace('.', ',') }); } break; }
    case 'jwd': jnRun(() => Sync.jointWithdraw(id)); break;
    case 'jent': { const i = S.jn?.list.find(x => x.id === id); if (i) jnAporte(i); break; }
    case 'jarq': if (await ask('Pedir para arquivar? ' + ptName() + ' precisa aprovar.')) jnRun(() => Sync.jointRequestChange(id, null, null, null, true)); break;
    case 'jedit': { const i = S.jn?.list.find(x => x.id === id); if (!i) break;
      jnForm({ title: 'Propor alteração', hint: esc(ptName()) + ' precisa aprovar.', fields: [{ k: 't', l: 'Nome', v: i.title }, { k: 'v', l: 'Valor do objetivo (R$)', v: String(i.target).replace('.', ','), m: 1 }], ok: 'Enviar para aprovação' }, v => { const tg = numBR(v.v); if (!(tg > 0)) throw 'Informe o valor.'; return jnRun(() => Sync.jointRequestChange(id, v.t.trim() !== i.title ? v.t.trim() : null, tg !== +i.target ? tg : null, null, false)); }); break; }
    case 'jnfx': if (e.target === b || b.tagName === 'BUTTON') $('#jnf')?.remove(); break;
    case 'jnfok': { const d = $('#jnf'), v = {}; d.querySelectorAll('[data-k]').forEach(x => v[x.dataset.k] = x.value); try { const r = await d._cb(v); if (r !== false) d.remove(); } catch (x) { alert((x.message || x) + ''); } break; }
    case 'invshx': if (e.target === b || b.tagName === 'BUTTON') $('#invsh')?.remove(); break;
    case 'invsend': { const link = $('#invsh')?.dataset.link; try { if (navigator.share) await navigator.share({ title: 'Convite do Nostos', text: invText(link) }); else throw 0; } catch (x) { if (x?.name !== 'AbortError') { try { await navigator.clipboard.writeText(invText(link)); alert('Link copiado. Cole numa conversa e envie.'); } catch { prompt('Copie o link do convite:', link); } } } break; }
    case 'invcopy': { const link = $('#invsh')?.dataset.link; try { await navigator.clipboard.writeText(link); b.textContent = 'Copiado ✓'; } catch { prompt('Copie o link do convite:', link); } break; }
    case 'invx': if (e.target === b) $('#invpop')?.remove(); break;
    case 'invno': $('#invpop')?.remove(); break;
    case 'invok': case 'cpacc': try { await Sync.coupleAccept(id); await cpRefresh(); $('#invpop')?.remove(); S.cpMsg = `Parceria feita! Agora escolha o que você quer compartilhar com ${ptName()}.`; S.cpOpen = { accounts: true }; S.vm = 'eu'; localStorage.cl_vm = 'eu'; applyView(); S.view = 'settings'; S.sub = 'casal'; } catch (e) { alert(e.message || e); } render(); scrollTo(0, 0); break;
    case 'cpdec': try { await Sync.coupleDecline(id); await cpRefresh(); } catch (e) { alert(e.message || e); } render(); break;
    case 'cpall': try { await Sync.coupleSetAll(id === '1'); await cpRefresh(); } catch (e) { alert(e.message || e); } render(); break;
    case 'cpname': localStorage.cl_ptn = ($('#cpname')?.value || '').trim(); render(); break;
    case 'cpleave': if (await ask('Desfazer a parceria? Cada um deixa de ver os dados do outro.')) { try { await Sync.coupleLeave(); S.vm = 'eu'; localStorage.cl_vm = 'eu'; localStorage.removeItem('cl_pt'); S.pt = null; await cpRefresh(); } catch (e) { alert(e.message || e); } render(); } break;
    case 'bknow': b.disabled = true; b.textContent = 'Salvando…'; if (await bkNow(false)) await bkPaint(); b.disabled = false; b.textContent = 'Fazer backup agora'; break;
    case 'bkrest': if (S.vm !== 'eu') { alert('Volte para a visão "Eu" para restaurar.'); break; } if (await ask('Restaurar este backup? Os itens dele voltam como estavam nessa data; o que você criou depois continua.')) await bkRestore(id); break;
    case 'cpsec': S.cpOpen = S.cpOpen || {}; S.cpOpen[id] = !S.cpOpen[id]; subCasal(true); break;
    case 'shr': case 'shrall': {
      if (S.vm !== 'eu') { alert('Volte para a visão "Eu" para alterar o que compartilha.'); break; }
      const st = b.dataset.st, val = a === 'shr' ? b.checked : b.dataset.v === '1', raw = await DB.raw(st), alvo = raw.filter(x => !x.deleted && (a === 'shr' ? x.id === id : !x.pl) && (st !== 'recon' || /^(obj|pub):/.test(x.id)));
      for (const o of alvo) { o.shared = val; o.lastModified = Date.now(); await DB.put(st, o, true); }
      await DB.markDirty(); document.dispatchEvent(new Event('db:change')); Sync.sync(); break; }
    case 'insd': insDetail(+b.dataset.i); break;
    case 'inspop': localStorage.insPop = localStorage.insPop === '0' ? '1' : '0'; insightsView(); break;
    case 'card-add': S.cardSel = 'new'; S.view = 'cards'; render(); break;
    case 'dcmpw': S.dcw = S.dcw === false; render(); break;
    case 'dcmp': S.dcmp = !S.dcmp; if (S.dcmp) S.dm = 'v'; render(); break;
    case 'trper': S.trper = id; render(); break;
    case 'trz': { const z = S.trz || 1; if (id === 'in') S.trz = Math.min(1.6, +(z + .1).toFixed(2)); else if (id === 'out') S.trz = Math.max(.5, +(z - .1).toFixed(2)); else if (id === 'fit') S.trz = 1; else if (id === 'org') { S.trpos = {}; trSave(); S.trz = 1; } render(); break; }
    case 'sbtoggle': { let m = false; try { m = localStorage.getItem('sbmin') === '1'; localStorage.setItem('sbmin', m ? '0' : '1'); } catch { } sbApply(); window.dispatchEvent(new Event('resize')); break; }
    case 'nav': OPN = null; if (GP) GP.prev = null; closeDrawer(); closeModal(); if (id === 'bancos' && S.view === 'bancos') S.cc = null; if (id === 'settings') S.sub = ''; S.view = id; S.allm = false; S.dfull = false; S.ftype = S.fcat = S.q = S.pq = S.pcat = ''; S.fpend = false; S.selMode = false; S.sel = new Set(); render(); scrollTo(0, 0); break;
    case 'new-tx': if (isWide()) txForm(); else if ($('#dial')) closeDial(); else openDial(); break;
    case 'dial': if (id === 'obj') objForm(); else if (id === 'card') cardForm(); else if (id === 'hold') holdForm(); else if (id === 'asset') assetForm(); else if (id === 'debt') debtForm(); else txForm({ type: id }); break;
    case 'fotodel': delete localStorage.foto; await saveProf(); render(); break;
    case 'edit-tx': if (lkTx(tx)) break; if (tx.type === 'transfer' && tx.cardId) payEdit(tx); else txForm(tx); break;
    case 'delgrp': { const ids = S.tx.filter(x => x.groupId === id).map(x => x.id); const lk = S.tx.find(x => x.groupId === id && isLk(x.date)); if (lk) { lkWarn(lk.date); break; } if (ids.length && await ask(`Excluir os ${ids.length} lançamentos desta série? Não dá para desfazer.`)) { for (const x of ids) await DB.remove('transactions', x); closeModal(); } break; }
    case 'del-tx': if (await delTxFlow(tx)) closeModal(); break;
    case 'drx': closeModal(); break;
    case 'drtab': DRB.tab = id; DRB.sel = []; drRefresh(); break;
    case 'drsel': { const i = DRB.sel.indexOf(id); if (i < 0) DRB.sel.push(id); else DRB.sel.splice(i, 1); drRefresh(); break; }
    case 'drall': DRB.sel = DRB.sel.length === DRB.vis.length ? [] : DRB.vis.filter(i => S.own.tx.some(x => x.id === i)); drRefresh(); break;
    case 'drpaid': if (tx && !lkTx(tx)) await DB.put('transactions', { ...tx, status: tx.status === 'paid' ? 'pending' : 'paid' }); break;
    case 'drdel': await delTxFlow(tx); break;
    case 'drbulk': { const l = DRB.sel.map(i => S.tx.find(x => x.id === i)).filter(Boolean), lk = l.find(x => isLk(x.date)); if (lk) { lkWarn(lk.date); break; }
      if (id === 'pay') { for (const x of l) if (x.status !== 'paid' && !x.cardId && x.type !== 'transfer') await DB.put('transactions', { ...x, status: 'paid' }); }
      else if (await ask(`Excluir ${l.length} ${l.length === 1 ? 'lançamento' : 'lançamentos'}?`, `<div style="font-size:13.5px;color:${sx.C.MU}">Soma ${brl(l.reduce((q, x) => q + x.amount, 0))}. ${l.slice(0, 3).map(x => esc(x.description)).join(', ')}${l.length > 3 ? ` e mais ${l.length - 3}` : ''}.</div>`)) { for (const x of l) await DB.remove('transactions', x.id); }
      DRB.sel = []; break; }
    case 'drnew': txForm(DRB.day ? { date: DRB.day } : { type: DRB.ty || 'expense', ...(DRB.c ? { categoryId: DRB.c } : {}) }); break;
    case 'drgoal': goalForm(S.goal.find(x => x.id === id) || { categoryId: DRB.c }); break;
    case 'toggle': if (lkTx(tx)) break; await DB.put('transactions', { ...tx, status: tx.status === 'paid' ? 'pending' : 'paid' }); break;
    case 'new-acc': accForm(); break;
    case 'edit-acc': accForm(S.acc.find(x => x.id === id)); break;
    case 'del-acc': if (!delGuard(id, 'esta conta') && await ask('Excluir esta conta?')) await DB.remove('accounts', id); break;
    case 'new-cat': catForm(); break;
    case 'edit-cat': catForm(S.cat.find(x => x.id === id)); break;
    case 'del-cat': if (!delGuard(id, 'esta categoria') && await ask('Excluir esta categoria?')) { await DB.remove('categories', id); closeModal(); } break;
    case 'ctab': S.ctab = id; render(); break;
    case 'go': OPN = null; if (GP) GP.prev = null; closeModal(); if (b.dataset.m) { S.month = b.dataset.m; $('#month').value = S.month; } S.view = b.dataset.v; S.ftype = b.dataset.t || ''; S.fcat = b.dataset.c || ''; render(); scrollTo(0, 0); break;
    case 'fcopen': S.fcOpen = S.fcOpen === e.target.closest('[data-k]').dataset.k ? '' : e.target.closest('[data-k]').dataset.k; render(); break;
    case 'fcpick': S[e.target.closest('[data-k]').dataset.k] = id; S.fcOpen = ''; render(); break;
    case 'mlock': { const k = 'lock:' + S.month; if (lockedM(S.month)) await DB.put('recon', { ...S.rc.find(r => r.id === k), locked: false }); else await DB.put('recon', { id: k, locked: true }); setTimeout(mpDraw, 50); break; }
    case 'mstep': mpSet(addMonths(S.month + '-01', +b.dataset.d).slice(0, 7)); break;
    case 'fpo': case 'fpy': case 'fps': case 'fpn': fpAct(b, a); break;
    case 'mpx': if (e.target === b) { S.mpOpen = false; mpDraw(); } break;
    case 'catop': catOpen(b._sel); break;
    case 'catx': if (e.target === b || b.tagName === 'BUTTON') $('#catpk')?.remove(); break;
    case 'catpk': if (CATSEL) { CATSEL.value = b.dataset.v; CATSEL.dispatchEvent(new Event('change', { bubbles: true })); } $('#catpk')?.remove(); break;
    case 'fpx': if (e.target === b) { if (FPR) { FPR.dataset.open = '0'; fpDraw(FPR); } } break;
    case 'mpo': S.mpOpen = !S.mpOpen; S.mpY = +S.month.slice(0, 4); mpDraw(); break;
    case 'mpy': S.mpY += +b.dataset.d; mpDraw(); break;
    case 'mpm': mpSet(id); break;
    case 'mpnow': { const d = new Date(); mpSet(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); break; }
    case 'mpc': S.mpOpen = false; mpDraw(); break;
    case 'ftype': S.ftype = id; render(); break;
    case 'kpf': S.ftype = id === 'income' || id === 'expense' ? id : ''; S.fpend = id === 'pend'; render(); break;
    case 'tview': S.tv = id; render(); break;
    case 'mlim': S.mlim = !S.mlim; render(); break;
    case 'trq': { const e = $('#trf-amt'); if (e) e.value = String(id).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',00'; break; }
    case 'trall': S.ftype = 'transfer'; S.view = 'transactions'; render(); break;
    case 'trgo': { const fr = $('#trf-from').value, to = $('#trf-to').value, v = parseFloat(String($('#trf-amt').value).replace(/\./g, '').replace(',', '.')), d = $('#trf-date').value; S.trf = { from: fr, to, amt: $('#trf-amt').value, date: d };
      if (!(v > 0)) { alert('Informe o valor da transferência.'); break; } if (fr === to) { alert('Escolha contas diferentes para a transferência.'); break; } if (isLk(d)) { lkWarn(d); break; }
      await DB.put('transactions', { id: uid(), type: 'transfer', description: 'Transferência', accountId: fr, cardId: null, toAccountId: to, categoryId: null, status: 'paid', amount: v, date: d }); S.trf = { from: fr, to, date: d }; break; }
    case 'tpg': S.tpg = +id; render(); break;
    case 'fcat': S.fcat = id; render(); break;
    case 'sub': if (id === 'casal' || id === 'metas') { closeModal(); S.view = id; render(); scrollTo(0, 0); break; } closeModal(); S.view = 'settings'; S.sub = id; render(); scrollTo(0, 0); break;
    case 'card': if (isWide()) { $('#npop')?.remove(); gnest(); cardDetail(id, b.dataset.m); NEXTPREV = null; break; } if (b.dataset.m) { S.month = b.dataset.m; $('#month').value = S.month; } cardDetail(id); break;
    case 'csel': S.cardSel = id; render(); break;
    case 'cardtab': S.cardTab = id; render(); break;
    case 'cdm': cardDetail(id, b.dataset.m); break;
    case 'new-card': cardForm(); break;
    case 'card-buy': txForm({ type: 'expense', cardId: id }); break;
    case 'new-fatura': faturaForm(id); break;
    case 'edit-card': cardForm(S.card.find(x => x.id === id)); break;
    case 'del-card': if (S.tx.some(t => t.cardId === id)) alert('Este cartão possui lançamentos.'); else if (await ask('Excluir cartão?')) { await DB.remove('cards', id); closeModal(); } break;
    case 'card-buy': txForm({ type: 'expense', cardId: id }); break;
    case 'card-pay': payChoose(id); break;
    case 'payinv': payForm(id, b.dataset.m); break;
    case 'new-transfer': txForm({ type: 'transfer', accountId: id }); break;
    case 'new-hold': holdForm(); break;
    case 'edit-hold': if (id.startsWith('pl:')) break; holdForm(S.hold.find(x => x.id === id)); break;
    case 'del-hold': if (await ask('Excluir ativo?')) { await DB.remove('holdings', id); closeModal(); } break;
    case 'obj-pop': objPop(); break;
    case 'gst': if (GP?.open) { const k = b.dataset.k, v = b.dataset.v; GP.st[k] = v === 'toggle' ? !GP.st[k] : v; gpaint(); } break;
    case 'gobj': gnest(); gObj(id); NEXTPREV = null; break;
    case 'gwk': gWeek(+id, S.month); break;
    case 'gritmo': gRitmo(); break;
    case 'glivre': gLivre(); break;
    case 'gproj': gProj(); break;
    case 'gfix': gFix(); break;
    case 'gpend': gPend(); break;
    case 'gpat': gPat(); break;
    case 'insres': localStorage.insRes = localStorage.insRes === '1' ? '0' : '1'; if (GP?.open) { gpaint(); $('#modal [data-a="insres"]')?.focus(); } if (S.view === 'insights') insightsView(); break;
    case 'gobjok': { const o = S.rc.find(x => x.id === id), v = parseFloat($('#gov')?.value); if (S.vm !== 'eu' || !o) break; if (!(v > 0)) { $('#gov')?.focus(); break; } const d = b.dataset.k === 'out' ? -v : v; await DB.put('recon', { ...o, saved: Math.max(0, o.saved + d), log: [...(o.log || []), { d: nowDate(), v: d }].slice(-30) }); break; }
    case 'gpay': $('#npop')?.remove(); gnest(); if (tx) gPay(tx.id); NEXTPREV = null; break;
    case 'gpaid': if (tx && !tx._p && !lkTx(tx)) { await DB.put('transactions', { ...tx, status: tx.status === 'paid' ? 'pending' : 'paid' }); if (b.dataset.x) closeModal(); } break;
    case 'gpayat': { const d = $('#god')?.value; if (tx && !tx._p && d && !lkTx(tx)) { await DB.put('transactions', { ...tx, status: 'paid', date: d }); closeModal(); } break; }
    case 'gdel': if (tx && !tx._p) await delTxFlow(tx); break;
    case 'gcpay': payForm(id, b.dataset.m); break;
    case 'new-obj': objForm(); break;
    case 'edit-obj': objForm(S.rc.find(x => x.id === id)); break;
    case 'obj-add': objAdd(S.rc.find(x => x.id === id)); break;
    case 'del-obj': { const o = S.rc.find(x => x.id === id); if (await ask('Excluir este objetivo?', isWide() && o ? `<div style="border:1px solid ${sx.C.BD};border-radius:12px;padding:12px 14px;background:#FAFBFE;font-size:14px"><b>${esc(o.name)}</b><div style="color:${sx.C.MU};font-size:13px;margin-top:2px">Guardado ${brl(o.saved)} de ${brl(o.target)}</div></div>` : '')) { await DB.remove('recon', id); closeModal(); } break; }
    case 'new-goal': goalForm(id ? { categoryId: id } : undefined); break;
    case 'edit-goal': goalForm(S.goal.find(x => x.id === id)); break;
    case 'del-goal': { const g = S.goal.find(x => x.id === id); if (await ask('Excluir limite desta categoria?', isWide() && g ? `<div style="border:1px solid ${sx.C.BD};border-radius:12px;padding:12px 14px;background:#FAFBFE;font-size:14px"><b>${esc(cat(g.categoryId).name)}</b><div style="color:${sx.C.MU};font-size:13px;margin-top:2px">Limite de ${brl(g.limit)} por mês. Os lançamentos da categoria não são afetados.</div></div>` : '')) { await DB.remove('goals', id); if (isWide()) closeModal(); } break; }
    case 'drawer': $('#side').classList.toggle('open'); $('#scrim').classList.toggle('hidden'); break;
    case 'search': openSearch(); break;
    case 'nread': markRead(bellList().map(x => x.k)); $('#npop')?.remove(); bellPop(); break;
    case 'npx': $('#npop')?.remove(); break;
    case 'bellgo': $('#npop')?.remove(); S.pf = 'pend'; S.pt = ''; S.view = 'payments'; render(); break;
    case 'sgo': closeModal(); if (id === 'tx') txForm(); else if (id === 'tr') txForm({ type: 'transfer' }); break;
    case 'day': if (isWide()) dreWide({ day: id }); else dayModal(id); break;
    case 'range': S.range = id; render(); break;
    case 'seg': S.seg = id; render(); break;
    case 'per': S.per = id; render(); break;
    case 'qa-exp': txForm({ type: 'expense' }); break;
    case 'qa-inc': txForm({ type: 'income' }); break;
    case 'new-asset': assetForm(); break;
    case 'edit-asset': assetForm(S.asset.find(x => x.id === id)); break;
    case 'del-asset': if (await ask('Excluir bem?')) await DB.remove('assets', id); break;
    case 'new-debt': debtForm(); break;
    case 'edit-debt': debtForm(S.debt.find(x => x.id === id)); break;
    case 'del-debt': if (await ask('Excluir dívida?')) await DB.remove('debts', id); break;
    case 'cat': gnest(); catDetail(b.dataset.c); NEXTPREV = null; break;
    case 'kpi': if (id === 'saldo') (isWide() ? saldoPop() : saldoDetail()); else monthDetail(S.month, id); break;
    case 'spx': document.getElementById('spop')?.remove(); break;
    case 'dwp': S.dwp = +id; render(); break;
    case 'dwe': S.dwe = id; render(); break;
    case 'insp': S.insp = id; render(); break;
    case 'pte': S.pte = id; render(); break;
    case 'tclr': S.selMode = false; S.sel = new Set(); render(); break;
    case 'payd': payPop(); break;
    case 'poup': poupPop(); break;
    case 'acc': document.getElementById('spop')?.remove(); accDetail(id); break;
    case 'inv': invDetail(); break;
    case 'pm': S.pm = id; render(); break;
    case 'pf': S.pf = S.pf === id && id !== 'pend' ? 'pend' : id; render(); break;
    case 'pt': S.pt = id; render(); break;
    case 'frec': S.frec = !S.frec; render(); break;
    case 'bell': if (isWide()) { bellPop(); break; } S.pf = 'pend'; S.pt = ''; S.view = 'payments'; closeDrawer(); render(); break;
    case 'dstep': { const st = { m: 1, t: 3, a: 12 }[S.dp || 'm']; mpSet(addMonths(S.month + '-01', +b.dataset.d * st).slice(0, 7)); break; }
    case 'dcol': { const i = +b.dataset.i, Y = +S.month.slice(0, 4), p = S.dp || 'm', m2 = String(p === 'm' ? i + 1 : p === 't' ? i * 3 + 1 : +S.month.slice(5)).padStart(2, '0'); mpSet(`${p === 'a' ? yrEnd(Y) - 2 + i : Y}-${m2}`); break; }
    case 'dtog': (S.dsec ||= {})[id] = S.dsec[id] === false; render(); break;
    case 'dfull': S.dfull = id === '1'; render(); scrollTo(0, 0); break;
    case 'dxl': dreXlsx(); break;
    case 'dp': S.dp = id; render(); break;
    case 'rpgo': closeModal(); S.dm = 'rp'; S.dp = 'm'; S.view = 'dre'; render(); scrollTo(0, 0); break;
    case 'dm': S.dm = S.dm === id && id !== 'v' ? 'v' : id; render(); break;
    case 'pp': S.pp = id; render(); break;
    case 'dv': S.dv = id; if (S.dm === 'rp') S.dm = 'v'; render(); break;
    case 'dh': S.dh = id === '1'; localStorage.dh2 = S.dh ? '1' : '0'; render(); break;
    case 'plfetch': { b.disabled = true; b.textContent = 'Sincronizando…'; const msg = await bankSyncAll(); await plFetch(true); plApply(); render(); if (msg) alert(msg); break; }
    case 'plmore': S.plN = (S.plN || 40) + 40; render(); break;
    case 'plok': {
      const t = plInbox()?.transactions.find(x => x.id === id), c = $(`[data-pc="${id}"]`)?.value, d = $(`[data-pd="${id}"]`)?.value;
      if (!t || !c || !d) { alert('Escolha a categoria e a conta (ou cartão) antes de lançar.'); break; }
      const k = d[0], rid = d.slice(2);
      await DB.put('transactions', { id: uid(), type: t.dir === 'in' ? 'income' : 'expense', description: t.description, amount: t.amount, date: t.date, status: 'paid', categoryId: c, accountId: k === 'a' ? rid : null, toAccountId: null, ...(k === 'c' ? { cardId: rid } : {}), pluggyId: t.id });
      break;
    }
    case 'cctab': S.ccTab = id; S.ccPick = null; S.ccPickSel = null; render(); break;
    case 'ccpickb': S.ccPick = { k: 'b', id }; S.ccPickSel = null; render(); scrollTo(0, 0); break;
    case 'ccpickt': S.ccPick = { k: 't', id }; S.ccPickSel = null; render(); scrollTo(0, 0); break;
    case 'ccpickx': S.ccPick = null; S.ccPickSel = null; render(); break;
    case 'ccpicksel': S.ccPickSel = id; render(); break;
    case 'ccnext': { const ks = ccTargets().map(x => x.k), j = ks.indexOf(S.cc), inf = ccAll(), nx = [...ks.slice(j + 1), ...ks.slice(0, j)].find(k => inf.find(x => x.t0.k === k)?.pend.length); S.cc = nx || ks[(j + 1) % ks.length]; S.ccTab = 'pend'; render(); scrollTo(0, 0); break; }
    case 'ccskip': (S.ccSk ||= new Set()).add(id); render(); break;
    case 'cwnot': ccPick3(id); break;
    case 'cwnew': ccLaunch(id); break;
    case 'cwsel': CP.sel = id; ccPick3Paint(); break;
    case 'cwpick': if (CP.sel === 'none') ccLaunch(CP.bt.id); else { await ccLink(CP.bt.id, CP.sel); closeModal(); } break;
    case 'cwk': ccLaunchRead(); if (CL.desc === CL.auto || CL.desc === CL.autoT) CL.desc = id === 'transfer' ? CL.autoT : CL.auto; CL.kind = id; ccLaunchPaint(); break;
    case 'cwgo': await ccLaunchGo(); break;
    case 'cwbulk': await ccBulk(); break;
    case 'cwdiff': await ccDiff(id); break;
    case 'ccopen': S.cc = id; S.ccPick = null; S.ccPickSel = null; render(); scrollTo(0, 0); break;
    case 'ccvinc': S.ccPick = S.ccPick === id ? null : id; render(); break;
    case 'ccun': S.ccUn = !S.ccUn; render(); break;
    case 'ccback': S.cc = null; render(); scrollTo(0, 0); break;
    case 'cclink': { const k = $(`[data-cl="${id}"]`)?.value; if (!k) { alert('Escolha a conta (ou cartão) do app.'); break; } await DB.put('recon', { id: 'map:' + id, target: k }); break; }
    case 'cclinksel': { const bid = $('#ccsel')?.value; if (!bid) { alert('Escolha a conta do banco.'); break; } await DB.put('recon', { id: 'map:' + bid, target: id }); break; }
    case 'ccunlink': if (await ask('Desvincular esta conta do banco? Os lançamentos já vinculados continuam como estão.')) { try { const u = JSON.parse(localStorage.plUnl || '[]'); u.push(id); localStorage.plUnl = JSON.stringify(u); } catch { } await DB.remove('recon', 'map:' + id); } break;
    case 'ccmatch': S.ccPick = null; S.ccPickSel = null; await ccLink(id, b.dataset.t); break;
    case 'ccinvsave': { const d = $('#ccid')?.value; if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) { alert('Informe a data do saldo da corretora.'); break; } for (const el of document.querySelectorAll('[data-ib]')) { const v = numBR(el.value), k = 'inv:' + el.dataset.ib; if (v == null) { if (rcGet(k)) await DB.remove('recon', k); } else await DB.put('recon', { id: k, balance: v, date: d }); } break; }
    case 'ccok': { const t = S.tx.find(x => x.id === id); if (!t) break; await DB.put('transactions', t.pluggyId ? { ...t, pluggyId: null, pluggyId2: null, recon: false } : { ...t, recon: !t.recon }); break; }
    case 'ccsaldo': { const v = numBR($('#ccbal')?.value), d = $('#ccbd')?.value; if (v == null || !/^\d{4}-\d{2}-\d{2}$/.test(d || '')) { alert('Informe o saldo do extrato e a data dele.'); break; } await DB.put('recon', { id: 'bal:' + id.slice(2), balance: v, date: d }); break; }
    case 'plsched': { let t = PL_DEF; if (id !== 'padrao') { const raw = [0, 1, 2].map(i => $('#pst' + i)?.value).filter(v => /^\d{2}:\d{2}$/.test(v || '')); t = [...new Set(raw)].sort(); if (!t.length) { alert('Informe pelo menos 1 horário.'); break; } if (t.length !== raw.length) { alert('Os horários precisam ser diferentes entre si.'); break; } }
      localStorage.pl_sched = JSON.stringify(t); delete localStorage.pl_try; let msg = 'Horários salvos no app.';
      if (Sync.saveSchedule) { try { await Sync.saveSchedule({ times: t, tz: 'America/Belem' }); msg = (t.length === 1 ? '1 consulta por dia' : t.length + ' consultas por dia') + ': ' + t.join(', ') + '. O servidor passa a usá-los na próxima hora cheia.'; } catch (e) { msg = 'Salvei no app, mas não consegui gravar no GitHub (' + (e.message || e) + '). O servidor continua com os horários anteriores.'; } }
      alert(msg); render(); break; }
    case 'plig': await DB.put('pluggyx', { id }); break;
    case 'plold': {
      const d = prompt('Ignorar todos os movimentos pendentes anteriores a (AAAA-MM-DD):', nowDate().slice(0, 7) + '-01');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) break;
      const l = plPend().filter(t => t.date < d);
      if (!l.length) { alert('Nenhum movimento pendente antes dessa data.'); break; }
      if (await ask(`Ignorar ${l.length} movimento(s) anteriores a ${fdate(d)}?`)) for (const t of l) await DB.put('pluggyx', { id: t.id });
      break;
    }
    case 'dre': if (isWide()) dreWide({ k: b.dataset.k, ty: b.dataset.ty, c: b.dataset.c }); else dreModal(b.dataset.k, b.dataset.ty, b.dataset.c); break;
    case 'accv': S.accv = id; render(); break;
    case 'ps': S.ps = id; render(); break;
    case 'dyear': mpSet(String(+S.month.slice(0, 4) + +b.dataset.d) + S.month.slice(4)); break;
    case 'tsel': S.txSel = id && S.txSel !== id ? id : ''; render(); break;
    case 'pal': setPal(id); break;
    case 'pal-open': palSheet(); break;
    case 'phide': localStorage.hidev = localStorage.hidev === '1' ? '0' : '1'; hideApply(); render(); break;
    case 'eyev': localStorage.hidev = localStorage.hidev === '1' ? '0' : '1'; hideApply(); render(); break;
    case 'pnf': await nfToggle(); break;
    case 'psave': { const t0 = b.innerHTML; b.disabled = true; b.textContent = 'Salvando…'; try { if (Sync.getSession()) await Sync.sync(); } catch {} b.textContent = 'Alterações salvas'; setTimeout(() => { b.disabled = false; b.innerHTML = t0; }, 1800); break; }
    case 'secpw': { const ss = Sync.getSession(), em = ss?.user?.email || ss?.email || '', m = $('#secmsg'); try { await Sync.resetPassword(em); if (m) m.textContent = 'Enviamos o link para ' + em + ' (veja também o spam).'; } catch (er) { if (m) m.textContent = er.message || 'Não consegui enviar o link agora.'; } break; }
    case 'secall': if (await ask('Sair em todos os aparelhos? Você terá que entrar de novo em cada um.')) { if (await Sync.signOut(true)) location.reload(); } break;
    case 'synretry': b.disabled = true; try { await Sync.sync(); } catch {} render(); break;
    case 'ccman': S.ccman = true; render(); break;
    case 'gointeg': S.sub = 'integracoes'; S.view = 'settings'; render(); break;
    case 'trfilt': trFilterPop(); break;
    case 'fpop': filterPop(id); break;
    case 'fset': S[b.dataset.f] = id; closeModal(); render(); break;
    case 'trhid': { const h = new Set(S.trhide || []); h.has(id) ? h.delete(id) : h.add(id); S.trhide = [...h]; localStorage.trhide = JSON.stringify(S.trhide); render(); trFilterPop(); break; }
    case 'trhall': S.trhide = []; localStorage.trhide = '[]'; render(); trFilterPop(); break;
    case 'quotes': await quotesUpdate(b); break;
    case 'psnd': localStorage.palsnd = localStorage.palsnd === '0' ? '1' : '0'; if (localStorage.palsnd !== '0') { dropLoad(); dropSound(); } subGeral(); break;
    case 'pal-snd': localStorage.palsnd = localStorage.palsnd === '0' ? '1' : '0'; if (localStorage.palsnd !== '0') dropSound(); palSheet(); break;
    case 'pal-close': palSheet(false); break;
    case 'allm': S.allm = !S.allm; S.sel = new Set(); render(); break;
    case 'psel': S.selMode = !S.selMode; S.sel = new Set(); render(); break;
    case 'ptog': { const q = (S.sel ||= new Set()); if (q.has(id)) q.delete(id); else q.add(id); render(); break; }
    case 'pall': S.sel = S.sel && S.sel.size === S.pids.length ? new Set() : new Set(S.pids); render(); break;
    case 'pdone': { const lk = [...S.sel].map(i => S.tx.find(x => x.id === i)).find(lkTx); if (lk) break; } for (const sid of S.sel) { const t = S.tx.find(x => x.id === sid); if (t) await DB.put('transactions', { ...t, status: S.pf === 'done' ? 'pending' : 'paid' }); } S.sel = new Set(); break;
    case 'pdel': { const lk = [...S.sel].map(i => S.tx.find(x => x.id === i)).find(lkTx); if (lk) break; } if (S.sel.size && await ask(`Excluir ${S.sel.size} lançamento(s)?`)) { for (const sid of S.sel) await DB.remove('transactions', sid); S.sel = new Set(); } break;
    case 'pbulk': { const lk = [...S.sel].map(i => S.tx.find(x => x.id === i)).find(lkTx); if (lk) break; } bulkForm(); break;
    case 'nf-test': { const r = await Sync.pushApi('push-test').catch(x => x); if (r?.ok) alert('Teste enviado a ' + r.sent + ' aparelho(s). Se não chegar em alguns segundos, confira a permissão do app.'); else checkReminders(true, true); break; }
    case 'icon': localStorage.appIcon = id; applyIcon(); render(); break;
    case 'close': closeModal(); break;
    case 'signin': S.view = 'settings'; S.sub = 'integracoes'; render(); break;
    case 'signout': if (await Sync.signOut()) location.reload(); break;
    case 'bankconnect': try { const r = await Sync.connectBank(); await plFetch(true); render(); alert(`Banco conectado! ${r.transactions ?? 0} movimento(s) importado(s). Eles aparecem em Bancos como pendentes.`); } catch (e) { if (!e.closed) alert(/ITEM_IS_ALREADY_UPDATING/.test(e.message || '') ? 'Esse banco já está conectado e o Pluggy ainda está atualizando os dados dele. Aguarde 1 ou 2 minutos e toque em "Forçar sincronização" (não precisa conectar de novo).' : /ITEM_USER_ALREADY_EXISTS/.test(e.message || '') ? 'Essa conexão já existe na sua conta Pluggy. Use o campo "Já conectou no Pluggy antes?" logo abaixo e cole o ID do item.' : 'Não foi possível conectar: ' + (e.message || e)); } break;
    case 'bankimport': { const v = ($('#itemId')?.value || '').trim(); if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) { alert('Informe o ID do item no formato xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx.'); break; } try { const r = await Sync.linkItem(v); localStorage.removeItem('pl_inbox'); await plFetch(true); render(); alert(`Conexão vinculada! ${r.transactions ?? 0} movimento(s) importado(s).`); } catch (e) { alert(/não existe mais/.test(e.message || '') ? 'Esse item não existe mais no Pluggy (foi apagado ao desconectar). Use "Conectar banco" para criar uma conexão nova.' : 'Não foi possível vincular: ' + (e.message || e)); } break; }
    case 'bankdel': if (await ask('Desconectar este banco? Os movimentos baixados dele serão apagados da nuvem (seus lançamentos no app continuam).')) { try { await Sync.disconnectBank(id); localStorage.removeItem('pl_inbox'); await plFetch(true); render(); } catch (e) { if (/não encontrado/.test(e.message || '')) { localStorage.removeItem('pl_inbox'); localStorage.pl_at = 0; await plFetch(true); plApply(); render(); } else alert('Falha ao desconectar: ' + (e.message || e)); } } break;
    case 'acctdel': { // confirmação própria (o prompt() do navegador falha em alguns celulares e não avisava nada)
      const f = openModal('Excluir minha conta', `<p class="text-sm text-neutral-400">Isto apaga sua conta e TODOS os seus dados, no aparelho e no servidor, inclusive as conexões bancárias. <b class="text-rose-400">Não dá para desfazer.</b></p><label class="block text-sm">Digite <b>EXCLUIR</b> para confirmar<input name="c" class="inp mt-1" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="digite aqui"></label><p id="adm" class="text-sm text-rose-400" style="min-height:1.2rem"></p>`, async v => {
        const msg = $('#adm'), bt = $('.btn-p', f);
        if ((v.c || '').trim().toUpperCase() !== 'EXCLUIR') { msg.textContent = 'Digite a palavra EXCLUIR para confirmar.'; return false; }
        bt.disabled = true; bt.textContent = 'Excluindo…';
        try { await Sync.deleteAccount(); location.reload(); } catch (e) { msg.textContent = 'Falha ao excluir: ' + (e.message || e); bt.disabled = false; bt.textContent = 'Excluir para sempre'; }
        return false;
      });
      const bt = $('.btn-p', f); bt.textContent = 'Excluir para sempre'; bt.style.background = '#e11d48'; bt.style.borderColor = '#e11d48'; break; }
    case 'sync': { b.disabled = true; b.textContent = 'Sincronizando…'; Sync.sync(); const msg = await bankSyncAll(); await plFetch(true); plApply(); render(); alert(msg || 'Dados sincronizados. Nenhum banco conectado.'); break; }
    case 'export-json': localStorage.lastBackup = new Date().toISOString(); download(`financas_backup_${nowDate()}.json`, JSON.stringify(await DB.snapshot(), null, 2), 'application/json'); break;
    case 'import-json': $('#imp').click(); break;
    case 'xlsx': exportXlsx(id === 'all'); break;
  }
});

$('#imp').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.transactions)) throw new Error('formato');
    await DB.merge(data); await DB.markDirty(); await load(); render(); Sync.sync();
    alert('Backup importado.');
  } catch { alert('Arquivo inválido. Use um JSON exportado por este app.'); }
  e.target.value = '';
});
$('#month').addEventListener('change', e => { if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)) { S.month = e.target.value; render(); } });
document.addEventListener('input', e => { const r = e.target.dataset?.ccr; if (r) { const v = +e.target.value; S[r] = v; const l = r === 'cwD' ? (v === 0 ? 'mesmo dia' : `±${v} ${v === 1 ? 'dia' : 'dias'}`) : (v === 0 ? 'valor exato' : `±R$ ${v},00`); const t = $(r === 'cwD' ? '#ccDv' : '#ccVv'); if (t) t.textContent = l; ccPanes(); return; } });
document.addEventListener('input', e => { const el = e.target; if (el.id !== 'fq') return; S[el.dataset.k] = el.value; const p = el.selectionStart; render(); const n = $('#fq'); if (n) { n.focus(); n.setSelectionRange(p, p); } }); // refaz a lista a cada letra, mantendo o cursor
document.addEventListener('click', e => { if (!e.target.isConnected) return; /* o clique já redesenhou o elemento: não é clique fora */ if (S.fcOpen && !e.target.closest('#fcw')) { S.fcOpen = ''; render(); } if (S.mpOpen && !e.target.closest('#mwrap') && !e.target.closest('#mpover')) { S.mpOpen = false; mpDraw(); } });
/* Botão/gesto "voltar" do celular: cada popup aberto, tela nova ou submenu ganha uma entrada real no histórico (criada num toque,
   senão o Chrome a ignora); "voltar" desfaz um passo por vez. Só sai do app quando não resta nada para voltar. */
const ovl = () => !!($('#catpk') || $('#dial') || $('#vswp') || $('#invpop') || $('#invsh') || $('#jnf') || ($('#modal') && !$('#modal').classList.contains('hidden')) || $('#side')?.classList.contains('open'));
const HS = []; let HV = S.view, HSB = S.sub, HO = false, HIGN = 0;
const closeAll = () => { $('#catpk')?.remove(); closeDial(); closeVsw(); ['#invpop', '#invsh', '#jnf'].forEach(q => $(q)?.remove()); closeModal(); closeDrawer(); };
document.addEventListener('click', () => setTimeout(() => {
  const o = ovl(), vch = S.view !== HV, sch = !vch && S.sub !== HSB;
  if (o && !HO) HS.push('o');
  else if (!o && HO) { if (vch || sch) HS[HS.length - 1] = vch ? 'v' : 's'; else if (HS[HS.length - 1] === 'o') { HS.pop(); HIGN++; history.back(); } }
  else if (vch) HS.push('v'); else if (sch && S.view === 'settings') HS.push('s');
  if ((o && !HO) || (!o && !HO && (vch || (sch && S.view === 'settings'))) ) history.pushState({ nf: 1 }, '');
  HO = o; HV = S.view; HSB = S.sub;
}, 90), true);
window.addEventListener('popstate', () => {
  if (HIGN) { HIGN--; return; }
  const k = HS.pop(); if (!k) return;
  if (k === 'o') closeAll();
  else if (k === 's') { S.sub = ''; render(); }
  else { VBACK = true; S.view = VSTACK.pop() || 'dashboard'; S.sub = ''; render(); scrollTo(0, 0); }
  HO = ovl(); HV = S.view; HSB = S.sub;
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDial(); closeVsw(); $('#catpk')?.remove(); } if (e.key === 'Escape' && S.mpOpen) { S.mpOpen = false; mpDraw(); $('#mbtn').focus(); } }); // fecha o popup ao tocar fora
document.addEventListener('change', e => { if (e.target.id === 'trf-from' || e.target.id === 'trf-to') { S.trf = { from: $('#trf-from').value, to: $('#trf-to')?.value, amt: $('#trf-amt').value, date: $('#trf-date').value }; if (e.target.id === 'trf-from') render(); return; } if (e.target.dataset?.fsel) { S[e.target.dataset.fsel] = e.target.value; render(); return; } if (e.target.id === 'mp') { localStorage.metaPoup = e.target.value; pubMetas(); if (isWide()) { render(); gpaint(); } } if (e.target.id === 'dvp') { localStorage.devPct = e.target.value; render(); } if (e.target.id === 'mr') { localStorage.metaRunway = e.target.value; pubMetas(); if (isWide()) { render(); gpaint(); } } });
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('db:change', async () => { await load(); render(); paintStatus(Sync.getStatus()); if (DRB?.open) drRefresh(); if (GP?.open) gpaint(); });
matchMedia('(min-width:768px) and (min-height:600px)').addEventListener('change', () => render());

/* ================= Convite para instalar o app (iPhone e Android) ================= */
let ipEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); ipEvt = e; if (!document.getElementById('ipsheet')) setTimeout(installInvite, 300); });
function installInvite() {
  try {
    const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    if (standalone || document.getElementById('ipsheet')) return;
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!ios && !ipEvt) return;
    if (!matchMedia('(pointer:coarse)').matches) return; // só aparelhos de toque
    if (localStorage.ipNever === '1' || Date.now() < +(localStorage.ipSnooze || 0)) return;
    const shr = n => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M8 7l4-4 4 4M6 11H5a2 2 0 00-2 2v6a2 2 0 002 2h14a2 2 0 002-2v-6a2 2 0 00-2-2h-1"/></svg>`;
    const logo = '<div style="width:64px;height:64px;border-radius:15px;background:linear-gradient(135deg,#7c5cf0,#d946ef);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:32px;color:#fff;flex:none">N</div>';
    const st = (n, t, sub, i) => `<div style="display:flex;align-items:center;gap:14px;padding:12px 0;border-top:1px solid #26233d"><span style="width:28px;height:28px;border-radius:50%;background:rgba(139,92,246,.2);color:#c4b5fd;font-weight:800;font-size:14px;display:flex;align-items:center;justify-content:center;flex:none">${n}</span><div style="flex:1"><div style="font-size:15px;font-weight:600">${t}</div><div style="font-size:13px;opacity:.7">${sub}</div></div><span style="color:#c4b5fd">${i}</span></div>`;
    const el = document.createElement('div'); el.id = 'ipsheet';
    el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(5,4,12,.7);display:flex;align-items:flex-end;justify-content:center;font-family:inherit;color:#f1f5f9';
    const body = ios ? st(1, 'Toque em Compartilhar', 'O ícone com a seta, na barra do Safari', shr(20)) + st(2, 'Adicionar à Tela de Início', 'Role a lista até encontrar a opção', '+') + st(3, 'Toque em Adicionar', 'O Nostos aparece junto dos seus apps', '✓') : '';
    el.innerHTML = `<div style="width:100%;max-width:480px;background:#12101f;border:1px solid #312e4a;border-bottom:0;border-radius:28px 28px 0 0;padding:12px 22px calc(20px + env(safe-area-inset-bottom));box-sizing:border-box"><div style="width:40px;height:5px;border-radius:3px;background:#312e4a;margin:0 auto 18px"></div><div style="display:flex;gap:14px;align-items:center">${logo}<div style="font-size:20px;font-weight:800;line-height:1.2">Instale o Nostos no seu ${ios ? 'iPhone' : 'celular'}</div></div><p style="font-size:14px;opacity:.7;margin:12px 0 8px;line-height:1.45">Abre em tela cheia, como um app, e continua funcionando sem internet.</p>${body}<button id="ipgo" style="width:100%;min-height:48px;border:0;border-radius:14px;background:#8b5cf6;color:#fff;font-size:16px;font-weight:700;margin-top:10px">${ios ? 'Entendi' : 'Instalar'}</button><div style="display:flex;justify-content:space-between;margin-top:4px"><button id="ipnot" style="min-height:44px;padding:0 4px;background:none;border:0;color:#c4b5fd;font-size:14px;font-weight:600">Agora não</button><button id="ipnev" style="min-height:44px;padding:0 4px;background:none;border:0;color:#a8a3c7;font-size:13px">Não mostrar de novo</button></div></div>`;
    document.body.appendChild(el);
    const close = days => { if (days) localStorage.ipSnooze = Date.now() + days * 864e5; el.remove(); };
    el.querySelector('#ipnot').onclick = () => close(7);
    el.querySelector('#ipnev').onclick = () => { localStorage.ipNever = '1'; close(0); };
    el.querySelector('#ipgo').onclick = async () => { if (ios || !ipEvt) return close(1); close(0); try { ipEvt.prompt(); await ipEvt.userChoice; } catch {} ipEvt = null; };
  } catch (e) { console.error(e); }
}

/* Conciliação (desktop): arrastar movimento do banco até um lançamento do app */
document.addEventListener('dragstart', e => { const c = e.target.closest?.('[data-bt]'); if (c) { e.dataTransfer.setData('text/plain', c.dataset.bt); e.dataTransfer.effectAllowed = 'move'; } });
document.addEventListener('dragover', e => { if (e.target.closest?.('[data-tx]')) e.preventDefault(); });
document.addEventListener('drop', e => { const c = e.target.closest?.('[data-tx]'); if (!c) return; e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (!id) return; const x = document.createElement('i'); x.dataset.a = 'ccmatch'; x.dataset.id = id; x.dataset.t = c.dataset.tx; document.body.appendChild(x); x.click(); x.remove(); });

/* ================= Inicialização ================= */
(async () => {
  installInvite();
  await DB.open(); await ensureLogin(); await seed(); await load();
  applyTheme(); buildNav(); applyIcon();
  $('#month').value = S.month;
  Sync.onStatus(paintStatus); paintStatus(Sync.getStatus());
  render();
  const v0 = new URLSearchParams(location.search).get('v'); if (v0 && NAV.some(n => n[0] === v0)) { S.view = v0; render(); }
  setTimeout(() => insPopup(), 1200);
  Sync.init(); setTimeout(async () => { await cpRefresh(); render(); invCheck(); }, 2500); setTimeout(() => { if (bkDue() && S.vm === 'eu') bkNow(true); }, 12000); document.addEventListener('visibilitychange', () => { if (!document.hidden && bkDue() && S.vm === 'eu') bkNow(true); }); setInterval(async () => { if (!document.hidden) { await cpRefresh(); render(); } }, 3 * 60 * 1000); setTimeout(() => { plFetch(); plSchedTick(); }, 1500); setInterval(plSchedTick, 6e4); document.addEventListener('visibilitychange', () => { if (!document.hidden) { plFetch(); plSchedTick(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error);
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.go) { S.view = e.data.go; render(); } });
  syncNotifCfg(); pushHeal(); setTimeout(pubMetas, 5000); checkReminders(); setInterval(checkReminders, 30 * 60 * 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkReminders(); });
})();
