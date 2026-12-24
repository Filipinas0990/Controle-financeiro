import { useEstado } from '../hooks/useEstado.js';
import { Seletor } from './Seletor.jsx';

/** Escolha de uma loja da empresa. As desativadas só aparecem se já estiverem escolhidas. */
export function SeletorLoja({ valor, aoMudar, vazio = 'Todas as lojas', tamanho = 'md', ...props }) {
  const { empresa } = useEstado();
  return (
    <Seletor tamanho={tamanho} value={valor ?? ''} onChange={e => aoMudar(e.target.value)} aria-label="Loja" {...props}>
      <option value="">{vazio}</option>
      {empresa.lojas.filter(l => l.ativa || l.id === valor).map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}
    </Seletor>
  );
}
