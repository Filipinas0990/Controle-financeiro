-- ============================================================================
--  019: Metas (o que a pessoa quer alcançar, com número e prazo)
--
--  metas               a tabela das metas financeiras (011) vira a tabela geral.
--                      As antigas continuam com o mesmo id, agora como metas em
--                      reais (dinheiro = true); espaço pessoal → Vida, empresa →
--                      Trabalho. Formato: personalizado (alvo + unidade), SMART
--                      (+ três perguntas em smart) ou OKR (alvo nulo: o número
--                      fica nos resultados-chave). horizonte + periodo agrupam
--                      ('2026', '2026-T4', '2026-12'). fonte nula = a pessoa
--                      atualiza o número; com fonte, a API calcula o atual a
--                      partir de tarefas, treinos, estudos ou lançamentos,
--                      contando desde `inicio`.
--  metas_resultados    resultados-chave de uma meta OKR (2 a 5, cada um com o
--                      próprio número e, se quiser, a própria fonte).
--  metas_marcos        etapas da meta, marcadas ao concluir.
--  metas_atividades    histórico da meta (criou, atualizou, ligou fonte…).
--  roda_notas          notas de 1 a 10 por área da vida, uma foto por dia.
--  revisoes_metas      revisão da semana e do mês (no máximo uma de cada
--                      pendente: quem decide qual é a pendente é a regra em
--                      compartilhado/metas.js; aqui fica o que foi feito,
--                      adiado, dispensado ou o rascunho).
--  preferencias_metas  formato padrão, dia das revisões e nomes das áreas.
-- ============================================================================

-- ---------- metas: de "só dinheiro" para a meta geral ----------

do $$
declare c record;
begin
  for c in select conname from pg_constraint where conrelid = 'metas'::regclass and contype = 'c' loop
    execute format('alter table metas drop constraint %I', c.conname);
  end loop;
end $$;

alter table metas rename column nome to titulo;
alter table metas rename column valor_alvo to alvo;
alter table metas rename column valor_guardado to atual;

alter table metas alter column alvo type numeric(14,2);
alter table metas alter column alvo drop not null;
alter table metas alter column atual type numeric(14,2);

update metas set contexto = case contexto when 'empresa' then 'trabalho' else 'vida' end;
alter table metas alter column contexto set default 'vida';

alter table metas
  add column formato      text not null default 'personalizado',
  add column unidade      text,
  add column dinheiro     boolean not null default false,
  add column smart        jsonb,
  add column descricao    text,
  add column area         text,
  add column horizonte    text not null default 'personalizado',
  add column periodo      text,
  add column inicio       date not null default current_date,
  add column estado       text not null default 'ativa',
  add column fonte        jsonb,
  add column atual_em     timestamptz not null default now(),
  add column fechada_em   timestamptz,
  add column atualizado_em timestamptz not null default now();

-- As metas financeiras que já existiam: em reais, contando desde quando nasceram.
update metas set dinheiro = true, area = case when contexto = 'vida' then 'financas' end,
                 inicio = criado_em::date, atual_em = criado_em, atualizado_em = criado_em;

alter table metas
  add constraint metas_contexto   check (contexto in ('vida', 'trabalho')),
  add constraint metas_titulo     check (length(trim(titulo)) between 1 and 120),
  add constraint metas_formato    check (formato in ('personalizado', 'smart', 'okr')),
  add constraint metas_alvo       check (alvo is null or alvo > 0),
  add constraint metas_alvo_exige check (formato = 'okr' or alvo is not null),
  add constraint metas_atual      check (atual >= 0),
  add constraint metas_unidade    check (unidade is null or length(unidade) between 1 and 30),
  add constraint metas_smart      check (smart is null or (jsonb_typeof(smart) = 'object' and length(smart::text) <= 3000)),
  add constraint metas_descricao  check (descricao is null or length(descricao) <= 5000),
  add constraint metas_area       check (area is null or area in ('carreira', 'financas', 'saude', 'familia', 'relacionamentos', 'desenvolvimento', 'lazer', 'ambiente')),
  add constraint metas_horizonte  check (horizonte in ('personalizado', 'ano', 'trimestre', 'mes')),
  add constraint metas_periodo    check (
    (horizonte = 'personalizado' and periodo is null)
    or (horizonte = 'ano'       and periodo ~ '^[0-9]{4}$')
    or (horizonte = 'trimestre' and periodo ~ '^[0-9]{4}-T[1-4]$')
    or (horizonte = 'mes'       and periodo ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')),
  add constraint metas_estado     check (estado in ('ativa', 'pausada', 'concluida', 'arquivada')),
  add constraint metas_fonte      check (fonte is null or (jsonb_typeof(fonte) = 'object' and length(fonte::text) <= 4000)),
  add constraint metas_id_dono    unique (id, user_id);

drop index if exists metas_da_conta;
create index metas_da_conta on metas (user_id, estado);

create trigger trg_metas_avisar
  after insert or update or delete on metas
  for each row execute function avisar_mudanca();

-- ---------- resultados-chave (OKR) ----------

create table metas_resultados (
  id         uuid primary key default gen_random_uuid(),
  meta_id    uuid not null,
  user_id    uuid not null references usuarios(id) on delete cascade,
  titulo     text check (titulo is null or length(trim(titulo)) between 1 and 120),
  alvo       numeric(14,2) not null check (alvo > 0),
  unidade    text check (unidade is null or length(unidade) between 1 and 30),
  dinheiro   boolean not null default false,
  atual      numeric(14,2) not null default 0 check (atual >= 0),
  fonte      jsonb check (fonte is null or (jsonb_typeof(fonte) = 'object' and length(fonte::text) <= 4000)),
  ordem      integer not null default 0,
  atual_em   timestamptz not null default now(),
  criado_em  timestamptz not null default now(),
  foreign key (meta_id, user_id) references metas (id, user_id) on delete cascade
);
create index metas_resultados_da_meta on metas_resultados (meta_id, ordem);

create trigger trg_metas_resultados_avisar
  after insert or update or delete on metas_resultados
  for each row execute function avisar_mudanca();

-- ---------- marcos ----------

create table metas_marcos (
  id           uuid primary key default gen_random_uuid(),
  meta_id      uuid not null,
  user_id      uuid not null references usuarios(id) on delete cascade,
  titulo       text not null check (length(trim(titulo)) between 1 and 120),
  concluido_em timestamptz,
  ordem        integer not null default 0,
  criado_em    timestamptz not null default now(),
  foreign key (meta_id, user_id) references metas (id, user_id) on delete cascade
);
create index metas_marcos_da_meta on metas_marcos (meta_id, ordem);

create trigger trg_metas_marcos_avisar
  after insert or update or delete on metas_marcos
  for each row execute function avisar_mudanca();

-- ---------- histórico ----------

create table metas_atividades (
  id         uuid primary key default gen_random_uuid(),
  meta_id    uuid not null,
  user_id    uuid not null references usuarios(id) on delete cascade,
  tipo       text not null check (length(tipo) between 1 and 30),
  dados      jsonb not null default '{}' check (jsonb_typeof(dados) = 'object'),
  criado_em  timestamptz not null default now(),
  foreign key (meta_id, user_id) references metas (id, user_id) on delete cascade
);
create index metas_atividades_da_meta on metas_atividades (meta_id, criado_em desc);

-- As metas que já existiam ganham a primeira linha do histórico.
insert into metas_atividades (meta_id, user_id, tipo, dados, criado_em)
select id, user_id, 'criou', '{"de": "metas financeiras"}', criado_em from metas;

-- ---------- roda da vida ----------

create table roda_notas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references usuarios(id) on delete cascade,
  data       date not null,
  notas      jsonb not null check (jsonb_typeof(notas) = 'object' and length(notas::text) <= 1000),
  criado_em  timestamptz not null default now(),
  unique (user_id, data)
);

create trigger trg_roda_notas_avisar
  after insert or update or delete on roda_notas
  for each row execute function avisar_mudanca();

-- ---------- revisões ----------

create table revisoes_metas (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references usuarios(id) on delete cascade,
  tipo          text not null check (tipo in ('semana', 'mes')),
  periodo       text not null,
  estado        text not null default 'rascunho' check (estado in ('rascunho', 'adiada', 'feita', 'dispensada')),
  respostas     jsonb not null default '{}' check (jsonb_typeof(respostas) = 'object' and length(respostas::text) <= 6000),
  adiada_ate    date,
  feita_em      timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (user_id, tipo, periodo),
  check ((tipo = 'semana' and periodo ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') or (tipo = 'mes' and periodo ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'))
);

create trigger trg_revisoes_metas_avisar
  after insert or update or delete on revisoes_metas
  for each row execute function avisar_mudanca();

-- ---------- preferências ----------

create table preferencias_metas (
  user_id        uuid primary key references usuarios(id) on delete cascade,
  formato_padrao text not null default 'personalizado' check (formato_padrao in ('personalizado', 'smart', 'okr')),
  dia_semana     smallint not null default 0 check (dia_semana between 0 and 6),      -- 0 = domingo
  dia_mes        text not null default 'ultimo' check (dia_mes in ('ultimo', '1', '5', '15')),
  areas          jsonb not null default '{}' check (jsonb_typeof(areas) = 'object' and length(areas::text) <= 2000),
  atalhos        boolean not null default true,
  atualizado_em  timestamptz not null default now()
);

create trigger trg_preferencias_metas_avisar
  after insert or update or delete on preferencias_metas
  for each row execute function avisar_mudanca();
