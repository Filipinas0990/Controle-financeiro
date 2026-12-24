import { useState } from 'react';
import { REGIMES } from '@compartilhado/empresa.js';
import { useEstado } from '../../hooks/useEstado.js';
import { gravar } from '../../lib/empresa.js';
import { traduzirErro } from '../../lib/erros.js';
import { toast } from '../../lib/toasts.js';
import { btn, campo, campoInput, campoRotulo, campos2, cx, erro as classeErro } from '../../estilos/classes.js';
import { Alternador, OpcaoAlternador } from '../../componentes/Alternador.jsx';
import { Chave } from '../../componentes/EscolhaDeAreas.jsx';
import { Seletor } from '../../componentes/Seletor.jsx';
import { Bloco } from './pecas.jsx';

/* Aba Empresa: o perfil que a IA usa, a divisão das despesas e as vendas no caixa. */

export function AbaEmpresa() {
  const { empresa: { perfil } } = useEstado();
  const [p, setP] = useState(() => ({ ramo: perfil.ramo ?? '', regime: perfil.regime ?? '', sobre: perfil.sobre ?? '', rateio: perfil.rateio, vendas_no_caixa: perfil.vendas_no_caixa }));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = campos => setP(a => ({ ...a, ...campos }));

  async function salvar(e) {
    e.preventDefault();
    setErro('');
    setSalvando(true);
    try {
      await gravar('PUT', '/empresa/perfil', { ...p, ramo: p.ramo.trim() || null, sobre: p.sobre.trim() || null, regime: p.regime || null });
      toast('Empresa atualizada.');
    } catch (falha) { setErro(traduzirErro(falha)); } finally { setSalvando(false); }
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={salvar}>
      <Bloco titulo="Perfil da empresa" descricao="A IA lê isto para responder sobre o seu negócio, não sobre um genérico.">
        <div className={campos2}>
          <label className={campo}><span className={campoRotulo}>Ramo</span><input className={campoInput()} maxLength={80} value={p.ramo} placeholder="Ex.: moda feminina" onChange={e => mudar({ ramo: e.target.value })} /></label>
          <label className={campo}><span className={campoRotulo}>Regime</span>
            <Seletor tamanho="campo" value={p.regime} onChange={e => mudar({ regime: e.target.value })}><option value="">Não sei</option>{Object.entries(REGIMES).map(([id, r]) => <option key={id} value={id}>{r}</option>)}</Seletor>
          </label>
        </div>
        <label className={campo}><span className={campoRotulo}>Sobre</span>
          <textarea className={cx(campoInput(), 'h-auto resize-y py-2.5')} rows={4} maxLength={1000} value={p.sobre} placeholder="O que vende, para quem, o que mais preocupa hoje." onChange={e => mudar({ sobre: e.target.value })} />
        </label>
      </Bloco>
      <Bloco titulo="Despesas de todas as lojas" descricao="Como dividir o que não tem loja escolhida, como contador e pró-labore.">
        <Alternador aria-label="Divisão das despesas">
          <OpcaoAlternador icone="percentual" rotulo="Pelo faturamento" name="rateio" checked={p.rateio === 'faturamento'} onChange={() => mudar({ rateio: 'faturamento' })} />
          <OpcaoAlternador icone="abater" rotulo="Partes iguais" name="rateio" checked={p.rateio === 'igual'} onChange={() => mudar({ rateio: 'igual' })} />
        </Alternador>
      </Bloco>
      <Bloco titulo="Vendas viram receita" descricao="O total do dia de cada loja entra sozinho nas Transações. Desligue se você já importa essas entradas pelo extrato, para não contar duas vezes."
             acao={<Chave ligada={p.vendas_no_caixa} rotulo="Vendas viram receita" aoMudar={v => mudar({ vendas_no_caixa: v })} />} />
      <p className={classeErro} role="alert">{erro}</p>
      <button type="submit" className={cx(btn('primario'), 'self-end')} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
    </form>
  );
}
