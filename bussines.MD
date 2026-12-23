## MODULOS DO  MODO CORPORATIVO


--O DRE pronto, sem classificar nada
O DRE gerencial sai sozinho das categorias que você já usa. E o ponto de equilíbrio mostra quanto cada loja precisa vender para se pagar.


--Comissões da equipe, calculadas
Vendedores, gerentes e caixas com comissões, metas, bônus e ranking. 13º pelo histórico do ano e planilha de pagamento pronta para imprimir.



--Lucro ou prejuízo, loja por loja
O que entrou e o que saiu da conta de cada loja, despesas individuais ou rateadas, resultado e margem por loja, por cidade e por mês, com gráficos, relatórios e o fechamento do mês em PDF.



--A IA aponta as lojas no vermelho, há quantos meses estão assim e quais despesas pesam, e sugere o que fazer. Ela conhece o perfil da sua empresa.

--Importe o extrato do banco e o HYDRA sugere a categoria de cada linha, pelo que aprendeu com você. O que já foi lançado vem marcado como "parece já lançado".
(ALGO QUE JÁ TEM NO MODULO PESSOAL)



--DRE gerencial!

--fluxo de caixa



--Os próximos 6 meses pelo seu histórico. Na queda, de onde ela vem e quanto ajustar. No crescimento, quanto sobra para pró-labore, dividendos ou expansão.


--MODULO DE CLIENTESS!


--VENDAS!

O NOSSO MAIOR DIFERECNCIAL È QUE FAZEMOS INTEGRRAÇÂO COM QUALQUURE PVD!!!!




## DISAGNER


Design system do Chiarelli Core
23 de dez. de 2026 · @Kelmor 
Visão geral
O Chiarelli Core usa um visual escuro, calmo e editorial: fundo quase preto, verde floresta para seleção, líquen claro para a ação principal e títulos serifados. Este documento foi extraído do CSS e da tela Hoje de core.chiarelli.dev.
O tema é trocado pelo atributo data-tema na raiz. O ativo hoje é app-escuro.
Tema	Uso	Fundo	Ação principal
app-escuro	App, tema escuro (atual)	#0B0B0A	#C7CBB8
app-claro	App, tema claro	#F8F9FA	#1E3A2E
claro (padrão)	Marca, fundo névoa	#F4F5EF	#D9A441
escuro	Marca, fundo floresta	#0F1F17	#D9A441
preto	Marca, fundo preto	#0B0B0A	#D9A441
Cores
Use sempre o token semântico (--cor-*), nunca o hex direto, para os temas funcionarem.
Tokens do app
Token	Função	app-escuro	app-claro
--cor-fundo	Fundo da página	#0B0B0A	#F8F9FA
--cor-fundo-2 / --cor-fundo-nav	Sidebar e painéis	#0F0F0E	#FFFFFF
--cor-superficie	Cartões	#171716	#FFFFFF
--cor-hover	Hover	#1C1C1B	#F1F2F4
--cor-texto	Texto principal	#F4F5EF	#111827
--cor-texto-2 / --cor-texto-nav	Texto secundário	#B3B7AA	#4B5563
--cor-titulo-destaque	Título em destaque	#C7CBB8	#1E3A2E
--cor-link	Links	#F4F5EF	#3E5A3F
--cor-borda	Bordas	#2A2A28	#E5E7EB
--cor-borda-campo	Borda de campos	#7E8176	#6B7280
--cor-selecao	Item selecionado	#1E3A2E	#E8EEEA
--cor-selecao-texto	Texto selecionado	#F4F5EF	#1E3A2E
--cor-cta	Botão principal	#C7CBB8	#1E3A2E
--cor-cta-hover	Hover do botão	#F4F5EF	#162C22
--cor-cta-texto	Texto do botão	#0B0B0A	#F4F5EF
--cor-foco	Anel de foco	#C7CBB8	#1E3A2E
Status
Status	Escuro	Claro
Sucesso	#6FBF8E	#1F7A4D
Alerta	#E8935A	#A9481B
Erro	#F08A9A	#A8283F
Info	#7FB2D9	#2F6690
Cores por área
Definidas para app-escuro e preto. A versão suave usa a cor a 14% sobre transparente.
Área	Token	Hex
Trabalho	--cor-area-trabalho	#8AB4E8
Hábitos	--cor-area-habitos	#6CC49A
Estudos	--cor-area-estudos	#B9A3E3
Treinos	--cor-area-treinos	#F0A46B
Saúde	--cor-area-saude	#F29CB0
Compras	--cor-area-compras	#6FC7C2
Finanças	--cor-area-financas	#A9CF72
Diário	--cor-area-diario	#F4F5EF
Séries de gráfico
Série	app-escuro	app-claro
1	#5FB58A	#2F6B4F
2	#7FB2D9	#2F6690
3	#7E8176	#6B7280
Paleta base da marca
Família	Valores
Verdes	floresta-950 #0F1F17, floresta-900 #1E3A2E, musgo-700 #3E5A3F, oliva-800 #3D4337, sálvia-500 #6B7F67
Claros	líquen-200 #C7CBB8, névoa-50 #F4F5EF, branco #FFFFFF
Âmbar	100 #F7EBD0, 400 #E4B65C, 500 #D9A441, 600 #C9932F, 800 #8C6420
Tipografia
São três famílias: Fraunces dá a voz, Inter faz a interface e JetBrains Mono marca números e atalhos.
Família	Token	Pesos carregados	Uso	Fallback
Fraunces	--font-display	100–900	Saudação, títulos de destaque, logotipo	Georgia, serif
Inter	--font-sans	100–900	Toda a interface	system-ui, sans-serif
JetBrains Mono	--font-mono	400–800	Atalhos, hora, contadores	ui-monospace, Menlo
Hierarquia na tela Hoje
Estilo	Família	Tamanho / linha	Peso
H1, saudação	Fraunces	38 / 41,8 px	400
Corpo base	Inter	16 / 24 px	400
Título de cartão	Inter	15 / 22,5 px	500
Item de menu	Inter	14 / 21 px	500 (ativo: 600)
Botão	Inter	14 / 21 px	500 (principal: 600)
Título de aviso	Inter	14 / 20 px	500
Tecla (kbd)	JetBrains Mono	14 / 16 px	400
Escala disponível
Token	Tamanho
--text-xs	12 px
--text-sm	14 px
--text-base	16 px
--text-lg	18 px
--text-xl	20 px
--text-2xl	24 px
--text-3xl	30 px
--text-4xl	36 px
Pesos: 300, 400, 500, 600 e 700. Entrelinhas: 1,25, 1,375, 1,5 e 1,625. Espaçamento de letras: de -0,025em a 0,1em.
Espaçamento, raios, sombras e movimento
A base de espaçamento é 4 px, e os cantos ficam mais redondos quanto maior o bloco.
Espaço	Onde aparece
4–8 px	Entre linhas de uma lista, ícone e texto de botão
10 px	Ícone e rótulo no menu
12 px	Entre grupos do menu e dentro de cartões
16 px	Padding de cartão lateral
20 px	Padding do bloco principal e vertical da sidebar
clamp(20px, 3vw, 56px)	Margem lateral do conteúdo (--gutter)
Raio	Uso
8 px	Botões, avisos, teclas (--radius-control)
10 px	Campo de busca
12 px	Itens de menu e botões de ícone
16 px	Cartões da coluna lateral
20 px	Bloco Primeiros passos
22 px	--radius-card no body (12 px na raiz)
24 px	--radius-panel no body, painéis principais
Superfícies
No tema escuro, a profundidade vem de três recursos:
• Gradiente de cima para baixo, de --cor-hover para --cor-superficie
• Filete interno de 1 px no topo, com 6% da cor do texto
• Sombra 0 14px 28px -18px, com 90% da cor de fundo
Movimento
Token	Duração	Uso provável, pelo nome
--dur-toque	120 ms	Hover e clique
--dur-campo	160 ms	Campos
--dur-troca	180 ms	Troca de conteúdo
--dur-ui	220 ms	Transições gerais
--dur-painel	320 ms	Abrir painel
--dur-saida	120 ms	Saída
Curva	Valor
--ease-sai	cubic-bezier(.16, 1, .3, 1)
--ease-entra	cubic-bezier(.7, 0, .84, 0)
--ease-move	cubic-bezier(.65, 0, .35, 1)
Layout e grid
No desktop são três zonas: sidebar fixa, barra superior e conteúdo em duas colunas.
┌──────────┬─────────────────────────────────────────────┐
│          │  Busca (440px)            Sino  + Registrar │
│ Sidebar  ├─────────────────────────────────────────────┤
│ 220px    │  Avisos (largura total, 1052px)             │
│          ├───────────────────────────┬─────────────────┤
│          │  Coluna principal 672px   │  Widgets 360px  │
└──────────┴───────────────────────────┴─────────────────┘
As larguras foram medidas numa janela de 1369 px. O espaço entre as colunas é de 20 px.
Sidebar
A sidebar tem 220 px aberta e 64 px recolhida, fica fixa na altura da tela e só aparece a partir de 761 px.
Parte	Especificação
Container	220 × 100vh, position: sticky, fundo --cor-fundo-2
Padding	20 px vertical, 12 px horizontal
Gap entre blocos	16 px
Cabeçalho	Selo “C” + “Core”, 36 px de altura, gap 10 px
Item	40 px de altura, raio 12 px, padding 8 × 10 px
Ícone	Lucide, 16 px, traço 1,5
Rótulo	Inter 14 / 21 px
Divisor	1 px acima do grupo de conta, borda a 60%
Recolher	Botão « no rodapé, 40 px
Recolhida	Item 40 × 40 px, nome aparece no title
Estados do item
Estado	Fundo	Texto	Peso
Normal	Transparente	#B3B7AA	500
Hover	#1C1C1B	#F4F5EF	500
Ativo	#1E3A2E	#F4F5EF	600
Desabilitado	Opacidade 60%	—	—
A transição de cor dura 120 ms.
Ordem dos itens
Grupo	Itens
Principal	Hoje, Minha jornada, Agenda, Tarefas, Metas
Áreas	Hábitos, Treinos, Estudos, Saúde, Finanças, Compras
Extras	Projetos, Adicionar área
Conta	Círculo, Ajustes, Sair
Os ícones das áreas e de Projetos são coloridos; os demais usam a cor do texto.
No celular
Até 760 px, a sidebar dá lugar a uma barra inferior fixa com Hoje, Agenda, Tarefas e Mais. Ela respeita a área segura do aparelho e tem sombra para cima.
Componentes
Quase todo controle tem 44 px de altura, bom alvo para toque.
Botões
Variante	Aparência	Medidas
Principal (+ Registrar)	Fundo #C7CBB8, texto #0B0B0A, peso 600, tecla embutida	44 px, raio 8, padding 6 × 10
Contorno (Planejar, Descartar)	Transparente, borda 1 px #7E8176, peso 500	44 px, raio 8, padding 6 × 10
Texto (Abrir Agenda do dia)	Sem borda nem fundo, peso 500	44 px de altura
Ícone (setas, “⋯”, sino)	Sem borda, cor #B3B7AA	44 × 44, raio 8 ou 12
Outros
Componente	Especificação
Busca / comando	440 × 38 px, fundo #0F0F0E, borda #2A2A28, raio 10, atalho Ctrl K
Tecla (kbd)	JetBrains Mono 14 px, borda 1 px, raio 8, padding 0 × 6
Contador do sino	Selo redondo verde floresta no canto do ícone
Aviso	Fundo #171716, borda #7E8176, raio 8, padding 10 × 14, texto 14 px
Cartão de saudação	Fundo #0F0F0E, borda #2A2A28, raio 24, padding 20, H1 em Fraunces
Widget lateral	360 px, raio 16, padding 16, gap 12; ícone, título, contador mono, “⋯”, texto e link
Primeiros passos	Raio 20, padding 16 × 20; passo feito com ✓, “Feito” verde e título riscado
Barra flutuante de treino	Fixa embaixo, borda e ponto laranja, tempo em mono, ação Voltar
Responsivo, acessibilidade e pontos a revisar
O app troca para o modo celular abaixo de 761 px e trata toque e movimento reduzido no CSS.
• Breakpoints: 761 px é o principal; há ajustes em 360, 480, 560, 640, 768, 1024, 1280 e 1536 px.
• Toque: existe regra própria para pointer: coarse.
• Movimento: o CSS responde a prefers-reduced-motion.
• Foco: use --cor-foco no anel de foco.
Pontos a revisar
[ ] --radius-card vale 12 px na raiz e 22 px no body; --radius-panel, 14 e 24 px.
[ ] Os cartões usam raios de 16, 20 e 24 px. Vale reduzir para dois.
[ ] Itens do menu têm 40 px, abaixo dos 44 px dos botões.
[ ] A 863 px de altura, o menu ganha barra de rolagem e os itens ficam 10 px mais estreitos.
Não foram inspecionados: tema claro na tela, layout de celular, modais, formulários e as outras páginas. Os valores desses temas vêm do CSS.