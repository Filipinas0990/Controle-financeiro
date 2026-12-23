import { GRUPOS, EQUIPAMENTOS, NIVEIS, MEDICOES } from '../../../backend/src/compartilhado/treinos.js';

/* ------------------------------------------------------------------ *
 *  Biblioteca de exercícios prontos
 *
 *  O id é fixo (vai gravado nas fichas e no histórico): para renomear,
 *  mude só o nome. Os exercícios próprios da conta vêm da API e usam o
 *  uuid como id; os dois tipos aparecem juntos na biblioteca.
 *
 *  Cada um: músculo principal (grupo), auxiliares, equipamento, nível,
 *  como se mede, categoria e uma dica curta de execução.
 * ------------------------------------------------------------------ */

export { GRUPOS, EQUIPAMENTOS, NIVEIS, MEDICOES };

export const CATEGORIAS = {
  musculacao:  'Musculação',
  pliometria:  'Pliometria',
  cardio:      'Cardio',
  alongamento: 'Alongamento e mobilidade',
};

/** Regiões simples para quem não sabe os nomes técnicos dos 16 músculos. */
export const REGIOES = {
  peito:   { rotulo: 'Peito',   grupos: ['peito'] },
  costas:  { rotulo: 'Costas',  grupos: ['costas', 'lombar', 'trapezio'] },
  pernas:  { rotulo: 'Pernas',  grupos: ['quadriceps', 'posterior', 'gluteos', 'abdutores', 'adutores', 'panturrilha'] },
  bracos:  { rotulo: 'Braços',  grupos: ['biceps', 'triceps', 'antebraco'] },
  ombros:  { rotulo: 'Ombros',  grupos: ['ombros', 'trapezio', 'pescoco'] },
  abdomen: { rotulo: 'Abdômen', grupos: ['abdomen', 'lombar'] },
};

const ex = (id, nome, grupo, equipamento, { aux = [], nivel = 'iniciante', medicao = 'carga_reps', cat = 'musculacao', dica = '', apelidos = '' } = {}) =>
  ({ id, nome, grupo, equipamento, auxiliares: aux, nivel, medicao, categoria: cat, dica, apelidos, pronto: true });

const corpo = 'peso-corporal';

export const CATALOGO = [
  // Peito
  ex('supino-reto-barra', 'Supino reto com barra', 'peito', 'barra', { aux: ['triceps', 'ombros'], nivel: 'intermediario', apelidos: 'empurrar barra deitado banco peitoral', dica: 'Pés firmes no chão e escápulas encaixadas no banco. Desça a barra até a linha do peito, cotovelos um pouco abaixo da linha dos ombros, e empurre de volta.' }),
  ex('supino-reto-halteres', 'Supino reto com halteres', 'peito', 'halteres', { aux: ['triceps', 'ombros'], apelidos: 'empurrar peso deitado banco peitoral', dica: 'Desça os halteres ao lado do peito até sentir alongar e suba juntando-os sobre o peito, sem bater um no outro.' }),
  ex('supino-inclinado-barra', 'Supino inclinado com barra', 'peito', 'barra', { aux: ['ombros', 'triceps'], nivel: 'intermediario', apelidos: 'banco inclinado peito cima superior', dica: 'Banco entre 30° e 45°. A barra desce até a parte de cima do peito, perto da clavícula.' }),
  ex('supino-inclinado-halteres', 'Supino inclinado com halteres', 'peito', 'halteres', { aux: ['ombros', 'triceps'], apelidos: 'banco inclinado peito cima superior', dica: 'Banco inclinado, halteres descem ao lado da parte de cima do peito e sobem em arco.' }),
  ex('supino-declinado', 'Supino declinado', 'peito', 'barra', { aux: ['triceps'], nivel: 'intermediario', apelidos: 'banco baixo peito inferior', dica: 'Pernas presas no apoio. A barra desce até a parte de baixo do peito, com controle.' }),
  ex('supino-maquina', 'Supino na máquina', 'peito', 'maquina', { aux: ['triceps', 'ombros'], apelidos: 'empurrar peito sentado aparelho chest press', dica: 'Ajuste o banco para a pegada ficar na altura do meio do peito. Empurre sem travar os cotovelos.' }),
  ex('supino-elastico', 'Supino com elástico', 'peito', 'elastico', { aux: ['triceps'], apelidos: 'empurrar peito banda faixa', dica: 'Elástico preso atrás das costas ou num ponto fixo. Empurre à frente do peito e volte devagar.' }),
  ex('crucifixo-halteres', 'Crucifixo com halteres', 'peito', 'halteres', { aux: ['ombros'], apelidos: 'abrir fechar bracos deitado fly', dica: 'Cotovelos levemente dobrados e fixos. Abra os braços em arco até alongar o peito e feche como num abraço.' }),
  ex('crucifixo-inclinado', 'Crucifixo inclinado', 'peito', 'halteres', { aux: ['ombros'], apelidos: 'abrir fechar bracos banco inclinado fly', dica: 'Mesmo movimento do crucifixo, com o banco inclinado: foco na parte de cima do peito.' }),
  ex('crossover', 'Crossover na polia', 'peito', 'polia', { apelidos: 'cabo peito puxar frente cruzar bracos', dica: 'Um passo à frente, tronco levemente inclinado. Traga as mãos para a frente do corpo, cruzando um pouco, e volte devagar.' }),
  ex('peck-deck', 'Voador (peck deck)', 'peito', 'maquina', { apelidos: 'fechar bracos sentado borboleta fly aparelho peitoral', dica: 'Costas apoiadas, cotovelos na altura dos ombros. Feche os braços à frente e segure um segundo.' }),
  ex('flexao', 'Flexão de braço', 'peito', corpo, { aux: ['triceps', 'ombros', 'abdomen'], medicao: 'reps', apelidos: 'apoio chao empurrar corpo', dica: 'Corpo reto da cabeça aos pés. Desça até o peito quase tocar o chão e empurre. Se pesar, apoie os joelhos.' }),
  ex('flexao-inclinada', 'Flexão inclinada (mãos no banco)', 'peito', corpo, { aux: ['triceps'], medicao: 'reps', apelidos: 'apoio leve banco parede', dica: 'Mãos num banco ou mesa firme: quanto mais alto, mais leve. Ótima para começar.' }),
  ex('flexao-declinada', 'Flexão declinada (pés no banco)', 'peito', corpo, { aux: ['ombros', 'triceps'], nivel: 'intermediario', medicao: 'reps', apelidos: 'apoio pes altos', dica: 'Pés no banco, mãos no chão. Mais peso na parte de cima do peito e nos ombros.' }),

  // Costas
  ex('puxada-frente', 'Puxada na frente', 'costas', 'polia', { aux: ['biceps'], apelidos: 'puxar de cima polia alta puxador barra sentado lat pulldown dorsal', dica: 'Peito aberto, puxe a barra até a parte de cima do peito levando os cotovelos para baixo e para trás.' }),
  ex('puxada-supinada', 'Puxada com pegada supinada', 'costas', 'polia', { aux: ['biceps'], apelidos: 'puxar de cima palma pra frente fechado puxador alto', dica: 'Palmas viradas para você, mãos na largura dos ombros. Puxe até o queixo passar da barra.' }),
  ex('barra-fixa', 'Barra fixa', 'costas', corpo, { aux: ['biceps', 'antebraco'], nivel: 'intermediario', medicao: 'reps', apelidos: 'pendurar puxar corpo cima pull up', dica: 'Comece pendurado com os braços esticados. Suba até o queixo passar da barra, sem balançar.' }),
  ex('barra-fixa-assistida', 'Barra fixa assistida', 'costas', 'maquina', { aux: ['biceps'], apelidos: 'graviton graviton assistida joelho apoio', dica: 'A carga da máquina ajuda: quanto mais peso, mais fácil. Vá reduzindo com o tempo.' }),
  ex('remada-curvada', 'Remada curvada com barra', 'costas', 'barra', { aux: ['biceps', 'lombar'], nivel: 'intermediario', apelidos: 'puxar barra inclinado costas', dica: 'Tronco inclinado à frente, coluna neutra. Puxe a barra até o umbigo apertando as escápulas.' }),
  ex('remada-cavalinho', 'Remada cavalinho', 'costas', 'barra', { aux: ['biceps', 'lombar'], nivel: 'intermediario', apelidos: 'barra t landmine puxar peito', dica: 'Barra presa num canto ou no aparelho. Tronco firme, puxe a pegada em direção ao abdômen.' }),
  ex('remada-unilateral', 'Remada unilateral com halter', 'costas', 'halteres', { aux: ['biceps'], apelidos: 'serrote um braco banco puxar halter', dica: 'Joelho e mão no banco. Puxe o halter em direção ao quadril, cotovelo rente ao corpo.' }),
  ex('remada-baixa', 'Remada baixa na polia', 'costas', 'polia', { aux: ['biceps'], apelidos: 'puxar sentado triangulo cabo remador', dica: 'Sentado, coluna reta. Puxe o triângulo até o abdômen e volte esticando os braços sem curvar as costas.' }),
  ex('remada-maquina', 'Remada na máquina', 'costas', 'maquina', { aux: ['biceps'], apelidos: 'puxar sentado aparelho costas peito apoiado', dica: 'Peito no apoio, puxe as alças levando os cotovelos para trás.' }),
  ex('remada-elastico', 'Remada com elástico', 'costas', 'elastico', { aux: ['biceps'], apelidos: 'puxar banda faixa costas', dica: 'Elástico preso à frente na altura do peito. Puxe até as mãos chegarem ao lado das costelas.' }),
  ex('remada-invertida', 'Remada invertida', 'costas', corpo, { aux: ['biceps'], medicao: 'reps', apelidos: 'australiana puxar debaixo barra', dica: 'Deitado sob uma barra baixa ou mesa firme, corpo reto. Puxe o peito até a barra.' }),
  ex('pulldown', 'Pulldown com braço estendido', 'costas', 'polia', { apelidos: 'empurrar barra pra baixo braco reto cabo dorsal', dica: 'Braços quase esticados, empurre a barra da altura dos olhos até as coxas em arco.' }),
  ex('pullover-halter', 'Pullover com halter', 'costas', 'halteres', { aux: ['peito', 'triceps'], apelidos: 'atras da cabeca deitado banco', dica: 'Deitado, halter acima do peito. Leve-o para trás da cabeça em arco, braços quase esticados, e volte.' }),

  // Ombros e trapézio
  ex('desenvolvimento-halteres', 'Desenvolvimento com halteres', 'ombros', 'halteres', { aux: ['triceps'], apelidos: 'empurrar pra cima sentado ombro shoulder press', dica: 'Sentado com as costas apoiadas. Empurre os halteres da altura das orelhas até em cima, sem travar os cotovelos.' }),
  ex('desenvolvimento-barra', 'Desenvolvimento militar com barra', 'ombros', 'barra', { aux: ['triceps', 'abdomen'], nivel: 'intermediario', apelidos: 'empurrar barra acima da cabeca em pe', dica: 'Em pé, abdômen e glúteos firmes. Empurre a barra da frente do pescoço até acima da cabeça.' }),
  ex('desenvolvimento-maquina', 'Desenvolvimento na máquina', 'ombros', 'maquina', { aux: ['triceps'], apelidos: 'empurrar pra cima sentado aparelho ombro', dica: 'Ajuste o banco para a pegada começar na altura dos ombros. Empurre para cima e desça devagar.' }),
  ex('desenvolvimento-arnold', 'Desenvolvimento Arnold', 'ombros', 'halteres', { aux: ['triceps'], nivel: 'intermediario', apelidos: 'girar punho ombro cima', dica: 'Comece com as palmas viradas para você e gire as mãos enquanto empurra os halteres para cima.' }),
  ex('elevacao-lateral', 'Elevação lateral', 'ombros', 'halteres', { apelidos: 'abrir bracos lado levantar peso lateral ombro', dica: 'Braços levemente dobrados. Suba os halteres pelos lados até a altura dos ombros, como quem derrama água de uma jarra.' }),
  ex('elevacao-lateral-polia', 'Elevação lateral na polia', 'ombros', 'polia', { apelidos: 'abrir braco lado cabo ombro', dica: 'Polia baixa, cabo passando à frente do corpo. Suba o braço pelo lado até a altura do ombro.' }),
  ex('elevacao-lateral-elastico', 'Elevação lateral com elástico', 'ombros', 'elastico', { apelidos: 'abrir bracos lado faixa ombro', dica: 'Pise no elástico e suba os braços pelos lados até a altura dos ombros.' }),
  ex('elevacao-frontal', 'Elevação frontal', 'ombros', 'halteres', { apelidos: 'levantar braco frente ombro', dica: 'Suba os halteres à frente até a altura dos olhos, sem balançar o tronco.' }),
  ex('crucifixo-inverso', 'Crucifixo inverso', 'ombros', 'halteres', { aux: ['costas', 'trapezio'], apelidos: 'voador inverso posterior de ombro abrir bracos costas', dica: 'Tronco inclinado à frente. Abra os braços para os lados apertando a parte de trás dos ombros.' }),
  ex('face-pull', 'Face pull na polia', 'ombros', 'polia', { aux: ['trapezio'], apelidos: 'puxar corda rosto testa cabo posterior ombro', dica: 'Corda na altura do rosto. Puxe abrindo as mãos para os lados das orelhas, cotovelos altos.' }),
  ex('remada-alta', 'Remada alta', 'ombros', 'barra', { aux: ['trapezio'], nivel: 'intermediario', apelidos: 'puxar barra queixo peito trapezio', dica: 'Pegada um pouco mais larga que os ombros. Puxe a barra até o peito com os cotovelos subindo à frente.' }),
  ex('flexao-pike', 'Flexão pike', 'ombros', corpo, { aux: ['triceps'], nivel: 'avancado', medicao: 'reps', apelidos: 'flexao ombro quadril alto', dica: 'Quadril alto, corpo em V invertido. Desça a cabeça em direção ao chão entre as mãos e empurre.' }),
  ex('encolhimento', 'Encolhimento com halteres', 'trapezio', 'halteres', { apelidos: 'subir ombro orelha trapezio', dica: 'Braços esticados ao lado do corpo. Suba os ombros em direção às orelhas, segure e desça devagar.' }),
  ex('encolhimento-barra', 'Encolhimento com barra', 'trapezio', 'barra', { apelidos: 'subir ombro orelha barra trapezio', dica: 'Barra à frente das coxas. Suba só os ombros, sem dobrar os cotovelos.' }),
  ex('caminhada-fazendeiro', 'Caminhada do fazendeiro', 'trapezio', 'halteres', { aux: ['antebraco', 'abdomen'], medicao: 'tempo', apelidos: 'andar segurando peso pegada', dica: 'Um peso pesado em cada mão, tronco ereto. Caminhe em passos curtos sem deixar os ombros caírem.' }),

  // Braços
  ex('rosca-direta', 'Rosca direta com barra', 'biceps', 'barra', { aux: ['antebraco'], apelidos: 'dobrar braco frente biceps barra w reta', dica: 'Cotovelos colados ao corpo. Suba a barra sem balançar o tronco e desça até esticar os braços.' }),
  ex('rosca-alternada', 'Rosca alternada com halteres', 'biceps', 'halteres', { aux: ['antebraco'], apelidos: 'dobrar braco biceps halter um de cada vez', dica: 'Um braço de cada vez, girando a palma para cima enquanto sobe.' }),
  ex('rosca-martelo', 'Rosca martelo', 'biceps', 'halteres', { aux: ['antebraco'], apelidos: 'pegada neutra biceps antebraco halter', dica: 'Palmas viradas uma para a outra o tempo todo, como quem segura um martelo.' }),
  ex('rosca-scott', 'Rosca Scott', 'biceps', 'maquina', { apelidos: 'biceps banco apoiado maquina aparelho braco', dica: 'Braços apoiados no banco inclinado. Desça até quase esticar e suba sem tirar os cotovelos do apoio.' }),
  ex('rosca-concentrada', 'Rosca concentrada', 'biceps', 'halteres', { apelidos: 'biceps sentado cotovelo coxa perna', dica: 'Sentado, cotovelo apoiado na parte de dentro da coxa. Suba o halter devagar e aperte no alto.' }),
  ex('rosca-inclinada', 'Rosca inclinada com halteres', 'biceps', 'halteres', { nivel: 'intermediario', apelidos: 'biceps banco inclinado', dica: 'Encostado num banco inclinado, braços pendurados para trás. Suba sem mexer os cotovelos.' }),
  ex('rosca-polia', 'Rosca na polia', 'biceps', 'polia', { aux: ['antebraco'], apelidos: 'biceps cabo baixo barra', dica: 'Polia baixa com barra. Cotovelos fixos ao lado do corpo durante todo o movimento.' }),
  ex('rosca-elastico', 'Rosca com elástico', 'biceps', 'elastico', { apelidos: 'biceps faixa banda', dica: 'Pise no elástico e faça a rosca com os cotovelos colados ao corpo.' }),
  ex('triceps-polia', 'Tríceps na polia', 'triceps', 'polia', { apelidos: 'empurrar barra pra baixo cabo pulley triceps braco tras', dica: 'Cotovelos colados ao corpo. Empurre a barra para baixo até esticar os braços e volte até a altura do peito.' }),
  ex('triceps-corda', 'Tríceps com corda', 'triceps', 'polia', { apelidos: 'puxar corda pra baixo cabo pulley triceps abrir ponta', dica: 'Empurre a corda para baixo e abra as pontas para os lados no fim do movimento.' }),
  ex('triceps-testa', 'Tríceps testa', 'triceps', 'barra', { nivel: 'intermediario', apelidos: 'deitado barra testa dobrar cotovelo', dica: 'Deitado, braços apontando para o teto. Dobre só os cotovelos, levando a barra até perto da testa.' }),
  ex('triceps-frances', 'Tríceps francês com halter', 'triceps', 'halteres', { apelidos: 'atras da cabeca esticar braco cima', dica: 'Halter seguro com as duas mãos atrás da cabeça. Estique os braços para cima sem abrir os cotovelos.' }),
  ex('triceps-coice', 'Tríceps coice', 'triceps', 'halteres', { apelidos: 'esticar braco pra tras inclinado', dica: 'Tronco inclinado, cotovelo fixo ao lado do corpo. Estique o braço para trás e segure um segundo.' }),
  ex('triceps-elastico', 'Tríceps com elástico', 'triceps', 'elastico', { apelidos: 'empurrar faixa banda pra baixo', dica: 'Elástico preso no alto. Empurre para baixo com os cotovelos colados ao corpo.' }),
  ex('mergulho', 'Mergulho nas paralelas', 'triceps', corpo, { aux: ['peito', 'ombros'], nivel: 'intermediario', medicao: 'reps', apelidos: 'paralela dips barra descer corpo', dica: 'Corpo reto entre as barras. Desça até os cotovelos formarem 90° e empurre de volta.' }),
  ex('mergulho-banco', 'Mergulho no banco', 'triceps', corpo, { aux: ['ombros'], medicao: 'reps', apelidos: 'triceps banco cadeira', dica: 'Mãos na beira do banco, pernas à frente. Desça o quadril dobrando os cotovelos e suba.' }),
  ex('flexao-diamante', 'Flexão diamante', 'triceps', corpo, { aux: ['peito'], nivel: 'intermediario', medicao: 'reps', apelidos: 'flexao fechada maos juntas', dica: 'Mãos juntas formando um losango embaixo do peito. Cotovelos rentes ao corpo na descida.' }),
  ex('rosca-punho', 'Rosca de punho', 'antebraco', 'barra', { apelidos: 'pulso antebraco palma cima', dica: 'Antebraços apoiados nas coxas, palmas para cima. Mexa só os punhos.' }),
  ex('rosca-punho-inversa', 'Rosca de punho inversa', 'antebraco', 'barra', { apelidos: 'pulso antebraco palma baixo', dica: 'Igual à rosca de punho, com as palmas viradas para baixo. Use pouco peso.' }),
  ex('suspensao-barra', 'Suspensão na barra', 'antebraco', corpo, { aux: ['costas', 'ombros'], medicao: 'tempo', apelidos: 'pendurar barra segurar pegada dead hang', dica: 'Fique pendurado na barra com os braços esticados pelo tempo que aguentar, ombros ativos.' }),

  // Pernas
  ex('agachamento-livre', 'Agachamento livre', 'quadriceps', 'barra', { aux: ['gluteos', 'posterior', 'lombar'], nivel: 'intermediario', apelidos: 'agachar barra costas perna coxa', dica: 'Barra apoiada nas costas, pés na largura dos ombros. Desça como quem senta, joelhos na direção dos pés, e suba empurrando o chão.' }),
  ex('agachamento-corpo', 'Agachamento sem peso', 'quadriceps', corpo, { aux: ['gluteos'], medicao: 'reps', apelidos: 'agachar livre perna coxa', dica: 'Braços à frente para equilibrar. Desça até onde conseguir com a coluna reta e suba.' }),
  ex('agachamento-goblet', 'Agachamento goblet', 'quadriceps', 'kettlebell', { aux: ['gluteos', 'abdomen'], apelidos: 'agachar segurando peso peito halter', dica: 'Peso seguro junto ao peito. Desça entre as pernas com o tronco ereto.' }),
  ex('agachamento-frontal', 'Agachamento frontal', 'quadriceps', 'barra', { aux: ['gluteos', 'abdomen'], nivel: 'avancado', apelidos: 'agachar barra frente ombro', dica: 'Barra apoiada na frente dos ombros, cotovelos altos. Tronco bem ereto na descida.' }),
  ex('agachamento-smith', 'Agachamento no Smith', 'quadriceps', 'maquina', { aux: ['gluteos'], apelidos: 'barra guiada aparelho agachar perna', dica: 'Barra guiada nas costas, pés um pouco à frente. Desça controlando e suba sem travar os joelhos.' }),
  ex('agachamento-salto', 'Agachamento com salto', 'quadriceps', corpo, { aux: ['gluteos', 'panturrilha'], nivel: 'intermediario', medicao: 'reps', cat: 'pliometria', apelidos: 'pular agachando', dica: 'Agache e salte o mais alto que puder. Aterrisse macio, já descendo para o próximo.' }),
  ex('salto-caixa', 'Salto na caixa', 'quadriceps', corpo, { aux: ['gluteos', 'panturrilha'], nivel: 'intermediario', medicao: 'reps', cat: 'pliometria', apelidos: 'box jump pular caixote', dica: 'Salte com as duas pernas para cima de uma caixa firme e desça andando, um pé de cada vez.' }),
  ex('leg-press', 'Leg press', 'quadriceps', 'maquina', { aux: ['gluteos'], apelidos: 'empurrar plataforma perna sentado 45 horizontal aparelho coxa', dica: 'Costas inteiras no encosto. Desça até os joelhos formarem cerca de 90° sem tirar o quadril do banco.' }),
  ex('cadeira-extensora', 'Cadeira extensora', 'quadriceps', 'maquina', { apelidos: 'esticar perna sentado levantar joelho coxa frente aparelho', dica: 'Estique as pernas até em cima, segure um segundo e desça devagar.' }),
  ex('afundo', 'Afundo com halteres', 'quadriceps', 'halteres', { aux: ['gluteos'], apelidos: 'avanco passo frente perna bumbum', dica: 'Um passo à frente, desça o joelho de trás em direção ao chão e volte. Tronco ereto.' }),
  ex('passada', 'Passada andando', 'quadriceps', 'halteres', { aux: ['gluteos', 'posterior'], apelidos: 'avanco andando perna', dica: 'Afundos seguidos andando para a frente, alternando as pernas.' }),
  ex('bulgaro', 'Agachamento búlgaro', 'quadriceps', 'halteres', { aux: ['gluteos'], nivel: 'intermediario', apelidos: 'uma perna pe no banco atras bumbum coxa', dica: 'Pé de trás apoiado num banco. Desça na perna da frente até a coxa ficar paralela ao chão.' }),
  ex('subida-banco', 'Subida no banco', 'quadriceps', 'halteres', { aux: ['gluteos'], apelidos: 'step up degrau caixa perna', dica: 'Suba num banco firme empurrando com a perna de cima, sem dar impulso com a de baixo.' }),
  ex('hack', 'Agachamento hack', 'quadriceps', 'maquina', { aux: ['gluteos'], apelidos: 'hack squat maquina costas encostadas perna', dica: 'Costas no encosto da máquina. Desça até 90° e suba empurrando com o pé inteiro.' }),
  ex('cadeirinha', 'Cadeirinha na parede', 'quadriceps', corpo, { aux: ['gluteos'], medicao: 'tempo', apelidos: 'isometria parede sentado', dica: 'Costas na parede, joelhos a 90°, como se estivesse sentado numa cadeira invisível. Segure.' }),
  ex('stiff', 'Stiff', 'posterior', 'barra', { aux: ['gluteos', 'lombar'], nivel: 'intermediario', apelidos: 'descer barra frente perna reta coxa tras bumbum', dica: 'Joelhos quase esticados. Desça a barra rente às pernas levando o quadril para trás, coluna reta.' }),
  ex('terra-romeno-halteres', 'Levantamento romeno com halteres', 'posterior', 'halteres', { aux: ['gluteos', 'lombar'], apelidos: 'rdl stiff halter coxa tras bumbum', dica: 'Joelhos levemente dobrados. Leve o quadril para trás até sentir a parte de trás da coxa alongar e volte.' }),
  ex('mesa-flexora', 'Mesa flexora', 'posterior', 'maquina', { apelidos: 'dobrar perna deitado barriga pra baixo coxa tras aparelho', dica: 'Deitado de bruços, traga os calcanhares em direção aos glúteos sem tirar o quadril do banco.' }),
  ex('cadeira-flexora', 'Cadeira flexora', 'posterior', 'maquina', { apelidos: 'dobrar perna sentado puxar rolo coxa tras aparelho', dica: 'Sentado, dobre os joelhos puxando o rolo para baixo e volte devagar.' }),
  ex('levantamento-terra', 'Levantamento terra', 'posterior', 'barra', { aux: ['costas', 'gluteos', 'lombar', 'trapezio'], nivel: 'avancado', apelidos: 'deadlift puxar barra chao', dica: 'Barra encostada nas canelas, coluna neutra. Levante empurrando o chão com os pés e estenda o quadril no alto.' }),
  ex('bom-dia', 'Bom-dia com barra', 'posterior', 'barra', { aux: ['lombar', 'gluteos'], nivel: 'avancado', apelidos: 'good morning inclinar tronco', dica: 'Barra nas costas, joelhos levemente dobrados. Incline o tronco à frente levando o quadril para trás.' }),
  ex('flexao-nordica', 'Flexão nórdica', 'posterior', corpo, { nivel: 'avancado', medicao: 'reps', apelidos: 'ajoelhado descer frente coxa tras', dica: 'Ajoelhado com os calcanhares presos. Desça o corpo à frente o mais devagar possível.' }),
  ex('elevacao-pelvica', 'Elevação pélvica', 'gluteos', 'barra', { aux: ['posterior'], nivel: 'intermediario', apelidos: 'hip thrust bumbum quadril subir banco', dica: 'Costas apoiadas no banco, barra no quadril. Suba o quadril até alinhar com o tronco e aperte os glúteos.' }),
  ex('ponte-gluteo', 'Ponte de glúteo', 'gluteos', corpo, { aux: ['posterior'], medicao: 'reps', apelidos: 'bumbum chao subir quadril deitado', dica: 'Deitado, joelhos dobrados. Suba o quadril apertando os glúteos e desça devagar.' }),
  ex('gluteo-polia', 'Glúteo na polia', 'gluteos', 'polia', { apelidos: 'coice perna cabo tornozeleira bumbum chutar tras', dica: 'Tornozeleira na polia baixa. Leve a perna esticada para trás sem arquear a lombar.' }),
  ex('coice-quatro-apoios', 'Coice em quatro apoios', 'gluteos', corpo, { medicao: 'reps', apelidos: 'bumbum caneleira chao quatro apoios', dica: 'Em quatro apoios, empurre um pé em direção ao teto com o joelho dobrado.' }),
  ex('abducao', 'Cadeira abdutora', 'abdutores', 'maquina', { aux: ['gluteos'], apelidos: 'abrir perna sentado fora aparelho bumbum lateral', dica: 'Sentado, abra as pernas contra a resistência e volte devagar.' }),
  ex('abducao-elastico', 'Abdução com elástico', 'abdutores', 'elastico', { aux: ['gluteos'], apelidos: 'abrir perna miniband faixa lateral', dica: 'Elástico acima dos joelhos. Deitado de lado ou em pé, afaste a perna contra o elástico.' }),
  ex('cadeira-adutora', 'Cadeira adutora', 'adutores', 'maquina', { apelidos: 'fechar perna sentado dentro interno coxa aparelho', dica: 'Sentado, feche as pernas contra a resistência e volte sem deixar o peso bater.' }),
  ex('agachamento-sumo', 'Agachamento sumô', 'adutores', 'halteres', { aux: ['gluteos', 'quadriceps'], apelidos: 'agachar pernas abertas interno coxa', dica: 'Pés bem afastados e virados para fora. Desça com o peso entre as pernas, tronco ereto.' }),
  ex('prancha-copenhague', 'Prancha de Copenhague', 'adutores', corpo, { aux: ['abdomen'], nivel: 'avancado', medicao: 'tempo', apelidos: 'interno coxa banco lateral', dica: 'Prancha lateral com a perna de cima apoiada num banco. Segure o quadril alto.' }),
  ex('panturrilha-em-pe', 'Panturrilha em pé', 'panturrilha', 'maquina', { apelidos: 'batata da perna ponta do pe gemeos aparelho', dica: 'Suba na ponta dos pés o mais alto possível, segure e desça abaixo da linha do apoio.' }),
  ex('panturrilha-sentado', 'Panturrilha sentado', 'panturrilha', 'maquina', { apelidos: 'batata da perna sentado soleo aparelho', dica: 'Joelhos dobrados sob o apoio. Suba os calcanhares e desça alongando bem.' }),
  ex('panturrilha-degrau', 'Panturrilha no degrau', 'panturrilha', corpo, { medicao: 'reps', apelidos: 'batata da perna escada step', dica: 'Ponta dos pés na beira de um degrau. Desça os calcanhares e suba o máximo que der.' }),
  ex('panturrilha-leg', 'Panturrilha no leg press', 'panturrilha', 'maquina', { apelidos: 'batata da perna plataforma leg', dica: 'Só a ponta dos pés na plataforma, pernas quase esticadas. Empurre com os tornozelos.' }),

  // Abdômen, lombar e pescoço
  ex('prancha', 'Prancha', 'abdomen', corpo, { aux: ['ombros', 'lombar'], medicao: 'tempo', apelidos: 'barriga core isometria chao', dica: 'Antebraços no chão, corpo reto da cabeça aos pés. Aperte o abdômen e os glúteos e segure.' }),
  ex('prancha-lateral', 'Prancha lateral', 'abdomen', corpo, { aux: ['abdutores', 'ombros'], medicao: 'tempo', apelidos: 'obliquo barriga lado core', dica: 'Apoiado num antebraço, corpo de lado e reto. Não deixe o quadril cair.' }),
  ex('abdominal-supra', 'Abdominal supra', 'abdomen', corpo, { medicao: 'reps', apelidos: 'barriga chao tradicional abs crunch', dica: 'Deitado, joelhos dobrados. Suba só os ombros do chão enrolando a coluna, sem puxar o pescoço.' }),
  ex('abdominal-infra', 'Abdominal infra', 'abdomen', corpo, { medicao: 'reps', apelidos: 'barriga baixo pernas chao abs', dica: 'Deitado, traga os joelhos ao peito tirando o quadril do chão e desça devagar.' }),
  ex('abdominal-bicicleta', 'Abdominal bicicleta', 'abdomen', corpo, { medicao: 'reps', apelidos: 'obliquo barriga pedalar', dica: 'Leve o cotovelo em direção ao joelho oposto, alternando como se pedalasse.' }),
  ex('abdominal-polia', 'Abdominal na polia', 'abdomen', 'polia', { apelidos: 'barriga corda ajoelhado cabo', dica: 'Ajoelhado de frente para a polia, corda atrás da cabeça. Enrole o tronco para baixo.' }),
  ex('elevacao-pernas', 'Elevação de pernas', 'abdomen', corpo, { nivel: 'intermediario', medicao: 'reps', apelidos: 'barra pendurado levantar pernas infra barriga', dica: 'Deitado ou pendurado na barra, suba as pernas esticadas sem embalar.' }),
  ex('dead-bug', 'Dead bug', 'abdomen', corpo, { medicao: 'reps', apelidos: 'inseto morto core barriga lombar', dica: 'Deitado, braços e pernas para cima. Estique braço e perna opostos mantendo a lombar colada no chão.' }),
  ex('giro-russo', 'Giro russo', 'abdomen', corpo, { medicao: 'reps', apelidos: 'russian twist obliquo barriga sentado', dica: 'Sentado com o tronco inclinado para trás, gire de um lado para o outro levando as mãos ao chão.' }),
  ex('roda-abdominal', 'Roda abdominal', 'abdomen', 'outro', { aux: ['ombros', 'lombar'], nivel: 'avancado', medicao: 'reps', apelidos: 'rodinha ab wheel barriga', dica: 'Ajoelhado, role a roda à frente até onde conseguir manter a lombar firme e volte.' }),
  ex('pallof', 'Pallof press na polia', 'abdomen', 'polia', { apelidos: 'core cabo lado antirotacao', dica: 'De lado para a polia, empurre a pegada à frente do peito sem deixar o tronco girar.' }),
  ex('escalador', 'Escalador', 'abdomen', corpo, { aux: ['ombros', 'quadriceps'], medicao: 'tempo', cat: 'cardio', apelidos: 'mountain climber correr chao', dica: 'Em posição de flexão, traga os joelhos ao peito alternando, rápido.' }),
  ex('extensao-lombar', 'Extensão lombar (banco romano)', 'lombar', corpo, { aux: ['gluteos', 'posterior'], medicao: 'reps', apelidos: 'costas baixo banco hiperextensao', dica: 'Quadril apoiado no banco. Desça o tronco e suba até alinhar com as pernas, sem passar disso.' }),
  ex('super-homem', 'Super-homem no chão', 'lombar', corpo, { aux: ['gluteos'], medicao: 'reps', apelidos: 'superman costas baixo chao', dica: 'De bruços, tire braços e pernas do chão ao mesmo tempo, segure e desça.' }),
  ex('perdigueiro', 'Perdigueiro (bird dog)', 'lombar', corpo, { aux: ['abdomen', 'gluteos'], medicao: 'reps', dica: 'Em quatro apoios, estique um braço e a perna oposta, segure e troque.' }),
  ex('pescoco-isometria', 'Isometria de pescoço', 'pescoco', corpo, { medicao: 'tempo', dica: 'Empurre a cabeça contra a própria mão (frente, trás e lados) sem deixar mexer. Força leve.' }),
  ex('pescoco-extensao', 'Extensão de pescoço deitado', 'pescoco', corpo, { aux: ['trapezio'], nivel: 'intermediario', medicao: 'reps', dica: 'De bruços com a cabeça para fora do banco. Suba a cabeça devagar até alinhar com o corpo.' }),

  // Corpo todo e cardio
  ex('burpee', 'Burpee', 'corpo-todo', corpo, { aux: ['peito', 'quadriceps'], medicao: 'reps', cat: 'cardio', dica: 'Agache, jogue as pernas para trás, faça uma flexão, volte e salte. Ritmo constante.' }),
  ex('polichinelo', 'Polichinelo', 'corpo-todo', corpo, { aux: ['panturrilha', 'ombros'], medicao: 'tempo', cat: 'cardio', dica: 'Salte abrindo pernas e braços e volte fechando. Bom para aquecer.' }),
  ex('pular-corda', 'Pular corda', 'corpo-todo', 'outro', { aux: ['panturrilha'], medicao: 'tempo', cat: 'cardio', dica: 'Saltos baixos na ponta dos pés, giro vindo dos punhos.' }),
  ex('remo-ergometro', 'Remo ergômetro', 'corpo-todo', 'maquina', { aux: ['costas', 'quadriceps'], medicao: 'distancia', cat: 'cardio', dica: 'Empurre com as pernas primeiro, depois incline o tronco e puxe com os braços. Volte na ordem inversa.' }),
  ex('kettlebell-swing', 'Kettlebell swing', 'corpo-todo', 'kettlebell', { aux: ['gluteos', 'posterior', 'lombar'], nivel: 'intermediario', dica: 'O impulso vem do quadril, não dos braços. Leve o peso até a altura do peito e deixe descer entre as pernas.' }),
  ex('levantamento-turco', 'Levantamento turco', 'corpo-todo', 'kettlebell', { aux: ['ombros', 'abdomen'], nivel: 'avancado', medicao: 'reps', dica: 'Do chão até ficar em pé com o peso esticado acima da cabeça, por etapas, sem tirar o olho dele.' }),
  ex('thruster', 'Thruster', 'corpo-todo', 'barra', { aux: ['quadriceps', 'ombros'], nivel: 'avancado', dica: 'Agachamento frontal seguido de um desenvolvimento acima da cabeça, num movimento só.' }),
  ex('power-clean', 'Arremesso (power clean)', 'corpo-todo', 'barra', { aux: ['posterior', 'trapezio', 'quadriceps'], nivel: 'avancado', dica: 'Puxe a barra do chão com explosão de quadril e receba-a apoiada na frente dos ombros.' }),

  // Alongamento e mobilidade
  ex('alongamento-posterior', 'Alongamento de posterior de coxa', 'posterior', corpo, { medicao: 'tempo', cat: 'alongamento', dica: 'Uma perna esticada à frente, incline o tronco com a coluna reta até sentir alongar. 30 s cada lado.' }),
  ex('alongamento-quadriceps', 'Alongamento de quadríceps em pé', 'quadriceps', corpo, { medicao: 'tempo', cat: 'alongamento', dica: 'Segure o pé atrás do corpo, joelhos juntos, quadril levemente à frente.' }),
  ex('alongamento-quadril', 'Alongamento do flexor do quadril', 'quadriceps', corpo, { aux: ['gluteos'], medicao: 'tempo', cat: 'alongamento', dica: 'Em posição de afundo com o joelho de trás no chão. Leve o quadril à frente sem arquear a lombar.' }),
  ex('alongamento-peitoral', 'Alongamento de peitoral na parede', 'peito', corpo, { aux: ['ombros'], medicao: 'tempo', cat: 'alongamento', dica: 'Antebraço apoiado num batente, gire o corpo para o lado oposto até sentir o peito.' }),
  ex('alongamento-panturrilha', 'Alongamento de panturrilha na parede', 'panturrilha', corpo, { medicao: 'tempo', cat: 'alongamento', dica: 'Mãos na parede, uma perna atrás esticada com o calcanhar no chão.' }),
  ex('alongamento-pescoco', 'Alongamento lateral do pescoço', 'pescoco', corpo, { aux: ['trapezio'], medicao: 'tempo', cat: 'alongamento', dica: 'Incline a orelha em direção ao ombro e deixe o peso da mão ajudar, de leve.' }),
  ex('gato-camelo', 'Gato e camelo', 'lombar', corpo, { aux: ['costas'], medicao: 'reps', cat: 'alongamento', dica: 'Em quatro apoios, alterne arredondar e afundar a coluna, devagar, acompanhando a respiração.' }),
  ex('rotacao-toracica', 'Rotação torácica deitado', 'costas', corpo, { aux: ['peito'], medicao: 'reps', cat: 'alongamento', dica: 'Deitado de lado, joelhos dobrados. Abra o braço de cima para o outro lado seguindo com o olhar.' }),
];

const POR_ID = new Map(CATALOGO.map(e => [e.id, e]));

/** Exercício próprio no mesmo formato dos prontos. */
const proprio = e => ({
  ...e, auxiliares: e.auxiliares ?? [], medicao: e.medicao ?? 'carga_reps', nivel: null, categoria: 'musculacao', dica: '', apelidos: '', pronto: false,
});

/** Biblioteca completa: os próprios primeiro, depois os prontos. */
export function biblioteca(proprios = []) {
  return [...proprios.map(proprio), ...CATALOGO];
}

/** Acha pelo id (pronto ou próprio). Exercício apagado: null (o histórico usa o nome guardado). */
export function acharExercicio(id, proprios = []) {
  if (POR_ID.has(id)) return POR_ID.get(id);
  const meu = proprios.find(e => e.id === id);
  return meu ? proprio(meu) : null;
}

/** Como o exercício se mede (o apagado ou desconhecido conta como carga e repetições). */
export const medicaoDe = (id, proprios = []) => acharExercicio(id, proprios)?.medicao ?? 'carga_reps';

export const semAcento = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const textoBuscavel = e => semAcento([
  e.nome,
  GRUPOS[e.grupo] ?? '',
  EQUIPAMENTOS[e.equipamento] ?? '',
  e.apelidos ?? '',
  e.dica ?? '',
].join(' '));

/**
 * Busca sem acento por nome, músculo, equipamento, apelidos populares ou
 * descrição do movimento (todas as palavras digitadas precisam bater),
 * mais os filtros da biblioteca e do seletor.
 * `musculo` vale para o principal e para os auxiliares; `regiao` agrupa
 * músculos em áreas simples (peito, costas, pernas, braços, ombros, abdômen).
 */
export function filtrarExercicios(lista, { texto = '', grupo = '', musculo = '', regiao = '', equipamento = '', nivel = '', categoria = '' } = {}) {
  const palavras = semAcento(texto.trim()).split(/\s+/).filter(Boolean);
  const gruposRegiao = regiao ? (REGIOES[regiao]?.grupos ?? []) : null;
  return lista.filter(e => (!grupo || e.grupo === grupo)
    && (!musculo || e.grupo === musculo || e.auxiliares?.includes(musculo))
    && (!gruposRegiao || gruposRegiao.includes(e.grupo))
    && (!equipamento || e.equipamento === equipamento)
    && (!nivel || e.nivel === nivel)
    && (!categoria || e.categoria === categoria)
    && (!palavras.length || palavras.every(p => textoBuscavel(e).includes(p))));
}
