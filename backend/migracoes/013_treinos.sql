-- Treinos: exercícios próprios, fichas (modelos de treino), sessões feitas
-- e as metas do dia. O catálogo de exercícios prontos fica no app
-- (src/lib/exercicios.js); aqui só os que a pessoa criou.

create table if not exists exercicios (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references usuarios(id) on delete cascade,
  nome        text not null check (length(trim(nome)) between 1 and 60),
  grupo       text not null,
  equipamento text not null default 'outro',
  criado_em   timestamptz not null default now()
);
create unique index if not exists exercicios_nome_unico on exercicios (user_id, lower(nome));

-- Ficha: lista de exercícios com séries, repetições e carga sugeridas.
-- dias: os dias da semana em que ela costuma ser feita (1 = segunda … 7 = domingo).
create table if not exists fichas (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references usuarios(id) on delete cascade,
  nome      text not null check (length(trim(nome)) between 1 and 60),
  dias      smallint[] not null default '{}' check (dias <@ array[1,2,3,4,5,6,7]::smallint[]),
  itens     jsonb not null default '[]' check (jsonb_typeof(itens) = 'array'),
  criado_em timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists fichas_da_conta on fichas (user_id);

-- Sessão feita. Musculação guarda as séries (com o nome do exercício, para o
-- histórico continuar legível se o exercício próprio for apagado). Apagar a
-- ficha não apaga o histórico: só desfaz a ligação.
create table if not exists treinos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references usuarios(id) on delete cascade,
  ficha_id     uuid,
  tipo         text not null check (tipo in ('forca', 'corrida', 'caminhada', 'bicicleta', 'natacao', 'outro')),
  nome         text not null check (length(trim(nome)) between 1 and 60),
  data         date not null,
  duracao_min  integer not null check (duracao_min between 1 and 1440),
  distancia_km numeric(7,2) check (distancia_km between 0 and 1000),
  esforco      smallint check (esforco between 1 and 10),
  notas        text check (length(notas) <= 1000),
  series       jsonb not null default '[]' check (jsonb_typeof(series) = 'array'),
  criado_em    timestamptz not null default now(),
  foreign key (ficha_id, user_id) references fichas (id, user_id) on delete set null (ficha_id)
);
create index if not exists treinos_da_conta on treinos (user_id, data desc);

create table if not exists preferencias_treino (
  user_id     uuid primary key references usuarios(id) on delete cascade,
  meta_min    integer not null default 30 check (meta_min between 5 and 600),
  meta_series integer not null default 12 check (meta_series between 1 and 200),
  meta_km     numeric(6,2) not null default 3 check (meta_km > 0 and meta_km <= 500),
  descanso_s  integer not null default 90 check (descanso_s between 15 and 600)
);
