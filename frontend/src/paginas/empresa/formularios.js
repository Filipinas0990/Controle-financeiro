import { CARGOS, PAGAMENTOS } from '@compartilhado/empresa.js';
import { estado } from '../../lib/estado.js';
import { gravar } from '../../lib/empresa.js';
import { hojeIso } from '../../lib/datas.js';
import { abrirModal, confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';

/* ------------------------------------------------------------------ *
 *  Cadastros da empresa: cada função abre a janela de criar ou editar
 * ------------------------------------------------------------------ */

const ATIVO = [['sim', 'Sim'], ['', 'Não']];
const opcoesLojas = (vazio, atual) => [['', vazio], ...estado.empresa.lojas.filter(l => l.ativa || l.id === atual).map(l => [l.id, l.nome])];

/** Abre o formulário de um cadastro da API. `preparar` ajusta os dados antes de enviar. */
function cadastro({ caminho, atual, nome, titulo, campos, inicial, info, preparar = d => d }) {
  abrirModal('formulario', {
    titulo, campos, info, inicial: atual ?? inicial,
    aoSalvar: async (dados) => {
      await gravar(atual ? 'PATCH' : 'POST', atual ? `${caminho}/${atual.id}` : caminho, preparar(dados));
      toast('Salvo.');
    },
    aoApagar: atual && (async () => {
      if (!await confirmar({ titulo: `Apagar ${nome}?`, mensagem: 'Não dá para desfazer.', botao: 'Apagar' })) return false;
      await gravar('DELETE', `${caminho}/${atual.id}`);
      toast('Apagado.');
      return true;
    }),
  });
}

export const abrirLoja = loja => cadastro({
  caminho: '/lojas', atual: loja && { ...loja, ativa: loja.ativa ? 'sim' : '' }, nome: `a loja ${loja?.nome}`,
  titulo: loja ? 'Editar loja' : 'Nova loja', inicial: { ativa: 'sim' },
  campos: [
    { nome: 'nome', rotulo: 'Nome', obrigatorio: true, inteiro: true, max: 60, exemplo: 'Loja Centro' },
    { nome: 'cidade', rotulo: 'Cidade', max: 60 },
    { nome: 'ativa', rotulo: 'Aberta', tipo: 'escolha', opcoes: ATIVO },
  ],
  preparar: d => ({ ...d, ativa: d.ativa === 'sim' }),
});

export const abrirPessoa = p => cadastro({
  caminho: '/equipe', atual: p && { ...p, ativo: p.ativo ? 'sim' : '', admissao: p.admissao?.slice(0, 10) }, nome: p?.nome,
  titulo: p ? 'Editar pessoa' : 'Nova pessoa', inicial: { cargo: 'vendedor', comissao_de: 'proprias', ativo: 'sim' },
  info: 'Mudar a comissão ou a meta recalcula também os meses passados. Feche e imprima a folha antes de mudar.',
  campos: [
    { nome: 'nome', rotulo: 'Nome', obrigatorio: true, inteiro: true, max: 80, dica: 'igual ao do PDV' },
    { nome: 'cargo', rotulo: 'Cargo', tipo: 'escolha', opcoes: Object.entries(CARGOS) },
    { nome: 'loja_id', rotulo: 'Loja', tipo: 'escolha', opcoes: opcoesLojas('Todas as lojas', p?.loja_id) },
    { nome: 'salario', rotulo: 'Salário fixo', tipo: 'moeda', vazio: 0 },
    { nome: 'comissao_pct', rotulo: 'Comissão (%)', tipo: 'numero', vazio: 0, max: 100 },
    { nome: 'comissao_de', rotulo: 'Comissão sobre', tipo: 'escolha', opcoes: [['proprias', 'As próprias vendas'], ['loja', 'Toda a venda da loja']] },
    { nome: 'admissao', rotulo: 'Admissão', tipo: 'data', dica: 'para o 13º' },
    { nome: 'meta', rotulo: 'Meta do mês', tipo: 'moeda', zeroNulo: true },
    { nome: 'bonus', rotulo: 'Bônus ao bater a meta', tipo: 'moeda', vazio: 0 },
    { nome: 'ativo', rotulo: 'Trabalha hoje', tipo: 'escolha', opcoes: ATIVO },
  ],
  preparar: d => ({ ...d, ativo: d.ativo === 'sim' }),
});

export const abrirCliente = c => cadastro({
  caminho: '/clientes', atual: c, nome: c?.nome, titulo: c ? 'Editar cliente' : 'Novo cliente',
  campos: [
    { nome: 'nome', rotulo: 'Nome', obrigatorio: true, inteiro: true },
    { nome: 'documento', rotulo: 'CPF ou CNPJ', max: 30 },
    { nome: 'telefone', rotulo: 'Telefone', max: 30 },
    { nome: 'email', rotulo: 'E-mail', max: 160 },
    { nome: 'cidade', rotulo: 'Cidade', max: 60 },
    { nome: 'observacao', rotulo: 'Observação', tipo: 'longo', inteiro: true },
  ],
});

/** clientes: a lista já carregada pela página, para o campo de escolha. */
export const abrirVenda = (v, clientes = []) => cadastro({
  caminho: '/vendas', atual: v && { ...v, data: v.data.slice(0, 10) }, nome: 'esta venda', titulo: v ? 'Editar venda' : 'Nova venda',
  inicial: { data: hojeIso(), pagamento: 'pix', situacao: 'concluida' },
  campos: [
    { nome: 'valor', rotulo: 'Valor', tipo: 'moeda', obrigatorio: true },
    { nome: 'data', rotulo: 'Data', tipo: 'data', obrigatorio: true },
    { nome: 'loja_id', rotulo: 'Loja', tipo: 'escolha', opcoes: opcoesLojas('Sem loja', v?.loja_id) },
    { nome: 'vendedor_id', rotulo: 'Quem vendeu', tipo: 'escolha', opcoes: [['', 'Sem vendedor'], ...estado.empresa.equipe.filter(p => p.ativo || p.id === v?.vendedor_id).map(p => [p.id, p.nome])] },
    { nome: 'cliente_id', rotulo: 'Cliente', tipo: 'escolha', opcoes: [['', 'Sem cliente'], ...clientes.map(c => [c.id, c.nome])] },
    { nome: 'pagamento', rotulo: 'Pagamento', tipo: 'escolha', opcoes: Object.entries(PAGAMENTOS) },
    { nome: 'situacao', rotulo: 'Situação', tipo: 'escolha', opcoes: [['concluida', 'Concluída'], ['cancelada', 'Cancelada']] },
    { nome: 'descricao', rotulo: 'Descrição', inteiro: true, max: 200 },
  ],
});

export const abrirIntegracao = () => abrirModal('formulario', {
  titulo: 'Conectar um PDV', botao: 'Gerar token',
  campos: [
    { nome: 'nome', rotulo: 'Nome', obrigatorio: true, max: 60, exemplo: 'Caixa da loja Centro' },
    { nome: 'loja_id', rotulo: 'Loja', tipo: 'escolha', opcoes: opcoesLojas('Vem na venda') },
  ],
  aoSalvar: async (dados) => {
    const r = await gravar('POST', '/integracoes-pdv', dados);
    abrirModal('token-pdv', { nome: r.nome, token: r.token });
  },
});
