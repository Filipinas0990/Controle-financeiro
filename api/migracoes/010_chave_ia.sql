-- ============================================================================
--  010: cada conta usa a própria chave da xAI
--
--  usuarios.xai_chave        a chave, cifrada (AES-256-GCM com a CHAVE_CIFRA do
--                            .env; o id da conta entra como dado autenticado).
--                            Nunca volta para o navegador.
--  usuarios.xai_chave_final  os 4 últimos caracteres, só para a pessoa
--                            reconhecer qual chave está cadastrada.
-- ============================================================================

alter table usuarios
  add column if not exists xai_chave       text,
  add column if not exists xai_chave_final text;
