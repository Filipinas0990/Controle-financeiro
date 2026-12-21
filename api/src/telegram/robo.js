import { emTransacao } from '../banco.js';
import { categoriasParaIa as categoriasParaIaReal } from '../categorias-conta.js';
import { registrarUso } from '../uso-ia.js';
import { iaDaConta } from '../chave-ia.js';
import { transcrever } from '../voz.js';
import { montarResumo, escapar, proximaConta, confirmacaoLancado, confirmacaoDescartado } from './resumo.js';
import { textoDoPdf, SenhaPdf, PdfSemTexto } from './pdf.js';

/* ------------------------------------------------------------------ *
 *  O robô do Telegram: a segunda porta do Assistente IA
 *
 *  Um robô para todos os usuários. Cada conversa privada é ligada a uma
 *  ou mais contas (pessoal e empresa da mesma pessoa), uma delas ativa;
 *  tudo é feito com o user_id da conta ligada, nunca com algo da mensagem.
 *
 *  Texto, foto, PDF (com ou sem senha), CSV e áudio viram uma mensagem
 *  para o mesmo núcleo do app (responder), e a resposta volta como um
 *  resumo com botões. ✅ grava pelo mesmo caminho do app (lancarProposta).
 *  Arquivos são lidos na memória e descartados; só o file_id fica, para
 *  refazer a mensagem noutra conta ("Trocar").
 * ------------------------------------------------------------------ */

const MAX_IMAGEM = 4 * 1024 * 1024;       // imagem mandada como arquivo (o servidor não reduz)
const MAX_ARQUIVO = 20 * 1024 * 1024;     // limite do Telegram para robôs baixarem
const MAX_VOZ_S = 300;
const MAX_POR_HORA = 60;
const MAX_CONTAS = 5;
const MAX_ECO = 600;               // transcrição mostrada de volta
const MAX_TEXTO_IA = 1500;         // texto da IA junto de um cartão
const MAX_TEXTO_CONVERSA = 3000;   // resposta sem cartão (perguntas ao consultor)
const LIMITE_TELEGRAM = 4096;      // tamanho máximo de uma mensagem
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

const ONDE_CONECTAR = '<b>Assistente IA → Conectar Telegram</b>';
const TXT = {
  conecte: `Oi! Conecte pelo app para usar este robô: ${ONDE_CONECTAR}.`,
  ajuda: 'Mande uma <b>foto</b> (nota, cupom, comprovante), o <b>PDF</b> da fatura ou do extrato, um <b>áudio</b> '
    + 'ou um texto como "gastei 45 no mercado". Eu preparo os lançamentos e você confirma com um toque.\n\n'
    + '/espaco troca entre suas contas · /desconectar desconecta a conta atual',
  linkVencido: `Este link venceu ou já foi usado. Gere outro no app: ${ONDE_CONECTAR}.`,
  cincoContas: `Esta conversa já tem ${MAX_CONTAS} contas conectadas.`,
  formato: 'Por aqui eu entendo texto, foto, PDF, CSV e áudio.',
  ofx: 'Arquivo OFX se importa de graça no app: <b>Transações → Importar extrato</b>.',
  imagemGrande: 'Essa imagem é grande demais como arquivo. Mande como foto (o Telegram já reduz) ou o PDF.',
  arquivoGrande: 'Arquivo grande demais (o máximo é 20 MB).',
  pdfSemTexto: 'Esse PDF não tem texto (parece escaneado). Mande as páginas como <b>foto</b>.',
  pedeSenha: 'Este PDF tem senha. Mande a senha numa mensagem (eu apago ela em seguida). Bancos costumam usar parte do CPF. Para desistir, mande /cancelar.',
  cancelado: 'Cancelado. Pode mandar outra coisa.',
  nadaPendente: 'Não havia nada esperando.',
  grandeDemais: 'Pronto! A resposta ficou grande demais para mostrar aqui. Confira no app (✏️ Revisar no app).',
  senhaErrada: 'Senha incorreta. Tente de novo.',
  naoApagou: 'Não consegui apagar a mensagem com a senha. Apague você, por segurança.',
  vozLonga: 'Áudio de até 5 minutos, por favor.',
  vozVazia: 'Não entendi o áudio. Pode mandar de novo ou escrever?',
  ritmo: 'Muitas mensagens em pouco tempo. Espere um pouco e tente de novo.',
  erro: 'Não consegui agora. Tente de novo em instantes.',
  fechado: 'Este cartão já foi lançado, descartado ou corrigido.',
  naoEDaqui: 'Este cartão não é desta conversa.',
  semOriginal: 'Não achei a mensagem original. Mande de novo, por favor.',
};

const rotuloTipo = tipo => (tipo === 'empresa' ? 'Empresa' : 'Pessoal');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const encurtar = (texto, n) => (texto.length > n ? `${texto.slice(0, n - 1)}…` : texto);

/** Texto de arquivo: UTF-8 ou, se não for, Latin-1 (o padrão dos bancos antigos). */
function decodificar(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { return new TextDecoder('latin1').decode(buffer); }
}

/** O que a mensagem traz: { entrada: { texto, arquivo? } } ou { recado } quando não dá para usar. */
function entradaDe(msg) {
  const texto = String(msg.text ?? msg.caption ?? '').trim();
  if (msg.photo?.length) {
    const maior = msg.photo.at(-1);
    return { entrada: { texto, arquivo: { file_id: maior.file_id, tipo: 'imagem', nome: 'foto.jpg', mime: 'image/jpeg' } } };
  }
  if (msg.voice || msg.audio) {
    const a = msg.voice ?? msg.audio;
    if ((a.duration ?? 0) > MAX_VOZ_S) return { recado: TXT.vozLonga };
    return { entrada: { texto, arquivo: { file_id: a.file_id, tipo: 'voz', nome: a.file_name || 'audio.ogg' } } };
  }
  if (msg.document) {
    const d = msg.document;
    const nome = String(d.file_name || 'arquivo').slice(0, 120);
    const mime = String(d.mime_type || '');
    const baixo = nome.toLowerCase();
    if ((d.file_size ?? 0) > MAX_ARQUIVO) return { recado: TXT.arquivoGrande };
    if (/\.(ofx|qfx)$/.test(baixo)) return { recado: TXT.ofx };
    if (mime === 'application/pdf' || baixo.endsWith('.pdf')) return { entrada: { texto, arquivo: { file_id: d.file_id, tipo: 'pdf', nome } } };
    if (mime.startsWith('image/')) {
      if ((d.file_size ?? 0) > MAX_IMAGEM) return { recado: TXT.imagemGrande };
      if (!/^image\/(jpeg|png|webp)$/.test(mime)) return { recado: TXT.formato };
      return { entrada: { texto, arquivo: { file_id: d.file_id, tipo: 'imagem', nome, mime } } };
    }
    if (/\.(csv|txt|tsv)$/.test(baixo) || mime.startsWith('text/')) return { entrada: { texto, arquivo: { file_id: d.file_id, tipo: 'texto', nome } } };
    return { recado: TXT.formato };
  }
  if (texto) return { entrada: { texto } };
  return { recado: TXT.formato };
}

export function criarRobo({ pool, config, log, telegram, responder, lancarProposta, categoriasParaIa = categoriasParaIaReal, urlApp = null }) {
  async function enviar(chatId, html, botoes) {
    try {
      return await telegram.enviar(chatId, html, botoes);
    } catch (falha) {
      log.warn({ erro: falha.message }, 'Falha ao enviar mensagem no Telegram');
      return null;
    }
  }
  const responderBotao = (id, texto) => telegram.responderBotao(id, texto).catch(() => {});
  const editar = (chatId, msgId, html) => telegram.editar(chatId, msgId, html, []).catch(() => {});

  /** Contas ligadas à conversa: [{ userId, ativa, tipo, rotulo }] (rótulo com o nome se dois do mesmo tipo). */
  async function contasDaConversa(chatId) {
    const { rows } = await pool.query(
      `select v.user_id, v.ativo, u.tipo, u.nome from telegram_vinculos v
         join usuarios u on u.id = v.user_id
        where v.chat_id = $1 order by v.criado_em`, [chatId]);
    const porTipo = tipo => rows.filter(r => r.tipo === tipo).length;
    return rows.map(r => ({
      userId: r.user_id, ativa: r.ativo, tipo: r.tipo,
      rotulo: porTipo(r.tipo) > 1 ? `${rotuloTipo(r.tipo)} (${r.nome})` : rotuloTipo(r.tipo),
    }));
  }
  const ativaDe = contas => contas.find(c => c.ativa) ?? contas[0] ?? null;

  // Numa transação: o primeiro update trava as linhas da conversa, então trocas ao mesmo tempo
  // esperam a vez e o índice de "uma ativa por conversa" nunca é violado.
  async function ativar(chatId, userId) {
    await emTransacao(pool, async (cliente) => {
      await cliente.query('update telegram_vinculos set ativo = false where chat_id = $1', [chatId]);
      await cliente.query('update telegram_vinculos set ativo = true where chat_id = $1 and user_id = $2', [chatId, userId]);
    });
  }

  function mensagemDeErro(falha) {
    if (falha?.codigo && falha.message && (falha.statusCode < 500 || /^(ia_|voz_|limite_ia)/.test(falha.codigo))) return escapar(falha.message);
    log.error({ erro: falha?.message }, 'Robô do Telegram falhou');
    return TXT.erro;
  }

  /** Lê o anexo, manda ao núcleo e responde com o resumo. */
  async function processar(conta, contas, chatId, entrada, { senha } = {}) {
    telegram.digitando(chatId).catch(() => {});
    const pulso = setInterval(() => telegram.digitando(chatId).catch(() => {}), 4000);
    try {
      const pedido = { texto: entrada.texto || undefined, imagens: [], textoAnexo: undefined, anexos: [] };
      const arq = entrada.arquivo ?? null;
      let eco = '';
      if (arq?.tipo === 'imagem') {
        const buf = await telegram.baixar(arq.file_id);
        if (buf.length > MAX_IMAGEM) return await enviar(chatId, TXT.imagemGrande);
        pedido.imagens = [`data:${arq.mime || 'image/jpeg'};base64,${buf.toString('base64')}`];
        pedido.anexos = [{ tipo: 'imagem', nome: arq.nome }];
      } else if (arq?.tipo === 'pdf') {
        const buf = await telegram.baixar(arq.file_id);
        try {
          const { texto, paginas } = await textoDoPdf(buf, senha);
          pedido.textoAnexo = texto.slice(0, 150_000);
          pedido.anexos = [{ tipo: 'pdf', nome: arq.nome, paginas }];
        } catch (falha) {
          if (falha instanceof SenhaPdf) {
            await pool.query(
              `insert into telegram_pendencias (chat_id, file_id, nome, texto, expira_em)
               values ($1, $2, $3, $4, now() + interval '10 minutes')
               on conflict (chat_id) do update set file_id = excluded.file_id, nome = excluded.nome,
                 texto = excluded.texto, expira_em = excluded.expira_em`,
              [chatId, arq.file_id, arq.nome, entrada.texto || '']);
            return await enviar(chatId, falha.errada ? TXT.senhaErrada : TXT.pedeSenha);
          }
          if (falha instanceof PdfSemTexto) return await enviar(chatId, TXT.pdfSemTexto);
          throw falha;
        }
      } else if (arq?.tipo === 'texto') {
        const buf = await telegram.baixar(arq.file_id);
        pedido.textoAnexo = decodificar(buf).slice(0, 150_000);
        pedido.anexos = [{ tipo: 'texto', nome: arq.nome }];
      } else if (arq?.tipo === 'voz') {
        const ia = await iaDaConta(pool, config, conta.userId);   // chave da própria conta + limite do mês
        const buf = await telegram.baixar(arq.file_id);
        const { texto, custoUsd } = await transcrever(ia, buf, arq.nome);
        await registrarUso(pool, conta.userId, 'voz', custoUsd);
        if (!texto) return await enviar(chatId, TXT.vozVazia);
        pedido.texto = [entrada.texto, texto].filter(Boolean).join('\n');
        eco = `🎤 <i>${escapar(encurtar(texto, MAX_ECO))}</i>\n\n`;
      }
      if (!pedido.texto && !pedido.imagens.length && !pedido.textoAnexo) return await enviar(chatId, TXT.formato);

      const r = await responder({
        pool, config, log, userId: conta.userId, ...pedido, origem: 'telegram',
        telegram: { texto: entrada.texto || '', arquivo: arq ? { file_id: arq.file_id, tipo: arq.tipo, nome: arq.nome, mime: arq.mime } : null },
      });
      const resposta = r.mensagens[1];
      const cats = resposta.proposta ? await categoriasParaIa(pool, conta.userId) : null;
      const rotuloCategoria = (id, tipo) => cats?.[tipo]?.find(c => c.id === id)?.rotulo;
      const { html, botoes } = montarResumo({ ...resposta, texto: encurtar(String(resposta.texto ?? ''), resposta.proposta ? MAX_TEXTO_IA : MAX_TEXTO_CONVERSA) }, {
        rotuloCategoria, urlApp, contas: contas.map(c => ({ ...c, ativa: c.userId === conta.userId })),
      });
      const final = eco + html;
      return await enviar(chatId, final.length > LIMITE_TELEGRAM ? TXT.grandeDemais : final, botoes);
    } catch (falha) {
      return enviar(chatId, mensagemDeErro(falha));
    } finally {
      clearInterval(pulso);
    }
  }

  async function comandoStart(msg, codigo) {
    const chatId = msg.chat.id;
    if (!codigo) return enviar(chatId, (await contasDaConversa(chatId)).length ? TXT.ajuda : TXT.conecte);
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(codigo)) return enviar(chatId, TXT.linkVencido);
    const contas = await contasDaConversa(chatId);
    const nome = msg.from?.username ? `@${msg.from.username}` : (msg.from?.first_name || null);
    let usado;
    try {
      usado = await emTransacao(pool, async (cliente) => {
        const { rows: [linha] } = await cliente.query(
          'delete from telegram_codigos where codigo = $1 and expira_em > now() returning user_id', [codigo]);
        if (!linha) return null;
        if (contas.length >= MAX_CONTAS && !contas.some(c => c.userId === linha.user_id)) {
          throw Object.assign(new Error('cinco contas'), { cincoContas: true });   // desfaz: o link continua valendo
        }
        await cliente.query('update telegram_vinculos set ativo = false where chat_id = $1', [chatId]);
        await cliente.query(
          `insert into telegram_vinculos (user_id, chat_id, nome, ativo) values ($1, $2, $3, true)
           on conflict (user_id) do update set chat_id = excluded.chat_id, nome = excluded.nome, ativo = true`,
          [linha.user_id, chatId, nome]);
        return linha;
      });
    } catch (falha) {
      if (falha.cincoContas) return enviar(chatId, TXT.cincoContas);
      throw falha;
    }
    if (!usado) return enviar(chatId, TXT.linkVencido);
    const { rows: [usuario] } = await pool.query('select tipo, nome from usuarios where id = $1', [usado.user_id]);
    const total = new Set([...contas.map(c => c.userId), usado.user_id]).size;
    const mais = total > 1 ? `\n\nVocê tem ${total} contas nesta conversa; agora estou lançando nesta. Use /espaco para trocar.` : '';
    return enviar(chatId, `Pronto, ${escapar(msg.from?.first_name || 'tudo certo')}! Conta <b>${rotuloTipo(usuario?.tipo)}</b> conectada.${mais}\n\n${TXT.ajuda}`);
  }

  async function comandoEspaco(chatId, contas, conta) {
    if (contas.length < 2) {
      return enviar(chatId, `Só há uma conta nesta conversa (<b>${escapar(conta.rotulo)}</b>). Para lançar também na outra, conecte pelo app dela: ${ONDE_CONECTAR}.`);
    }
    const proxima = proximaConta(contas, conta.userId);
    await ativar(chatId, proxima.userId);
    return enviar(chatId, `Agora estou lançando na conta <b>${escapar(proxima.rotulo)}</b>.`);
  }

  async function comandoDesconectar(chatId, contas, conta) {
    await pool.query('delete from telegram_vinculos where user_id = $1 and chat_id = $2', [conta.userId, chatId]);
    const restante = contas.find(c => c.userId !== conta.userId);
    if (restante) await ativar(chatId, restante.userId);
    return enviar(chatId, `Conta <b>${escapar(conta.rotulo)}</b> desconectada.${restante ? ` Agora estou lançando na conta <b>${escapar(restante.rotulo)}</b>.` : ''}`);
  }

  async function passouDoRitmo(userId) {
    const { rows: [linha] } = await pool.query(
      `select count(*)::int as total from mensagens
        where user_id = $1 and origem = 'telegram' and papel = 'usuario' and criado_em > now() - interval '1 hour'`, [userId]);
    return Number(linha?.total) >= MAX_POR_HORA;
  }

  async function usarSenha(msg, pendencia, conta, contas) {
    const chatId = msg.chat.id;
    await pool.query('delete from telegram_pendencias where chat_id = $1', [chatId]);
    await telegram.apagar(chatId, msg.message_id).catch(() => enviar(chatId, TXT.naoApagou));
    return processar(conta, contas, chatId,
      { texto: pendencia.texto, arquivo: { file_id: pendencia.file_id, tipo: 'pdf', nome: pendencia.nome } },
      { senha: String(msg.text) });
  }

  async function tratarBotao(cb) {
    const m = new RegExp(`^([ldt]):(${UUID})$`, 'i').exec(String(cb.data ?? ''));
    const chatId = cb.message?.chat?.id;
    const msgId = cb.message?.message_id;
    if (!m || !chatId) return responderBotao(cb.id);
    const [, acao, mensagemId] = m;

    const contas = await contasDaConversa(chatId);
    const ids = contas.map(c => c.userId);
    const { rows: [dono] } = ids.length
      ? await pool.query('select user_id from mensagens where id = $1 and user_id = any($2::uuid[]) and proposta is not null', [mensagemId, ids])
      : { rows: [] };
    if (!dono) return responderBotao(cb.id, TXT.naoEDaqui);
    const userId = dono.user_id;
    const fechar = async () => {
      await responderBotao(cb.id, TXT.fechado);
      await editar(chatId, msgId, `${escapar(cb.message?.text ?? '')}\n\n<i>Cartão já fechado.</i>`);
    };

    try {
      if (acao === 'l') {
        const r = await lancarProposta({ pool, userId, mensagemId, origem: 'telegram' });
        await responderBotao(cb.id, 'Lançado!');
        return await editar(chatId, msgId, confirmacaoLancado(r.mensagem?.proposta?.itens ?? [], Math.random, r.lancados));
      }
      const descartar = () => pool.query(
        `update mensagens set proposta = proposta || '{"estado":"descartada"}'::jsonb
          where id = $1 and user_id = $2 and proposta->>'estado' = 'aberta' returning id`, [mensagemId, userId]);
      if (acao === 'd') {
        const { rows } = await descartar();
        if (!rows.length) return await fechar();
        await responderBotao(cb.id);
        return await editar(chatId, msgId, confirmacaoDescartado());
      }
      // Trocar de conta: descarta aqui e refaz a mesma mensagem na outra conta.
      if (contas.length < 2) return await responderBotao(cb.id, 'Só há uma conta nesta conversa.');
      const outra = proximaConta(contas, userId);
      const { rows } = await descartar();
      if (!rows.length) return await fechar();
      const { rows: [ref] } = await pool.query(
        `select telegram, texto from mensagens
          where conversa_id = (select conversa_id from mensagens where id = $1)
            and papel = 'usuario' and ordem < (select ordem from mensagens where id = $1)
          order by ordem desc limit 1`, [mensagemId]);
      await ativar(chatId, outra.userId);
      await responderBotao(cb.id, `Refazendo na conta ${outra.rotulo}…`);
      await editar(chatId, msgId, `↔️ Refeito na conta <b>${escapar(outra.rotulo)}</b>.`);
      const original = ref?.telegram;
      if (!original) return await enviar(chatId, TXT.semOriginal);
      return await processar(outra, contas, chatId, { texto: original.texto || '', arquivo: original.arquivo || null });
    } catch (falha) {
      if (falha?.codigo === 'proposta_fechada') return fechar();
      log.error({ erro: falha?.message }, 'Botão do Telegram falhou');
      return responderBotao(cb.id, TXT.erro);
    }
  }

  async function tratarAviso(aviso) {
    if (aviso?.callback_query) return tratarBotao(aviso.callback_query);
    const msg = aviso?.message;
    if (!msg?.chat || msg.chat.type !== 'private') return null;
    const chatId = msg.chat.id;
    const texto = String(msg.text ?? '').trim();

    if (/^\/start\b/.test(texto)) return comandoStart(msg, texto.replace(/^\/start(@\w+)?/, '').trim());
    const contas = await contasDaConversa(chatId);
    const conta = ativaDe(contas);
    if (!conta) return enviar(chatId, TXT.conecte);
    if (/^\/(ajuda|help)\b/.test(texto)) return enviar(chatId, TXT.ajuda);
    if (/^\/espaco\b/.test(texto)) return comandoEspaco(chatId, contas, conta);
    if (/^\/desconectar\b/.test(texto)) return comandoDesconectar(chatId, contas, conta);
    if (/^\/cancelar\b/.test(texto)) {
      const { rowCount } = await pool.query('delete from telegram_pendencias where chat_id = $1', [chatId]);
      return enviar(chatId, rowCount ? TXT.cancelado : TXT.nadaPendente);
    }
    if (texto.startsWith('/')) return enviar(chatId, TXT.ajuda);
    if (await passouDoRitmo(conta.userId)) return enviar(chatId, TXT.ritmo);

    if (msg.text) {
      const { rows: [pendencia] } = await pool.query(
        'select chat_id, file_id, nome, texto from telegram_pendencias where chat_id = $1 and expira_em > now()', [chatId]);
      if (pendencia) return usarSenha(msg, pendencia, conta, contas);
    }
    const { entrada, recado } = entradaDe(msg);
    if (recado) return enviar(chatId, recado);
    return processar(conta, contas, chatId, entrada);
  }

  /** Nada fica sem resposta: erro em qualquer etapa vira "Não consegui agora" (ou responde o botão). */
  async function tratar(aviso) {
    try {
      return await tratarAviso(aviso);
    } catch (falha) {
      log.error({ erro: falha?.message }, 'Robô do Telegram falhou');
      if (aviso?.callback_query) return responderBotao(aviso.callback_query.id, TXT.erro);
      const chat = aviso?.message?.chat;
      if (chat?.type === 'private') return enviar(chat.id, TXT.erro);
      return null;
    }
  }

  return { tratar };
}
