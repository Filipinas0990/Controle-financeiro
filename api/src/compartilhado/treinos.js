/* ------------------------------------------------------------------ *
 *  Treinos: listas fixas usadas pela API (validação) e pelo app (telas)
 * ------------------------------------------------------------------ */

/**
 * Músculos: o principal de cada exercício, os auxiliares, o mapa do corpo,
 * as dores do check-in e as regiões a poupar. Os ids vão gravados no
 * histórico: para renomear, mude só o rótulo.
 */
export const GRUPOS = {
  peito:       'Peitoral',
  ombros:      'Ombros',
  biceps:      'Bíceps',
  triceps:     'Tríceps',
  antebraco:   'Antebraços',
  abdomen:     'Abdômen e oblíquos',
  costas:      'Costas (dorsais)',
  trapezio:    'Trapézio',
  lombar:      'Lombar',
  gluteos:     'Glúteos',
  quadriceps:  'Quadríceps',
  posterior:   'Posterior de coxa',
  adutores:    'Adutores',
  abdutores:   'Abdutores',
  panturrilha: 'Panturrilhas',
  pescoco:     'Pescoço',
  'corpo-todo': 'Corpo todo',
};

/** Os 16 que aparecem no desenho do corpo (corpo todo não tem lugar nele). */
export const MUSCULOS_DO_MAPA = Object.keys(GRUPOS).filter(g => g !== 'corpo-todo');

export const EQUIPAMENTOS = {
  barra:           'Barra',
  halteres:        'Halteres',
  maquina:         'Máquina',
  polia:           'Polia',
  'peso-corporal': 'Peso do corpo',
  kettlebell:      'Kettlebell',
  elastico:        'Elástico',
  outro:           'Outro',
};

export const NIVEIS = { iniciante: 'Iniciante', intermediario: 'Intermediário', avancado: 'Avançado' };

export const OBJETIVOS = {
  forca:           'Ficar mais forte',
  massa:           'Ganhar massa',
  corrida:         'Correr melhor',
  saude:           'Saúde e constância',
  condicionamento: 'Condicionamento',
};

/** Como um exercício se mede: muda as colunas do treino ao vivo. */
export const MEDICOES = {
  carga_reps: 'Carga e repetições',
  reps:       'Só repetições',
  tempo:      'Tempo',
  distancia:  'Distância',
};

/** Aquecimento não conta como série válida (volume, anéis, recordes). */
export const TIPOS_SERIE = { normal: 'Normal', aquecimento: 'Aquecimento', drop: 'Drop set', falha: 'Até a falha' };

/** Tipos de sessão. Só musculação tem séries; as outras têm tempo, distância e esforço. */
export const TIPOS_TREINO = {
  forca:     'Musculação',
  corrida:   'Corrida',
  caminhada: 'Caminhada',
  bicicleta: 'Bicicleta',
  natacao:   'Natação',
  funcional: 'Funcional e mobilidade',
  esporte:   'Esporte',
  outro:     'Outra atividade',
};

/** O detalhe dentro de cada tipo (opcional na sessão). */
export const MODALIDADES = {
  corrida:   { rua: 'Corrida de rua', trilha: 'Corrida de trilha', esteira: 'Esteira' },
  caminhada: { caminhada: 'Caminhada', trilha: 'Trilha' },
  bicicleta: { rua: 'Pedal na rua', ergometrica: 'Bicicleta ergométrica' },
  natacao:   { piscina: 'Piscina', 'aguas-abertas': 'Águas abertas' },
  funcional: { funcional: 'Funcional', mobilidade: 'Mobilidade', yoga: 'Yoga', pilates: 'Pilates', alongamento: 'Alongamento' },
  esporte:   { futebol: 'Futebol', volei: 'Vôlei', basquete: 'Basquete', tenis: 'Tênis', 'beach-tennis': 'Beach tennis', lutas: 'Lutas e artes marciais' },
  outro:     {},
  forca:     {},
};

/** Todas as modalidades, sem repetir (para o schema da API). */
export const TODAS_MODALIDADES = [...new Set(Object.values(MODALIDADES).flatMap(Object.keys))];

/** Tipos que podem ter percurso de GPS. */
export const TIPOS_COM_GPS = ['corrida', 'caminhada', 'bicicleta'];

/** Foco de um treino de força: a pergunta do gerador e o dia planejado sem ficha. */
export const FOCOS = {
  corpo:    'Corpo todo',
  superior: 'Superior',
  inferior: 'Inferior',
  empurrar: 'Empurrar',
  puxar:    'Puxar',
  pernas:   'Pernas',
};

/** Programa: o que o assistente monta nas semanas. */
export const MODALIDADES_PROGRAMA = { forca: 'Musculação', corrida: 'Corrida', misto: 'Musculação e corrida' };

/** Metas do dia, treino ao vivo, perfil e prontidão, quando a pessoa não mudou nada. */
export const PREFERENCIAS_TREINO_PADRAO = {
  meta_min: 30, meta_series: 12, meta_km: 3, descanso_s: 90,
  objetivo: null, nivel: null, equipamentos: [], dias_semana: null, minutos_sessao: null,
  descanso_auto: true, som: true, vibrar: true, tela_ligada: true, serie_padrao: 'normal',
  mostrar_prontidao: true, prontidao_agenda: true, aneis: true,
  poupar: [], favoritos: [], saude_autorizada_em: null,
};
