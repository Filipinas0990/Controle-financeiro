-- ============================================================================
--  008: assistente no Telegram e uso de IA por conta
--
--  telegram_vinculos   conta ↔ conversa do Telegram. Cada conta tem uma
--                      conversa; uma conversa pode ter até 5 contas (pessoal
--                      e empresa da mesma pessoa), uma delas ativa.
--  telegram_codigos    códigos de uso único do link de conexão (10 minutos).
--  telegram_avisos     update_id já processados (o Telegram reenvia).
--  telegram_pendencias PDF esperando a senha (um por conversa).
--  uso_ia              custo de cada chamada de IA, por conta (limite mensal).
--  mensagens.origem    'app' | 'telegram'; mensagens.telegram guarda como
--                      refazer a mensagem noutra conta ({ texto, arquivo:
--                      { file_id, tipo, nome } }) — nunca o conteúdo.
-- ============================================================================

create table telegram_vinculos (
  user_id     uuid primary key references usuarios(id) on delete cascade,
  chat_id     bigint not null,
  nome        text,
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);
create unique index idx_telegram_ativo on telegram_vinculos (chat_id) where ativo;
create index idx_telegram_chat on telegram_vinculos (chat_id);

-- A tela de conexão atualiza sozinha quando a conversa é vinculada.
create trigger trg_telegram_vinculos_avisar
  after insert or update or delete on telegram_vinculos
  for each row execute function avisar_mudanca();

create table telegram_codigos (
  codigo      text primary key check (codigo ~ '^[A-Za-z0-9_-]{16,64}$'),
  user_id     uuid not null references usuarios(id) on delete cascade,
  expira_em   timestamptz not null
);

create table telegram_avisos (
  update_id   bigint primary key,
  criado_em   timestamptz not null default now()
);

create table telegram_pendencias (
  chat_id     bigint primary key,
  file_id     text not null,
  nome        text not null,
  texto       text not null default '',
  expira_em   timestamptz not null
);

create table uso_ia (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references usuarios(id) on delete cascade,
  origem      text not null check (origem in ('assistente', 'telegram', 'extrato', 'voz')),
  custo_usd   numeric(12,6),
  criado_em   timestamptz not null default now()
);
create index idx_uso_ia_user on uso_ia (user_id, criado_em);

alter table mensagens add column origem text not null default 'app' check (origem in ('app', 'telegram'));
alter table mensagens add column telegram jsonb;
