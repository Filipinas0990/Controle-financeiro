import { criarLoja } from './loja.js';

/* ------------------------------------------------------------------ *
 *  Tema (claro ou escuro), guardado neste aparelho
 *
 *  O atributo data-tema no <html> troca os tokens --cor-* de app.css.
 *  Na carga, quem aplica é public/tema.js, antes da primeira pintura.
 * ------------------------------------------------------------------ */

export const TEMAS = { 'app-escuro': 'Escuro', 'app-claro': 'Claro' };

export const temaAtual = criarLoja(document.documentElement.dataset.tema === 'app-claro' ? 'app-claro' : 'app-escuro');

export function mudarTema(tema) {
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema === 'app-claro' ? '#f8f9fa' : '#0b0b0a');
  try { localStorage.setItem('cf_tema', tema); } catch { /* sem armazenamento: vale até recarregar */ }
  temaAtual.definir(tema);
}

export const alternarTema = () => mudarTema(temaAtual.ler() === 'app-claro' ? 'app-escuro' : 'app-claro');
