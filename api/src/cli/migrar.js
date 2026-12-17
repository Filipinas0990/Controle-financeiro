import { lerConfigBanco } from '../config.js';
import { criarPool } from '../banco.js';
import { migrar } from '../migrar.js';

/* npm run migrar: aplica as migrações sem subir a API. */

const pool = criarPool(lerConfigBanco());
try {
  await migrar(pool, { info: msg => console.log(msg) });
} catch (erro) {
  console.error(erro.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
