import { estado } from '../../lib/estado.js';
import { doContexto, valorEfetivo } from '../../lib/calculos.js';
import { infoCategoria } from '../../lib/categorias.js';
import { plural } from '../../lib/formato.js';
import { rotuloMes, chaveDoIso } from '../../lib/datas.js';
import { toast } from '../../lib/toasts.js';
import { recortar, todosOsMeses } from './dados.js';

/* ------------------------------------------------------------------ *
 *  CSV — separador ";" e vírgula decimal: o Excel em português abre direto
 * ------------------------------------------------------------------ */

export function exportarCsv() {
  const { atual } = recortar(todosOsMeses());
  if (!atual.length) { toast('Não há lançamentos no período para exportar.', 'erro'); return; }
  const de = atual[0].chave, ate = atual[atual.length - 1].chave;
  const lancamentos = doContexto().filter(t => t.chave >= de && t.chave <= ate)
    .sort((a, b) => a.dataEf.localeCompare(b.dataEf));
  if (!lancamentos.length) { toast('Não há lançamentos no período para exportar.', 'erro'); return; }

  const campo = v => { const t = String(v ?? ''); return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const numero = v => Number(v || 0).toFixed(2).replace('.', ',');
  const linhas = [['Data', 'Mês', 'Espaço', 'Descrição', 'Categoria', 'Tipo', 'Situação', 'Valor original', 'Valor efetivo']];
  lancamentos.forEach(t => linhas.push([
    t.dataEf.split('-').reverse().join('/'),
    rotuloMes(chaveDoIso(t.dataEf)),
    t.contexto === 'empresa' ? 'Empresa' : 'Pessoal',
    t.descricao,
    infoCategoria(t.categoria, t.contexto, t.tipo).rotulo,
    t.tipo === 'entrada' ? 'Receita' : 'Despesa',
    t.status === 'pendente' ? 'Pendente' : 'Pago',
    numero(t.valor),
    numero(valorEfetivo(t)),
  ]));

  const csv  = '﻿' + linhas.map(l => l.map(campo).join(';')).join('\r\n');
  const url  = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = Object.assign(document.createElement('a'), {
    href: url,
    download: `controle-financeiro-${estado.contexto}-${estado.periodoRel ? `ultimos-${estado.periodoRel}-meses` : 'tudo'}.csv`,
  });
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast(`${plural(lancamentos.length, 'lançamento exportado', 'lançamentos exportados')}.`);
}
