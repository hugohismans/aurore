import { describe, expect, it } from 'vitest'
import { STORM } from '../src/config'
import { citySky, elevation, zenithLimit } from '../src/storm/geo'
import { gustStrength } from '../src/storm/gesture'
import { Storm, type StormEvent } from '../src/storm/storm'

const run = (s: Storm, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    s.update(1 / 60)
    each?.()
  }
}

describe('niveau', () => {
  it('reste stable au repos, avec une aurore faible mais présente', () => {
    const s = new Storm()
    run(s, 120)
    expect(s.state.kp).toBeCloseTo(STORM.initialKp, 1)
    expect(s.state.green).toBeGreaterThan(0.1)
    expect(s.state.green).toBeLessThan(0.35)
    expect(s.state.snaps).toBe(0)
  })

  it('attend l\'arrivée du vent avant de monter', () => {
    const s = new Storm()
    s.gust(1)
    run(s, STORM.windTravel * 0.8)
    expect(s.state.boost).toBe(0)
    run(s, 4)
    expect(s.state.kp).toBeGreaterThan(4.5)
  })

  it('redescend doucement vers le niveau du curseur', () => {
    const s = new Storm(2)
    s.gust(1)
    run(s, 5)
    const peak = s.state.kp
    run(s, STORM.boostHalfLife)
    expect(s.state.kp).toBeLessThan(peak)
    expect(s.state.kp).toBeGreaterThan(2.8)
    run(s, 150)
    expect(s.state.kp).toBeCloseTo(2, 1)
  })

  it('ne dépasse jamais 9, même avec beaucoup de bouffées', () => {
    const s = new Storm()
    for (let i = 0; i < 12; i++) {
      s.gust(1)
      run(s, 1.5, () => expect(s.state.kp).toBeLessThanOrEqual(9))
    }
    expect(s.state.kp).toBeGreaterThan(8)
  })

  it('le curseur maintient le niveau choisi', () => {
    const s = new Storm()
    s.setBase(7)
    run(s, 90)
    expect(s.state.kp).toBeCloseTo(7, 1)
  })
})

describe('queue magnétique', () => {
  it('une petite bouffée ne suffit pas, une forte fait claquer la queue', () => {
    const small = new Storm()
    small.gust(0.25)
    run(small, 20)
    expect(small.state.snaps).toBe(0)
    const big = new Storm()
    big.gust(1)
    run(big, 10)
    expect(big.state.snaps).toBe(1)
  })

  it('respecte l\'ordre souffle, impact, tension, claquement, embrasement', () => {
    const s = new Storm()
    const seen: StormEvent[] = []
    s.on((e) => seen.push(e))
    s.gust(1)
    run(s, 6)
    expect(seen).toEqual(['souffle', 'impact', 'tension', 'claquement', 'embrasement'])
  })

  it('claque régulièrement en forte tempête, jamais trop vite', () => {
    const s = new Storm()
    const times: number[] = []
    s.on((e) => e === 'claquement' && times.push(s.state.time))
    s.setBase(9)
    run(s, 120)
    expect(times.length).toBeGreaterThan(5)
    for (let i = 1; i < times.length; i++)
      expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(STORM.snapCooldown)
  })

  it('le rouge s\'éteint plus lentement que le vert', () => {
    const s = new Storm()
    s.gust(1)
    run(s, 12)
    s.state.substorm = 0
    s.state.boost = 0
    s.state.green = s.state.red = 1
    run(s, 4)
    expect(s.state.red).toBeGreaterThan(s.state.green + 0.2)
  })

  it('un grand pas de temps donne le même résultat que des petits', () => {
    const a = new Storm()
    const b = new Storm()
    a.gust(0.8)
    b.gust(0.8)
    a.update(20)
    run(b, 20)
    expect(a.state.kp).toBeCloseTo(b.state.kp, 1)
  })
})

describe('latitude', () => {
  it('suit la règle de la NOAA : 66° à Kp 0, 48° à Kp 9', () => {
    expect(zenithLimit(0)).toBe(66)
    expect(zenithLimit(5)).toBe(56)
    expect(zenithLimit(9)).toBe(48)
    expect(zenithLimit(12)).toBe(48)
  })

  it('la courbure cache le vert avant le rouge', () => {
    expect(elevation(0, 115)).toBe(90)
    expect(elevation(9, 300)).toBeGreaterThan(5)
    expect(elevation(12, 115)).toBeLessThan(0)
    expect(elevation(12, 300)).toBeGreaterThan(0)
  })
})

describe('visibilité par ville', () => {
  it('Tromsø voit l\'aurore même par temps calme', () => {
    for (let kp = 0; kp <= 9; kp++) expect(citySky('tromso', kp).green).toBeGreaterThan(0.5)
    expect(citySky('tromso', 2).kind).toBe('zenith')
  })

  it('Édimbourg demande une vraie tempête', () => {
    expect(citySky('edimbourg', 1).kind).toBe('rien')
    expect(citySky('edimbourg', 6).kind).toBe('horizon')
  })

  it('Bruxelles reste sombre jusqu\'à Kp 5', () => {
    for (let kp = 0; kp <= 5; kp++) expect(citySky('bruxelles', kp).kind).toBe('rien')
  })

  it('Bruxelles voit une lueur rouge à Kp 8, avec le vert caché', () => {
    const sky = citySky('bruxelles', 8)
    expect(sky.kind).toBe('lueur')
    expect(sky.red).toBeGreaterThan(0.4)
    expect(sky.green).toBeLessThan(0.25)
  })

  it('le rouge domine à Bruxelles à tous les niveaux', () => {
    for (let kp = 0; kp <= 9; kp++) {
      const sky = citySky('bruxelles', kp)
      expect(sky.red).toBeGreaterThanOrEqual(sky.green)
    }
  })
})

describe('geste', () => {
  it('grandit avec la durée et la vitesse', () => {
    expect(gustStrength(0.3, 0.3, 0.4)).toBeLessThan(gustStrength(1.2, 0.3, 0.4))
    expect(gustStrength(0.3, 0.3, 0.4)).toBeLessThan(gustStrength(0.3, 0.3, 1.4))
    expect(gustStrength(3, 0.5, 3)).toBe(1)
  })
  it('un simple toucher n\'envoie rien', () => {
    expect(gustStrength(2, 0.01, 0)).toBe(0)
  })
})
