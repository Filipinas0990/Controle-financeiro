import { useState } from 'react';
import { useEstado } from '../../hooks/useEstado.js';
import { areasOcultas, salvarAreas } from '../../lib/areas.js';
import { toast } from '../../lib/toasts.js';
import { traduzirErro } from '../../lib/erros.js';
import { btn, erro as classeErro } from '../../estilos/classes.js';
import { EscolhaDeAreas } from '../../componentes/EscolhaDeAreas.jsx';
import { TEMAS, mudarTema, temaAtual } from '../../lib/tema.js';
import { useLoja } from '../../hooks/useLoja.js';
import { Alternador, OpcaoAlternador } from '../../componentes/Alternador.jsx';
import { Bloco } from './pecas.jsx';

/* Aba Menu: quais áreas aparecem no menu lateral desta conta. */

const mesmaLista = (a, b) => a.length === b.length && a.every(x => b.includes(x));

export function AbaMenu() {
  const estado = useEstado();
  const salvas = areasOcultas(estado);
  const [ocultas, setOcultas] = useState(salvas);
  const tema = useLoja(temaAtual);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudou = !mesmaLista(ocultas, salvas);

  async function salvar() {
    setErro('');
    setSalvando(true);
    try {
      await salvarAreas(ocultas);
      toast('Menu atualizado.');
    } catch (falha) {
      setErro(traduzirErro(falha));
    } finally {
      setSalvando(false);
    }
  }

  return <>
    <Bloco titulo="Aparência" descricao="Vale para este aparelho.">
      <Alternador aria-label="Tema">
        {Object.entries(TEMAS).map(([id, rotulo]) => (
          <OpcaoAlternador key={id} icone={id === 'app-claro' ? 'sol' : 'lua'} rotulo={rotulo} name="tema" checked={tema === id} onChange={() => mudarTema(id)} />
        ))}
      </Alternador>
    </Bloco>
    <Bloco titulo="Áreas do menu"
           descricao="Ligue só o que você usa. Visão geral e Ajustes ficam sempre. Desligar tira do menu, mas não apaga nada: dá para ligar de volta quando quiser.">
      <EscolhaDeAreas ocultas={ocultas} aoMudar={setOcultas} />
      <p className={classeErro} role="alert">{erro}</p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {ocultas.length > 0 && <button type="button" className={btn('fantasma')} onClick={() => setOcultas([])} disabled={salvando}>Ligar tudo</button>}
        {mudou && <button type="button" className={btn('secundario')} onClick={() => setOcultas(salvas)} disabled={salvando}>Desfazer</button>}
        <button type="button" className={btn('primario')} onClick={salvar} disabled={!mudou || salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </Bloco>
  </>;
}
