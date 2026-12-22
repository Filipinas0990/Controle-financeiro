-- ============================================================================
--  Controle Financeiro: schema inicial (PostgreSQL 13+)
--
--  Roda sozinho quando a API sobe (src/migrar.js). Cada arquivo desta pasta
--  roda uma única vez, em ordem, e fica anotado em schema_migracoes.
--  Para mudar o banco, crie um arquivo novo (002_...sql); não edite este.
--
--  Sem RLS: a API filtra todas as consultas pelo user_id da sessão. As chaves
--  estrangeiras compostas (id, user_id) garantem no próprio banco que uma
--  transação só aponta para um mês do mesmo usuário.
-- ============================================================================

-- usuarios
-- Não há cadastro pelo app: as contas são criadas com npm run criar-usuario.
create table usuarios (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email = lower(trim(email)) and email like '%@%'),
  nome       text not null check (length(trim(nome)) > 0),
  senha_hash text not null,
  criado_em  timestamptz not null default now()
);

-- meses
-- contexto separa as finanças pessoais das da empresa.
create table meses (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references usuarios(id) on delete cascade,
  nome          text not null check (length(trim(nome)) > 0),
  meta_renda    numeric(12,2) check (meta_renda is null or meta_renda > 0),
  contexto      text not null default 'pessoal' check (contexto in ('pessoal', 'empresa')),
  criado_em     timestamptz not null default now(),
  ultima_edicao timestamptz not null default now(),
  unique (id, user_id)
);

-- transacoes
-- valor          = valor original do lançamento
-- valor_restante = o que sobra depois dos abatimentos (é o valor usado nos cálculos)
-- categoria      = id da categoria (ex.: 'moradia'); null = sem categoria
-- status         = 'pago' entra no saldo; 'pendente' é conta a pagar / valor a receber
create table transacoes (
  id             uuid primary key default gen_random_uuid(),
  mes_id         uuid not null,
  user_id        uuid not null references usuarios(id) on delete cascade,
  descricao      text not null check (length(trim(descricao)) > 0),
  valor          numeric(12,2) not null check (valor > 0),
  valor_restante numeric(12,2) not null check (valor_restante >= 0),
  tipo           text not null check (tipo in ('entrada', 'saida')),
  categoria      text,
  data           date not null default current_date,
  status         text not null default 'pago' check (status in ('pago', 'pendente')),
  criado_em      timestamptz not null default now(),
  unique (id, user_id),
  foreign key (mes_id, user_id) references meses(id, user_id) on delete cascade
);

-- abatimentos (pagamentos parciais de um lançamento)
create table abatimentos (
  id           uuid primary key default gen_random_uuid(),
  transacao_id uuid not null,
  user_id      uuid not null references usuarios(id) on delete cascade,
  valor        numeric(12,2) not null check (valor > 0),
  descricao    text,
  criado_em    timestamptz not null default now(),
  foreign key (transacao_id, user_id) references transacoes(id, user_id) on delete cascade
);

-- logs (histórico de atividades)
create table logs (
  id        uuid primary key default gen_random_uuid(),
  mes_id    uuid not null,
  user_id   uuid not null references usuarios(id) on delete cascade,
  acao      text not null check (acao in ('adicionou', 'removeu', 'editou', 'abateu')),
  descricao text,
  valor     numeric(12,2),
  extra     text,
  criado_em timestamptz not null default now(),
  foreign key (mes_id, user_id) references meses(id, user_id) on delete cascade
);

-- ----------------------------------------------------------------------------
--  Índices (espelham as consultas da API)
-- ----------------------------------------------------------------------------

create index idx_meses_user        on meses (user_id, criado_em);
create index idx_transacoes_user   on transacoes (user_id, criado_em);
create index idx_transacoes_mes    on transacoes (mes_id, user_id);
create index idx_abatimentos_trans on abatimentos (transacao_id, criado_em desc);
create index idx_logs_mes          on logs (mes_id, criado_em desc);

-- ----------------------------------------------------------------------------
--  meses.ultima_edicao acompanha as mudanças nas transações do mês
-- ----------------------------------------------------------------------------

create function tocar_mes() returns trigger language plpgsql as $$
begin
  update meses set ultima_edicao = now()
   where id in (new.mes_id, old.mes_id);
  return null;
end;
$$;

create trigger trg_transacoes_tocar_mes
  after insert or update or delete on transacoes
  for each row execute function tocar_mes();

-- ----------------------------------------------------------------------------
--  Tempo real: avisa a API (LISTEN cf_mudancas) de quem mudou o quê.
--  O payload é o id do usuário; a API repassa por SSE só para as abas dele.
--  Avisos iguais na mesma transação chegam uma vez só (o Postgres junta).
-- ----------------------------------------------------------------------------

create function avisar_mudanca() returns trigger language plpgsql as $$
begin
  perform pg_notify('cf_mudancas', coalesce(new.user_id, old.user_id)::text);
  return null;
end;
$$;

create trigger trg_meses_avisar
  after insert or update or delete on meses
  for each row execute function avisar_mudanca();

create trigger trg_transacoes_avisar
  after insert or update or delete on transacoes
  for each row execute function avisar_mudanca();
