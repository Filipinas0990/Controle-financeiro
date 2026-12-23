-- ============================================================================
--  021: colunas do quadro de tarefas, da conta
--
--  Cada coluna tem nome, posição e o estado que a tarefa ganha ao entrar
--  nela (a_fazer, feita…). Duas colunas podem ter o mesmo estado: a tarefa
--  guarda em coluna_id em qual delas está. Sem coluna_id (ou com uma coluna
--  de outro estado), ela aparece na primeira coluna do estado dela.
--  As colunas padrão (uma por estado) nascem na primeira leitura.
-- ============================================================================

create table colunas_tarefas (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references usuarios(id) on delete cascade,
  nome      text not null check (length(trim(nome)) between 1 and 40),
  estado    text not null
            check (estado in ('triagem', 'backlog', 'a_fazer', 'em_andamento', 'em_revisao', 'feita', 'cancelada', 'duplicada')),
  ordem     double precision not null default 0,
  criado_em timestamptz not null default now(),
  unique (id, user_id)
);
create index colunas_tarefas_conta on colunas_tarefas (user_id, ordem);

alter table tarefas add column coluna_id uuid;
alter table tarefas add foreign key (coluna_id, user_id)
  references colunas_tarefas (id, user_id) on delete set null (coluna_id);
