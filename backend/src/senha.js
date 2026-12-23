import bcrypt from 'bcryptjs';
import { erroHttp } from './util.js';

/** Ação sensível: quem está com a sessão aberta também precisa saber a senha. */
export async function exigirSenha(pool, userId, senha, mensagem = 'Senha atual incorreta.') {
  const { rows: [conta] } = await pool.query('select email, senha_hash from usuarios where id = $1', [userId]);
  if (!conta) throw erroHttp(401, 'Sua sessão expirou. Entre de novo.', 'sem_sessao');
  if (!senha || !await bcrypt.compare(senha, conta.senha_hash)) throw erroHttp(403, mensagem, 'senha_incorreta');
}
