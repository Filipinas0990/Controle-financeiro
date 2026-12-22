import pg from 'pg';

/* ------------------------------------------------------------------ *
 *  Tempo real: Postgres LISTEN/NOTIFY → Server-Sent Events
 *
 *  Cada réplica da API mantém UMA conexão dedicada ouvindo o canal
 *  cf_mudancas. Os gatilhos do banco avisam ali o id do usuário que
 *  mudou algo; a réplica repassa só para as abas abertas desse usuário.
 *
 *  Como o aviso sai do banco, funciona com qualquer número de réplicas:
 *  uma escrita feita na réplica A chega às abas ligadas na réplica B.
 * ------------------------------------------------------------------ */

const CANAL = 'cf_mudancas';
const BATIMENTO_MS = 25_000; // comentário vazio para proxies não fecharem a conexão ociosa

export function criarCentralDeEventos({ bancoUrl }, log) {
  const abasPorUsuario = new Map(); // user_id -> Set<ServerResponse>
  let cliente = null;
  let encerrando = false;
  let espera = 1_000;
  let timerReconexao = null;

  function enviar(resposta, evento, dados) {
    resposta.write(`event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`);
  }

  async function conectar() {
    if (encerrando) return;
    const novo = new pg.Client({ connectionString: bancoUrl });
    novo.on('notification', msg => {
      const abas = abasPorUsuario.get(msg.payload);
      if (abas) for (const resposta of abas) enviar(resposta, 'mudanca', {});
    });
    novo.on('error', erro => {
      log.warn({ err: erro }, 'Conexão de tempo real caiu; reconectando');
      novo.end().catch(() => {});
      if (cliente === novo) cliente = null;
      agendarReconexao();
    });
    try {
      await novo.connect();
      await novo.query(`listen ${CANAL}`);
      cliente = novo;
      espera = 1_000;
      // O que mudou enquanto a conexão estava caída não foi avisado:
      // manda as abas recarregarem por garantia.
      for (const abas of abasPorUsuario.values()) for (const r of abas) enviar(r, 'mudanca', {});
    } catch (erro) {
      log.warn({ err: erro }, 'Não deu para ouvir o canal de tempo real; tentando de novo');
      novo.end().catch(() => {});
      agendarReconexao();
    }
  }

  function agendarReconexao() {
    if (encerrando || timerReconexao) return;
    timerReconexao = setTimeout(() => { timerReconexao = null; conectar(); }, espera);
    espera = Math.min(espera * 2, 30_000);
  }

  const batimento = setInterval(() => {
    for (const abas of abasPorUsuario.values()) for (const r of abas) r.write(': ping\n\n');
  }, BATIMENTO_MS);
  batimento.unref();

  return {
    iniciar: conectar,

    /** Liga uma aba (resposta HTTP já sequestrada) ao usuário. */
    assinar(userId, resposta) {
      if (!abasPorUsuario.has(userId)) abasPorUsuario.set(userId, new Set());
      abasPorUsuario.get(userId).add(resposta);
      enviar(resposta, 'pronto', {});
      return () => {
        const abas = abasPorUsuario.get(userId);
        if (!abas) return;
        abas.delete(resposta);
        if (!abas.size) abasPorUsuario.delete(userId);
      };
    },

    get conectado() { return cliente != null; },

    async encerrar() {
      encerrando = true;
      clearInterval(batimento);
      clearTimeout(timerReconexao);
      for (const abas of abasPorUsuario.values()) for (const r of abas) r.end();
      abasPorUsuario.clear();
      if (cliente) await cliente.end().catch(() => {});
    },
  };
}
