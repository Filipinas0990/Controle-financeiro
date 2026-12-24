-- ============================================================================
--  023: módulos da empresa: lojas, clientes, equipe, vendas e PDV
--
--  Só contas de empresa usam (a API confere o tipo). O dinheiro continua em
--  "transacoes": DRE, resultado por loja e fluxo de caixa saem de lá.
--
--  transacoes.loja_id  = de qual loja é; null = da empresa toda (a despesa é
--                        rateada entre as lojas nos relatórios).
--  transacoes.origem   = 'vendas' é o total do dia de uma loja, mantido pela
--                        API a partir da tabela "vendas" (uma linha por dia e
--                        loja, e não uma por venda). Não se edita à mão.
--
--  Loja com movimento e pessoa com venda não se apagam (no action): desative.
-- ============================================================================

create table empresa_perfil (
  user_id         uuid primary key references usuarios(id) on delete cascade,
  ramo            text check (ramo is null or length(ramo) <= 80),
  regime          text check (regime is null or regime in ('mei', 'simples', 'presumido', 'real')),
  sobre           text check (sobre is null or length(sobre) <= 1000),
  -- Como dividir a despesa sem loja: pelo faturamento de cada uma ou em partes iguais.
  rateio          text not null default 'faturamento' check (rateio in ('faturamento', 'igual')),
  -- false = a receita já entra pelo extrato do banco; as vendas só servem para comissões e clientes.
  vendas_no_caixa boolean not null default true
);

create table lojas (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references usuarios(id) on delete cascade,
  nome      text not null check (length(trim(nome)) between 1 and 60),
  cidade    text check (cidade is null or length(cidade) <= 60),
  ativa     boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (id, user_id)
);
create unique index idx_lojas_nome on lojas (user_id, lower(nome));

create table clientes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references usuarios(id) on delete cascade,
  nome       text not null check (length(trim(nome)) between 1 and 120),
  documento  text check (documento is null or documento ~ '^[0-9A-Z]{1,20}$'),   -- sem pontuação
  telefone   text check (telefone is null or length(telefone) <= 30),
  email      text check (email is null or length(email) <= 160),
  cidade     text check (cidade is null or length(cidade) <= 60),
  observacao text check (observacao is null or length(observacao) <= 500),
  criado_em  timestamptz not null default now(),
  unique (id, user_id)
);
create unique index idx_clientes_documento on clientes (user_id, documento) where documento is not null;
create index idx_clientes_nome on clientes (user_id, lower(nome));

create table equipe (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references usuarios(id) on delete cascade,
  nome         text not null check (length(trim(nome)) between 1 and 80),
  cargo        text not null check (cargo in ('vendedor', 'gerente', 'caixa', 'outro')),
  loja_id      uuid,
  salario      numeric(12,2) not null default 0 check (salario >= 0),
  comissao_pct numeric(5,2) not null default 0 check (comissao_pct between 0 and 100),
  comissao_de  text not null default 'proprias' check (comissao_de in ('proprias', 'loja')),
  meta         numeric(12,2) check (meta is null or meta > 0),
  bonus        numeric(12,2) not null default 0 check (bonus >= 0),
  admissao     date,
  ativo        boolean not null default true,
  criado_em    timestamptz not null default now(),
  unique (id, user_id),
  foreign key (loja_id, user_id) references lojas (id, user_id)
);
create index idx_equipe_user on equipe (user_id);

-- Cada PDV conectado tem o próprio token; aqui fica só o hash dele.
create table integracoes_pdv (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references usuarios(id) on delete cascade,
  nome        text not null check (length(trim(nome)) between 1 and 60),
  loja_id     uuid,          -- loja das vendas que não dizem de qual são
  token_hash  text not null unique,
  token_final text not null,
  ultimo_uso  timestamptz,
  criado_em   timestamptz not null default now(),
  unique (id, user_id),
  foreign key (loja_id, user_id) references lojas (id, user_id)
);

create table vendas (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references usuarios(id) on delete cascade,
  data          date not null,
  valor         numeric(12,2) not null check (valor > 0),
  descricao     text check (descricao is null or length(descricao) <= 200),
  pagamento     text not null default 'outro' check (pagamento in ('dinheiro', 'pix', 'debito', 'credito', 'boleto', 'outro')),
  situacao      text not null default 'concluida' check (situacao in ('concluida', 'cancelada')),
  loja_id       uuid,
  vendedor_id   uuid,
  cliente_id    uuid,
  integracao_id uuid,
  codigo        text check (codigo is null or length(codigo) between 1 and 80),   -- número da venda no PDV
  criado_em     timestamptz not null default now(),
  foreign key (loja_id, user_id)       references lojas (id, user_id),
  foreign key (vendedor_id, user_id)   references equipe (id, user_id),
  foreign key (cliente_id, user_id)    references clientes (id, user_id) on delete set null (cliente_id),
  foreign key (integracao_id, user_id) references integracoes_pdv (id, user_id) on delete set null (integracao_id)
);
create index idx_vendas_data on vendas (user_id, data);
create index idx_vendas_cliente on vendas (cliente_id) where cliente_id is not null;
-- O PDV pode mandar a mesma venda de novo: atualiza em vez de duplicar.
create unique index idx_vendas_pdv on vendas (integracao_id, codigo) where integracao_id is not null;

alter table transacoes add column loja_id uuid;
alter table transacoes add constraint transacoes_loja foreign key (loja_id, user_id) references lojas (id, user_id);
alter table transacoes add column origem text not null default 'manual' check (origem in ('manual', 'vendas'));
create unique index idx_transacoes_vendas on transacoes
  (user_id, data, coalesce(loja_id, '00000000-0000-0000-0000-000000000000'::uuid)) where origem = 'vendas';

-- Tempo real (integracoes_pdv fica de fora: "ultimo_uso" muda a cada venda).
create trigger trg_empresa_perfil_avisar after insert or update or delete on empresa_perfil for each row execute function avisar_mudanca();
create trigger trg_lojas_avisar    after insert or update or delete on lojas    for each row execute function avisar_mudanca();
create trigger trg_clientes_avisar after insert or update or delete on clientes for each row execute function avisar_mudanca();
create trigger trg_equipe_avisar   after insert or update or delete on equipe   for each row execute function avisar_mudanca();
create trigger trg_vendas_avisar   after insert or update or delete on vendas   for each row execute function avisar_mudanca();
