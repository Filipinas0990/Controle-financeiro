import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline/promises';
import bcrypt from 'bcryptjs';
import { lerConfigBanco } from '../config.js';
import { criarPool } from '../banco.js';
import { migrar } from '../migrar.js';

/* ------------------------------------------------------------------ *
 *  npm run criar-usuario: cria uma conta (o app não tem cadastro)
 *
 *  Interativo:  npm run criar-usuario
 *  Com dados:   npm run criar-usuario -- --email voce@exemplo.com --nome "Seu nome"
 *  Trocar senha de quem já existe: acrescente --trocar-senha
 *
 *  A senha é sempre pedida sem aparecer na tela (nunca por argumento,
 *  para não ficar no histórico do terminal). Sem terminal interativo,
 *  ela é lida da primeira linha da entrada padrão.
 * ------------------------------------------------------------------ */

const SENHA_MINIMA = 8;

const { values: args } = parseArgs({
  options: {
    email:          { type: 'string' },
    nome:           { type: 'string' },
    'trocar-senha': { type: 'boolean', default: false },
  },
});

const interativo = process.stdin.isTTY;

async function perguntar(texto) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return (await rl.question(texto)).trim(); } finally { rl.close(); }
}

/**
 * Lê a senha mostrando um * por caractere (dá para ver quantos foram
 * digitados e apagar com Backspace). Setas, Home, Delete e outras teclas
 * especiais são ignoradas: antes elas entravam escondidas na senha.
 */
function perguntarOculto(texto) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    let senha = '';
    let tecla = '';   // sequência de uma tecla especial em andamento (começa com ESC)
    stdout.write(texto);
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.resume();
    const parar = () => { stdin.off('data', aoDigitar); stdin.setRawMode(false); stdin.pause(); stdout.write('\n'); };
    function aoDigitar(pedaco) {
      for (const c of pedaco) {
        if (tecla) {
          tecla += c;
          if (tecla.length === 2 && c !== '[' && c !== 'O') tecla = '';   // ESC sozinho: ignora e segue
          else { if (tecla.length > 2 && /[A-Za-z~]/.test(c)) tecla = ''; continue; }
        }
        if (c === '\u001b') { tecla = c; continue; }
        if (c === '\r' || c === '\n') { parar(); return resolve(senha); }
        if (c === '\u0003' || c === '\u0004') { parar(); return reject(new Error('Cancelado.')); }
        if (c === '\u007f' || c === '\b') {
          if (senha) { senha = [...senha].slice(0, -1).join(''); stdout.write('\b \b'); }
          continue;
        }
        if (c < ' ') continue;   // outros caracteres de controle (Tab etc.)
        senha += c;
        stdout.write('*');
      }
    }
    stdin.on('data', aoDigitar);
  });
}

async function lerEntradaPadrao() {
  let texto = '';
  for await (const pedaco of process.stdin) texto += pedaco;
  return texto.split(/\r?\n/)[0];
}

async function obterSenha() {
  if (!interativo) return lerEntradaPadrao();
  console.log('Aparece um * para cada caractere. Confira o Caps Lock; Enter para confirmar.');
  const senha = await perguntarOculto('Senha: ');
  const repetida = await perguntarOculto('Repita a senha: ');
  if (senha !== repetida) throw new Error('As senhas não conferem.');
  return senha;
}

function falhar(mensagem) {
  console.error(`✗ ${mensagem}`);
  process.exit(1);
}

const pool = criarPool(lerConfigBanco());
try {
  await migrar(pool, { info: () => {} }); // garante as tabelas mesmo antes da API subir

  const email = (args.email ?? (interativo ? await perguntar('E-mail: ') : '')).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) falhar('Informe um e-mail válido (--email).');

  const { rows: [existente] } = await pool.query('select id, nome from usuarios where email = $1', [email]);
  const trocar = args['trocar-senha'];
  if (existente && !trocar) falhar(`Já existe uma conta com ${email}. Para mudar a senha, use --trocar-senha.`);
  if (!existente && trocar) falhar(`Não existe conta com ${email}.`);

  let nome = existente?.nome;
  if (!existente) {
    nome = (args.nome ?? (interativo ? await perguntar('Nome: ') : '')).trim();
    if (!nome) falhar('Informe o nome (--nome).');
  }

  const senha = await obterSenha();
  if (!senha || senha.length < SENHA_MINIMA) falhar(`A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
  const hash = await bcrypt.hash(senha, 12);

  if (existente) {
    await pool.query('update usuarios set senha_hash = $1 where id = $2', [hash, existente.id]);
    console.log(`✓ Senha de ${email} atualizada.`);
  } else {
    await pool.query('insert into usuarios (email, nome, senha_hash) values ($1, $2, $3)', [email, nome, hash]);
    console.log(`✓ Conta criada: ${nome} <${email}>. Já dá para entrar no app.`);
  }
} catch (erro) {
  falhar(erro.message);
} finally {
  await pool.end().catch(() => {});
}
