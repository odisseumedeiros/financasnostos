// login.js — tela de entrada (e-mail + senha). Só libera o app depois de haver sessão (ou modo offline com sessão salva).
import * as Cloud from './cloud-sync.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rgb = (v, a = 1) => `rgb(var(--${v}) / ${a})`;

export function ensureLogin() {
  if (!Cloud.configured()) return Promise.resolve('local');      // sem Supabase configurado: funciona como antes (só neste aparelho)
  return Cloud.consumeOAuthReturn().then(ret => {
  if (Cloud.getSession() && !(ret && ret.recovery)) return 'ok';                           // já logado (inclui offline e retorno do Google)
  return new Promise(done => {
    const el = document.createElement('div'); el.id = 'login';
    el.style.cssText = `position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;padding:1rem;background:${rgb('bg0')};color:${rgb('tx')};font-family:inherit;overflow:auto`;
    let mode = ret && ret.recovery ? 'new' : 'in', first = ret && ret.error ? (/^Este link/.test(ret.error) ? '' : 'Google: ') + ret.error : '';
    const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.9 10.9 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/></svg>';
    const CSS = `<style>
      #login{isolation:isolate}
      #login .bg{position:absolute;inset:0;overflow:hidden;z-index:-1;background:radial-gradient(900px 500px at 50% -10%,${rgb('v5', .28)},transparent 70%)}
      #login .orb{position:absolute;border-radius:50%;filter:blur(70px);opacity:.55;will-change:transform}
      #login .o1{width:22rem;height:22rem;left:-6rem;top:8%;background:${rgb('v5')};animation:lf1 16s ease-in-out infinite alternate}
      #login .o2{width:19rem;height:19rem;right:-5rem;top:38%;background:${rgb('sec')};opacity:.4;animation:lf2 20s ease-in-out infinite alternate}
      #login .o3{width:16rem;height:16rem;left:30%;bottom:-6rem;background:${rgb('i5')};opacity:.45;animation:lf3 18s ease-in-out infinite alternate}
      #login .grid{position:absolute;inset:0;background-image:linear-gradient(${rgb('v4', .07)} 1px,transparent 1px),linear-gradient(90deg,${rgb('v4', .07)} 1px,transparent 1px);background-size:44px 44px;-webkit-mask-image:radial-gradient(circle at 50% 45%,#000,transparent 70%);mask-image:radial-gradient(circle at 50% 45%,#000,transparent 70%);animation:lgrid 24s linear infinite}
      #login .chart{position:absolute;left:0;right:0;bottom:6%;width:100%;height:30%;opacity:.5}
      #login .chart path{fill:none;stroke:${rgb('v4')};stroke-width:2.5;stroke-linecap:round;stroke-dasharray:1400;stroke-dashoffset:1400;animation:ldraw 7s ease-out .4s forwards,lglow 4s ease-in-out 7.4s infinite}
      #login .chart .ar{fill:url(#lgf);stroke:none;opacity:0;animation:lfade 2s ease 5s forwards}
      #login .dot{position:absolute;width:6px;height:6px;border-radius:50%;background:${rgb('v3')};box-shadow:0 0 12px ${rgb('v4')};opacity:0;animation:lrise var(--d) linear var(--t) infinite}
      #login form{position:relative;width:100%;max-width:22rem;background:${rgb('bg1', .72)};-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);border:1px solid ${rgb('v4', .22)};border-radius:1.25rem;padding:1.6rem;box-shadow:0 20px 60px -20px rgb(0 0 0/.7),0 0 0 1px rgb(255 255 255/.03) inset;animation:lin .7s cubic-bezier(.2,.8,.2,1) both}
      #login .logo{display:flex;align-items:center;gap:.75rem;margin-bottom:.3rem}
      #login .logo img{width:2.6rem;height:2.6rem;border-radius:.8rem;animation:lfloat 5s ease-in-out infinite;box-shadow:0 6px 24px -6px ${rgb('v5', .7)}}
      #login .ttl{font-size:1.35rem;font-weight:700;line-height:1.15}
      #login .ttl i{font-style:normal;background:linear-gradient(90deg,${rgb('v3')},${rgb('sec')});-webkit-background-clip:text;background-clip:text;color:transparent}
      #login .fld{display:block;font-size:.75rem;color:${rgb('mut')};margin:.2rem 0 .3rem}
      #login .lin{width:100%;box-sizing:border-box;padding:.75rem .9rem;border-radius:.8rem;font-size:1rem;color:#fff!important;-webkit-text-fill-color:#fff;caret-color:${rgb('v3')};background:rgb(255 255 255/.07)!important;border:1px solid rgb(255 255 255/.14);outline:0;transition:border-color .2s,box-shadow .2s,background .2s}
      #login .lin::placeholder{color:rgb(255 255 255/.35);-webkit-text-fill-color:rgb(255 255 255/.35)}
      #login .lin:focus{border-color:${rgb('v4')};box-shadow:0 0 0 3px ${rgb('v5', .3)};background:rgb(255 255 255/.1)!important}
      #login .lin:-webkit-autofill{-webkit-text-fill-color:#fff;-webkit-box-shadow:0 0 0 40px #1d1a33 inset;transition:background-color 9999s}
      #login .pw{position:relative;margin-bottom:.8rem} #login .pw .lin{padding-right:3rem}
      #login .eye{position:absolute;right:.35rem;top:50%;transform:translateY(-50%);width:2.4rem;height:2.4rem;display:flex;align-items:center;justify-content:center;border:0;background:none;color:rgb(255 255 255/.6);border-radius:.6rem;cursor:pointer}
      #login .eye:hover,#login .eye.on{color:${rgb('v3')}}
      #login .go{position:relative;overflow:hidden;width:100%;padding:.8rem;border:0;border-radius:.8rem;font-size:1rem;font-weight:600;color:#fff;cursor:pointer;background:linear-gradient(135deg,${rgb('v5')},${rgb('i5')});box-shadow:0 8px 24px -8px ${rgb('v5', .8)};transition:transform .15s,filter .2s}
      #login .go:hover{filter:brightness(1.1)} #login .go:active{transform:scale(.98)} #login .go:disabled{opacity:.7}
      #login .go::after{content:"";position:absolute;top:0;left:-60%;width:40%;height:100%;background:linear-gradient(100deg,transparent,rgb(255 255 255/.35),transparent);transform:skewX(-20deg);animation:lshine 4.5s ease-in-out 1.2s infinite}
      #login .lnk{color:${rgb('v3')};text-decoration:none;padding:.3rem 0} #login .lnk:hover{text-decoration:underline}
      @keyframes lf1{to{transform:translate(8rem,6rem) scale(1.2)}} @keyframes lf2{to{transform:translate(-9rem,-5rem) scale(1.15)}} @keyframes lf3{to{transform:translate(-7rem,-4rem) scale(1.25)}}
      @keyframes lgrid{to{background-position:44px 44px}} @keyframes ldraw{to{stroke-dashoffset:0}} @keyframes lfade{to{opacity:.35}} @keyframes lglow{50%{filter:drop-shadow(0 0 8px ${rgb('v4')})}}
      @keyframes lrise{0%{transform:translateY(0);opacity:0}15%{opacity:.9}100%{transform:translateY(-70vh);opacity:0}}
      @keyframes lin{from{opacity:0;transform:translateY(18px) scale(.97)}} @keyframes lfloat{50%{transform:translateY(-4px)}} @keyframes lshine{0%,60%{left:-60%}100%{left:130%}}
      @media (prefers-reduced-motion:reduce){#login *{animation:none!important} #login .chart path{stroke-dashoffset:0}}
    </style>`;
    const BG = `<div class="bg"><div class="grid"></div><i class="orb o1"></i><i class="orb o2"></i><i class="orb o3"></i>
      <svg class="chart" viewBox="0 0 800 200" preserveAspectRatio="none"><defs><linearGradient id="lgf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rgb('v4')}" stop-opacity=".5"/><stop offset="1" stop-color="${rgb('v4')}" stop-opacity="0"/></linearGradient></defs>
      <path class="ar" d="M0 170 C60 160 90 175 140 140 S220 150 270 110 S360 130 410 90 S500 105 560 60 S660 80 710 35 S770 30 800 15 L800 200 L0 200Z"/><path d="M0 170 C60 160 90 175 140 140 S220 150 270 110 S360 130 410 90 S500 105 560 60 S660 80 710 35 S770 30 800 15"/></svg>
      ${[8, 22, 35, 51, 66, 79, 90].map((x, k) => `<b class="dot" style="left:${x}%;bottom:8%;--d:${9 + k * 1.7}s;--t:${k * 1.3}s"></b>`).join('')}</div>`;
    const paint = (msg = '', err = false) => {
      el.innerHTML = CSS + BG + `<form id="lf" novalidate>
        <div class="logo"><img src="ic-nostos-192.png" alt=""><div><div class="ttl">Nostos <i>Finanças</i></div><div style="font-size:.8rem;color:${rgb('mut')}">${mode === 'in' ? 'Entre na sua conta' : mode === 'up' ? 'Crie sua conta' : mode === 'new' ? 'Defina sua nova senha' : 'Recuperar senha'}</div></div></div>
        <div style="height:1rem"></div>
        ${mode === 'reset' || !(window.NOSTOS || {}).GOOGLE ? '' : `<button type="button" id="lg" class="btn" style="width:100%;display:flex;align-items:center;justify-content:center;gap:.5rem;margin-bottom:.75rem"><b style="display:inline-flex;width:1.2rem;height:1.2rem;border-radius:50%;background:#fff;color:#4285F4;align-items:center;justify-content:center;font-size:.8rem">G</b>${mode === 'up' ? 'Cadastrar' : 'Entrar'} com Google</button><div style="text-align:center;font-size:.7rem;color:${rgb('mut')};margin:-.25rem 0 .75rem">ou com e-mail e senha</div>`}
        ${mode === 'new' ? '' : `<label class="fld" for="le">E-mail</label>
        <div class="pw"><input id="le" name="email" type="email" required autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false" placeholder="voce@email.com" class="lin"></div>`}
        ${mode === 'reset' ? '' : `<label class="fld" for="lp">${mode === 'new' ? 'Nova senha' : 'Senha'}${mode === 'up' || mode === 'new' ? ' (mínimo 8 caracteres)' : ''}</label>
        <div class="pw"><input id="lp" name="pw" type="password" required minlength="${mode === 'up' || mode === 'new' ? 8 : 1}" autocomplete="${mode === 'up' || mode === 'new' ? 'new-password' : 'current-password'}" placeholder="${mode === 'new' ? 'Nova senha' : 'Sua senha'}" class="lin"><button type="button" id="eye" class="eye" aria-label="Mostrar senha" title="Mostrar senha">${EYE}</button></div>
        ${mode === 'new' ? `<label class="fld" for="lp2">Repita a nova senha</label><div class="pw"><input id="lp2" name="pw2" type="password" required minlength="8" autocomplete="new-password" placeholder="Repita a senha" class="lin"></div>` : ''}`}
        <div id="lm" style="min-height:1.2rem;font-size:.82rem;margin-bottom:.6rem;color:${err ? '#fb7185' : rgb('v3')}">${esc(msg)}</div>
        <button id="lgo" class="go">${mode === 'in' ? 'Entrar' : mode === 'up' ? 'Criar conta' : mode === 'new' ? 'Salvar nova senha e entrar' : 'Enviar link'}</button>
        <div style="display:flex;justify-content:space-between;margin-top:.9rem;font-size:.85rem">
          ${mode === 'in' ? `<a href="#" data-m="up" class="lnk">Criar conta</a><a href="#" data-m="reset" class="lnk">Esqueci a senha</a>` : `<a href="#" data-m="in" class="lnk">Voltar ao login</a><span></span>`}
        </div>
        <p style="font-size:.68rem;color:${rgb('mut')};margin-top:1rem">Seus dados ficam na sua conta e só você os vê. Neste aparelho eles também ficam salvos para funcionar offline.</p>
      </form>`;
      const eye = el.querySelector('#eye'); if (eye) eye.onclick = () => { const i = el.querySelector('#lp'), j = el.querySelector('#lp2'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; if (j) j.type = i.type; eye.innerHTML = on ? EYE_OFF : EYE; eye.classList.toggle('on', on); eye.title = eye.ariaLabel = on ? 'Ocultar senha' : 'Mostrar senha'; i.focus(); };
      const g = el.querySelector('#lg'); if (g) g.onclick = () => Cloud.signInGoogle();
      el.querySelectorAll('[data-m]').forEach(a => a.onclick = e => { e.preventDefault(); mode = a.dataset.m; paint(); });
      el.querySelector('#lf').onsubmit = async e => {
        e.preventDefault(); if (!e.target.reportValidity()) return; const f = Object.fromEntries(new FormData(e.target)), b = el.querySelector('#lgo'); b.disabled = true;
        try {
          if (mode === 'new') { if (f.pw !== f.pw2) throw new Error('As senhas não são iguais.'); await Cloud.setNewPassword(ret.recovery, f.pw); el.remove(); return done('ok'); }
          if (mode === 'reset') { await Cloud.resetPassword(f.email.trim()); mode = 'in'; return paint('Enviamos o link para o seu e-mail (veja também o spam). Abra-o neste aparelho para criar a nova senha.'); }
          if (mode === 'up') { const r = await Cloud.signUp(f.email.trim(), f.pw); if (r.confirm) { mode = 'in'; return paint('Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.'); } }
          else await Cloud.signIn(f.email.trim(), f.pw);
          el.remove(); done('ok');
        } catch (x) { paint(/Invalid login/i.test(x.message) ? 'E-mail ou senha incorretos.' : /expired|invalid.*(jwt|token)|JWT/i.test(x.message) && mode === 'new' ? 'Este link expirou. Volte e peça um novo em "Esqueci a senha".' : x.message, true); }
      };
    };
    paint(first, !!first); document.body.appendChild(el);
  });
  });
}
