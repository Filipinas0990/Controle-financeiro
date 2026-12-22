import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

/* ------------------------------------------------------------------ *
 *  Migrações
 *
 *  Roda, em ordem, os arquivos .sql de api/migracoes que ainda não
 *  rodaram. Cada arquivo roda numa transação: ou entra inteiro, ou nada.
 *
 *  Com várias réplicas subindo ao mesmo tempo, o advisory lock faz uma
 *  esperar a outra: só uma aplica, as demais encontram tudo pronto.
 * ------------------------------------------------------------------ */

const PASTA = fileURLToPath(new URL('../migracoes/', import.meta.url));
const TRAVA = 4815162342; // número qualquer, fixo: identifica a trava das migrações

export async function migrar(pool, log = console) {
  const cliente = await pool.connect();
  try {
    await cliente.query('select pg_advisory_lock($1)', [TRAVA]);
    await cliente.query(`
      create table if not exists schema_migracoes (
        nome        text primary key,
        aplicada_em timestamptz not null default now()
      )`);
    const { rows } = await cliente.query('select nome from schema_migracoes');
    const feitas = new Set(rows.map(r => r.nome));

    const arquivos = (await readdir(PASTA)).filter(a => a.endsWith('.sql')).sort();
    let aplicadas = 0;
    for (const arquivo of arquivos) {
      if (feitas.has(arquivo)) continue;
      const sql = await readFile(path.join(PASTA, arquivo), 'utf8');
      try {
        await cliente.query('begin');
        await cliente.query(sql);
        await cliente.query('insert into schema_migracoes (nome) values ($1)', [arquivo]);
        await cliente.query('commit');
      } catch (erro) {
        await cliente.query('rollback').catch(() => {});
        const dica = erro.hint ? ` ${erro.hint}` : '';
        throw new Error(`Falha na migração ${arquivo}: ${erro.message}${dica}`, { cause: erro });
      }
      log.info(`Migração aplicada: ${arquivo}`);
      aplicadas += 1;
    }
    if (!aplicadas) log.info('Banco em dia: nenhuma migração pendente.');
  } finally {
    await cliente.query('select pg_advisory_unlock($1)', [TRAVA]).catch(() => {});
    cliente.release();
  }
}
