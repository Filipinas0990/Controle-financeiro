-- Treinos, segunda parte: plano (calendário e programas), check-in de
-- prontidão, perfil de treino e ajustes do treino ao vivo, mais detalhes
-- nas sessões (modalidade, piscina, percurso) e nos exercícios próprios.

-- Exercícios próprios: músculos auxiliares e como se medem.
alter table exercicios add column if not exists auxiliares text[] not null default '{}'
  check (cardinality(auxiliares) <= 16);
alter table exercicios add column if not exists medicao text not null default 'carga_reps'
  check (medicao in ('carga_reps', 'reps', 'tempo', 'distancia'));

-- Sessões: dois tipos novos, a modalidade (o detalhe do tipo), natação
-- (tamanho da piscina e parciais) e o percurso do GPS (linha simplificada,
-- desenhada no aparelho; nunca sai da conta).
alter table treinos drop constraint if exists treinos_tipo_check;
alter table treinos add constraint treinos_tipo_check
  check (tipo in ('forca', 'corrida', 'caminhada', 'bicicleta', 'natacao', 'funcional', 'esporte', 'outro'));
alter table treinos add column if not exists modalidade text check (modalidade is null or length(modalidade) between 1 and 40);
alter table treinos add column if not exists piscina_m smallint check (piscina_m between 10 and 100);
alter table treinos add column if not exists parciais jsonb not null default '[]' check (jsonb_typeof(parciais) = 'array');
alter table treinos add column if not exists percurso jsonb check (percurso is null or jsonb_typeof(percurso) = 'object');

-- Perfil de treino, treino ao vivo, prontidão, anéis, regiões a poupar e favoritos.
alter table preferencias_treino
  add column if not exists objetivo text check (objetivo in ('forca', 'massa', 'corrida', 'saude', 'condicionamento')),
  add column if not exists nivel text check (nivel in ('iniciante', 'intermediario', 'avancado')),
  add column if not exists equipamentos text[] not null default '{}' check (cardinality(equipamentos) <= 20),
  add column if not exists dias_semana smallint check (dias_semana between 1 and 7),
  add column if not exists minutos_sessao smallint check (minutos_sessao between 10 and 240),
  add column if not exists descanso_auto boolean not null default true,
  add column if not exists som boolean not null default true,
  add column if not exists vibrar boolean not null default true,
  add column if not exists tela_ligada boolean not null default true,
  add column if not exists serie_padrao text not null default 'normal' check (serie_padrao in ('normal', 'aquecimento', 'drop', 'falha')),
  add column if not exists mostrar_prontidao boolean not null default true,
  add column if not exists prontidao_agenda boolean not null default true,
  add column if not exists aneis boolean not null default true,
  add column if not exists poupar text[] not null default '{}' check (cardinality(poupar) <= 20),
  add column if not exists favoritos text[] not null default '{}' check (cardinality(favoritos) <= 300),
  add column if not exists saude_autorizada_em timestamptz;

-- Check-in de prontidão: um por dia. Dado de saúde: só existe com a
-- autorização guardada em preferencias_treino.saude_autorizada_em, e
-- apagar os check-ins tira a autorização junto.
create table if not exists checkins_treino (
  user_id   uuid not null references usuarios(id) on delete cascade,
  data      date not null,
  sono      smallint check (sono between 1 and 5),
  energia   smallint check (energia between 1 and 5),
  estresse  smallint check (estresse between 1 and 5),
  dores     text[] not null default '{}' check (cardinality(dores) <= 20),
  criado_em timestamptz not null default now(),
  primary key (user_id, data)
);

-- Programa: semanas montadas pelo assistente. Apagar o programa apaga os
-- treinos planejados dele (os já feitos ficam no histórico).
create table if not exists programas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references usuarios(id) on delete cascade,
  nome       text not null check (length(trim(nome)) between 1 and 60),
  modalidade text not null check (modalidade in ('forca', 'corrida', 'misto')),
  inicio     date not null,
  semanas    smallint not null check (semanas between 1 and 26),
  dias       smallint[] not null check (cardinality(dias) between 1 and 7 and dias <@ array[1,2,3,4,5,6,7]::smallint[]),
  prova_data date,
  prova_nome text check (length(prova_nome) <= 60),
  criado_em  timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists programas_da_conta on programas (user_id);

-- Treino planejado no calendário. Sem data: fica na faixa "sem dia".
-- "Feito" não é guardado: sai das sessões do mesmo dia. Descanso é um
-- tipo (mantém a sequência); prova é a meta do programa. Foco: força sem
-- ficha, montada na hora pelo gerador (empurrar, pernas…).
create table if not exists treinos_planejados (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references usuarios(id) on delete cascade,
  programa_id  uuid,
  ficha_id     uuid,
  data         date,
  tipo         text not null check (tipo in ('forca', 'corrida', 'caminhada', 'bicicleta', 'natacao', 'funcional', 'esporte', 'outro', 'descanso')),
  nome         text not null check (length(trim(nome)) between 1 and 60),
  foco         text check (foco in ('corpo', 'superior', 'inferior', 'empurrar', 'puxar', 'pernas')),
  distancia_km numeric(7,2) check (distancia_km between 0 and 1000),
  duracao_min  integer check (duracao_min between 1 and 1440),
  estado       text not null default 'planejado' check (estado in ('planejado', 'pulado')),
  prova        boolean not null default false,
  notas        text check (length(notas) <= 500),
  criado_em    timestamptz not null default now(),
  foreign key (ficha_id, user_id) references fichas (id, user_id) on delete set null (ficha_id),
  foreign key (programa_id, user_id) references programas (id, user_id) on delete cascade
);
create index if not exists planejados_da_conta on treinos_planejados (user_id, data);
