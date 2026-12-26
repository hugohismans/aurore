/** Une phrase par phénomène. Chacune apparaît une seule fois, puis reste dans le carnet. */
export const CAPTIONS = {
  souffle: {
    title: 'Le vent solaire',
    text: 'Le Soleil souffle en permanence un vent de particules. Vous venez d’y ajouter une bouffée.',
    view: 'espace',
  },
  impact: {
    title: 'Le bouclier',
    text: 'Le champ magnétique de la Terre fait bouclier. Il se comprime, et presque tout le vent le contourne.',
    view: 'espace',
  },
  faible: {
    title: 'Une petite bouffée',
    text: 'Cette bouffée était trop faible pour réveiller l’aurore. Maintenez plus longtemps, puis glissez plus vite.',
    view: 'espace',
  },
  tension: {
    title: 'La queue se charge',
    text: 'À l’opposé du Soleil, les lignes s’étirent en une longue queue. Elle se charge d’énergie.',
    view: 'espace',
  },
  claquement: {
    title: 'La reconnexion',
    text: 'Les lignes se reconnectent. C’est ce claquement qui lance les électrons vers la Terre.',
    view: 'espace',
  },
  embrasement: {
    title: 'Deux anneaux',
    text: 'L’aurore s’allume en anneau autour des deux pôles magnétiques, au nord et au sud en même temps.',
    view: 'espace',
  },
  descente: {
    title: 'L’anneau s’élargit',
    text: 'Plus la tempête est forte, plus l’anneau s’élargit vers l’équateur. Le voilà qui gagne l’Europe.',
    view: 'espace',
  },
  tromso: {
    title: 'Sous l’ovale',
    text: 'À Tromsø, l’anneau passe presque au-dessus de la ville. L’aurore y est chez elle, même par temps calme.',
    view: 'sol',
  },
  edimbourg: {
    title: 'Au bord de l’ovale',
    text: 'Édimbourg est au sud de l’anneau. Il faut une vraie tempête pour voir l’aurore se lever à l’horizon nord.',
    view: 'sol',
  },
  bruxelles: {
    title: 'Loin de l’ovale',
    text: 'Bruxelles est loin de l’anneau. La plupart des nuits, il ne s’y passe rien : ici, une aurore se mérite.',
    view: 'sol',
  },
  lueur: {
    title: 'La lueur rouge de Bruxelles',
    text: 'Cette lueur rouge est le sommet d’une aurore lointaine. Sa partie verte, plus basse, est presque toute cachée par la courbure de la Terre.',
    view: 'sol',
  },
  frange: {
    title: 'La frange rose',
    text: 'Le liseré rose, tout en bas des rideaux, vient de l’azote. Il faut des électrons très rapides pour descendre jusque-là.',
    view: 'sol',
  },
  lenteur: {
    title: 'Le rouge s’attarde',
    text: 'Le vert s’éteint vite, le rouge s’attarde. Un atome d’oxygène peut mettre près de deux minutes à émettre sa lumière rouge.',
    view: 'tout',
  },
} as const

export type CaptionId = keyof typeof CAPTIONS
