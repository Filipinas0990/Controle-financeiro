-- ============================================================================
--  007: categorias personalizadas
--
--  As categorias prontas continuam no código do app (src/lib/categorias.js).
--  Aqui fica só o que a pessoa mudou:
--
--    propria = true   categoria criada por ela (nome, cor e ícone obrigatórios).
--                     O código é gerado pela API: "c-" + nome (ex.: c-pet).
--    propria = false  ajuste de uma pronta (codigo = id da pronta, como
--                     'moradia'). Campos null = "igual à pronta".
--
--  Lançamentos e limites guardam só o código: renomear não muda o histórico.
--  Apagar uma criada move os lançamentos e tira o limite (rotas/categorias.js).
--  A identidade é (tipo, codigo): 'outros' existe nas duas listas.
-- ============================================================================

create table categorias (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references usuarios(id) on delete cascade,
  tipo      text not null check (tipo in ('entrada', 'saida')),
  codigo    text not null check (codigo ~ '^[a-z0-9_-]{1,40}$'),
  propria   boolean not null,
  rotulo    text check (rotulo is null or length(trim(rotulo)) between 1 and 40),
  cor       text check (cor is null or cor ~ '^#[0-9a-f]{6}$'),
  icone     text check (icone is null or icone ~ '^[a-z-]{1,30}$'),
  palavras  text[] not null default '{}',
  escondida boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (user_id, tipo, codigo),
  check (not propria or (rotulo is not null and cor is not null and icone is not null)),
  check (not (propria and escondida))     -- as criadas são apagadas, não escondidas
);

-- Código de categoria criada é único na conta, nas duas listas (limites não têm tipo).
create unique index idx_categorias_propria on categorias (user_id, codigo) where propria;

create trigger trg_categorias_avisar
  after insert or update or delete on categorias
  for each row execute function avisar_mudanca();
