import { useState } from 'react';
import { fecharModal } from '../lib/modais.js';
import { lerValor } from '../lib/formato.js';
import { traduzirErro } from '../lib/erros.js';
import { btn, campo, campoInput, campoMoeda, campoMoedaPrefixo, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Seletor } from '../componentes/Seletor.jsx';
import { Modal, modalInfo } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela de cadastro simples (loja, pessoa, cliente, venda, PDV)
 *
 *  campos: [{ nome, rotulo, tipo, opcoes, obrigatorio, dica, inteiro, max }]
 *    tipo: 'texto' (padrão) | 'moeda' | 'numero' | 'data' | 'escolha' | 'longo'
 *    opcoes (escolha): [[valor, rotulo], …]     inteiro: ocupa a linha toda
 *  aoSalvar(dados) recebe números já lidos e null no que ficou vazio; se
 *  falhar, a janela continua aberta com o erro. aoApagar é opcional.
 * ------------------------------------------------------------------ */

const textoDe = (c, v) => (v == null ? '' : ['moeda', 'numero'].includes(c.tipo) ? String(v).replace('.', ',') : String(v));

export function ModalFormulario({ id, titulo, subtitulo, campos, inicial = {}, info, botao = 'Salvar', aoSalvar, aoApagar }) {
  const [valores, setValores] = useState(() => Object.fromEntries(campos.map(c => [c.nome, textoDe(c, inicial[c.nome])])));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const mudar = (nome, valor) => setValores(v => ({ ...v, [nome]: valor }));

  async function tentar(fn) {
    setErro('');
    setSalvando(true);
    try {
      if (await fn() === false) return setSalvando(false);   // desistiu na confirmação
    } catch (falha) {
      setSalvando(false);
      return setErro(traduzirErro(falha));
    }
    return fecharModal(id);
  }

  function salvar() {
    const dados = {};
    for (const c of campos) {
      const texto = valores[c.nome].trim();
      if (!texto) {
        if (c.obrigatorio) return setErro(`Preencha: ${c.rotulo.toLowerCase()}.`);
        dados[c.nome] = c.vazio ?? null;
      } else if (c.tipo === 'moeda' || c.tipo === 'numero') {
        const n = lerValor(texto);
        if (!(n >= 0) || (c.obrigatorio && n === 0) || n > (c.max ?? Infinity)) return setErro(`Confira: ${c.rotulo.toLowerCase()}.`);
        dados[c.nome] = n === 0 && c.zeroNulo ? null : n;
      } else dados[c.nome] = texto;
    }
    return tentar(() => aoSalvar(dados));
  }

  return (
    <Modal id={id} titulo={titulo} subtitulo={subtitulo} aoEnviar={salvar} rodape={<>
      {aoApagar && <button type="button" className={cx(btn('fantasma'), 'mr-auto text-vermelho-600')} disabled={salvando} onClick={() => tentar(aoApagar)}>Apagar</button>}
      <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)} disabled={salvando}>Cancelar</button>
      <button type="submit" className={btn('primario')} disabled={salvando}>{salvando ? 'Salvando…' : botao}</button>
    </>}>
      <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
        {campos.map(c => (
          <label key={c.nome} className={cx(campo, c.inteiro && 'sm:col-span-2')}>
            <span className={campoRotulo}>{c.rotulo}{c.dica && <> <small>· {c.dica}</small></>}</span>
            <Entrada c={c} valor={valores[c.nome]} aoMudar={v => mudar(c.nome, v)} />
          </label>
        ))}
      </div>
      {info && <div className={modalInfo}><span>{info}</span></div>}
      <p className={classeErro} role="alert">{erro}</p>
    </Modal>
  );
}

export function Entrada({ c, valor, aoMudar }) {
  const comum = { value: valor, onChange: e => aoMudar(e.target.value), required: c.obrigatorio };
  if (c.tipo === 'escolha') {
    return (
      <Seletor tamanho="campo" {...comum}>
        {c.opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
      </Seletor>
    );
  }
  if (c.tipo === 'longo') return <textarea {...comum} rows={4} maxLength={c.max ?? 500} placeholder={c.exemplo} className={cx(campoInput(), 'h-auto resize-y py-2.5')} />;
  if (c.tipo === 'data') return <input type="date" className={campoInput()} {...comum} />;
  if (c.tipo === 'moeda') {
    return (
      <span className={campoMoeda}>
        <span className={campoMoedaPrefixo} aria-hidden="true">R$</span>
        <input className={campoInput('moeda')} inputMode="decimal" autoComplete="off" placeholder="0,00" {...comum} />
      </span>
    );
  }
  return <input className={campoInput()} inputMode={c.tipo === 'numero' ? 'decimal' : undefined} autoComplete="off" maxLength={c.tipo === 'numero' ? 12 : c.max ?? 120} placeholder={c.exemplo} {...comum} />;
}
