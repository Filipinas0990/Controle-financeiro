import { semAcento, capitalizar } from './formato.js';
import { estado } from './estado.js';

/* ------------------------------------------------------------------ *
 *  Categorias
 *
 *  As prontas ficam aqui (CATEGORIAS). O que a pessoa mudou vem do banco
 *  em estado.categorias (migracoes/007_categorias.sql): as criadas e os
 *  ajustes nas prontas (nome, cor, ícone, palavras, escondida). As funções
 *  categoriasDe / infoCategoria / sugerirCategoria juntam as duas fontes;
 *  o resto do app só usa essas funções.
 *
 *  A ordem das cores é fixa e validada para daltonismo (pares vizinhos
 *  distinguíveis). A cor acompanha a categoria, nunca a posição no ranking.
 *  O que fica de fora vai para "Outros", em cinza.
 * ------------------------------------------------------------------ */

import { P, COR_NEUTRA, ICONE_CATEGORIA, ICONE_PADRAO, CATEGORIAS } from "../../../backend/src/compartilhado/categorias-prontas.js";

export { COR_NEUTRA, CATEGORIAS };
export const COR_SEM_CATEG  = '#8f9386';
// Par receitas/despesas: séries 1 e 2 do tema, que passam juntas no teste de daltonismo.
export const COR_RECEITA    = 'var(--color-serie-1)';
export const COR_DESPESA    = 'var(--color-serie-2)';


const SEM_CATEGORIA = { id: '', rotulo: 'Sem categoria', cor: COR_SEM_CATEG, palavras: [], icone: ICONE_PADRAO };

/** Cores que dá para escolher para uma categoria: a paleta e o cinza. */
export const CORES_CATEGORIA = [...P, COR_NEUTRA];

/** Ícones que dá para escolher (os das prontas e alguns a mais). */
export const ICONES_CATEGORIA = [...new Set([
  ...Object.values(ICONE_CATEGORIA), ICONE_PADRAO,
  'presente', 'pata', 'aviao', 'cafe', 'celular', 'ferramenta', 'bebe', 'porquinho',
])];

/* Cores da paleta antiga guardadas no banco: viram a equivalente de hoje, que
   aparece bem nos dois temas. Cor que não estava na paleta fica como está. */
const COR_NOVA = {
  '#0047ba': '#3f7fe0', '#ec7a3c': '#d9692b', '#38bdf8': '#0e9fae', '#e0a100': '#b08400',
  '#7a5ce6': '#8a6ee8', '#9f1239': '#c4415f', '#e0609a': '#d4508f',
};
const corAtual = cor => COR_NOVA[cor] ?? cor;

const normalizar = texto => semAcento(String(texto ?? '')).toLowerCase().replace(/\s+/g, ' ').trim();
// Palavras do nome (3+ letras); no plural, vale também o singular ("Vendas" → vendas, venda).
const palavrasDoNome = rotulo => normalizar(rotulo).split(/[^a-z0-9]+/).filter(p => p.length >= 3)
  .flatMap(p => (p.length >= 4 && p.endsWith('s') ? [p, p.slice(0, -1)] : [p]));

/* Lista juntada de um (contexto, tipo), com cache: só é refeita quando
   estado.categorias troca (cada carga traz um array novo). */
let cache = { origem: null, listas: new Map() };

function juntar(contexto, tipo) {
  if (cache.origem !== estado.categorias) cache = { origem: estado.categorias, listas: new Map() };
  const chave = `${contexto}|${tipo}`;
  if (cache.listas.has(chave)) return cache.listas.get(chave);

  const linhas = (estado.categorias || []).filter(l => l.tipo === tipo);
  const ajustes = new Map(linhas.filter(l => !l.propria).map(l => [l.codigo, l]));
  const prontas = (CATEGORIAS[contexto]?.[tipo] || []).map((c) => {
    const a = ajustes.get(c.id);
    // Pronta renomeada passa a ser sugerida também pelo nome novo; intacta, como sempre foi.
    const renomeada = !!a?.rotulo && a.rotulo !== c.rotulo;
    const proprias = [...(a?.palavras || []), ...(renomeada ? palavrasDoNome(a.rotulo) : [])];
    return {
      ...c,
      rotulo:    a?.rotulo || c.rotulo,
      cor:       corAtual(a?.cor) || c.cor,
      icone:     a?.icone || c.icone,
      palavras:  [...c.palavras, ...proprias],
      palavrasProprias: proprias,
      pronta:    true,
      escondida: c.id !== 'outros' && !!a?.escondida,
    };
  });
  const criadas = linhas
    .filter(l => l.propria)
    .sort((a, b) => String(a.criado_em).localeCompare(String(b.criado_em)))
    .map((l) => {
      const proprias = [...(l.palavras || []), ...palavrasDoNome(l.rotulo)];
      return {
        id: l.codigo, rotulo: l.rotulo, cor: corAtual(l.cor), icone: l.icone,
        palavras: proprias, palavrasProprias: proprias,
        pronta: false, escondida: false,
      };
    });
  const lista = [...prontas.filter(c => c.id !== 'outros'), ...criadas, ...prontas.filter(c => c.id === 'outros')];
  cache.listas.set(chave, lista);
  return lista;
}

/** Categorias de um tipo, na ordem: prontas, criadas, "Outros". Sem as escondidas, a não ser que peça. */
export function categoriasDe(contexto, tipo, { escondidas = false } = {}) {
  const lista = juntar(contexto, tipo);
  return escondidas ? lista : lista.filter(c => !c.escondida);
}

/** Nome, cor e ícone de uma categoria, inclusive escondida (lançamentos antigos). */
export function infoCategoria(id, contexto, tipo) {
  if (!id) return SEM_CATEGORIA;
  const achar = lista => lista.find(c => c.id === id);
  return achar(juntar(contexto, tipo))
      || achar([...juntar(contexto, 'saida'), ...juntar(contexto, 'entrada')])
      || { id, rotulo: capitalizar(id), cor: COR_NEUTRA, palavras: [], icone: ICONE_PADRAO };
}

/**
 * Sugere a categoria pela descrição ("Supermercado" → Alimentação). Só entre as visíveis.
 * Primeiro as palavras da pessoa (das criadas e as acrescentadas às prontas), depois as
 * das prontas: quem cria "Mercado" quer que "Mercado Extra" vá para ela, não para Alimentação.
 */
export function sugerirCategoria(descricao, contexto, tipo) {
  const texto = ` ${semAcento(String(descricao).toLowerCase())} `;
  if (texto.trim().length < 3) return null;
  const casa = p => texto.includes(` ${p}`);
  const visiveis = categoriasDe(contexto, tipo);
  return (visiveis.find(c => c.palavrasProprias?.some(casa)) || visiveis.find(c => c.palavras.some(casa)))?.id || null;
}

/** A própria categoria, se ela ainda está visível no tipo; senão '' (apagada ou escondida). */
export function categoriaValida(categoria, contexto, tipo) {
  return categoria && categoriasDe(contexto, tipo).some(c => c.id === categoria) ? categoria : '';
}

/** A versão original de uma pronta (para "Voltar ao original"), ou null se não for pronta. */
export function categoriaPronta(contexto, tipo, id) {
  return CATEGORIAS[contexto]?.[tipo]?.find(c => c.id === id) || null;
}

/** Já existe outra categoria do tipo com esse nome? (sem diferenciar maiúsculas e acentos; conta as escondidas) */
export function nomeRepetido(rotulo, contexto, tipo, idAtual = null) {
  const alvo = normalizar(rotulo);
  return juntar(contexto, tipo).some(c => c.id !== idAtual && normalizar(c.rotulo) === alvo);
}

/** Código de uma categoria criada: igual ao da API (backend/src/rotas/categorias.js). Usado na demonstração. */
export function gerarCodigo(rotulo, usados) {
  const slug = semAcento(String(rotulo)).toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 30).replace(/-+$/, '') || 'categoria';
  const base = `c-${slug}`;
  if (!usados.has(base)) return base;
  for (let n = 2; ; n++) {
    const codigo = `${base}-${n}`;
    if (!usados.has(codigo)) return codigo;
  }
}
