/**
 * Toutes les constantes de ressenti de l'expérience.
 *
 * Unités : secondes, degrés, kilomètres, sauf mention contraire.
 * Dans la vue espace, une unité vaut un rayon terrestre, mais les distances
 * sont volontairement comprimées (voir la page « Comprendre »).
 */

// ─── Repères physiques ──────────────────────────────────────────────────────

export const PHYSICS = {
  earthRadiusKm: 6371,
  /** Limite sud de l'aurore au zénith à Kp 0, en latitude magnétique (NOAA). */
  zenithLimitAtKp0: 66,
  /** Descente vers l'équateur par niveau de Kp (NOAA). */
  degreesPerKp: 2,
  /** Altitudes d'émission servant aux calculs de visibilité. */
  greenAltitudeKm: 115,
  redAltitudeKm: 300,
} as const

/**
 * Latitudes magnétiques calculées avec le modèle AACGM-v2 (paquet Python
 * aacgmv2) à 110 km d'altitude, pour le 10 mai 2024.
 */
export const CITIES = {
  tromso: { name: 'Tromsø', country: 'Norvège', lat: 69.65, lon: 18.96, magLat: 67.2 },
  edimbourg: { name: 'Édimbourg', country: 'Écosse', lat: 55.95, lon: -3.19, magLat: 53.1 },
  bruxelles: { name: 'Bruxelles', country: 'Belgique', lat: 50.85, lon: 4.35, magLat: 46.8 },
} as const

export type CityId = keyof typeof CITIES

// ─── Tempête ────────────────────────────────────────────────────────────────

export const STORM = {
  /** Niveau au chargement : une brise. */
  initialKp: 1,
  /** Une bouffée maximale fait monter le niveau d'autant de Kp. */
  gustMaxBoost: 5.2,
  /** Au-delà de ce niveau, chaque bouffée ajoute de moins en moins. */
  gustSoftness: 0.55,
  /** Temps que met la moitié du surplus à disparaître. */
  boostHalfLife: 16,
  /** Montée du niveau après l'arrivée du vent. */
  levelRise: 1.1,
  /** Suivi du curseur quand on le déplace. */
  sliderFollow: 0.9,
  /** Temps de trajet d'une bouffée jusqu'à la Terre. */
  windTravel: 1.5,
  /** Pression : vitesse de montée et de relâchement du bouclier. */
  pressureRise: 0.35,
  pressureFall: 2.6,

  /** Énergie de la queue : 1 déclenche la reconnexion. */
  tailLeak: 14,
  /** Remplissage par seconde à Kp 9 maintenu. */
  tailFillAtKp9: 0.24,
  tailFillPower: 1.5,
  /** Énergie apportée par une bouffée de force 1. */
  tailPerGust: 1.9,
  /** Durée sur laquelle cette énergie entre dans la queue. */
  tailGustSpread: 1.7,
  /** Énergie restante après le claquement. */
  tailAfterSnap: 0.18,
  /** Délai minimal entre deux claquements : jamais de clignotement rapide. */
  snapCooldown: 7,
  /** Trajet des électrons, de la queue jusqu'à l'atmosphère. */
  electronTravel: 1.7,

  /** Intensité de l'aurore au repos (Kp 0), puis gain régulier par niveau. */
  quietAurora: 0.16,
  auroraPerKp: 0.055,
  /** Gain au claquement, puis extinction. */
  substormGain: 0.62,
  substormDecay: 11,
  /** Le vert répond vite, le rouge traîne (vrai rapport : moins d'1 s contre 2 min). */
  greenResponse: 0.7,
  redResponse: 6.5,
  /** Glissement de l'ovale vers le sud. */
  ovalFollow: 2.2,
} as const

// ─── Visibilité depuis le sol ───────────────────────────────────────────────

export const VISIBILITY = {
  /** Les rideaux verts brillent surtout un peu au nord de la limite de l'ovale. */
  mainArcOffset: 5.5,
  /** Le halo rouge diffus se tient au bord sud de l'ovale. */
  redEdgeOffset: 4,
  /** Bord nord de l'ovale, calme puis en tempête. */
  polewardQuiet: 73,
  polewardStorm: 76,
  /** Sous cette hauteur, brume, toits et relief masquent la lumière (degrés). */
  hazeElevation: 3,
} as const

// ─── Geste ──────────────────────────────────────────────────────────────────

export const GESTURE = {
  /** Durée de maintien qui donne la charge maximale. */
  fullHold: 1.6,
  /** Vitesse de glissé (écrans par seconde) qui donne la vitesse maximale. */
  fullSpeed: 1.5,
  /** Part de la durée dans la force, le reste vient de la vitesse. */
  holdShare: 0.5,
  /** Glissé minimal vers la Terre, en fraction de l'écran. */
  minTravel: 0.045,
  minStrength: 0.14,
  /** Force d'une bouffée envoyée au clavier. */
  keyboardStrength: 0.75,
  /** Trace fantôme : attente avant la première, puis entre deux. */
  hintDelay: 1.6,
  hintPeriod: 4.4,
} as const

// ─── Vue espace ─────────────────────────────────────────────────────────────

export const SPACE = {
  /** Nez du bouclier, en rayons terrestres comprimés : calme, puis tempête. */
  noseCalm: 2.7,
  noseStorm: 1.65,
  /** Rayon de la queue. */
  tailRadius: 2,
  /** Étirement de la queue : vide, puis pleine. */
  stretchCalm: 0.4,
  stretchFull: 1.6,
  /** Position de repos des lignes juste après le claquement (négatif : raccourcies). */
  stretchSnapped: -0.32,
  /** Balayage des lignes hautes vers la nuit. */
  sweep: 0.13,
  /** Distance du point de reconnexion. */
  reconnectionX: 4.7,
  /** Élastique : retour et oscillation. */
  snapReturn: 0.75,
  snapFrequency: 3.4,

  /** Opacité des lignes de champ. */
  lineAlpha: 0.085,
  tailLineAlpha: 0.15,
  lineWidthPx: 0.95,

  /** Particules de vent, qualité maximale. */
  windCount: 2400,
  windSpeed: 2.6,
  windStormSpeed: 4.4,
  windAlpha: 0.2,
  gustParticles: 700,

  /** Électrons qui redescendent les lignes. */
  electronCount: 1500,

  /** Exagération de la hauteur des rideaux vue de loin (1 = échelle réelle). */
  curtainHeight: 3.4,
  /** L'ovale est décalé vers la nuit (degrés). */
  ovalNightShift: 3.5,
  /** Pôle de l'ovale, ajusté pour respecter la latitude magnétique des trois villes. */
  poleLat: 86.5,
  poleLon: 158,
  /** Heure magnétique de l'Europe, en degrés avant minuit. */
  europeBeforeMidnight: 34,

  /** Léger balancement de la caméra. */
  swayDegrees: 1.6,
  swayPeriod: 48,
} as const

// ─── Vue du sol ─────────────────────────────────────────────────────────────

export const GROUND = {
  fovLandscape: 58,
  fovPortrait: 68,
  /** Inclinaison du regard au-dessus de l'horizon, par ville. */
  pitch: { tromso: 27, edimbourg: 20, bruxelles: 17 } as Record<CityId, number>,
  /** En portrait, on baisse le regard pour garder l'horizon au-dessus des commandes. */
  portraitPitch: 0.62,
  /** Balayage du regard autorisé au glissé. */
  maxYaw: 32,
  maxPitchUp: 34,
  /** Luminosité des étoiles : le ciel de Bruxelles est pollué par les lumières. */
  stars: { tromso: 1, edimbourg: 0.75, bruxelles: 0.42 } as Record<CityId, number>,
  /** Extinction près de l'horizon : l'air absorbe et diffuse plus le vert que le rouge. */
  extinction: 0.15,
  extinctionRed: 0.035,
  /** Luminosité générale des rideaux. */
  greenGain: 1.0,
  redGain: 1.0,
} as const

// ─── Couleurs de l'aurore (RVB linéaire, volontairement un peu retenues) ─────

export const COLORS = {
  green: [0.19, 0.92, 0.29],
  red: [0.86, 0.075, 0.1],
  blue: [0.2, 0.22, 0.95],
  pink: [0.95, 0.26, 0.56],
  /** Vent solaire et électrons : presque blancs. */
  wind: [1.0, 0.92, 0.8],
  electrons: [0.78, 0.9, 1.0],
  field: [0.5, 0.66, 0.92],
} as const

// ─── Image ──────────────────────────────────────────────────────────────────

export const IMAGE = {
  exposure: 1.18,
  /** Halo : proche, puis large. */
  bloomNear: 0.2,
  bloomFar: 0.17,
  grain: 0.012,
  vignette: 0.28,
} as const

export const TRANSITION = {
  duration: 5.2,
  /** Durée du fondu si l'on préfère moins de mouvement. */
  reducedDuration: 1.2,
  /** Changement de ville : fondu. */
  cityFade: 1.1,
} as const

// ─── Qualité adaptative ─────────────────────────────────────────────────────

export const QUALITY = {
  /** Finesse de rendu maximale par niveau, du plus beau au plus léger. */
  pixelRatios: [2, 1.5, 1.2, 1, 0.75],
  /** Part des particules affichées par niveau. */
  particles: [1, 0.85, 0.65, 0.5, 0.35],
  /** Au-delà de ce temps moyen par image (ms), on baisse d'un niveau. */
  slowFrame: 21,
  /** En dessous, on tente de remonter (une seule fois par palier). */
  fastFrame: 13,
  window: 75,
} as const

// ─── Interface et son ───────────────────────────────────────────────────────

export const UI = {
  /** Inactivité avant effacement. */
  idleDelay: 4.5,
  captionDuration: 7.5,
  captionGap: 1.4,
} as const

export const SOUND = {
  master: 0.5,
  drone: 0.2,
  wind: 0.2,
  bells: 0.13,
  /** Gamme pentatonique mineure, en demi-tons depuis le la grave. */
  scale: [0, 3, 5, 7, 10],
  /** Intervalle moyen entre deux notes : aurore faible, puis intense. */
  bellSlow: 9,
  bellFast: 0.8,
} as const
