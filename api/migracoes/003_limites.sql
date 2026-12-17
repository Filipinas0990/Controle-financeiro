-- ============================================================================
--  003: limite de gastos por categoria
--
--  Cada linha diz: "a partir deste mês, o limite da categoria é este valor".
--  O limite de um mês é o da linha mais recente com mes <= ele, e vale até a
--  próxima mudança. Assim, mudar o limite em dezembro não reescreve os meses
--  que já passaram.
--
--  valor null = "sem limite a partir deste mês" (é como se remove o limite
--  de um mês em diante sem apagar o dos meses anteriores).
--
--  Quem grava é a API (src/rotas/limites.js), que mantém a lista enxuta:
--  nunca duas linhas seguidas com o mesmo valor.
-- ============================================================================

create table limites (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references usuarios(id) on delete cascade,
  categoria text not null check (categoria ~ '^[a-z0-9_-]{1,40}$'),
  mes       date not null check (extract(day from mes) = 1),   -- sempre o dia 1
  valor     numeric(12,2) check (valor is null or valor > 0),
  criado_em timestamptz not null default now(),
  unique (user_id, categoria, mes)
);

-- O índice do unique (user_id, categoria, mes) já atende as consultas.

create trigger trg_limites_avisar
  after insert or update or delete on limites
  for each row execute function avisar_mudanca();
