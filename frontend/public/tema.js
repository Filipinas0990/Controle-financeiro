/* Tema antes da primeira pintura (a tela não pisca clara). Arquivo à parte porque
   a CSP do servidor não aceita script dentro do HTML. Quem troca depois é src/lib/tema.js. */
(function () {
  var tema = 'app-escuro';
  try { if (localStorage.getItem('cf_tema') === 'app-claro') tema = 'app-claro'; } catch (e) { /* sem armazenamento: fica o padrão */ }
  document.documentElement.setAttribute('data-tema', tema);
  var cor = document.querySelector('meta[name="theme-color"]');
  if (cor) cor.setAttribute('content', tema === 'app-claro' ? '#f8f9fa' : '#0b0b0a');
})();
