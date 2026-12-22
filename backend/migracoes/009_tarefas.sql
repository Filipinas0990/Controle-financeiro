-- ============================================================================
--  009: tarefas (quadros estilo Trello)
--
--  quadros → colunas → cartões, todos da conta. As chaves estrangeiras
--  compostas (id, user_id) garantem no próprio banco que uma coluna só fica
--  num quadro da mesma conta e um cartão só numa coluna da mesma conta
--  (mover um cartão para a coluna de outra conta falha).
--
--  ordem: double precision. Item novo vai para o fim (maior + 1); ao arrastar,
--  fica no meio dos vizinhos. Quando a diferença fica minúscula, o app
--  renumera a coluna (POST /api/cartoes/ordem).
-- ============================================================================

create table quadros (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references usuarios(id) on delete cascade,
  nome      text not null check (length(trim(nome)) between 1 and 60),
  ordem     double precision not null default 0,
  criado_em timestamptz not null default now(),
  unique (id, user_id)
);

create table colunas (
  id        uuid primary key default gen_random_uuid(),
  quadro_id uuid not null,
  user_id   uuid not null references usuarios(id) on delete cascade,
  nome      text not null check (length(trim(nome)) between 1 and 60),
  ordem     double precision not null default 0,
  criado_em timestamptz not null default now(),
  unique (id, user_id),
  foreign key (quadro_id, user_id) references quadros(id, user_id) on delete cascade
);

create table cartoes (
  id        uuid primary key default gen_random_uuid(),
  coluna_id uuid not null,
  user_id   uuid not null references usuarios(id) on delete cascade,
  titulo    text not null check (length(trim(titulo)) between 1 and 200),
  descricao text check (descricao is null or length(descricao) <= 2000),
  prazo     date,
  etiqueta  text check (etiqueta is null or etiqueta ~ '^#[0-9a-f]{6}$'),
  ordem     double precision not null default 0,
  criado_em timestamptz not null default now(),
  foreign key (coluna_id, user_id) references colunas(id, user_id) on delete cascade
);

create index idx_quadros_user   on quadros (user_id, ordem);
create index idx_colunas_quadro on colunas (quadro_id, ordem);
create index idx_cartoes_coluna on cartoes (coluna_id, ordem);
create index idx_cartoes_user   on cartoes (user_id);

create trigger trg_quadros_avisar after insert or update or delete on quadros
  for each row execute function avisar_mudanca();
create trigger trg_colunas_avisar after insert or update or delete on colunas
  for each row execute function avisar_mudanca();
create trigger trg_cartoes_avisar after insert or update or delete on cartoes
  for each row execute function avisar_mudanca();
