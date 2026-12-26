import type { AuroraColor } from '../render/stage'

export const COLOR_CARDS: Record<AuroraColor, { name: string; source: string; altitude: string; wave: string; why: string }> = {
  vert: {
    name: 'Vert',
    source: 'Atome d’oxygène',
    altitude: 'De 100 à 200 km',
    wave: '557,7 nm',
    why: 'Un électron venu de l’espace heurte un atome d’oxygène et l’excite. En moins d’une seconde, l’atome rend cette énergie sous forme de lumière verte. C’est vif et net, et l’œil y est très sensible.',
  },
  rouge: {
    name: 'Rouge',
    source: 'Atome d’oxygène',
    altitude: 'Au-dessus de 200 km',
    wave: '630 nm',
    why: 'C’est le même atome que pour le vert, mais il met près de deux minutes à émettre ce rouge. Plus bas, il se cogne à ses voisins et perd son énergie avant d’avoir brillé. Là-haut, l’air est si rare qu’il en a le temps.',
  },
  bleu: {
    name: 'Bleu et violet',
    source: 'Molécule d’azote ionisée',
    altitude: 'Vers 100 km',
    wave: '427,8 et 391,4 nm',
    why: 'Ici, le choc est si fort qu’il arrache un électron à la molécule d’azote. Elle brille aussitôt en bleu ou en violet. On le remarque surtout pendant les fortes tempêtes.',
  },
  rose: {
    name: 'Frange rose',
    source: 'Molécule d’azote',
    altitude: 'Juste sous 100 km',
    wave: 'Plusieurs teintes de rouge et de bleu mêlées',
    why: 'Seuls les électrons les plus rapides descendent aussi bas. L’air y est assez dense pour éteindre l’oxygène, et c’est l’azote qui dessine ce bord rose sous le vert.',
  },
}
