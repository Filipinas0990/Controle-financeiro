-- ============================================================================
--  018: tarefas, segunda versão (listas, projetos, roteiro)
--
--  listas_tarefas   cada lista tem uma chave (2 a 5 letras): a tarefa ganha o
--                   código chave-número (PES-12), sequencial dentro da lista.
--                   estados: 'enxuto' (a fazer, em andamento, feita, cancelada)
--                   ou 'completo' (+ backlog, em revisão, duplicada). Triagem
--                   vale nas duas (o que chegou e ainda não foi visto).
--  tarefas          estado, prioridade, prazo, início, rótulos, links,
--                   subtarefas (pai_id, um nível), projeto e marco, repetição,
--                   arquivo (arquivada_em) e lixeira (excluida_em: some de vez
--                   depois de 30 dias).
--  projetos         estado, onde fica (lista), período, iniciativa.
--  marcos           pontos de um projeto (losangos no roteiro).
--  iniciativas      agrupam projetos no roteiro.
--  relacoes_tarefas bloqueia / duplica / relacionada.
--  comentarios_tarefas, atividades_tarefas (histórico dos últimos 30 dias),
--  visoes_tarefas   filtros e exibição salvos.
--
--  Tudo da conta: as chaves estrangeiras compostas (id, user_id) impedem ligar
--  dados de contas diferentes. Os quadros, colunas e cartões existentes viram
--  listas e tarefas com os mesmos ids; as tabelas antigas ficam como estão
--  (cópia de segurança, sem rota) até uma limpeza futura.
-- ============================================================================

create table listas_tarefas (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references usuarios(id) on delete cascade,
  nome           text not null check (length(trim(nome)) between 1 and 40),
  chave          text not null check (chave ~ '^[A-Z]{2,5}$'),
  contexto       text not null default 'vida' check (contexto in ('vida', 'trabalho')),
  estados        text not null default 'completo' check (estados in ('enxuto', 'completo')),
  proximo_numero integer not null default 1 check (proximo_numero > 0),
  ordem          double precision not null default 0,
  criado_em      timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, chave)
);

create table iniciativas (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references usuarios(id) on delete cascade,
  nome      text not null check (length(trim(nome)) between 1 and 80),
  descricao text check (length(descricao) <= 5000),
  estado    text not null default 'planejada' check (estado in ('planejada', 'ativa', 'concluida')),
  inicio    date,
  fim       date,
  cor       text not null default '#7a5ce6' check (cor ~ '^#[0-9a-f]{6}$'),
  ordem     double precision not null default 0,
  criado_em timestamptz not null default now(),
  unique (id, user_id),
  check (inicio is null or fim is null or inicio <= fim)
);

create table projetos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references usuarios(id) on delete cascade,
  nome          text not null check (length(trim(nome)) between 1 and 80),
  descricao     text check (length(descricao) <= 10000),
  estado        text not null default 'planejado'
                check (estado in ('ideia', 'planejado', 'em_andamento', 'pausado', 'concluido', 'cancelado')),
  lista_id      uuid,
  iniciativa_id uuid,
  inicio        date,
  entrega       date,
  cor           text not null default '#0047ba' check (cor ~ '^#[0-9a-f]{6}$'),
  ordem         double precision not null default 0,
  concluido_em  timestamptz,
  criado_em     timestamptz not null default now(),
  unique (id, user_id),
  check (inicio is null or entrega is null or inicio <= entrega),
  foreign key (lista_id, user_id) references listas_tarefas (id, user_id) on delete set null (lista_id),
  foreign key (iniciativa_id, user_id) references iniciativas (id, user_id) on delete set null (iniciativa_id)
);

create table marcos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references usuarios(id) on delete cascade,
  projeto_id uuid not null,
  nome       text not null check (length(trim(nome)) between 1 and 80),
  data       date,
  ordem      double precision not null default 0,
  criado_em  timestamptz not null default now(),
  unique (id, user_id),
  unique (id, projeto_id, user_id),
  foreign key (projeto_id, user_id) references projetos (id, user_id) on delete cascade
);

create table tarefas (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references usuarios(id) on delete cascade,
  lista_id      uuid not null,
  numero        integer not null check (numero > 0),
  titulo        text not null check (length(trim(titulo)) between 1 and 200),
  descricao     text check (length(descricao) <= 10000),
  estado        text not null default 'a_fazer'
                check (estado in ('triagem', 'backlog', 'a_fazer', 'em_andamento', 'em_revisao', 'feita', 'cancelada', 'duplicada')),
  prioridade    text not null default 'nenhuma' check (prioridade in ('nenhuma', 'urgente', 'alta', 'media', 'baixa')),
  prazo         date,
  inicio        date,
  projeto_id    uuid,
  marco_id      uuid,
  pai_id        uuid,
  rotulos       text[] not null default '{}' check (cardinality(rotulos) <= 10),
  links         jsonb not null default '[]' check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 20),
  repetir       text not null default 'nao' check (repetir in ('nao', 'diario', 'semanal', 'mensal', 'anual')),
  origem        text not null default 'app' check (origem in ('app', 'assistente', 'telegram', 'quadros', 'repeticao')),
  ordem         double precision not null default 0,
  concluida_em  timestamptz,
  arquivada_em  timestamptz,
  excluida_em   timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, user_id),
  unique (lista_id, numero),
  check (pai_id is null or pai_id <> id),
  foreign key (lista_id, user_id) references listas_tarefas (id, user_id) on delete cascade,
  foreign key (projeto_id, user_id) references projetos (id, user_id) on delete set null (projeto_id),
  -- O marco precisa ser do mesmo projeto da tarefa (sem projeto, sem marco).
  foreign key (marco_id, projeto_id, user_id) references marcos (id, projeto_id, user_id) on delete set null (marco_id),
  foreign key (pai_id, user_id) references tarefas (id, user_id) on delete cascade
);
-- Sem projeto, sem marco. Cobre também o projeto apagado: a chave estrangeira
-- põe projeto_id em null e, sem isto, o marco ficaria preso (com projeto_id
-- nulo a chave composta do marco não é conferida).
create function tarefas_marco_sem_projeto() returns trigger language plpgsql as $$
begin
  if new.projeto_id is null then new.marco_id := null; end if;
  return new;
end;
$$;
create trigger trg_tarefas_marco_sem_projeto
  before insert or update of projeto_id, marco_id on tarefas
  for each row execute function tarefas_marco_sem_projeto();

create index tarefas_user_idx    on tarefas (user_id);
create index tarefas_pai_idx     on tarefas (pai_id) where pai_id is not null;
create index tarefas_projeto_idx on tarefas (projeto_id) where projeto_id is not null;

create table relacoes_tarefas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references usuarios(id) on delete cascade,
  origem_id  uuid not null,
  destino_id uuid not null,
  tipo       text not null check (tipo in ('bloqueia', 'duplica', 'relacionada')),
  criado_em  timestamptz not null default now(),
  check (origem_id <> destino_id),
  unique (origem_id, destino_id, tipo),
  foreign key (origem_id, user_id) references tarefas (id, user_id) on delete cascade,
  foreign key (destino_id, user_id) references tarefas (id, user_id) on delete cascade
);
create index relacoes_tarefas_destino_idx on relacoes_tarefas (destino_id);

create table comentarios_tarefas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references usuarios(id) on delete cascade,
  tarefa_id  uuid not null,
  texto      text not null check (length(trim(texto)) between 1 and 5000),
  criado_em  timestamptz not null default now(),
  editado_em timestamptz,
  foreign key (tarefa_id, user_id) references tarefas (id, user_id) on delete cascade
);
create index comentarios_tarefas_tarefa_idx on comentarios_tarefas (tarefa_id);

create table atividades_tarefas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references usuarios(id) on delete cascade,
  tarefa_id  uuid,
  projeto_id uuid,
  tipo       text not null check (length(tipo) between 1 and 40),
  dados      jsonb not null default '{}',
  criado_em  timestamptz not null default now(),
  foreign key (tarefa_id, user_id) references tarefas (id, user_id) on delete cascade,
  foreign key (projeto_id, user_id) references projetos (id, user_id) on delete set null (projeto_id)
);
create index atividades_tarefas_tarefa_idx  on atividades_tarefas (tarefa_id) where tarefa_id is not null;
create index atividades_tarefas_projeto_idx on atividades_tarefas (projeto_id) where projeto_id is not null;
create index atividades_tarefas_user_idx    on atividades_tarefas (user_id, criado_em);

create table visoes_tarefas (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references usuarios(id) on delete cascade,
  nome      text not null check (length(trim(nome)) between 1 and 60),
  config    jsonb not null default '{}' check (jsonb_typeof(config) = 'object' and length(config::text) <= 4000),
  ordem     double precision not null default 0,
  criado_em timestamptz not null default now(),
  unique (id, user_id)
);

-- Tempo real: mudança em outra aba ou aparelho recarrega a tela.
-- (Comentários e atividade são lidos ao abrir a tarefa: sem aviso.)
create trigger trg_listas_tarefas_avisar   after insert or update or delete on listas_tarefas   for each row execute function avisar_mudanca();
create trigger trg_tarefas_avisar          after insert or update or delete on tarefas          for each row execute function avisar_mudanca();
create trigger trg_projetos_avisar         after insert or update or delete on projetos         for each row execute function avisar_mudanca();
create trigger trg_marcos_avisar           after insert or update or delete on marcos           for each row execute function avisar_mudanca();
create trigger trg_iniciativas_avisar      after insert or update or delete on iniciativas      for each row execute function avisar_mudanca();
create trigger trg_relacoes_tarefas_avisar after insert or update or delete on relacoes_tarefas for each row execute function avisar_mudanca();
create trigger trg_visoes_tarefas_avisar   after insert or update or delete on visoes_tarefas   for each row execute function avisar_mudanca();

-- ----------------------------------------------------------------------------
--  Quadros → listas, cartões → tarefas (mesmos ids)
--
--  Chave: as 3 primeiras letras do nome, sem acento ("Minhas tarefas" → MIN);
--  repetida na conta, troca a 3ª letra (MIA, MIB…). Coluna vira estado pelo
--  nome (A fazer, Fazendo, Feito…); coluna com outro nome vira "A fazer" e o
--  nome dela vira rótulo, para não perder a informação. A etiqueta de cor vira
--  rótulo com o nome da cor.
-- ----------------------------------------------------------------------------
do $$
declare
  q record;
  base text;
  ch text;
  n integer;
begin
  for q in select * from quadros order by user_id, ordem, criado_em, id loop
    base := upper(regexp_replace(
      translate(q.nome, 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN'),
      '[^A-Za-z]', '', 'g'));
    if length(base) < 2 then base := 'TAREFA'; end if;
    ch := left(base, 3);
    n := 0;
    while exists (select 1 from listas_tarefas where user_id = q.user_id and chave = ch) loop
      ch := case when n < 26 then left(base, 2) || chr(65 + n)
                 else left(base, 2) || chr(65 + (n / 26) % 26) || chr(65 + n % 26) end;
      n := n + 1;
    end loop;

    insert into listas_tarefas (id, user_id, nome, chave, ordem, criado_em)
    values (q.id, q.user_id, left(trim(q.nome), 40), ch, q.ordem, q.criado_em);

    insert into tarefas (id, user_id, lista_id, numero, titulo, descricao, estado, prazo, rotulos,
                         origem, ordem, concluida_em, criado_em, atualizado_em)
    select c.id, c.user_id, q.id, c.posicao, c.titulo, c.descricao, c.estado, c.prazo,
           array_remove(array[
             case when c.estado = 'a_fazer' and c.nome_coluna not in ('a fazer', 'fazer', 'to do', 'todo', 'pendente', 'pendentes')
                  then left(c.coluna, 30) end,
             case when c.etiqueta is null then null
               else coalesce((array['Azul', 'Laranja', 'Celeste', 'Amarelo', 'Violeta', 'Vinho', 'Marrom', 'Rosa'])[
                 array_position(array['#0047ba', '#ec7a3c', '#38bdf8', '#e0a100', '#7a5ce6', '#9f1239', '#a8561c', '#e0609a'], lower(c.etiqueta))
               ], 'Etiqueta') end
           ], null),
           'quadros', c.posicao, case when c.estado = 'feita' then c.criado_em end, c.criado_em, c.criado_em
      from (
        select k.*, col.nome as coluna, x.nome_coluna,
               case
                 when x.nome_coluna in ('fazendo', 'em andamento', 'andamento', 'doing', 'em progresso', 'em execucao') then 'em_andamento'
                 when x.nome_coluna in ('feito', 'feitos', 'feita', 'feitas', 'concluido', 'concluida', 'concluidos', 'concluidas', 'done', 'pronto', 'prontos') then 'feita'
                 when x.nome_coluna in ('backlog', 'ideias', 'algum dia') then 'backlog'
                 when x.nome_coluna in ('revisao', 'em revisao', 'revisar', 'review') then 'em_revisao'
                 else 'a_fazer'
               end as estado,
               row_number() over (order by col.ordem, k.ordem, k.criado_em, k.id)::int as posicao
          from cartoes k
          join colunas col on col.id = k.coluna_id
          cross join lateral (select lower(trim(translate(col.nome, 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
                                                                    'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'))) as nome_coluna) x
         where col.quadro_id = q.id
      ) c;

    update listas_tarefas
       set proximo_numero = coalesce((select max(numero) from tarefas where lista_id = q.id), 0) + 1
     where id = q.id;
  end loop;
end $$;
