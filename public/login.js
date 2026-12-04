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
    const conv = !!localStorage.inv_pend && !(ret && (ret.recovery || ret.error));
    let mode = ret && ret.recovery ? 'new' : conv ? 'up' : 'in', first = ret && ret.error ? (/^Este link/.test(ret.error) ? '' : 'Google: ') + ret.error : conv ? 'Você recebeu um convite! Crie sua conta com o e-mail que preferir (ou entre, se já tem).' : '';
    const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.9 10.9 0 0 1 12 19C5 19 1 12 1 12a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/></svg>';
    const CSS = `<style>
      #login{isolation:isolate}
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
      /* ===== Mar e navio: dia de sol com mar calmo / noite de tempestade ===== */
      #login .bg{position:absolute;inset:0;overflow:hidden;z-index:-1}
      #login .bg>*{position:absolute}
      #login .sky{inset:0;transition:opacity 1.2s ease}
      #login .sky.d{background:linear-gradient(#4aa3f0 0%,#8fd0fb 45%,#dff3ff 62%)} #login .sky.n{background:linear-gradient(#03050c 0%,#0a1224 45%,#18243a 62%);opacity:0}
      #login .bg.night .sky.n{opacity:1}
      #login .d,#login .n{transition:opacity 1.2s ease} #login .bg.day .n{opacity:0;visibility:hidden} #login .bg.night .d{opacity:0;visibility:hidden}
      #login .sun{top:8%;right:12%;width:84px;height:84px;border-radius:50%;background:radial-gradient(circle,#fffbd0,#fde047 55%,#fbbf24);box-shadow:0 0 70px 34px rgba(253,224,71,.45)}
      #login .sun::before{content:"";position:absolute;inset:-70%;border-radius:50%;background:repeating-conic-gradient(rgba(255,240,150,.38) 0 5deg,transparent 5deg 18deg);-webkit-mask:radial-gradient(circle,#000 22%,transparent 66%);mask:radial-gradient(circle,#000 22%,transparent 66%);animation:lspin 60s linear infinite}
      #login .cl{width:230px;height:92px;opacity:.95;animation:lcloud linear infinite;left:-260px} #login .cl svg{width:100%;height:100%;display:block}
      #login .cl.d{color:#fff;filter:drop-shadow(0 8px 14px rgba(70,120,180,.25))} #login .cl.n{color:#0c1322;filter:none;opacity:.96}
      #login .gull{width:44px;height:18px;left:-60px;animation:lgull linear infinite} #login .gull svg{width:100%;height:100%;overflow:visible;animation:lflap .5s ease-in-out infinite alternate;transform-origin:center}
      #login .rain{inset:-10% 0 0 0;pointer-events:none} #login .rain i{position:absolute;top:-12%;width:1.6px;border-radius:2px;background:linear-gradient(rgba(190,215,255,0),rgba(200,222,255,.7));transform:rotate(13deg);animation:lrain linear infinite}
      #login .mist{left:0;right:0;bottom:30%;height:30%;background:linear-gradient(transparent,rgba(120,150,190,.18),transparent)}
      #login .flash{inset:0;background:#dbe8ff;opacity:0;animation:lflash 8s linear infinite;mix-blend-mode:screen} #login .bolt{top:0;left:68%;width:90px;height:46%;opacity:0;animation:lflash 8s linear infinite;filter:drop-shadow(0 0 10px #cfe0ff)}
      #login .sea{left:0;right:0;bottom:0;height:46%;overflow:hidden;pointer-events:none}
      #login .wv{position:absolute;left:0;width:200%;display:block;will-change:transform}
      #login .wv path{transition:fill 1.2s ease}
      #login .w1{bottom:46%;height:32%;animation:lwave 26s linear infinite} #login .w2{bottom:26%;height:36%;animation:lwave 19s linear infinite reverse} #login .w3{bottom:0;height:42%;animation:lwave 14s linear infinite}
      #login .bg.day .w1 path{fill:#86d3f7} #login .bg.day .w2 path{fill:#3fb2ee} #login .bg.day .w3 path{fill:#1b8fd6}
      #login .bg.night .w1{animation-duration:9s} #login .bg.night .w2{animation-duration:7s} #login .bg.night .w3{animation-duration:5.2s}
      #login .bg.night .w1 path{fill:#0f2547} #login .bg.night .w2 path{fill:#0b1c3a} #login .bg.night .w3 path{fill:#07132b}
      #login .ship{left:0;bottom:11%;width:170px;height:142px;z-index:1;animation:lsail 42s linear infinite;pointer-events:none}
      #login .ship>div{position:relative;width:100%;height:100%;transform-origin:50% 88%;animation:lbob 6s ease-in-out infinite} #login .ship svg{width:100%;height:100%;display:block;overflow:visible}
      #login .ship span{position:absolute;inset:0}
      #login .bg.night .ship{animation-duration:24s;bottom:12%} #login .bg.night .ship>div{animation:lstorm 3.1s ease-in-out infinite}
      #login .sea.front{z-index:2;height:19%;pointer-events:none;overflow:hidden} #login .sea.front .w3{bottom:-12%;height:100%}
      #login .tm{position:fixed;top:max(.8rem,env(safe-area-inset-bottom));right:.8rem;z-index:3;width:2.6rem;height:2.6rem;border-radius:50%;border:1px solid rgb(255 255 255/.28);background:rgb(10 14 30/.45);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}
      #login .tm:hover{background:rgb(10 14 30/.65)} #login .tm svg{width:1.3rem;height:1.3rem}
      @keyframes lwave{to{transform:translateX(-50%)}} @keyframes lspin{to{transform:rotate(1turn)}} @keyframes lcloud{to{transform:translateX(calc(100vw + 560px))}}
      @keyframes lgull{to{transform:translateX(calc(100vw + 140px)) translateY(-40px)}} @keyframes lflap{from{transform:scaleY(1)}to{transform:scaleY(.35)}}
      @keyframes lsail{from{transform:translateX(-200px)}to{transform:translateX(calc(100vw + 60px))}}
      @keyframes lbob{0%,100%{transform:translateY(0) rotate(-1.2deg)}50%{transform:translateY(5px) rotate(1.4deg)}}
      @keyframes lstorm{0%{transform:translateY(0) rotate(-8deg)}25%{transform:translateY(14px) rotate(2deg)}50%{transform:translateY(-4px) rotate(8deg)}75%{transform:translateY(12px) rotate(-3deg)}100%{transform:translateY(0) rotate(-8deg)}}
      @keyframes lrain{to{transform:translate3d(-9vw,118vh,0) rotate(13deg)}}
      @keyframes lflash{0%,86%,100%{opacity:0}87%{opacity:.85}88%{opacity:.08}89.5%{opacity:1}92%{opacity:0}96%{opacity:.4}97%{opacity:0}}
    </style>`;
    const wave = (amp, base = 50, P = 400, n = 4) => `M0 ${base} ` + Array.from({ length: n }, (_, k) => `Q${k * P + P / 4} ${base - amp} ${k * P + P / 2} ${base} T${(k + 1) * P} ${base}`).join(' ') + ` L${n * P} 200 L0 200Z`;
    const wv = (cls, amp, base) => `<svg class="wv ${cls}" viewBox="0 0 1600 200" preserveAspectRatio="none"><path d="${wave(amp, base)}"/></svg>`;
    const CLOUD = '<svg viewBox="0 0 200 80"><g fill="currentColor"><ellipse cx="62" cy="50" rx="52" ry="26"/><ellipse cx="108" cy="38" rx="50" ry="31"/><ellipse cx="152" cy="53" rx="42" ry="24"/><rect x="40" y="50" width="130" height="26" rx="13"/></g></svg>';
    const SHIP = (night) => `<svg viewBox="0 0 150 125"><path d="M10 84 L140 84 L124 112 Q121 117 114 117 L36 117 Q29 117 26 112Z" fill="${night ? '#4a1d0e' : '#9a3412'}"/><path d="M10 84 L140 84 L137 90 L13 90Z" fill="${night ? '#7c2d12' : '#c2410c'}"/><path d="M26 102 L124 102" stroke="${night ? '#fbbf24' : '#fde68a'}" stroke-width="2" opacity=".75"/><rect x="58" y="62" width="34" height="22" rx="3" fill="${night ? '#334155' : '#f1f5f9'}"/><g fill="${night ? '#fbbf24' : '#7dd3fc'}"><circle cx="68" cy="73" r="3.4"/><circle cx="76" cy="73" r="3.4"/><circle cx="84" cy="73" r="3.4"/></g><rect x="73" y="8" width="3.6" height="76" fill="${night ? '#3b2a1c' : '#78350f'}"/><path d="M78 12 L124 80 L78 80Z" fill="${night ? '#cbd5e1' : '#ffffff'}"/><path d="M71 18 L71 80 L30 80Z" fill="${night ? '#94a3b8' : '#f8fafc'}"/><path d="M71 18 L71 80 L50 80Z" fill="${night ? '#64748b' : '#e2e8f0'}" opacity=".55"/><path d="M75 8 L95 14 L75 20Z" fill="#ef4444"/></svg>`;
    const rnd = (a, b, k) => a + ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1 * (b - a);
    const RAIN = Array.from({ length: 110 }, (_, k) => `<i style="left:${rnd(-5, 105, k + 1).toFixed(1)}%;height:${rnd(34, 78, k + 7).toFixed(0)}px;animation-duration:${rnd(.5, .95, k + 3).toFixed(2)}s;animation-delay:-${rnd(0, 1, k + 5).toFixed(2)}s;opacity:${rnd(.35, .9, k + 9).toFixed(2)}"></i>`).join('');
    const CLD = [['d', 8, 62, 0], ['d', 20, 90, 22], ['d', 30, 74, 48], ['n', 0, 34, 0], ['n', 6, 26, 9], ['n', 12, 40, 18], ['n', 3, 30, 27]].map(([c, top, dur, dl], k) => `<div class="cl ${c}" style="top:${top + (c === 'n' ? 0 : 2)}%;animation-duration:${dur}s;animation-delay:-${dl}s;${c === 'n' ? 'width:' + (300 + k * 20) + 'px;height:120px' : ''}">${CLOUD}</div>`).join('');
    const GULLS = [[14, 24, 0], [18, 30, 6], [11, 36, 13]].map(([top, dur, dl]) => `<div class="gull d" style="top:${top}%;animation-duration:${dur}s;animation-delay:-${dl}s"><svg viewBox="0 0 44 18"><path d="M2 12 Q11 0 22 10 Q33 0 42 12" fill="none" stroke="#1e3a5f" stroke-width="2.2" stroke-linecap="round"/></svg></div>`).join('');
    const hr = new Date().getHours(); let scene = ['day', 'night'].includes(localStorage.loginScene) ? localStorage.loginScene : (hr >= 6 && hr < 18 ? 'day' : 'night');
    const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>', MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    const BG = `<div class="bg ${scene}"><div class="sky d"></div><div class="sky n"></div><div class="sun d"></div>${CLD}${GULLS}
      <div class="rain n">${RAIN}</div><div class="mist n"></div><div class="flash n"></div><svg class="bolt n" viewBox="0 0 90 200" preserveAspectRatio="none"><path d="M52 0 L30 78 L50 82 L18 200 L70 96 L46 92 L66 0Z" fill="#fff"/></svg>
      <div class="sea">${wv('w1 d', 8, 60)}${wv('w1 n', 22, 60)}${wv('w2 d', 10, 60)}${wv('w2 n', 28, 60)}</div>
      <div class="ship"><div><span class="d">${SHIP(false)}</span><span class="n">${SHIP(true)}</span></div></div>
      <div class="sea front">${wv('w3 d', 11, 70)}${wv('w3 n', 36, 70)}</div></div>
      <button type="button" id="tm" class="tm" aria-label="Alternar entre dia e noite">${scene === 'day' ? MOON : SUN}</button>`;
    const setScene = sc => { scene = sc; localStorage.loginScene = sc; const b = el.querySelector('.bg'); if (b) b.className = 'bg ' + sc; const t = el.querySelector('#tm'); if (t) t.innerHTML = sc === 'day' ? MOON : SUN; };
    const paint = (msg = '', err = false) => {
      const FORM = `<form id="lf" novalidate>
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
      if (!el.querySelector('.bg')) { el.innerHTML = CSS + BG; el.querySelector('#tm').onclick = () => setScene(scene === 'day' ? 'night' : 'day'); }
      el.querySelector('#lf')?.remove(); el.insertAdjacentHTML('beforeend', FORM);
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
