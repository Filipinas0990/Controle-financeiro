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
const CANAL_SESSOES = 'cf_sessoes';   // id da sessão apagada (022_sessoes.sql)
const BATIMENTO_MS = 25_000; // comentário vazio para proxies não fecharem a conexão ociosa

export function criarCentralDeEventos({ bancoUrl }, log) {
  const abasPorUsuario = new Map(); // user_id -> Set<ServerResponse>
  const abasPorSessao = new Map();  // id da sessão -> Set<ServerResponse>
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
      if (msg.channel === CANAL_SESSOES) {
        // end() dispara o 'close', que tira a aba dos dois mapas.
        for (const r of [...(abasPorSessao.get(msg.payload) ?? [])]) { enviar(r, 'sessao_encerrada', {}); r.end(); }
        return;
      }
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
      await novo.query(`listen ${CANAL_SESSOES}`);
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

    /** Liga uma aba (resposta HTTP já sequestrada) ao usuário e à sessão. */
    assinar(userId, resposta, sessaoId) {
      const ligacoes = [[abasPorUsuario, userId], [abasPorSessao, sessaoId]];
      for (const [mapa, chave] of ligacoes) {
        if (!mapa.has(chave)) mapa.set(chave, new Set());
        mapa.get(chave).add(resposta);
      }
      enviar(resposta, 'pronto', {});
      return () => {
        for (const [mapa, chave] of ligacoes) {
          const abas = mapa.get(chave);
          if (!abas) continue;
          abas.delete(resposta);
          if (!abas.size) mapa.delete(chave);
        }
      };
    },

    get conectado() { return cliente != null; },

    async encerrar() {
      encerrando = true;
      clearInterval(batimento);
      clearTimeout(timerReconexao);
      for (const abas of abasPorUsuario.values()) for (const r of abas) r.end();
      abasPorUsuario.clear();
      abasPorSessao.clear();
      if (cliente) await cliente.end().catch(() => {});
    },
  };
}
