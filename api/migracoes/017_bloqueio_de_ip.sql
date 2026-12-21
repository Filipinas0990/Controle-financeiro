-- Bloqueio de IP por excesso de tentativas (api/src/bloqueio-ip.js).
-- Fica no banco, e não na memória: vale para todas as réplicas e
-- continua valendo depois de um deploy.

-- Quantas vezes o IP tentou cada ação na janela atual (uma linha por IP e ação).
create table if not exists tentativas_ip (
  ip     text        not null,
  acao   text        not null,
  inicio timestamptz not null default now(),
  total  integer     not null default 1,
  primary key (ip, acao)
);

-- IP bloqueado até "ate". Para liberar antes: delete from ips_bloqueados where ip = '1.2.3.4';
create table if not exists ips_bloqueados (
  ip        text        primary key,
  ate       timestamptz not null,
  motivo    text        not null,
  criado_em timestamptz not null default now()
);
