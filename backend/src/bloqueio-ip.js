/* ------------------------------------------------------------------ *
 *  Bloqueio de IP por excesso de tentativas
 *
 *  As rotas sensíveis dizem a ação no config da rota:
 *    { config: { vigia: 'entrar' | 'trocar_senha' | 'criar_conta' } }
 *  Cada pedido delas conta uma tentativa do IP, mesmo as recusadas. Passou
 *  do máximo na janela, o IP fica bloqueado em TODA a API por um tempo
 *  (429 ip_bloqueado), antes de qualquer outra coisa: nem a senha chega a
 *  ser conferida (o bcrypt é o que mais pesa no servidor).
 *
 *  Contagem e bloqueio ficam no banco (migracoes/017_bloqueio_de_ip.sql):
 *  valem para todas as réplicas e continuam depois de um deploy. Cada
 *  réplica guarda uma cópia dos bloqueios na memória, relida a cada 30 s:
 *  conferir não custa uma consulta por pedido.
 *
 *  O próprio servidor (127.0.0.1) nunca é bloqueado: é de onde vem o
 *  healthcheck do balanceador. De fora não dá para se passar por ele: o
 *  nginx troca o X-Forwarded-For pelo IP de verdade (deploy/nginx.conf).
 *
 *  Se o banco falhar, o pedido segue sem contar: o bloqueio protege, mas
 *  não pode derrubar o app.
 *
 *  Liberar um IP antes da hora (no servidor, em api/; as réplicas soltam em até 30 s):
 *    docker compose exec db psql -U financeiro -c "delete from ips_bloqueados where ip = '1.2.3.4'"
 * ------------------------------------------------------------------ */

export const REGRAS = {
  entrar:       { max: 10, janelaMin: 15, bloqueioMin: 60 },        // 10 logins em 15 min → 1 h
  trocar_senha: { max: 10, janelaMin: 15, bloqueioMin: 60 },        // 10 trocas em 15 min → 1 h
  criar_conta:  { max: 10, janelaMin: 60, bloqueioMin: 24 * 60 },   // 10 contas em 1 h → 24 h
};

const RELER_MS = 30_000;
const LIMPAR_A_CADA = 20;   // releituras (~10 min): apaga o que venceu há mais de um dia

const doServidor = ip => /^(127\.|::1$|::ffff:127\.)/.test(ip);

/** "45 minutos", "1 hora", "24 horas" */
function tempoRestante(ms) {
  const minutos = Math.max(1, Math.ceil(ms / 60_000));
  if (minutos < 60) return `${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}`;
  const horas = Math.ceil(minutos / 60);
  return `${horas} ${horas === 1 ? 'hora' : 'horas'}`;
}

export function criarBloqueioDeIp({ pool, log }) {
  let bloqueados = new Map();   // ip → fim do bloqueio (ms)
  let releituras = 0;
  let timer = null;

  async function reler() {
    try {
      const { rows } = await pool.query('select ip, ate from ips_bloqueados where ate > now()');
      bloqueados = new Map(rows.map(r => [r.ip, new Date(r.ate).getTime()]));
      if (++releituras % LIMPAR_A_CADA === 0) {
        await pool.query("delete from ips_bloqueados where ate < now() - interval '1 day'");
        await pool.query("delete from tentativas_ip where inicio < now() - interval '1 day'");
      }
    } catch (falha) {
      log.warn({ erro: falha?.message }, 'Não deu para reler os IPs bloqueados');
    }
  }

  /** Fim do bloqueio (ms) se o IP está bloqueado agora; senão null. */
  function bloqueadoAte(ip) {
    const ate = bloqueados.get(ip);
    if (!ate) return null;
    if (ate > Date.now()) return ate;
    bloqueados.delete(ip);
    return null;
  }

  /** Conta uma tentativa; passou do máximo, bloqueia e devolve o fim do bloqueio (ms). */
  async function contar(ip, acao) {
    const regra = REGRAS[acao];
    // Janela fixa por IP e ação: venceu a janela, a contagem recomeça do 1.
    const { rows: [linha] } = await pool.query(
      `insert into tentativas_ip as t (ip, acao) values ($1, $2)
       on conflict (ip, acao) do update set
         inicio = case when t.inicio < now() - make_interval(mins => $3) then now() else t.inicio end,
         total  = case when t.inicio < now() - make_interval(mins => $3) then 1 else t.total + 1 end
       returning total`, [ip, acao, regra.janelaMin]);
    if (!(linha?.total > regra.max)) return null;

    const { rows: [bloqueio] } = await pool.query(
      `insert into ips_bloqueados (ip, ate, motivo) values ($1, now() + make_interval(mins => $2), $3)
       on conflict (ip) do update set ate = greatest(ips_bloqueados.ate, excluded.ate), motivo = excluded.motivo
       returning ate`, [ip, regra.bloqueioMin, acao]);
    await pool.query('delete from tentativas_ip where ip = $1 and acao = $2', [ip, acao]);
    const ate = bloqueio ? new Date(bloqueio.ate).getTime() : Date.now() + regra.bloqueioMin * 60_000;
    bloqueados.set(ip, ate);
    return ate;
  }

  return {
    bloqueadoAte,
    contar,
    async iniciar() {
      await reler();
      timer = setInterval(reler, RELER_MS);
      timer.unref();
    },
    parar() {
      clearInterval(timer);
    },
  };
}

/** Liga o bloqueio na app raiz: chame antes de registrar as rotas. */
export function instalarBloqueioDeIp(app, { pool }) {
  const bloqueio = criarBloqueioDeIp({ pool, log: app.log });

  app.addHook('onRequest', async (request, reply) => {
    const { ip } = request;
    if (doServidor(ip)) return;
    let ate = bloqueio.bloqueadoAte(ip);
    const acao = request.routeOptions?.config?.vigia;
    if (!ate && REGRAS[acao]) {
      ate = await bloqueio.contar(ip, acao).catch(falha => {
        request.log.warn({ erro: falha?.message }, 'Não deu para contar a tentativa do IP');
        return null;
      });
      if (ate) request.log.warn({ ip, acao, ate: new Date(ate).toISOString() }, 'IP bloqueado por excesso de tentativas');
    }
    if (!ate) return;
    const restante = ate - Date.now();
    return reply.code(429).header('Retry-After', String(Math.ceil(restante / 1000))).send({
      erro: `Muitas tentativas deste endereço: por segurança, ele foi bloqueado. Tente de novo em ${tempoRestante(restante)}.`,
      codigo: 'ip_bloqueado',
    });
  });

  app.addHook('onReady', bloqueio.iniciar);
  app.addHook('onClose', async () => bloqueio.parar());
  return bloqueio;
}
