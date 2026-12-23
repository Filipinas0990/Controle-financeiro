-- Sessões que dá para derrubar (src/sessoes.js). O cookie leva "<id>.<código>";
-- aqui fica só o hash do código: o banco vazado não serve para entrar.
create table sessoes (
  id            uuid        primary key default gen_random_uuid(),
  user_id       uuid        not null references usuarios(id) on delete cascade,
  hash_atual    text        not null,
  hash_anterior text,                              -- o código de antes da última troca
  confirmada    boolean     not null default true, -- o navegador já usou o código atual?
  trocada_em    timestamptz not null default now(),
  aparelho      text        not null,
  criada_em     timestamptz not null default now(),
  usada_em      timestamptz not null default now(),
  vence_em      timestamptz not null
);

create index idx_sessoes_user on sessoes (user_id);

-- Sessão apagada (por qualquer caminho): avisa as réplicas, que fecham o
-- tempo real das abas dela (src/eventos.js).
create function avisar_sessao_encerrada() returns trigger language plpgsql as $$
begin
  perform pg_notify('cf_sessoes', old.id::text);
  return null;
end;
$$;

create trigger trg_sessoes_encerrada
  after delete on sessoes
  for each row execute function avisar_sessao_encerrada();
