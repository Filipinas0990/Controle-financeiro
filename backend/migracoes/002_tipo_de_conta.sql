-- ============================================================================
--  002: cada conta é pessoal ou de empresa
--
--  usuarios.tipo diz qual espaço a conta usa: 'pessoal' (finanças da pessoa)
--  ou 'empresa' (finanças do negócio). O login lê o tipo e abre direto o
--  espaço certo. A coluna não aceita ficar vazia e não tem valor padrão:
--  quem cria a conta precisa dizer o tipo (npm run criar-usuario).
--
--  Os meses (e, com eles, os lançamentos e o histórico) ficam sempre no
--  espaço do tipo da conta: a chave estrangeira composta garante isso no
--  próprio banco. Trocar o tipo da conta leva os meses junto (on update cascade).
-- ============================================================================

-- O padrão só preenche as contas que já existiam e sai em seguida.
alter table usuarios
  add column tipo text not null default 'pessoal'
  constraint usuarios_tipo_valido check (tipo in ('pessoal', 'empresa'));
alter table usuarios alter column tipo drop default;

-- Conta antiga que só tinha meses da empresa vira conta de empresa.
update usuarios u set tipo = 'empresa'
 where exists     (select 1 from meses m where m.user_id = u.id and m.contexto = 'empresa')
   and not exists (select 1 from meses m where m.user_id = u.id and m.contexto = 'pessoal');

-- Conta antiga com meses nos dois espaços não cabe num tipo só. Em vez de
-- misturar ou apagar dados, a migração para aqui e explica o porquê.
do $$
declare
  conta text;
begin
  select u.email into conta
    from usuarios u
   where exists (select 1 from meses m where m.user_id = u.id and m.contexto <> u.tipo)
   limit 1;
  if conta is not null then
    raise exception 'A conta % tem meses nos espaços pessoal e empresa, e agora cada conta tem um tipo só.', conta
      using hint = 'Deixe os meses dessa conta num espaço só (apagando os do outro ou passando para outra conta) e suba a API de novo.';
  end if;
end
$$;

alter table usuarios add constraint usuarios_id_tipo_unico unique (id, tipo);

-- O espaço do mês vem sempre da conta (a API preenche). Sem padrão, um insert
-- que esquecer o espaço falha em vez de cair no espaço errado.
alter table meses alter column contexto drop default;
alter table meses
  add constraint meses_no_espaco_da_conta
  foreign key (user_id, contexto) references usuarios (id, tipo)
  on update cascade on delete cascade;
