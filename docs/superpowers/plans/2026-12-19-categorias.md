# Categorias personalizadas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** criar, editar, esconder e apagar categorias (com destino dos lançamentos), sem mexer nas telas que já consomem categorias.

**Architecture:** prontas continuam em `src/lib/categorias.js`; a tabela `categorias` guarda só as criadas e os ajustes nas prontas; as três funções públicas de `categorias.js` juntam as duas fontes. Apagar = uma transação no servidor (move lançamentos, remove limite, apaga).

**Tech Stack:** Fastify 5 + PostgreSQL 17 (API), React 19 + Tailwind 4 (front). Testes com o runner nativo `node --test` (Node 22+, sem dependência nova).

**Spec:** [docs/superpowers/specs/2026-12-19-categorias-design.md](../specs/2026-12-19-categorias-design.md)

## Global Constraints

- Sem biblioteca nova. Migração nova `api/migracoes/007_categorias.sql`; não editar as antigas.
- Id/código de categoria: `^[a-z0-9_-]{1,40}$`. Criadas: `c-` + slug (até 30 letras) + `-2`, `-3`… se repetir; nome sem letras → `c-categoria`.
- Identidade de uma categoria = (tipo, código). Código de criada é único na conta nas duas listas.
- No máximo **40** categorias criadas por conta (400, código `limite_categorias`, mensagem "Você chegou ao máximo de 40 categorias criadas.").
- "Outros" (`outros`): editável, nunca escondida nem apagada. Criadas: apagadas, nunca escondidas.
- Cores: `CORES_CATEGORIA` = os 8 tons de `P` + `COR_NEUTRA`. Ícones: só nomes de `ICONES_CATEGORIA`.
- `categoriasDe`/`infoCategoria`/`sugerirCategoria` mantêm assinatura e formato de retorno; novo campo nos itens: `pronta` (bool) e `escondida` (bool).
- Textos de interface em português, no tom do app.
- Commits locais na branch `categorias`; nada de push/publicação sem o dono pedir.

## Review Focus

1. Renomear (ou criar) com o mesmo nome de outra categoria do mesmo tipo, ignorando maiúsculas e acentos, inclusive escondidas → bloqueado com mensagem. Teste no Task 2 (`nomeRepetido`).
2. Apagar categoria com lançamentos em vários meses e com limite → todos movidos, limite removido, tudo numa transação. Testes nos Tasks 1 (estrutura da transação) e 3 (demonstração).
3. Editar um lançamento antigo cuja categoria foi escondida → formulário mantém a categoria e o nome dela. Teste no Task 2 (`infoCategoria` acha escondida).
4. Cartão do assistente aberto com categoria apagada depois → item vira "Sem categoria". Teste no Task 4 (função pura `categoriaValida`, em `categorias.js`).
5. Código de criada que não existe mais (`c-…` apagado em outra aba) num PUT → 404, não cria ajuste fantasma. Teste no Task 1.

---

### Task 1: Banco e API de categorias

**Files:**
- Create: `api/migracoes/007_categorias.sql` (exatamente o SQL da seção "Banco" do spec)
- Create: `api/src/rotas/categorias.js`
- Modify: `api/src/app.js` (registrar `rotasCategorias`)
- Test: `api/test/categorias.test.js`

**Interfaces:**
- Produces: `export function gerarCodigo(rotulo: string, usados: Set<string>): string`; `export async function rotasCategorias(app)`; HTTP: `GET /api/categorias` → linhas sem `user_id`; `POST /api/categorias` `{ tipo, rotulo, cor, icone, palavras? }` → 201 linha; `PUT /api/categorias/:tipo/:codigo` `{ rotulo?, cor?, icone?, palavras?, escondida? }` → linha; `DELETE /api/categorias/:tipo/:codigo?mover_para=X` → `{ movidos: number }`.
- Regras do PUT: código `c-…` precisa existir como criada (senão 404 `categoria_inexistente`); outro código = ajuste de pronta (upsert `propria = false`). `escondida: true` em `outros` ou numa criada → 400. Em criada, `rotulo`/`cor`/`icone` não aceitam `null`.
- Esquemas: `rotulo` 1–40 (string, ou `null` só em pronta), `cor` `^#[0-9a-f]{6}$`, `icone` `^[a-z-]{1,30}$`, `palavras` até 20 itens de 2–30 letras, `tipo` `entrada|saida`, `mover_para` `''` ou padrão de id e diferente de `:codigo`.

- [ ] **Step 1: Write the failing tests** (`node:test` + `node:assert/strict`)

```js
test('gerarCodigo', () => {
  assert.equal(gerarCodigo('Pet', new Set()), 'c-pet');
  assert.equal(gerarCodigo('Alimentação Fora', new Set()), 'c-alimentacao-fora');
  assert.equal(gerarCodigo('Pet', new Set(['c-pet'])), 'c-pet-2');
  assert.equal(gerarCodigo('Pet', new Set(['c-pet', 'c-pet-2'])), 'c-pet-3');
  assert.equal(gerarCodigo('🐶  ', new Set()), 'c-categoria');
  const longo = gerarCodigo('a'.repeat(80), new Set());
  assert.match(longo, /^[a-z0-9_-]{1,40}$/);
});
```

Mais três testes de rota com `Fastify().inject`, `autenticar` falso (`request.user = { sub: 'u' }`) e um `pool` falso que registra cada SQL e responde por prefixo:
- `DELETE /api/categorias/saida/c-pet?mover_para=outros` → 200 `{ movidos: 3 }`; os SQL, em ordem, contêm `begin`, `update transacoes`, `delete from limites`, `delete from categorias`, `commit` (o `update` responde `rowCount: 3`).
- `POST` com o pool respondendo 40 criadas na contagem → 400, `codigo: 'limite_categorias'`.
- `PUT /api/categorias/saida/c-sumiu` sem linha no pool → 404 `categoria_inexistente`; `PUT /api/categorias/saida/outros` `{ escondida: true }` → 400.

- [ ] **Step 2: Run to verify it fails**

Run: `cd api && node --test test/` · Expected: FAIL (módulo `rotas/categorias.js` não existe)

- [ ] **Step 3: Implement** migração, `gerarCodigo` (sem acento via `normalize('NFD')`, minúsculas, não-[a-z0-9] → `-`, colapsar e aparar hífens, cortar em 30, vazio → `categoria`), as quatro rotas (padrão de `rotas/compromissos.js`; DELETE e POST dentro de `emTransacao`; o POST lê os códigos criados da conta para `usados` e conta-os para o limite de 40) e o registro em `app.js`.

- [ ] **Step 4: Run to verify it passes**

Run: `cd api && node --test test/ && node --check src/rotas/categorias.js` · Expected: todos PASS

- [ ] **Step 5: Commit**

```bash
git add api/migracoes/007_categorias.sql api/src/rotas/categorias.js api/src/app.js api/test/categorias.test.js
git commit -m "Categorias: tabela e API (criar, ajustar, esconder, apagar movendo lançamentos)"
```

---

### Task 2: Junção das categorias no front

**Files:**
- Modify: `src/lib/categorias.js`, `src/lib/estado.js` (campo `categorias: []` e reset em `limparEstado`), `src/lib/carga.js` (`listarTudo('categorias')` em `carregarDados`)
- Test: `src/lib/categorias.test.js`

**Interfaces:**
- Consumes: linhas da API do Task 1 (`{ tipo, codigo, propria, rotulo, cor, icone, palavras, escondida, criado_em }`) em `estado.categorias`.
- Produces: `categoriasDe(contexto, tipo, { escondidas = false } = {})` → `[{ id, rotulo, cor, icone, palavras, pronta, escondida }]` (prontas com ajustes → criadas por `criado_em` → `outros`); `infoCategoria(id, contexto, tipo)` (procura incluindo escondidas); `sugerirCategoria(descricao, contexto, tipo)` (só visíveis; palavras = da pronta + do ajuste + palavras do nome com 3+ letras, sem acento); `categoriaPronta(contexto, tipo, id)` → a pronta original ou `null`; `nomeRepetido(rotulo, contexto, tipo, idAtual = null)` → bool; `gerarCodigo(rotulo, usados)` (espelho do Task 1, para a demonstração); `CORES_CATEGORIA: string[]`; `ICONES_CATEGORIA: string[]`.

- [ ] **Step 1: Write the failing tests** (cada teste define `estado.categorias = [...]` com um array novo)

```js
test('sem ajustes = prontas de hoje', () => {
  estado.categorias = [];
  assert.deepEqual(categoriasDe('pessoal', 'saida').map(c => c.id),
    ['moradia', 'alimentacao', 'compras', 'saude', 'transporte', 'contas', 'lazer', 'educacao', 'outros']);
});
test('ajuste renomeia e mantém o resto', () => {
  estado.categorias = [{ tipo: 'saida', codigo: 'moradia', propria: false, rotulo: 'Casa', cor: null, icone: null, palavras: [], escondida: false }];
  const c = categoriasDe('pessoal', 'saida')[0];
  assert.equal(c.rotulo, 'Casa'); assert.equal(c.icone, 'casa'); assert.equal(c.pronta, true);
});
test('escondida some da lista, mas o histórico acha', () => {
  estado.categorias = [{ tipo: 'saida', codigo: 'educacao', propria: false, rotulo: null, cor: null, icone: null, palavras: [], escondida: true }];
  assert.ok(!categoriasDe('pessoal', 'saida').some(c => c.id === 'educacao'));
  assert.ok(categoriasDe('pessoal', 'saida', { escondidas: true }).find(c => c.id === 'educacao').escondida);
  assert.equal(infoCategoria('educacao', 'pessoal', 'saida').rotulo, 'Educação');
});
test('criada entra antes de Outros e é sugerida pelo nome', () => {
  estado.categorias = [{ tipo: 'entrada', codigo: 'c-vendas', propria: true, rotulo: 'Vendas', cor: '#7a5ce6', icone: 'sacola', palavras: [], escondida: false, criado_em: '2026-12-19T10:00:00Z' }];
  const ids = categoriasDe('pessoal', 'entrada').map(c => c.id);
  assert.deepEqual(ids.slice(-2), ['c-vendas', 'outros']);
  assert.equal(sugerirCategoria('vendas do bazar', 'pessoal', 'entrada'), 'c-vendas');
});
test('nome repetido ignora maiúsculas e acentos e conta escondidas', () => {
  estado.categorias = [];
  assert.equal(nomeRepetido('alimentacao', 'pessoal', 'saida'), true);
  assert.equal(nomeRepetido('Alimentação', 'pessoal', 'saida', 'alimentacao'), false);
  assert.equal(nomeRepetido('Pet', 'pessoal', 'saida'), false);
});
```

- [ ] **Step 2: Run to verify it fails** — Run: `node --test src/lib/` · Expected: FAIL (`nomeRepetido` não existe / `pronta` indefinido)

- [ ] **Step 3: Implement** em `categorias.js` (cache por `estado.categorias` + contexto + tipo; `CATEGORIAS` vira as prontas sem mudar conteúdo), `estado.js` e `carga.js`. `ICONES_CATEGORIA` = os de `ICONE_CATEGORIA` sem repetição + `'presente', 'pata', 'aviao', 'cafe', 'celular', 'ferramenta', 'bebe', 'porquinho'` (os novos são desenhados no Task 4).

- [ ] **Step 4: Run to verify it passes** — Run: `node --test src/lib/ && npm run build` · Expected: PASS e build ok

- [ ] **Step 5: Commit** — `git add src/lib/categorias.js src/lib/categorias.test.js src/lib/estado.js src/lib/carga.js && git commit -m "Categorias: prontas + ajustes do banco em lib/categorias.js"`

---

### Task 3: Armazenamento (API e demonstração) e db

**Files:**
- Modify: `src/lib/armazenamento.js`, `src/lib/db.js`, `src/lib/demo.js` (`categorias: []` no banco de exemplo)
- Test: `src/lib/armazenamento.test.js`

**Interfaces:**
- Consumes: HTTP do Task 1; `gerarCodigo` do Task 2.
- Produces: `backend().criarCategoria({ tipo, rotulo, cor, icone, palavras })` → linha; `backend().salvarCategoria(tipo, codigo, campos)` → linha; `backend().apagarCategoria(tipo, codigo, moverPara)` → `{ movidos }`; `db.criarCategoria(dados)`, `db.salvarCategoria(tipo, codigo, campos)`, `db.apagarCategoria(tipo, codigo, moverPara)` (cada um termina com `recarregar()` e devolve o resultado da chamada).

- [ ] **Step 1: Write the failing test** (demonstração; `iniciarDemo()` e depois `backend()`)

```js
test('apagar na demonstração move os lançamentos e tira o limite', async () => {
  iniciarDemo();
  const b = backend();
  const pet = await b.criarCategoria({ tipo: 'saida', rotulo: 'Pet', cor: '#7a5ce6', icone: 'pata', palavras: [] });
  assert.equal(pet.codigo, 'c-pet');
  await b.inserir('transacoes', [{ mes_id: 'm', descricao: 'Ração', valor: 50, tipo: 'saida', categoria: 'c-pet', data: '2026-12-01' },
                                 { mes_id: 'm', descricao: 'Vet', valor: 90, tipo: 'saida', categoria: 'c-pet', data: '2026-11-03' }]);
  await b.definirLimite('c-pet', '2026-12', 200, false);
  assert.deepEqual(await b.apagarCategoria('saida', 'c-pet', 'outros'), { movidos: 2 });
  assert.ok((await b.listarTudo('transacoes')).every(t => t.categoria !== 'c-pet'));
  assert.ok(!(await b.listarTudo('limites')).some(l => l.categoria === 'c-pet'));
  assert.ok(!(await b.listarTudo('categorias')).some(c => c.codigo === 'c-pet'));
});
```

- [ ] **Step 2: Run to verify it fails** — Run: `node --test src/lib/` · Expected: FAIL (`criarCategoria` não é função)

- [ ] **Step 3: Implement** `remoto` (rotas do Task 1; `mover_para` na querystring), `memoria` (imita o servidor: código via `gerarCodigo`, limite de 40, regras do PUT, apagar move por `tipo`+`categoria` e filtra `limites`) e `db`.

- [ ] **Step 4: Run to verify it passes** — Run: `node --test src/lib/ && npm run build` · Expected: PASS e build ok

- [ ] **Step 5: Commit** — `git add src/lib/armazenamento.js src/lib/armazenamento.test.js src/lib/db.js src/lib/demo.js && git commit -m "Categorias: operações na API e na demonstração"`

---

### Task 4: Telas e pontos de entrada

**Files:**
- Create: `src/modais/ModalCategorias.jsx`, `src/modais/ModalCategoria.jsx`, `src/modais/ModalApagarCategoria.jsx`
- Modify: `src/modais/CamadaModais.jsx` (tipos `categorias`, `categoria`, `apagar-categoria`), `src/componentes/icones.js` (8 ícones novos), `src/paginas/transacoes/Transacoes.jsx` (botão "Categorias" com ícone `etiqueta`; filtro com escondidas marcadas "(escondida)"), `src/modais/ModalTransacao.jsx` (opção `__nova` "+ Nova categoria…"), `src/paginas/assistente/CartaoProposta.jsx`, `src/lib/categorias.js` (`categoriaValida`), `src/modais/ModalAjuda.jsx` (tópico Categorias)
- Test: `src/lib/categorias.test.js` (acrescentar)

**Interfaces:**
- Consumes: Tasks 2 e 3.
- Produces: `abrirModal('categorias')`; `abrirModal('categoria', { tipo, id?: string, aoSalvar?: (codigo: string) => void })` (sem `id` = criar); `abrirModal('apagar-categoria', { tipo, id })`; `export function categoriaValida(categoria: string, contexto, tipo): string` em `lib/categorias.js` (devolve a própria se visível, senão `''`).
- Comportamento fixado pelo spec: gaveta `lateral` com abas Saídas/Entradas, selo "Pronta", Editar + Esconder (prontas, exceto `outros`) ou Apagar (criadas), seção recolhível "Escondidas (N)" com "Mostrar", rodapé "+ Nova categoria". Formulário: nome (com erro de `nomeRepetido`: "Já existe uma categoria com esse nome."), tipo só ao criar, 9 bolinhas de cor, grade de ícones, palavras separadas por vírgula, prévia com `IconeCategoria`, "Voltar ao original" nas prontas. Apagar: contagem de lançamentos do tipo/código em `estado.transacoes`, `Seletor` de destino (visíveis do mesmo tipo, sem a própria, + "Sem categoria"; padrão `outros`), aviso do limite se `estado.limites` tiver a categoria.

- [ ] **Step 1: Write the failing test**

```js
test('categoriaValida', () => {
  estado.categorias = [];
  assert.equal(categoriaValida('alimentacao', 'pessoal', 'saida'), 'alimentacao');
  assert.equal(categoriaValida('c-apagada', 'pessoal', 'saida'), '');
  assert.equal(categoriaValida('', 'pessoal', 'saida'), '');
});
```

- [ ] **Step 2: Run to verify it fails** — Run: `node --test src/lib/` · Expected: FAIL (`categoriaValida` não existe)

- [ ] **Step 3: Implement** `categoriaValida` e usá-la no estado inicial dos itens de `CartaoProposta`; as três janelas; os ícones novos (traço 1.8, 24×24); botão e filtro em Transações; `__nova` no `ModalTransacao` (abre `categoria` com o tipo do formulário e, em `aoSalvar`, marca a categoria nova e `categoriaManual.current = true`); texto novo do tópico Categorias na Ajuda.

- [ ] **Step 4: Verify** — Run: `node --test src/lib/ && cd api && node --test test/ && cd .. && npm run build` · Expected: todos PASS e build ok. Depois, prévia visual das janelas no modo demonstração (Vite + Edge headless) e conferência à mão da lista de verificação do spec.

- [ ] **Step 5: Commit** — `git add src/modais src/componentes/icones.js src/paginas/transacoes/Transacoes.jsx src/paginas/assistente/CartaoProposta.jsx src/lib/categorias.js src/lib/categorias.test.js && git commit -m "Categorias: janelas de gerenciar, criar/editar e apagar; atalhos em Transações e no formulário"`
