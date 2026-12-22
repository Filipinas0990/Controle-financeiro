-- Áreas que a pessoa tirou do menu (ids de api/src/compartilhado/areas.js).
-- null = ainda não escolheu: o app pergunta uma vez, no primeiro acesso.
alter table usuarios add column if not exists areas_ocultas text[]
  check (areas_ocultas is null or cardinality(areas_ocultas) <= 50);
