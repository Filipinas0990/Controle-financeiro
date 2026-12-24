import { useEffect, useState } from 'react';
import { useEstado } from './useEstado.js';
import { traduzirErro } from '../lib/erros.js';

/**
 * Busca que se refaz quando a chave muda ou os dados são recarregados
 * (estado.cargas). Enquanto refaz, mantém o que já estava na tela.
 * Devolve { dados, erro }: dados null = primeira busca ainda a caminho.
 */
export function useConsulta(chave, buscar) {
  const { cargas } = useEstado();
  const [r, setR] = useState({ chave: null, dados: null, erro: '' });
  useEffect(() => {
    let ativo = true;
    Promise.resolve(buscar())
      .then(dados => { if (ativo) setR({ chave, dados, erro: '' }); })
      .catch(falha => { if (ativo) setR(a => ({ chave, dados: a.chave === chave ? a.dados : null, erro: traduzirErro(falha) })); });
    return () => { ativo = false; };
  }, [chave, cargas]);   // buscar muda a cada desenho; quem identifica a busca é a chave
  return r.chave === chave ? r : { dados: null, erro: '' };
}
