import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline/promises';
import bcrypt from 'bcryptjs';
import { lerConfigBanco } from '../config.js';
import { criarPool, emTransacao } from '../banco.js';
import { migrar } from '../migrar.js';
import { SENHA_MINIMA } from '../util.js';

/* ------------------------------------------------------------------ *
 *  npm run criar-usuario: cria uma conta (o app não tem cadastro)
 *
 *  Interativo:  npm run criar-usuario
 *  Com dados:   npm run criar-usuario -- --email voce@exemplo.com --nome "Seu nome" --tipo pessoal
 *
 *  Toda conta tem um tipo: pessoal ou empresa. O app abre direto o
 *  espaço do tipo da conta; para cuidar dos dois, crie uma de cada.
 *
 *  Conta que já existe (informe o --email dela):
 *    --trocar-senha                  pede uma senha nova e desconecta todos os aparelhos
 *    --trocar-tipo --tipo empresa    muda o tipo; os meses e lançamentos vão junto
 *
 *  A senha é sempre pedida sem aparecer na tela (nunca por argumento,
 *  para não ficar no histórico do terminal). Sem terminal interativo,
 *  ela é lida da primeira linha da entrada padrão.
 * ------------------------------------------------------------------ */


// O que o --tipo (ou a resposta no terminal) aceita → tipo gravado no banco.
const TIPOS = {
  pessoal: 'pessoal', pessoa: 'pessoal', p: 'pessoal',
  empresa: 'empresa', corporativa: 'empresa', e: 'empresa',
};
const NOME_DO_TIPO = { pessoal: 'pessoal', empresa: 'de empresa' };

const { values: args } = parseArgs({
  options: {
    email:          { type: 'string' },
    nome:           { type: 'string' },
    tipo:           { type: 'string' },
    'trocar-senha': { type: 'boolean', default: false },
    'trocar-tipo':  { type: 'boolean', default: false },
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

/** Pede a senha (duas vezes, no terminal), confere o tamanho e devolve o hash. */
async function lerSenhaNova() {
  const senha = await obterSenha();
  if (!senha || senha.length < SENHA_MINIMA) falhar(`A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.`);
  return bcrypt.hash(senha, 12);
}

/** Tipo da conta: vem do --tipo ou, no terminal, da pergunta (repete até vir um válido). */
async function obterTipo() {
  if (args.tipo !== undefined) {
    const tipo = TIPOS[args.tipo.trim().toLowerCase()];
    if (!tipo) falhar(`Tipo inválido: "${args.tipo}". Use --tipo pessoal ou --tipo empresa.`);
    return tipo;
  }
  if (!interativo) falhar('Informe o tipo da conta: --tipo pessoal ou --tipo empresa.');
  for (;;) {
    const tipo = TIPOS[(await perguntar('Tipo da conta (pessoal ou empresa): ')).toLowerCase()];
    if (tipo) return tipo;
    console.log('Responda pessoal ou empresa.');
  }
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

  const { rows: [existente] } = await pool.query('select id, nome, tipo from usuarios where email = $1', [email]);
  const trocarSenha = args['trocar-senha'];
  const trocarTipo  = args['trocar-tipo'];

  if (existente) {
    if (!trocarSenha && !trocarTipo) {
      falhar(`Já existe uma conta ${NOME_DO_TIPO[existente.tipo]} com ${email}. `
           + 'Para mudar a senha, use --trocar-senha; para mudar o tipo, --trocar-tipo --tipo pessoal|empresa.');
    }
    if (args.tipo !== undefined && !trocarTipo) falhar('Para mudar o tipo de uma conta que já existe, acrescente --trocar-tipo.');

    // Junta as respostas antes de gravar: se a senha falhar, nada muda.
    const tipo = trocarTipo ? await obterTipo() : existente.tipo;
    const hash = trocarSenha ? await lerSenhaNova() : null;

    if (trocarTipo) {
      if (tipo === existente.tipo) {
        console.log(`${email} já é uma conta ${NOME_DO_TIPO[tipo]}.`);
      } else {
        // A chave estrangeira (on update cascade) leva os meses para o novo espaço.
        await pool.query('update usuarios set tipo = $1 where id = $2', [tipo, existente.id]);
        console.log(`✓ ${email} agora é uma conta ${NOME_DO_TIPO[tipo]}. Os lançamentos que ela já tinha foram junto.`);
      }
    }
    if (hash) {
      await emTransacao(pool, async banco => {
        await banco.query('update usuarios set senha_hash = $1 where id = $2', [hash, existente.id]);
        await banco.query('delete from sessoes where user_id = $1', [existente.id]);
      });
      console.log(`✓ Senha de ${email} atualizada. Todos os aparelhos foram desconectados.`);
    }
  } else {
    if (trocarSenha || trocarTipo) falhar(`Não existe conta com ${email}.`);

    const nome = (args.nome ?? (interativo ? await perguntar('Nome: ') : '')).trim();
    if (!nome) falhar('Informe o nome (--nome).');
    const tipo = await obterTipo();
    const hash = await lerSenhaNova();

    await pool.query('insert into usuarios (email, nome, tipo, senha_hash) values ($1, $2, $3, $4)', [email, nome, tipo, hash]);
    console.log(`✓ Conta ${NOME_DO_TIPO[tipo]} criada: ${nome} <${email}>. Já dá para entrar no app.`);
  }
} catch (erro) {
  falhar(erro.message);
} finally {
  await pool.end().catch(() => {});
}
