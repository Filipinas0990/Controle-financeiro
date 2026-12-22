-- Estudos: matérias, sessões de estudo (foco ou registro manual), baralhos
-- de cartões com repetição espaçada, o placar diário de revisões e as metas.
-- O nome "cartoes_revisao" evita confusão com a tabela de cartões de crédito.

create table if not exists materias (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references usuarios(id) on delete cascade,
  nome         text not null check (length(trim(nome)) between 1 and 60),
  cor          text not null default 'marca'
               check (cor in ('marca', 'azul', 'verde', 'amarelo', 'laranja', 'vermelho', 'violeta')),
  meta_semana_min integer check (meta_semana_min between 10 and 10080),
  arquivada    boolean not null default false,
  criado_em    timestamptz not null default now(),
  unique (id, user_id)
);
create unique index if not exists materias_nome_unico on materias (user_id, lower(nome));

-- Sessão de estudo. Apagar a matéria não apaga o histórico: só desfaz a ligação.
create table if not exists sessoes_estudo (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references usuarios(id) on delete cascade,
  materia_id  uuid,
  origem      text not null default 'manual' check (origem in ('foco', 'manual')),
  data        date not null,
  minutos     integer not null check (minutos between 1 and 1440),
  assunto     text check (length(assunto) <= 120),
  notas       text check (length(notas) <= 1000),
  criado_em   timestamptz not null default now(),
  foreign key (materia_id, user_id) references materias (id, user_id) on delete set null (materia_id)
);
create index if not exists sessoes_estudo_da_conta on sessoes_estudo (user_id, data desc);

create table if not exists baralhos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references usuarios(id) on delete cascade,
  materia_id  uuid,
  nome        text not null check (length(trim(nome)) between 1 and 60),
  criado_em   timestamptz not null default now(),
  unique (id, user_id),
  foreign key (materia_id, user_id) references materias (id, user_id) on delete set null (materia_id)
);
create index if not exists baralhos_da_conta on baralhos (user_id);

-- Cartão: frente (pergunta) e verso (resposta). vence_em = quando volta para
-- a revisão; intervalo, facilidade e repetições vêm da repetição espaçada.
create table if not exists cartoes_revisao (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references usuarios(id) on delete cascade,
  baralho_id     uuid not null,
  frente         text not null check (length(trim(frente)) between 1 and 500),
  verso          text not null check (length(trim(verso)) between 1 and 1000),
  intervalo_dias integer not null default 0 check (intervalo_dias between 0 and 365),
  facilidade     numeric(3,2) not null default 2.5 check (facilidade between 1.3 and 3.0),
  repeticoes     integer not null default 0 check (repeticoes >= 0),
  vence_em       date not null default current_date,
  revisado_em    timestamptz,
  criado_em      timestamptz not null default now(),
  foreign key (baralho_id, user_id) references baralhos (id, user_id) on delete cascade
);
create index if not exists cartoes_revisao_do_baralho on cartoes_revisao (baralho_id);
create index if not exists cartoes_revisao_vencidos on cartoes_revisao (user_id, vence_em);

-- Placar do dia: quantos cartões foram revisados e quantos acertados.
-- Um número por dia basta para a meta e a sequência (não guarda cada resposta).
create table if not exists revisoes_dia (
  user_id   uuid not null references usuarios(id) on delete cascade,
  data      date not null,
  total     integer not null default 0 check (total >= 0),
  acertos   integer not null default 0 check (acertos >= 0),
  primary key (user_id, data)
);

create table if not exists preferencias_estudo (
  user_id      uuid primary key references usuarios(id) on delete cascade,
  foco_min     integer not null default 25 check (foco_min between 5 and 120),
  pausa_min    integer not null default 5 check (pausa_min between 1 and 60),
  meta_min     integer not null default 60 check (meta_min between 5 and 600),
  meta_cartoes integer not null default 20 check (meta_cartoes between 1 and 500)
);
