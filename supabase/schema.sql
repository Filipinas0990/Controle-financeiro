-- ============================================================================
--  Controle Financeiro — schema Supabase (Postgres)
--  Migração do modelo em documentos (Firestore) para relacional.
--
--  Como usar: Supabase → SQL Editor → New query → colar tudo → Run.
--  É idempotente: pode rodar de novo sem quebrar.
-- ============================================================================

-- ----------------------------------------------------------------------------
--  1. TABELAS
-- ----------------------------------------------------------------------------

-- meses
-- Antes: usuarios/{uid}/meses/{id}
-- A subcoleção "config" (que só guardava metaRenda) virou a coluna meta_renda.
-- contexto separa as finanças pessoais das da empresa.
create table if not exists public.meses (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome          text not null check (length(trim(nome)) > 0),
  meta_renda    numeric(12,2) check (meta_renda is null or meta_renda > 0),
  contexto      text not null default 'pessoal' check (contexto in ('pessoal', 'empresa')),
  criado_em     timestamptz not null default now(),
  ultima_edicao timestamptz not null default now()
);

-- transacoes
-- Antes: .../meses/{id}/transacoes/{id}
-- valor          = valor original do lançamento
-- valor_restante = o que sobra depois dos abatimentos (é o valor usado nos cálculos)
-- categoria      = id da categoria (ex.: 'moradia'); null = sem categoria
-- data           = dia do lançamento; null só em linhas antigas (o app deduz pelo mês)
-- status         = 'pago' entra no saldo; 'pendente' é conta a pagar / valor a receber
create table if not exists public.transacoes (
  id             uuid primary key default gen_random_uuid(),
  mes_id         uuid not null references public.meses(id) on delete cascade,
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  descricao      text not null check (length(trim(descricao)) > 0),
  valor          numeric(12,2) not null check (valor > 0),
  valor_restante numeric(12,2) not null check (valor_restante >= 0),
  tipo           text not null check (tipo in ('entrada', 'saida')),
  categoria      text,
  data           date default current_date,
  status         text not null default 'pago' check (status in ('pago', 'pendente')),
  criado_em      timestamptz not null default now()
);

-- abatimentos
-- Antes: .../transacoes/{id}/abatimentos/{id}
create table if not exists public.abatimentos (
  id           uuid primary key default gen_random_uuid(),
  transacao_id uuid not null references public.transacoes(id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  valor        numeric(12,2) not null check (valor > 0),
  descricao    text,
  criado_em    timestamptz not null default now()
);

-- logs (histórico de atividades)
-- Antes: .../meses/{id}/logs/{id}
create table if not exists public.logs (
  id        uuid primary key default gen_random_uuid(),
  mes_id    uuid not null references public.meses(id) on delete cascade,
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  acao      text not null check (acao in ('adicionou', 'removeu', 'editou', 'abateu')),
  descricao text,
  valor     numeric(12,2),
  extra     text,
  criado_em timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
--  1b. MIGRAÇÃO — para bancos criados antes da versão com categorias
--      Só acrescenta colunas; nenhum dado é apagado ou alterado.
--      Em banco novo estas linhas não fazem nada (as colunas já existem).
-- ----------------------------------------------------------------------------

alter table public.meses
  add column if not exists contexto text not null default 'pessoal'
  check (contexto in ('pessoal', 'empresa'));

alter table public.transacoes add column if not exists categoria text;

alter table public.transacoes
  add column if not exists status text not null default 'pago'
  check (status in ('pago', 'pendente'));

-- Sem default na criação: as linhas antigas ficam com data nula e o app usa o
-- mês a que elas pertencem. Só as novas recebem a data do dia.
alter table public.transacoes add column if not exists data date;
alter table public.transacoes alter column data set default current_date;

-- ----------------------------------------------------------------------------
--  2. ÍNDICES  (espelham as consultas que o app faz hoje)
-- ----------------------------------------------------------------------------

create index if not exists idx_meses_user        on public.meses (user_id, ultima_edicao desc);
create index if not exists idx_transacoes_mes    on public.transacoes (mes_id, criado_em desc);
create index if not exists idx_transacoes_user   on public.transacoes (user_id);
create index if not exists idx_abatimentos_trans on public.abatimentos (transacao_id, criado_em desc);
create index if not exists idx_logs_mes          on public.logs (mes_id, criado_em desc);
create index if not exists idx_meses_contexto    on public.meses (user_id, contexto);
create index if not exists idx_transacoes_data   on public.transacoes (user_id, data);

-- ----------------------------------------------------------------------------
--  3. RLS — cada usuário só enxerga as próprias linhas
--     Sem isso, a publishable key deixaria qualquer pessoa ler tudo.
-- ----------------------------------------------------------------------------

alter table public.meses       enable row level security;
alter table public.transacoes  enable row level security;
alter table public.abatimentos enable row level security;
alter table public.logs        enable row level security;

drop policy if exists "dono acessa meses"       on public.meses;
drop policy if exists "dono acessa transacoes"  on public.transacoes;
drop policy if exists "dono acessa abatimentos" on public.abatimentos;
drop policy if exists "dono acessa logs"        on public.logs;

create policy "dono acessa meses" on public.meses
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "dono acessa transacoes" on public.transacoes
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "dono acessa abatimentos" on public.abatimentos
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "dono acessa logs" on public.logs
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
--  4. TRIGGER — mantém meses.ultima_edicao em dia
--     Hoje o app faz um updateDoc extra a cada escrita; o banco passa a cuidar.
-- ----------------------------------------------------------------------------

create or replace function public.tocar_mes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.meses
     set ultima_edicao = now()
   where id = coalesce(new.mes_id, old.mes_id);
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_transacoes_tocar_mes on public.transacoes;
create trigger trg_transacoes_tocar_mes
  after insert or update or delete on public.transacoes
  for each row execute function public.tocar_mes();

-- ----------------------------------------------------------------------------
--  5. VIEW — totais por mês calculados no banco
--     Substitui o N+1 de hoje (um listener de transações por mês só para somar).
--     security_invoker: a view respeita o RLS de quem consulta.
-- ----------------------------------------------------------------------------

create or replace view public.meses_resumo as
select
  m.id,
  m.user_id,
  m.nome,
  m.meta_renda,
  m.criado_em,
  m.ultima_edicao,
  coalesce(sum(t.valor_restante) filter (where t.tipo = 'entrada'), 0) as entradas,
  coalesce(sum(t.valor_restante) filter (where t.tipo = 'saida'),   0) as saidas,
  coalesce(sum(t.valor_restante) filter (where t.tipo = 'entrada'), 0)
    - coalesce(sum(t.valor_restante) filter (where t.tipo = 'saida'), 0) as saldo,
  count(t.id) as qtd_transacoes,
  m.contexto   -- colunas novas só podem entrar no fim (create or replace view)
from public.meses m
left join public.transacoes t on t.mes_id = m.id
group by m.id;

alter view public.meses_resumo set (security_invoker = on);

-- ----------------------------------------------------------------------------
--  6. REALTIME — equivalente ao onSnapshot do Firestore
-- ----------------------------------------------------------------------------

-- Em bloco condicional porque ALTER PUBLICATION dá erro se a tabela já estiver lá.
do $$
declare
  t text;
begin
  foreach t in array array['meses', 'transacoes'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;

-- ============================================================================
--  Fim. Depois de rodar: Authentication → Providers → Email (ativar),
--  e Authentication → Sign In / Providers → desativar "Allow new users to sign up"
--  se o app for só seu.
-- ============================================================================
