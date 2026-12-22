-- ============================================================================
--  006: assistente IA (conversas do chat)
--
--  Uma conversa aberta por usuário (encerrada_em null). "Nova conversa"
--  encerra a aberta; as antigas ficam guardadas (memória para o futuro
--  consultor), sem tela para navegar por enquanto.
--
--  mensagens.papel
--    usuario     o que a pessoa mandou. Fotos e PDFs NÃO ficam guardados:
--                anexos tem só os metadados ({ tipo, nome, paginas }).
--    assistente  a resposta. chamadas = tool_calls do Grok (para remontar o
--                histórico); proposta = lançamentos propostos e o que a
--                pessoa fez com eles (aberta | lancada | descartada | substituida).
--    ferramenta  resultado de uma ferramenta de leitura (reservado para o
--                consultor; ferramenta_id = tool_call_id).
--
--  ordem: as mensagens de uma resposta são gravadas na mesma transação e
--  teriam o mesmo criado_em; a ordem de verdade vem desta coluna.
--
--  Sem o gatilho avisar_mudanca: uma mensagem no chat não deve fazer as
--  outras abas recarregarem todos os dados.
-- ============================================================================

create table conversas (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references usuarios(id) on delete cascade,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  encerrada_em  timestamptz,
  unique (id, user_id)
);

-- No máximo uma conversa aberta por usuário.
create unique index idx_conversas_aberta on conversas (user_id) where encerrada_em is null;

create table mensagens (
  id            uuid primary key default gen_random_uuid(),
  ordem         bigint generated always as identity,
  conversa_id   uuid not null,
  user_id       uuid not null references usuarios(id) on delete cascade,
  papel         text not null check (papel in ('usuario', 'assistente', 'ferramenta')),
  texto         text not null default '',
  anexos        jsonb not null default '[]',
  chamadas      jsonb,
  ferramenta_id text,
  proposta      jsonb,
  custo_usd     numeric(12,6),
  criado_em     timestamptz not null default now(),
  foreign key (conversa_id, user_id) references conversas(id, user_id) on delete cascade
);

create index idx_mensagens_conversa on mensagens (conversa_id, ordem);
