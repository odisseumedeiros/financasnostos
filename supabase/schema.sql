-- Nostos v2 — esquema do Supabase (Postgres). Rode inteiro no SQL Editor, uma vez.
-- Princípio: cada linha pertence a um usuário (user_id) e o Postgres só deixa o dono ver/gravar (RLS).

-- 1) Dados do app (espelho das stores do IndexedDB: transactions, accounts, categories, ...)
create table if not exists public.records (
  user_id       uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  store         text   not null,
  id            text   not null,
  data          jsonb  not null,
  last_modified bigint not null,
  deleted       boolean not null default false,
  primary key (user_id, store, id)
);
create index if not exists records_sync_idx on public.records (user_id, last_modified);

-- 2) Open Finance (escritas SOMENTE pelo servidor, com a service_role; o app só lê)
create table if not exists public.bank_items (
  item_id            text primary key,                 -- id do Item no Pluggy (único no mundo: um banco não pode pertencer a 2 usuários)
  user_id            uuid not null references auth.users(id) on delete cascade,
  connector          text,
  status             text,
  consent_expires_at timestamptz,
  last_sync_at       timestamptz,
  created_at         timestamptz not null default now()
);
create index if not exists bank_items_user_idx on public.bank_items (user_id);

create table if not exists public.bank_accounts (
  user_id  uuid not null references auth.users(id) on delete cascade,
  id       text not null,
  item_id  text not null references public.bank_items(item_id) on delete cascade,
  type     text, subtype text, name text, number text,
  balance  numeric not null default 0,
  currency text not null default 'BRL',
  primary key (user_id, id)
);

create table if not exists public.bank_txs (
  user_id     uuid not null references auth.users(id) on delete cascade,
  id          text not null,
  account_id  text not null,
  date        date not null,
  description text not null default '',
  amount      numeric not null,
  dir         text not null check (dir in ('in','out')),
  category    text not null default '',
  primary key (user_id, id)
);
create index if not exists bank_txs_date_idx on public.bank_txs (user_id, date desc);

-- 3) RLS: ligada em tudo. Nenhuma policy para anon => anônimo não enxerga nada.
alter table public.records       enable row level security;
alter table public.bank_items    enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.bank_txs      enable row level security;

-- records: o dono lê e grava só as próprias linhas
drop policy if exists records_own on public.records;
create policy records_own on public.records for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- tabelas bancárias: o dono só LÊ (inserir/alterar é com a service_role, que ignora RLS)
drop policy if exists bank_items_read on public.bank_items;
create policy bank_items_read on public.bank_items for select to authenticated using (user_id = auth.uid());
drop policy if exists bank_accounts_read on public.bank_accounts;
create policy bank_accounts_read on public.bank_accounts for select to authenticated using (user_id = auth.uid());
drop policy if exists bank_txs_read on public.bank_txs;
create policy bank_txs_read on public.bank_txs for select to authenticated using (user_id = auth.uid());

-- Garantia extra: o papel anon não tem acesso nenhum às tabelas
revoke all on public.records, public.bank_items, public.bank_accounts, public.bank_txs from anon;
grant select, insert, update, delete on public.records to authenticated;
grant select on public.bank_items, public.bank_accounts, public.bank_txs to authenticated;

-- 3) Investimentos do Open Finance (posição atual por ativo; só o servidor grava)
create table if not exists public.bank_invs (
  user_id  uuid not null references auth.users(id) on delete cascade,
  id       text not null,
  item_id  text not null references public.bank_items(item_id) on delete cascade,
  name     text, code text, type text, subtype text, issuer text,
  quantity numeric not null default 0,
  balance  numeric not null default 0,
  amount   numeric not null default 0,
  due_date date,
  primary key (user_id, id)
);
alter table public.bank_invs enable row level security;
drop policy if exists bank_invs_read on public.bank_invs;
create policy bank_invs_read on public.bank_invs for select to authenticated using (user_id = auth.uid());
revoke all on public.bank_invs from anon;
grant select on public.bank_invs to authenticated;

-- ===== Modo Casal (convite, parceria e leitura do que foi compartilhado) =====
-- Aplicado em produção pela migration "modo_casal": coluna records.shared, tabelas couple_invites e shares,
-- política records_partner (parceiro só lê linhas shared; recon/snaps/pluggyx nunca) e funções couple_*.
-- Cadastros novos só com e-mail em public.allowed_emails (gatilho only_allowed_signups em auth.users).

-- casal_nomes: shares.owner_name + couple_set_name(); couple_status devolve o nome da parceira.

-- convite_link_e_backups: couple_invites.from_name, couple_invite(email,nome) devolve o id do convite, tabela backups (RLS do dono).

-- convite_link_expira_e_outro_email: couple_invites.expires_at (7 dias), cadastro libera com convite valido (raw_user_meta_data.invite), couple_accept por link, couple_invite_info.

-- casal_juntos_com_aprovacao / casal_juntos_acerto_despesa: joint_items, joint_entries (leitura so pelos dois; escrita so por RPC: joint_propose/respond/request_change/withdraw/add_entry/respond_entry/list).

-- casal_objetivos_respostas: joint_propose (so objetivos), joint_answer (aprova/recusa com motivo e aviso), joint_dismiss, joint_list (inclui recusados para quem pediu).

-- 5) Notificações push (10h/16h/20h): aparelhos inscritos; escrita/leitura só pelo servidor (service_role). Agendamento: pg_cron chama /api/push-cron de hora em hora.
create table if not exists public.push_subs (
  endpoint text primary key, user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null, auth text not null, tz text not null default 'America/Sao_Paulo',
  hours int[] not null default '{10,16,20}', cfg jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), last_sent_at timestamptz
);
alter table public.push_subs enable row level security;
