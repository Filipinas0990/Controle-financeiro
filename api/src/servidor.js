import { lerConfig } from './config.js';
import { criarPool } from './banco.js';
import { migrar } from './migrar.js';
import { criarCentralDeEventos } from './eventos.js';
import { construirApp } from './app.js';

/* ------------------------------------------------------------------ *
 *  Ponto de entrada: migra o banco, sobe o HTTP e encerra com calma
 * ------------------------------------------------------------------ */

const config = lerConfig();
const pool = criarPool(config);

// O Postgres pode demorar a aceitar conexões quando o container acabou
// de subir: tenta algumas vezes antes de desistir.
async function esperarBanco(log, tentativas = 30) {
  for (let i = 1; ; i++) {
    try {
      await pool.query('select 1');
      return;
    } catch (erro) {
      if (i >= tentativas) throw erro;
      log.warn(`Banco indisponível (${erro.code || erro.message}); tentativa ${i}/${tentativas}`);
      await new Promise(r => setTimeout(r, 1_000));
    }
  }
}

let app;
try {
  const centralLog = { warn: (...a) => (app ? app.log.warn(...a) : console.warn(...a)) };
  const central = criarCentralDeEventos(config, centralLog);
  app = await construirApp({ config, pool, central });

  await esperarBanco(app.log);
  await migrar(pool, app.log);
  await central.iniciar();
  await app.listen({ port: config.porta, host: config.host });
} catch (erro) {
  console.error('Não foi possível iniciar a API:', erro);
  await pool.end().catch(() => {});
  process.exit(1);
}

// docker stop manda SIGTERM: termina os pedidos em andamento e sai.
let encerrando = false;
for (const sinal of ['SIGTERM', 'SIGINT']) {
  process.on(sinal, async () => {
    if (encerrando) return;
    encerrando = true;
    app.log.info(`${sinal} recebido: encerrando`);
    const forcar = setTimeout(() => process.exit(1), 10_000);
    forcar.unref();
    try {
      await app.close();
      await pool.end();
      process.exit(0);
    } catch (erro) {
      app.log.error({ err: erro }, 'Falha ao encerrar');
      process.exit(1);
    }
  });
}
