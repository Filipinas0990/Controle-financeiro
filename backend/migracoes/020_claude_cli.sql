-- ============================================================================
--  020: Claude CLI (token OAuth da assinatura) e rastreamento por tokens
--
--  uso_ia.tokens     tokens consumidos na chamada (útil para todos os
--                    provedores e principal métrica do Claude CLI, que não
--                    usa crédito em dólares).
--  usuarios.ia_cota  último retrato da cota devolvido pelo Claude Code CLI
--                    (janelas de 5h e 7 dias: % usado, % restante, renovação).
-- ============================================================================

alter table uso_ia
  add column if not exists tokens integer not null default 0;

alter table usuarios
  add column if not exists ia_cota jsonb;
