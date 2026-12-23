import { useCallback, useEffect, useState } from 'react';
import { derrubarAparelho, listarAparelhos, sairDosOutros } from '../../lib/conta.js';
import { traduzirErro } from '../../lib/erros.js';
import { confirmar } from '../../lib/modais.js';
import { toast } from '../../lib/toasts.js';
import { btn, cx, erro as classeErro } from '../../estilos/classes.js';
import { Icone } from '../../componentes/Icone.jsx';
import { Bloco } from './pecas.jsx';
import { TrocarSenha } from './TrocarSenha.jsx';

/* Aba Segurança: aparelhos conectados e troca de senha. */

const quando = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const ehCelular = nome => /iPhone|iPad|Android/.test(nome);

export function AbaSeguranca() {
  const [aparelhos, setAparelhos] = useState(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(() => listarAparelhos()
    .then(lista => { setAparelhos(lista); setErro(''); })
    .catch(falha => setErro(traduzirErro(falha))), []);
  useEffect(() => { carregar(); }, [carregar]);

  async function derrubar(acao, pergunta, aviso) {
    if (!await confirmar(pergunta)) return;
    setOcupado(true);
    try {
      await acao();
      toast(aviso);
    } catch (falha) {
      toast(traduzirErro(falha), 'erro');
    } finally {
      await carregar();
      setOcupado(false);
    }
  }

  const sairDeUm = a => derrubar(() => derrubarAparelho(a.id),
    { titulo: 'Desconectar este aparelho?', mensagem: `${a.aparelho} vai precisar da senha para entrar de novo.` }, 'Aparelho desconectado.');
  const sairDeTodos = () => derrubar(sairDosOutros,
    { titulo: 'Sair de todos os outros?', mensagem: 'Só este aparelho continua conectado.' }, 'Os outros aparelhos foram desconectados.');

  return <>
    <Bloco titulo="Aparelhos conectados" descricao="Não reconhece algum? Desconecte e troque a senha.">
      {erro && <p className={classeErro} role="alert">{erro}</p>}
      {!aparelhos && !erro && <p className="text-md text-texto-2">Carregando…</p>}
      {aparelhos && (
        <ul className="flex flex-col divide-y divide-borda">
          {aparelhos.map(a => (
            <li key={a.id} className="flex items-center gap-3 py-3 [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-texto-3">
              <Icone nome={ehCelular(a.aparelho) ? 'celular' : 'monitor'} />
              <div className="min-w-0 flex-1">
                <p className="text-md font-semibold">{a.aparelho}</p>
                <p className="text-sm text-texto-2">{a.atual ? 'Este aparelho' : `Último uso: ${quando(a.usada_em)}`} · entrou em {quando(a.criada_em)}</p>
              </div>
              {!a.atual && (
                <button type="button" className={cx(btn('fantasma', { tamanho: 'sm' }), 'text-vermelho-600')} disabled={ocupado}
                        aria-label={`Desconectar ${a.aparelho}`} onClick={() => sairDeUm(a)}>Sair</button>
              )}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className={cx(btn('secundario'), 'self-start')} disabled={ocupado} onClick={sairDeTodos}>
        <Icone nome="sair" />Sair de todos os outros
      </button>
    </Bloco>
    <TrocarSenha aoTrocar={carregar} />
  </>;
}
