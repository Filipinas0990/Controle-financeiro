-- ============================================================================
--  005: agenda (compromissos)
--
--  Compromisso é algo marcado para um dia (e, se quiser, uma hora):
--  dentista, reunião, renovar um documento. Os lançamentos com data também
--  aparecem na agenda, mas vêm da tabela transacoes: aqui ficam só os
--  compromissos.
--
--  hora       null = o dia todo
--  repetir    'nao' | 'semana' | 'mes' | 'ano'. As repetições não viram
--             linhas: o app calcula as datas a partir de "data".
--  lembrete   minutos antes do horário (15, 60 ou 1440); null = sem lembrete
--  concluidas datas (de cada repetição) marcadas como concluídas
-- ============================================================================

create table compromissos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references usuarios(id) on delete cascade,
  titulo     text not null check (length(trim(titulo)) > 0),
  local      text,
  data       date not null,
  hora       time,
  repetir    text not null default 'nao' check (repetir in ('nao', 'semana', 'mes', 'ano')),
  lembrete   integer check (lembrete in (15, 60, 1440)),
  concluidas date[] not null default '{}',
  criado_em  timestamptz not null default now()
);

create index idx_compromissos_user on compromissos (user_id, data);

create trigger trg_compromissos_avisar
  after insert or update or delete on compromissos
  for each row execute function avisar_mudanca();
