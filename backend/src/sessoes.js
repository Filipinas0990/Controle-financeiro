import { createHash, randomBytes } from 'node:crypto';
import { emTransacao } from './banco.js';

/* ------------------------------------------------------------------ *
 *  Sessões guardadas no banco (migracoes/022_sessoes.sql)
 *
 *  O cookie é "<id da sessão>.<código aleatório>"; o banco guarda só o hash
 *  do código. Apagou a linha, o cookie deixa de valer no pedido seguinte.
 *
 *  O código troca a cada 15 min de uso. Quem aparece com um código que já
 *  foi trocado tem uma cópia do cookie: a sessão cai para os dois lados.
 *  Duas folgas evitam derrubar quem não tem culpa:
 *    - CARENCIA_S: pedidos que saíram juntos chegam com o código anterior;
 *    - confirmada: enquanto ninguém usou o código novo, o anterior vale (a
 *      resposta que levava o cookie novo pode ter se perdido na rede).
 *
 *  Cai também depois de `diasParada` sem uso e, com ou sem uso, em 30 dias.
 * ------------------------------------------------------------------ */

export const TROCAR_APOS_MIN = 15;
export const CARENCIA_S = 60;
export const MAXIMO_DIAS = 30;

const FORMATO = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/;
const novoCodigo = () => randomBytes(32).toString('base64url');
const resumo = codigo => createHash('sha256').update(codigo).digest('hex');

function abrirCookie(cookie) {
  const [, id, codigo] = FORMATO.exec(cookie ?? '') ?? [];
  return id ? { id, hash: resumo(codigo) } : null;
}

/** User-Agent → "Chrome · Linux": o bastante para a pessoa reconhecer o aparelho. */
export function nomeDoAparelho(ua = '') {
  const achar = lista => lista.find(([padrao]) => padrao.test(ua))?.[1];
  const navegador = achar([
    [/Edg(A|iOS)?\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser\//, 'Samsung Internet'],
    [/Firefox\/|FxiOS\//, 'Firefox'], [/Chrome\/|CriOS\//, 'Chrome'], [/Safari\//, 'Safari'],
  ]) ?? 'Navegador desconhecido';
  const sistema = achar([
    [/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'],
    [/Windows/, 'Windows'], [/Mac OS X/, 'Mac'], [/CrOS/, 'ChromeOS'], [/Linux/, 'Linux'],
  ]);
  return sistema ? `${navegador} · ${sistema}` : navegador;
}

export function criarSessoes({ pool, diasParada = 7 }) {
  async function inserir(banco, userId, aparelho, venceEm = null) {
    const codigo = novoCodigo();
    const { rows: [s] } = await banco.query(
      `insert into sessoes (user_id, hash_atual, aparelho, vence_em)
       values ($1, $2, $3, coalesce($4::timestamptz, now() + make_interval(days => $5)))
       returning id, vence_em`, [userId, resumo(codigo), aparelho, venceEm, MAXIMO_DIAS]);
    return { id: s.id, cookie: `${s.id}.${codigo}`, venceEm: s.vence_em };
  }

  /** Entrou com a senha: sessão nova. Aproveita para limpar as vencidas. */
  async function abrir(userId, aparelho) {
    await pool.query(
      'delete from sessoes where vence_em < now() or usada_em < now() - make_interval(days => $1)', [diasParada]);
    return inserir(pool, userId, aparelho);
  }

  /**
   * Confere o cookie. → null (não vale) ou { id, userId, venceEm, copia, cookieNovo }.
   * Com `trocar: false` o código não muda (rotas que não conseguem devolver cookie).
   */
  async function conferir(cookie, { trocar = true } = {}) {
    const lido = abrirCookie(cookie);
    if (!lido) return null;
    const { rows: [s] } = await pool.query(
      `select id, user_id, hash_atual, hash_anterior, confirmada, vence_em,
              trocada_em < now() - make_interval(mins => $2) as velha,
              trocada_em < now() - make_interval(secs => $3) as fora_da_carencia
         from sessoes
        where id = $1 and vence_em > now() and usada_em > now() - make_interval(days => $4)`,
      [lido.id, TROCAR_APOS_MIN, CARENCIA_S, diasParada]);
    if (!s) return null;

    const sessao = { id: s.id, userId: s.user_id, venceEm: s.vence_em };
    const ehAtual = lido.hash === s.hash_atual;
    const ehAnterior = !ehAtual && lido.hash === s.hash_anterior;

    if (!ehAtual && !(ehAnterior && (!s.confirmada || !s.fora_da_carencia))) {
      await pool.query('delete from sessoes where id = $1', [s.id]);
      return { ...sessao, copia: true };
    }
    if (ehAtual && !s.confirmada) {
      await pool.query(
        'update sessoes set confirmada = true, usada_em = now() where id = $1 and hash_atual = $2', [s.id, lido.hash]);
    }
    const hora = ehAtual ? s.velha : s.fora_da_carencia;   // anterior ainda em uso: o código novo se perdeu
    if (!trocar || !hora) return sessao;

    // Vários pedidos juntos: só um troca (o where não acha mais a linha para os outros).
    const codigo = novoCodigo();
    const { rowCount } = await pool.query(
      `update sessoes set hash_atual = $3, hash_anterior = $2, confirmada = false, trocada_em = now(), usada_em = now()
        where id = $1 and ${ehAtual ? 'hash_atual = $2' : 'hash_anterior = $2 and not confirmada'}
          and trocada_em < now() - make_interval(secs => $4)`,
      [s.id, lido.hash, resumo(codigo), CARENCIA_S]);
    return rowCount ? { ...sessao, cookieNovo: `${s.id}.${codigo}` } : sessao;
  }

  /**
   * Derruba TODAS e abre outra para este navegador. A atual também precisa
   * cair: uma cópia do cookie usa a mesma sessão. O prazo de 30 dias só
   * recomeça quando a pessoa acabou de provar a senha (sem `venceEm`).
   */
  async function derrubarOutras(banco, userId, aparelho, venceEm) {
    await banco.query('delete from sessoes where user_id = $1', [userId]);
    return inserir(banco, userId, aparelho, venceEm);
  }

  return {
    abrir,
    conferir,
    derrubarOutras,
    sairDasOutras: (userId, aparelho, venceEm) => emTransacao(pool, b => derrubarOutras(b, userId, aparelho, venceEm)),

    /** Sair: só com um código que ainda vale (não basta saber o id). */
    async sair(cookie) {
      const lido = abrirCookie(cookie);
      if (lido) await pool.query('delete from sessoes where id = $1 and $2 in (hash_atual, hash_anterior)', [lido.id, lido.hash]);
    },

    async derrubar(userId, id) {
      const { rowCount } = await pool.query('delete from sessoes where id = $1 and user_id = $2', [id, userId]);
      return rowCount > 0;
    },

    async listar(userId) {
      const { rows } = await pool.query(
        `select id, aparelho, criada_em, usada_em from sessoes
          where user_id = $1 and vence_em > now() and usada_em > now() - make_interval(days => $2)
          order by usada_em desc`, [userId, diasParada]);
      return rows;
    },
  };
}
