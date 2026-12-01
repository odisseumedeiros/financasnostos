# Nostos Finanças v2 — login + nuvem + Open Finance dentro do app

Arquitetura: **Vercel** (app + funções `/api`) · **Supabase** (login e banco, isolado por usuário) · **Pluggy** (bancos).

```
public/        o app (PWA)  → config.js tem as chaves PÚBLICAS do Supabase
api/           funções do servidor (guardam o Client Secret do Pluggy)
supabase/schema.sql   tabelas + regras de isolamento (RLS)
vercel.json    pasta pública, cron diário e cabeçalhos de segurança
.env.example   variáveis secretas (vão no painel do Vercel, nunca no Git)
```

## Passo a passo (cerca de 30 min)

### 1. Supabase (login + banco)
1. supabase.com → New project (região São Paulo). Anote a senha do banco.
2. **SQL Editor** → cole todo o `supabase/schema.sql` → Run.
3. **Authentication → Providers → Email**: deixe ligado. Em *Confirm email*, mantenha ligado em produção.
4. **Authentication → URL Configuration**: em *Site URL* ponha o endereço do app no Vercel (passo 3).
5. **Settings → API**: copie **Project URL**, **anon key** (pública) e **service_role key** (SECRETA).

### 2. Código
1. Crie um repositório (pode ser o `financasnostus`, ou um novo privado) e suba o conteúdo desta pasta.
2. Edite `public/config.js` com a **Project URL** e a **anon key**. (A anon key pode ficar no navegador; quem protege os dados é o RLS.)

### 3. Vercel (hospedagem + funções)
1. vercel.com → Add New → Project → importe o repositório. Framework: *Other* (sem build).
2. **Settings → Environment Variables**, uma a uma (veja `.env.example`):
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`,
   `APP_URL` (o endereço final, ex. `https://nostos.vercel.app`), `WEBHOOK_SECRET` e `CRON_SECRET` (dois textos aleatórios longos).
3. Deploy. Depois de conferir o endereço, ajuste `APP_URL` e o *Site URL* do Supabase se mudar.

### 4. Pluggy
- **Teste:** crie sua conta no app e use *Conectar banco* → o widget abre; para seus próprios bancos, escolha **Meu Pluggy**.
- **Clientes de verdade:** o Meu Pluggy é só pessoal. Antes de abrir para terceiros, fale com o comercial do Pluggy para o plano de produção (custo por conexão, análise da empresa). Esse custo define o seu preço.
- O limite de bancos por usuário é `MAX_ITEMS_PER_USER` (padrão 5) — controla o custo.

### 5. Seus dados atuais
No primeiro login, tudo o que já está salvo no aparelho (IndexedDB) sobe para a sua conta automaticamente. Em outros aparelhos, basta entrar.
Faça **Exportar backup** (Configurações) antes, por garantia.

## Como o isolamento funciona
- Toda linha tem `user_id`; o Postgres só entrega ao dono (RLS). Testado: um usuário não lê, altera nem apaga dado de outro; o app não consegue gravar dados bancários (só o servidor).
- Um banco (item do Pluggy) só pode pertencer a **uma** conta.
- O Client Secret do Pluggy e a `service_role` só existem no Vercel.
- No mesmo aparelho, trocar de usuário apaga os dados locais do anterior; "Sair" também limpa o aparelho.
- **Excluir minha conta** (Configurações → Integrações) apaga tudo, inclusive no Pluggy (LGPD).

## O que falta antes de vender
- Termos de uso e política de privacidade revisados por advogado (LGPD) + canal do titular.
- Cobrança (Stripe/Asaas) e limites por plano.
- Plano Pro do Vercel (o gratuito não permite uso comercial) e Supabase Pro quando houver clientes (backups diários).
- E-mail próprio para os convites/redefinição de senha (SMTP no Supabase) — o padrão tem limite baixo.
- Domínio próprio.

## Rotas `/api`
`pluggy-token` (gera o token do widget) · `pluggy-item` (registra o banco e sincroniza) · `pluggy-webhook` (Pluggy avisa novidades) · `pluggy-delete` (desconectar banco) · `account-delete` (excluir conta) · `cron-sync` (rede de segurança diária).


---
## Entrar com Google (Supabase Auth)

1. **Google Cloud** (console.cloud.google.com) → crie/seleccione um projeto → *APIs e serviços* → *Tela de consentimento OAuth* (tipo Externo, nome "Nostos Finanças", seu e-mail) → *Credenciais* → *Criar credenciais* → **ID do cliente OAuth** → tipo *Aplicativo da Web*.
   - **URIs de redirecionamento autorizados:** `https://aanbfkqihrhacdnenzlo.supabase.co/auth/v1/callback`
   - Copie o **ID do cliente** e o **Segredo do cliente**.
2. **Supabase** → *Authentication* → *Sign In / Providers* → **Google** → ative, cole o ID e o Segredo do cliente e salve.
3. **Supabase** → *Authentication* → *URL Configuration*:
   - **Site URL:** o endereço do app (ex.: `https://nostos.vercel.app`)
   - **Redirect URLs:** o mesmo endereço (e `http://localhost:3000` se for testar localmente).
4. Em `public/config.js` ponha `SUPABASE_URL` e `SUPABASE_ANON_KEY` (Supabase → *Settings* → *API*).
5. O botão **Entrar com Google** aparece na tela de login. Quem entra pelo Google e pelo e-mail com o mesmo endereço cai na mesma conta (o Supabase vincula por e-mail verificado).
