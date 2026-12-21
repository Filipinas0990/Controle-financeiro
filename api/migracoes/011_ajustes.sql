-- ============================================================================
--  Ajustes da conta: username e metas financeiras
-- ============================================================================

-- username: apelido único da conta (@filipe). Opcional; o login continua
-- sendo o e-mail.
alter table usuarios
  add column if not exists username text
    constraint usuarios_username_formato check (username is null or username ~ '^[a-z0-9_.]{3,30}$');
create unique index if not exists usuarios_username_unico on usuarios (username);

-- metas
-- Objetivos de dinheiro guardado (reserva de emergência, viagem...), por
-- espaço. valor_guardado é atualizado pela pessoa; prazo é opcional.
create table if not exists metas (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references usuarios(id) on delete cascade,
  contexto       text not null default 'pessoal' check (contexto in ('pessoal', 'empresa')),
  nome           text not null check (length(trim(nome)) between 1 and 60),
  valor_alvo     numeric(12,2) not null check (valor_alvo > 0),
  valor_guardado numeric(12,2) not null default 0 check (valor_guardado >= 0),
  prazo          date,
  criado_em      timestamptz not null default now()
);
create index if not exists metas_da_conta on metas (user_id, contexto);
