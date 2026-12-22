import { cardSub, cardTitulo, cardTopo } from '../estilos/classes.js';

/** Cabeçalho padrão dos cards: título, subtítulo e, à direita, `children`. */
export function TopoCard({ titulo, sub, children }) {
  return (
    <header className={cardTopo}>
      <div>
        <h2 className={cardTitulo}>{titulo}</h2>
        {sub && <p className={cardSub}>{sub}</p>}
      </div>
      {children}
    </header>
  );
}
