import { useState } from 'react';
import { useEstado } from '../hooks/useEstado.js';
import {
  categoriasDe, categoriaPronta, nomeRepetido, CORES_CATEGORIA, ICONES_CATEGORIA,
} from '../lib/categorias.js';
import { db } from '../lib/db.js';
import { fecharModal } from '../lib/modais.js';
import { traduzirErro } from '../lib/erros.js';
import { toast } from '../lib/toasts.js';
import { btn, campo, campoInput, campoRotulo, cx, erro as classeErro } from '../estilos/classes.js';
import { Icone } from '../componentes/Icone.jsx';
import { IconeCategoria } from '../componentes/IconeCategoria.jsx';
import { Alternador, OpcaoAlternador } from '../componentes/Alternador.jsx';
import { Modal } from './Modal.jsx';

/* ------------------------------------------------------------------ *
 *  Janela: criar ou editar uma categoria
 *
 *  Sem `codigo`: cria (o servidor gera o código). Com `codigo`: edita uma
 *  criada ou ajusta uma pronta. Numa pronta, o que ficar igual ao original
 *  vai como null ("igual à pronta"), e "Voltar ao original" limpa o ajuste.
 *  aoSalvar(codigo) avisa quem abriu (o formulário de lançamento escolhe
 *  a categoria nova).
 * ------------------------------------------------------------------ */

const MAX_PALAVRAS = 20;
const lerPalavras = texto => String(texto).split(',').map(p => p.trim().slice(0, 30)).filter(p => p.length >= 2).slice(0, MAX_PALAVRAS);

export function ModalCategoria({ id, tipo: tipoInicial = 'saida', codigo = null, aoSalvar }) {
  const estado = useEstado();
  const contexto = estado.contexto;
  const editando = !!codigo;
  const atual = editando ? categoriasDe(contexto, tipoInicial, { escondidas: true }).find(c => c.id === codigo) : null;
  const pronta = editando ? categoriaPronta(contexto, tipoInicial, codigo) : null;
  // Palavras que a pessoa pôs (as da pronta não aparecem nem se apagam).
  const linha = editando ? estado.categorias.find(l => l.tipo === tipoInicial && l.codigo === codigo) : null;

  const [tipo, setTipo]         = useState(tipoInicial);
  const [rotulo, setRotulo]     = useState(atual?.rotulo ?? '');
  const [cor, setCor]           = useState(() => atual?.cor ?? corLivre(contexto, tipoInicial));
  const [icone, setIcone]       = useState(atual?.icone ?? 'etiqueta');
  const [palavras, setPalavras] = useState((linha?.palavras ?? []).join(', '));
  const [erro, setErro]         = useState('');
  const [salvando, setSalvando] = useState(false);

  if (editando && !atual) {
    return (
      <Modal id={id} titulo="Categoria não encontrada" tamanho="estreita">
        <p className="pb-4 text-md text-texto-2">Ela pode ter sido apagada em outra aba ou aparelho.</p>
      </Modal>
    );
  }

  const nome = rotulo.replace(/\s+/g, ' ').trim();
  const ajustada = !!linha && !linha.propria && (linha.rotulo || linha.cor || linha.icone || linha.palavras?.length);

  async function salvar() {
    if (!nome) return setErro('Dê um nome para a categoria.');
    if (nome.length > 40) return setErro('Use um nome de até 40 letras.');
    if (nomeRepetido(nome, contexto, tipo, codigo)) return setErro('Já existe uma categoria com esse nome.');
    setErro('');
    setSalvando(true);
    try {
      const lista = lerPalavras(palavras);
      let codigoFinal = codigo;
      if (!editando) {
        codigoFinal = (await db.criarCategoria({ tipo, rotulo: nome, cor, icone, palavras: lista })).codigo;
        toast(`Categoria "${nome}" criada.`);
      } else if (pronta) {
        // Igual ao original = null: se um dia a pronta mudar, a conta acompanha.
        await db.salvarCategoria(tipo, codigo, {
          rotulo: nome === pronta.rotulo ? null : nome,
          cor:    cor === pronta.cor ? null : cor,
          icone:  icone === pronta.icone ? null : icone,
          palavras: lista,
        });
        toast(`Categoria "${nome}" salva.`);
      } else {
        await db.salvarCategoria(tipo, codigo, { rotulo: nome, cor, icone, palavras: lista });
        toast(`Categoria "${nome}" salva.`);
      }
      fecharModal(id);
      aoSalvar?.(codigoFinal);
    } catch (falha) {
      setSalvando(false);
      setErro(traduzirErro(falha));
    }
  }

  async function voltarAoOriginal() {
    setSalvando(true);
    try {
      await db.salvarCategoria(tipo, codigo, { rotulo: null, cor: null, icone: null, palavras: [] });
      toast(`"${pronta.rotulo}" voltou ao original.`);
      fecharModal(id);
    } catch (falha) {
      setSalvando(false);
      setErro(traduzirErro(falha));
    }
  }

  return (
    <Modal
      id={id}
      titulo={editando ? 'Editar categoria' : 'Nova categoria'}
      subtitulo={editando ? (pronta ? 'Categoria pronta' : 'Criada por você') : undefined}
      aoEnviar={salvar}
      rodape={<>
        {pronta && ajustada && (
          <button type="button" className={cx(btn('fantasma'), 'sm:mr-auto')} onClick={voltarAoOriginal} disabled={salvando}>
            Voltar ao original
          </button>
        )}
        <button type="button" className={btn('secundario')} onClick={() => fecharModal(id)} disabled={salvando}>Cancelar</button>
        <button type="submit" className={btn('marca')} disabled={salvando}>
          <Icone nome={salvando ? 'relogio' : 'check'} />{salvando ? 'Salvando…' : 'Salvar'}
        </button>
      </>}
    >
      {/* Prévia */}
      <div className="flex items-center gap-3 rounded-xl bg-superficie-2 px-3.5 py-3">
        <IconeCategoria cat={{ cor, icone }} />
        <div className="flex min-w-0 flex-col">
          <strong className="truncate text-md">{nome || 'Nome da categoria'}</strong>
          <span className="text-xs text-texto-2">{tipo === 'entrada' ? 'Entrada' : 'Saída'}</span>
        </div>
      </div>

      {/* Vinda do formulário de lançamento (aoSalvar), o tipo é o do lançamento: não troca. */}
      {!editando && !aoSalvar && (
        <Alternador aria-label="Tipo">
          <OpcaoAlternador cor="saida" icone="seta-saida" rotulo="Saída" name="tipo-categoria"
                           checked={tipo === 'saida'} onChange={() => { setTipo('saida'); setCor(corLivre(contexto, 'saida')); }} />
          <OpcaoAlternador cor="entrada" icone="seta-entrada" rotulo="Entrada" name="tipo-categoria"
                           checked={tipo === 'entrada'} onChange={() => { setTipo('entrada'); setCor(corLivre(contexto, 'entrada')); }} />
        </Alternador>
      )}

      <label className={campo}>
        <span className={campoRotulo}>Nome</span>
        <input className={campoInput()} value={rotulo} onChange={e => { setRotulo(e.target.value); setErro(''); }}
               maxLength={40} placeholder="Ex.: Pet, Vendas, Academia" autoComplete="off" data-foco />
      </label>

      <fieldset className={campo}>
        <legend className={cx(campoRotulo, 'mb-1.5')}>Cor</legend>
        <div className="flex flex-wrap gap-2">
          {CORES_CATEGORIA.map(c => (
            <button
              key={c} type="button" onClick={() => setCor(c)} aria-label={`Cor ${c}`} aria-pressed={cor === c}
              className={cx('size-8 rounded-full cursor-pointer transition-shadow', cor === c ? 'ring-3 ring-offset-2 ring-marca-600/60' : 'hover:ring-2 hover:ring-borda-forte')}
              style={{ background: c }}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className={campo}>
        <legend className={cx(campoRotulo, 'mb-1.5')}>Ícone</legend>
        <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-9">
          {ICONES_CATEGORIA.map(nomeIcone => (
            <button
              key={nomeIcone} type="button" onClick={() => setIcone(nomeIcone)} aria-label={`Ícone ${nomeIcone}`} aria-pressed={icone === nomeIcone}
              className={cx(
                'grid aspect-square place-items-center rounded-lg border cursor-pointer transition-colors [&_svg]:size-5',
                icone === nomeIcone ? 'border-marca-600 bg-marca-50 text-marca-700' : 'border-borda text-texto-2 hover:bg-superficie-2 hover:text-texto',
              )}
            >
              <Icone nome={nomeIcone} />
            </button>
          ))}
        </div>
      </fieldset>

      <label className={campo}>
        <span className={campoRotulo}>Palavras para a sugestão automática <small>(opcional, separadas por vírgula)</small></span>
        <input className={campoInput()} value={palavras} onChange={e => setPalavras(e.target.value)}
               placeholder="Ex.: ração, veterinário, petshop" autoComplete="off" />
        <span className="text-xs text-texto-3">
          Quando a descrição de um lançamento tiver uma delas, o app sugere esta categoria.{!pronta && ' O nome já conta.'}
        </span>
      </label>

      {erro && <p className={classeErro} role="alert">{erro}</p>}
    </Modal>
  );
}

/** Primeira cor da paleta que nenhuma categoria visível do tipo usa (senão, a primeira). */
function corLivre(contexto, tipo) {
  const usadas = new Set(categoriasDe(contexto, tipo).map(c => c.cor));
  return CORES_CATEGORIA.find(c => !usadas.has(c)) ?? CORES_CATEGORIA[0];
}
