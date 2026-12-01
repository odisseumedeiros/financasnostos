// login.js — tela de entrada (e-mail + senha). Só libera o app depois de haver sessão (ou modo offline com sessão salva).
import * as Cloud from './cloud-sync.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rgb = (v, a = 1) => `rgb(var(--${v}) / ${a})`;

export function ensureLogin() {
  if (!Cloud.configured()) return Promise.resolve('local');      // sem Supabase configurado: funciona como antes (só neste aparelho)
  return Cloud.consumeOAuthReturn().then(ret => {
  if (Cloud.getSession()) return 'ok';                           // já logado (inclui offline e retorno do Google)
  return new Promise(done => {
    const el = document.createElement('div'); el.id = 'login';
    el.style.cssText = `position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;padding:1rem;background:${rgb('bg0')};color:${rgb('tx')};font-family:inherit;overflow:auto`;
    let mode = 'in', first = ret && ret.error ? 'Google: ' + ret.error : '';
    const paint = (msg = '', err = false) => {
      el.innerHTML = `<form id="lf" style="width:100%;max-width:22rem;background:${rgb('bg1')};border:1px solid ${rgb('bd0')};border-radius:1rem;padding:1.5rem">
        <div style="font-size:1.4rem;font-weight:700;margin-bottom:.25rem">Nostos Finanças</div>
        <div style="font-size:.8rem;color:${rgb('mut')};margin-bottom:1rem">${mode === 'in' ? 'Entre na sua conta' : mode === 'up' ? 'Crie sua conta' : 'Recuperar senha'}</div>
        ${mode === 'reset' || !(window.NOSTOS || {}).GOOGLE ? '' : `<button type="button" id="lg" class="btn" style="width:100%;display:flex;align-items:center;justify-content:center;gap:.5rem;margin-bottom:.75rem"><b style="display:inline-flex;width:1.2rem;height:1.2rem;border-radius:50%;background:#fff;color:#4285F4;align-items:center;justify-content:center;font-size:.8rem">G</b>${mode === 'up' ? 'Cadastrar' : 'Entrar'} com Google</button><div style="text-align:center;font-size:.7rem;color:${rgb('mut')};margin:-.25rem 0 .75rem">ou com e-mail e senha</div>`}
        <label style="font-size:.75rem;color:${rgb('mut')}">E-mail</label>
        <input name="email" type="email" required autocomplete="email" class="inp" style="width:100%;margin:.25rem 0 .75rem">
        ${mode === 'reset' ? '' : `<label style="font-size:.75rem;color:${rgb('mut')}">Senha${mode === 'up' ? ' (mínimo 8 caracteres)' : ''}</label>
        <input name="pw" type="password" required minlength="${mode === 'up' ? 8 : 1}" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" class="inp" style="width:100%;margin:.25rem 0 .75rem">`}
        <div id="lm" style="min-height:1.2rem;font-size:.8rem;margin-bottom:.5rem;color:${err ? '#fb7185' : rgb('v3')}">${esc(msg)}</div>
        <button class="btn btn-p" style="width:100%">${mode === 'in' ? 'Entrar' : mode === 'up' ? 'Criar conta' : 'Enviar link'}</button>
        <div style="display:flex;justify-content:space-between;margin-top:.9rem;font-size:.8rem">
          ${mode === 'in' ? `<a href="#" data-m="up" style="color:${rgb('v3')}">Criar conta</a><a href="#" data-m="reset" style="color:${rgb('v3')}">Esqueci a senha</a>` : `<a href="#" data-m="in" style="color:${rgb('v3')}">Voltar ao login</a><span></span>`}
        </div>
        <p style="font-size:.68rem;color:${rgb('mut')};margin-top:1rem">Seus dados ficam na sua conta e só você os vê. Neste aparelho eles também ficam salvos para funcionar offline.</p>
      </form>`;
      const g = el.querySelector('#lg'); if (g) g.onclick = () => Cloud.signInGoogle();
      el.querySelectorAll('[data-m]').forEach(a => a.onclick = e => { e.preventDefault(); mode = a.dataset.m; paint(); });
      el.querySelector('#lf').onsubmit = async e => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), b = el.querySelector('button'); b.disabled = true;
        try {
          if (mode === 'reset') { await Cloud.resetPassword(f.email.trim()); mode = 'in'; return paint('Se o e-mail existir, enviamos o link para redefinir a senha.'); }
          if (mode === 'up') { const r = await Cloud.signUp(f.email.trim(), f.pw); if (r.confirm) { mode = 'in'; return paint('Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.'); } }
          else await Cloud.signIn(f.email.trim(), f.pw);
          el.remove(); done('ok');
        } catch (x) { paint(/Invalid login/i.test(x.message) ? 'E-mail ou senha incorretos.' : x.message, true); }
      };
    };
    paint(first, !!first); document.body.appendChild(el);
  });
  });
}
