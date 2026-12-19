import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textoDoPdf, PdfSemTexto } from '../src/telegram/pdf.js';

/* Texto de PDF no servidor (fatura mandada pelo Telegram). Rode com: cd api && node --test "test/*.test.js" */

/** PDF mínimo de uma página com `texto` (ou sem texto nenhum). */
function pdfMinimo(texto) {
  const conteudo = texto ? `BT /F1 18 Tf 20 80 Td (${texto}) Tj ET` : '';
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const posicoes = [];
  objetos.forEach((o, i) => { posicoes.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`
    + posicoes.map(p => `${String(p).padStart(10, '0')} 00000 n \n`).join('')
    + `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

test('lê o texto do PDF', async () => {
  const { texto, paginas } = await textoDoPdf(pdfMinimo('Mercado 45,90 Uber 18,00'));
  assert.equal(paginas, 1);
  assert.match(texto, /Mercado 45,90/);
});

test('PDF sem texto (escaneado) avisa com PdfSemTexto', async () => {
  await assert.rejects(textoDoPdf(pdfMinimo('')), e => e instanceof PdfSemTexto);
});
