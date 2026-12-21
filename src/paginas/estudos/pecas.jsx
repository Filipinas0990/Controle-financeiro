import { estudos, foco, iniciarFoco, minutosFeitos, pararFoco } from '../../lib/estudos.js';
import { confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { cx } from '../../estilos/classes.js';

/* Peças comuns das telas de Estudos. */

/** Classes de cada cor de matéria (escritas por inteiro para o Tailwind achar). */
export const COR = {
  marca:    { ponto: 'bg-marca-600',    suave: 'bg-marca-100 text-marca-700',       traco: 'stroke-marca-600' },
  azul:     { ponto: 'bg-azul-600',     suave: 'bg-azul-100 text-azul-700',         traco: 'stroke-azul-600' },
  verde:    { ponto: 'bg-verde-600',    suave: 'bg-verde-100 text-verde-700',       traco: 'stroke-verde-600' },
  amarelo:  { ponto: 'bg-amarelo-600',  suave: 'bg-amarelo-100 text-amarelo-700',   traco: 'stroke-amarelo-600' },
  laranja:  { ponto: 'bg-laranja-600',  suave: 'bg-laranja-100 text-laranja-700',   traco: 'stroke-laranja-600' },
  vermelho: { ponto: 'bg-vermelho-600', suave: 'bg-vermelho-100 text-vermelho-700', traco: 'stroke-vermelho-600' },
  violeta:  { ponto: 'bg-violeta-600',  suave: 'bg-violeta-100 text-violeta-700',   traco: 'stroke-violeta-600' },
};
export const corDe = materia => COR[materia?.cor] ?? { ponto: 'bg-texto-3', suave: 'bg-superficie-2 text-texto-2', traco: 'stroke-texto-3' };

/** "45 min", "1h 05min", "12h" */
export function fmtMinutos(min) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${String(m).padStart(2, '0')}min` : `${h}h`;
}

export const fmtRelogio = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function PontoMateria({ materia, className }) {
  return <span className={cx('inline-block size-2.5 shrink-0 rounded-full', corDe(materia).ponto, className)} aria-hidden="true" />;
}

/** Começa um foco e abre a aba Foco; se já houver um contando, pergunta antes. */
export async function comecarFoco(opcoes = {}) {
  const atual = foco.ler();
  if (atual) {
    const feitos = minutosFeitos(atual);
    const ok = await confirmar({
      titulo: 'Já tem um foco contando',
      mensagem: feitos >= 1 ? `Os ${feitos} min já feitos vão para o histórico. Começar outro?` : 'Começar outro do zero?',
      botao: 'Começar outro', perigo: false,
    });
    if (!ok) { location.hash = '#/estudos/foco'; return; }
    const salva = await pararFoco({ salvar: true });
    if (salva) toast(`${fmtMinutos(salva.minutos)} de foco salvos.`);
  }
  iniciarFoco({ materia_id: ultimaMateriaEstudada(), ...opcoes });
  location.hash = '#/estudos/foco';
}

/** A matéria (ativa) do estudo mais recente: o foco já começa nela. */
function ultimaMateriaEstudada() {
  const { sessoes, materias } = estudos.ler();
  const ativa = id => materias.some(m => m.id === id && !m.arquivada);
  return sessoes.find(s => s.materia_id && ativa(s.materia_id))?.materia_id ?? null;
}

/** Anel de progresso simples (meta do dia). */
export function Anel({ valor, meta, cor = 'stroke-marca-600', tamanho = 92, largura = 9, children }) {
  const r = tamanho / 2 - largura / 2;
  const volta = 2 * Math.PI * r;
  const fracao = Math.min(1, valor / (meta || 1));
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: tamanho, height: tamanho }}>
      <svg width={tamanho} height={tamanho} className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" strokeWidth={largura} className="stroke-superficie-2" />
        {fracao > 0 && (
          <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" strokeWidth={largura} strokeLinecap="round"
                  className={cx(cor, 'transition-[stroke-dashoffset] duration-500')} strokeDasharray={volta} strokeDashoffset={volta * (1 - fracao)} />
        )}
      </svg>
      <span className="relative text-center leading-tight">{children}</span>
    </span>
  );
}
