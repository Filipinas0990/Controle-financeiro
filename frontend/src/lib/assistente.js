import { api } from './api.js';
import { estado } from './estado.js';
import { criarLoja } from './loja.js';
import { recarregar } from './carga.js';
import { traduzirErro } from './erros.js';
import { pareceOfx } from './ofx.js';
import { tipoDoArquivo, reduzirImagem, lerTexto, categoriasParaIa, MAX_IMAGENS } from './extrato.js';

/* ------------------------------------------------------------------ *
 *  Assistente IA (o chat da página #/assistente)
 *
 *  A conversa fica no banco (/api/v1/assistente). Fotos e PDFs são
 *  preparados aqui, como na importação de extrato (foto reduzida, texto
 *  do PDF), e vão só na mensagem em que foram enviados: o servidor guarda
 *  apenas o nome do arquivo.
 *
 *  A IA só propõe. Quem grava é lancarProposta(), pela mesma rota da
 *  importação (meses, histórico de atividades e tempo real continuam
 *  funcionando), depois que a pessoa toca em "Lançar".
 * ------------------------------------------------------------------ */

export const MAX_TEXTO = 4_000;
const MAX_TEXTO_ANEXO = 150_000;
const MAX_ARQUIVO = 25 * 1024 * 1024;

export const ACEITOS_CHAT = 'image/*,.pdf,.csv,.txt,.tsv,.ofx,.qfx';

const INICIAL = {
  usuarioId:  null,
  carregado:  false,
  erroCarga:  '',
  enviando:   false,
  conversaId: null,
  mensagens:  [],   // { id, papel, texto, anexos, proposta, custo_usd, criado_em, provisoria? }
};

/** Estado do chat: continua ao trocar de página e voltar. */
export const chat = criarLoja(INICIAL);

/** OFX não passa pela IA: a importação lê de graça. */
export class ArquivoOfx extends Error {
  constructor() {
    super('Arquivo OFX é lido de graça, sem IA, em "Importar extrato".');
    this.name = 'ArquivoOfx';
  }
}

const trocarMensagem = (id, fn) =>
  chat.definir(c => ({ ...c, mensagens: c.mensagens.map(m => (m.id === id ? fn(m) : m)) }));

const comEstado = (m, estadoProposta, extra = {}) =>
  (m.proposta ? { ...m, proposta: { ...m.proposta, estado: estadoProposta, ...extra } } : m);

/** Lê a conversa aberta (ao abrir a página). */
export async function carregarConversa() {
  const usuarioId = estado.usuario?.id ?? null;
  if (chat.ler().usuarioId !== usuarioId) chat.definir({ ...INICIAL, usuarioId });
  if (estado.demo) {
    chat.definir(c => ({ ...c, carregado: true }));
    return;
  }
  try {
    const r = await api('/assistente/conversa');
    chat.definir(c => ({
      ...c,
      carregado:  true,
      erroCarga:  '',
      conversaId: r.conversa?.id ?? null,
      // Com uma mensagem a caminho, a lista local está mais nova que a do servidor.
      mensagens:  c.enviando ? c.mensagens : r.mensagens,
    }));
  } catch (falha) {
    chat.definir(c => ({ ...c, carregado: true, erroCarga: traduzirErro(falha) }));
  }
}

const nomeCurto = nome => (nome.length > 120 ? `${nome.slice(0, 80)}…${nome.slice(-30)}` : nome);

/**
 * Arquivos escolhidos → { imagens, textoAnexo, anexos }.
 * Fotos (várias), um PDF ou um CSV/TXT. PDF com senha lança SenhaPdf
 * (lib/pdf.js): chame de novo com { senha }. OFX lança ArquivoOfx.
 */
export async function prepararArquivos(arquivos, { senha } = {}) {
  const imagens = [];
  const anexos = [];
  let textoAnexo = '';
  if (arquivos.filter(a => tipoDoArquivo(a) !== 'imagem').length > 1) {
    throw new Error('Mande um PDF ou planilha por vez (fotos podem ir várias juntas).');
  }
  for (const arquivo of arquivos) {
    const tipo = tipoDoArquivo(arquivo);
    if (!tipo) throw new Error(`Formato não aceito: "${arquivo.name}". Use foto (JPG, PNG), PDF ou CSV.`);
    if (tipo === 'ofx') throw new ArquivoOfx();
    if (arquivo.size > MAX_ARQUIVO) throw new Error(`"${arquivo.name}" é grande demais (máximo 25 MB).`);
    if (tipo === 'imagem') {
      imagens.push(await reduzirImagem(arquivo));
      anexos.push({ tipo: 'imagem', nome: nomeCurto(arquivo.name || 'imagem') });
    } else if (tipo === 'pdf') {
      const { extrairPdf } = await import('./pdf.js');
      const bytes = new Uint8Array(await arquivo.arrayBuffer());
      const lido = await extrairPdf(bytes, { senha, maxImagens: MAX_IMAGENS });
      textoAnexo = lido.texto;
      imagens.push(...lido.imagens);
      anexos.push({ tipo: 'pdf', nome: nomeCurto(arquivo.name), paginas: lido.paginas });
    } else {
      const texto = await lerTexto(arquivo);
      if (pareceOfx(texto)) throw new ArquivoOfx();
      textoAnexo = texto;
      anexos.push({ tipo: 'texto', nome: nomeCurto(arquivo.name) });
    }
  }
  if (imagens.length > MAX_IMAGENS) throw new Error(`Mande até ${MAX_IMAGENS} imagens (ou páginas escaneadas) por vez.`);
  textoAnexo = textoAnexo.trim();
  if (textoAnexo.length > MAX_TEXTO_ANEXO) {
    throw new Error('O arquivo é grande demais para ler de uma vez. Divida em partes menores (por mês, por exemplo).');
  }
  return { imagens, anexos, textoAnexo };
}

/**
 * Manda a mensagem (texto e/ou arquivos) e acrescenta a resposta à conversa.
 * A mensagem aparece na hora; se der erro, some e o erro sobe para a tela,
 * que mantém o texto na caixa para tentar de novo.
 */
export async function enviarMensagem({ texto = '', arquivos = [], senha } = {}) {
  if (estado.demo) throw new Error('Na demonstração o assistente fica desligado. Entre na sua conta para usar.');
  const limpo = texto.trim();
  if (limpo.length > MAX_TEXTO) throw new Error(`A mensagem passou de ${MAX_TEXTO.toLocaleString('pt-BR')} caracteres. Encurte um pouco.`);
  const preparado = arquivos.length ? await prepararArquivos(arquivos, { senha }) : { imagens: [], anexos: [], textoAnexo: '' };
  if (!limpo && !preparado.imagens.length && !preparado.textoAnexo) {
    throw new Error(arquivos.length ? 'Não encontrei nada para ler neste arquivo.' : 'Escreva uma mensagem.');
  }

  const corpo = { categorias: categoriasParaIa(estado.contexto) };
  if (limpo) corpo.texto = limpo;
  if (preparado.textoAnexo) corpo.textoAnexo = preparado.textoAnexo;
  if (preparado.imagens.length) corpo.imagens = preparado.imagens;
  if (preparado.anexos.length) corpo.anexos = preparado.anexos;

  const provisoria = { id: `provisoria-${Date.now()}`, papel: 'usuario', texto: limpo, anexos: preparado.anexos, provisoria: true };
  chat.definir(c => ({ ...c, enviando: true, mensagens: [...c.mensagens, provisoria] }));
  try {
    const r = await api('/assistente/mensagens', { metodo: 'POST', corpo });
    chat.definir((c) => {
      // A conversa esfriou (horas sem mensagem) e o servidor abriu outra: a tela começa limpa.
      const outra = c.conversaId && c.conversaId !== r.conversa.id;
      return {
        ...c,
        enviando:   false,
        conversaId: r.conversa.id,
        mensagens:  [
          ...(outra ? [] : c.mensagens.filter(m => m !== provisoria).map(m => (m.id === r.substituida ? comEstado(m, 'substituida') : m))),
          ...r.mensagens,
        ],
      };
    });
  } catch (falha) {
    chat.definir(c => ({ ...c, enviando: false, mensagens: c.mensagens.filter(m => m !== provisoria) }));
    throw falha;
  }
}

/** Só os campos que a API guarda na proposta. Ação (tarefa, treino…): o servidor usa a guardada; vai só o marcado. */
const itemParaApi = ({ chave, acao, data, descricao, valor, tipo, categoria, status, marcado }) => (acao
  ? { chave, acao, marcado: !!marcado }
  : { chave, data, descricao, valor, tipo, categoria: categoria || '', status: status === 'pendente' ? 'pendente' : 'pago', marcado: !!marcado });

/** O cartão mudou no servidor (outra aba, por exemplo): relê a conversa. */
async function seFechado(falha) {
  if (falha?.codigo === 'proposta_fechada' || falha?.codigo === 'proposta_inexistente') {
    await carregarConversa();
    throw new Error('Este cartão já tinha sido lançado, descartado ou corrigido. A conversa foi atualizada.');
  }
  throw falha;
}

/**
 * Lança os itens marcados (já com as edições do cartão) e marca o cartão
 * como lançado. Devolve quantos entraram.
 */
export async function lancarProposta(mensagem, itens) {
  const marcados = itens.filter(i => i.marcado);
  if (!marcados.length) return 0;

  // Antes de gravar, confere se o cartão ainda está aberto (duas abas, um clique duplo…).
  const atual = chat.ler().mensagens.find(m => m.id === mensagem.id);
  if (atual?.proposta?.estado !== 'aberta') throw new Error('Este cartão já foi fechado.');

  // O servidor grava os itens e fecha o cartão numa transação só (o mesmo caminho do Telegram).
  let r;
  try {
    r = await api(`/assistente/propostas/${mensagem.id}/lancamentos`, { metodo: 'POST', corpo: { itens: itens.map(itemParaApi) } });
  } catch (falha) {
    await seFechado(falha);
  }
  trocarMensagem(mensagem.id, () => r.mensagem);
  await recarregar().catch(e => console.warn('Falha ao recarregar:', e));
  return r.lancados;
}

export async function descartarProposta(mensagem) {
  try {
    const salva = await api(`/assistente/propostas/${mensagem.id}`, { metodo: 'PATCH', corpo: { estado: 'descartada' } });
    trocarMensagem(mensagem.id, () => salva);
  } catch (falha) {
    await seFechado(falha);
  }
}

/** Encerra a conversa aberta; a próxima mensagem começa outra. */
export async function novaConversa() {
  if (!estado.demo) await api('/assistente/conversa', { metodo: 'DELETE' });
  chat.definir(c => ({ ...c, conversaId: null, mensagens: [], erroCarga: '' }));
}

/** Há cartão esperando confirmação? (para avisar antes de começar outra conversa) */
export const temPropostaAberta = () => chat.ler().mensagens.some(m => m.proposta?.estado === 'aberta');

/* ---------- Uso de IA do mês e Telegram ---------- */

const dolar = v => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatarTokens = v => Number(v || 0).toLocaleString('pt-BR');

const NOMES_JANELA = {
  five_hour: '5h',
  seven_day: '7d',
  seven_day_sonnet: '7d Sonnet',
  seven_day_opus: '7d Opus',
};

export const nomeJanelaCota = chave => NOMES_JANELA[chave] ?? chave.replace(/_/g, ' ');

/** Lista ordenada de janelas de cota [{ id, rotulo, usadoPct, restantePct, renovaEm }]. */
export function janelasDeCota(cota) {
  const mapa = cota?.janelas;
  if (!mapa || typeof mapa !== 'object') return [];
  const ordem = ['five_hour', 'seven_day', 'seven_day_sonnet', 'seven_day_opus'];
  return Object.entries(mapa)
    .filter(([, d]) => d && Number.isFinite(Number(d.restantePct)))
    .sort(([a], [b]) => {
      const ia = ordem.indexOf(a);
      const ib = ordem.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    })
    .map(([id, d]) => ({
      id,
      rotulo: nomeJanelaCota(id),
      usadoPct: Math.max(0, Math.min(100, Number(d.usadoPct) || 0)),
      restantePct: Math.max(0, Math.min(100, Number(d.restantePct) || 0)),
      renovaEm: d.renovaEm || null,
    }));
}

/**
 * Texto curto do uso:
 * - Claude CLI: "12.450 tokens este mês · faltam 51% (5h) · 89% (7d)"
 * - API key:    "US$ 0,42 de US$ 3,00 este mês" (ou sem limite: "US$ 0,42 este mês")
 */
export function textoUso(gastoOuUso, limiteUsd) {
  if (gastoOuUso && typeof gastoOuUso === 'object') {
    const uso = gastoOuUso;
    if (uso.modo === 'cli') {
      const tokens = `${formatarTokens(uso.tokensMes)} tokens este mês`;
      const janelas = janelasDeCota(uso.cota);
      if (!janelas.length) return tokens;
      const resto = janelas.map(j => `${j.restantePct}% (${j.rotulo})`).join(' · ');
      return `${tokens} · faltam ${resto}`;
    }
    return textoUso(uso.gastoUsd, uso.limiteUsd);
  }
  return limiteUsd > 0 ? `US$ ${dolar(gastoOuUso)} de US$ ${dolar(limiteUsd)} este mês` : `US$ ${dolar(gastoOuUso)} este mês`;
}

/** { provedor, modo, gastoUsd, limiteUsd, tokensMes, cota } da conta neste mês. */
export const usoDoMes = () => api('/assistente/uso');

/** { ligado, conectado: { nome } | null, robo } */
export const statusTelegram = () => api('/telegram/vinculo');

/** { link, validadeMinutos }: link de uso único para abrir o robô já conectando a conta. */
export const conectarTelegram = senha => api('/telegram/vinculo', { metodo: 'POST', corpo: { senha_atual: senha } });

export const desconectarTelegram = () => api('/telegram/vinculo', { metodo: 'DELETE' });
