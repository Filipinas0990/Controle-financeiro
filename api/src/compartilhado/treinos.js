/* ------------------------------------------------------------------ *
 *  Treinos: listas fixas usadas pela API (validação) e pelo app (telas)
 * ------------------------------------------------------------------ */

/** Grupos musculares: o principal de cada exercício e o mapa de séries da semana. */
export const GRUPOS = {
  peito:       'Peito',
  costas:      'Costas',
  ombros:      'Ombros',
  biceps:      'Bíceps',
  triceps:     'Tríceps',
  antebraco:   'Antebraço',
  abdomen:     'Abdômen',
  lombar:      'Lombar',
  trapezio:    'Trapézio',
  gluteos:     'Glúteos',
  quadriceps:  'Quadríceps',
  posterior:   'Posterior de coxa',
  panturrilha: 'Panturrilha',
  'corpo-todo': 'Corpo todo',
};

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

/** Tipos de sessão. Só musculação tem séries; as outras têm tempo, distância e esforço. */
export const TIPOS_TREINO = {
  forca:     'Musculação',
  corrida:   'Corrida',
  caminhada: 'Caminhada',
  bicicleta: 'Bicicleta',
  natacao:   'Natação',
  outro:     'Outra atividade',
};

/** Metas do dia (os anéis) e descanso entre séries, quando a pessoa não mudou nada. */
export const PREFERENCIAS_TREINO_PADRAO = { meta_min: 30, meta_series: 12, meta_km: 3, descanso_s: 90 };
