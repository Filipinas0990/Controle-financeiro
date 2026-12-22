/* ------------------------------------------------------------------ *
 *  Leitura de arquivo OFX (extrato exportado pelo banco)
 *
 *  Funciona com as duas versões do formato: a antiga (SGML, tags sem
 *  fechamento) e a XML. Tudo aqui no navegador: o arquivo não sai da
 *  máquina e não custa nada.
 * ------------------------------------------------------------------ */

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const desfazerEntidades = t => t.replace(/&(amp|lt|gt|quot|apos|#\d+);/g,
  (_, e) => (e[0] === '#' ? String.fromCharCode(Number(e.slice(1))) : ENTIDADES[e]));

export const pareceOfx = texto => /<OFX>/i.test(texto) && /<STMTTRN>/i.test(texto);

/** "-1234.56", "-1234,56" ou "1,234.56" → número. */
function lerNumero(bruto) {
  let t = bruto.replace(/\s/g, '');
  t = t.includes(',') && !t.includes('.') ? t.replace(',', '.') : t.replace(/,/g, '');
  return Number(t);
}

/** "20261103120000[-3:BRT]" → "2026-11-03" (ou null se não for uma data de verdade). */
function lerData(bruto) {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(bruto);
  if (!m) return null;
  const [, a, mes, d] = m.map(Number);
  const data = new Date(a, mes - 1, d);
  return data.getMonth() === mes - 1 && data.getDate() === d ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Lançamentos do OFX: [{ data, descricao, valor, tipo }]. Valor negativo = saída. */
export function lerOfx(texto) {
  const lista = [];
  for (const pedaco of texto.split(/<STMTTRN>/i).slice(1)) {
    const fim = pedaco.search(/<\/STMTTRN>/i);
    const corpo = fim >= 0 ? pedaco.slice(0, fim) : pedaco;
    const campo = nome => desfazerEntidades((new RegExp(`<${nome}>([^<\\r\\n]*)`, 'i').exec(corpo)?.[1] ?? '').trim());

    const valor = lerNumero(campo('TRNAMT'));
    const data = lerData(campo('DTPOSTED'));
    if (!data || !Number.isFinite(valor) || valor === 0) continue;

    // Cada banco usa um campo: NAME, MEMO ou os dois (NAME curto, MEMO com o detalhe).
    const nome = campo('NAME');
    const memo = campo('MEMO');
    const juntos = nome && memo && !memo.toLowerCase().includes(nome.toLowerCase()) ? `${nome} · ${memo}` : memo || nome;
    const descricao = juntos.replace(/\s+/g, ' ').trim().slice(0, 200) || (valor < 0 ? 'Débito' : 'Crédito');

    lista.push({
      data,
      descricao,
      valor: Math.round(Math.abs(valor) * 100) / 100,
      tipo:  valor < 0 ? 'saida' : 'entrada',
    });
  }
  return lista;
}
