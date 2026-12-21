-- ============================================================================
--  IA de qualquer provedor
--
--  Cada conta escolhe a IA (xAI, OpenAI, Anthropic, Google, DeepSeek,
--  OpenRouter, Groq, Mistral), o modelo e cadastra a própria chave.
--    ia_chave        a chave, cifrada (cifra.js); ia_chave_final, os 4 finais
--    ia_provedor     id do provedor (lista em src/provedores-ia.js)
--    ia_modelo       id do modelo no provedor
--    ia_recursos     o que o modelo aceita: { imagem, estrutura, esforco }
--  As chaves que já existiam são da xAI.
-- ============================================================================

alter table usuarios rename column xai_chave to ia_chave;
alter table usuarios rename column xai_chave_final to ia_chave_final;
alter table usuarios
  add column if not exists ia_provedor text,
  add column if not exists ia_modelo   text,
  add column if not exists ia_recursos jsonb;
update usuarios set ia_provedor = 'xai' where ia_chave is not null and ia_provedor is null;
