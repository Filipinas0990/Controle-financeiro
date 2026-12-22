-- ============================================================================
--  004: observação (comentário opcional) nos lançamentos
-- ============================================================================

alter table transacoes
  add column if not exists observacao text;
