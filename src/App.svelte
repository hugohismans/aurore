<script lang="ts">
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import { Sound } from './audio'
  import { CITIES, GESTURE, UI, type CityId } from './config'
  import { CAPTIONS } from './content/captions'
  import { CaptionQueue } from './content/captionQueue.svelte'
  import { COLOR_CARDS } from './content/colors'
  import { Stage, type AuroraColor, type View } from './render/stage'
  import { citySky } from './storm/geo'
  import { Storm } from './storm/storm'
  import Comprendre from './ui/Comprendre.svelte'
  import KpSlider from './ui/KpSlider.svelte'

  const storm = new Storm()
  const sound = new Sound()
  const captions = new CaptionQueue()
  const cityIds = Object.keys(CITIES) as CityId[]

  let canvas: HTMLCanvasElement
  let stage: Stage | null = null
  let failed = $state(false)
  let view = $state<View>('espace')
  let city = $state<CityId>('tromso')
  let base = $state(storm.state.baseKp)
  let kp = $state(storm.state.kp)
  let soundOn = $state(false)
  let open = $state(false)
  let idle = $state(false)
  let arrived = $state(false)
  let played = $state(false)
  let card = $state<{ color: AuroraColor; x: number; y: number } | null>(null)
  let hint = $state<{ x: number; y: number; dx: number; dy: number; run: number } | null>(null)
  let labels = $state<{ id: CityId; x: number; y: number }[]>([])

  const c = $derived(card && COLOR_CARDS[card.color])
  const sky = $derived(citySky(city, kp))
  const status = $derived(
    { rien: 'Rien à l’horizon', lueur: 'Lueur rouge au nord', horizon: 'Aurore sur l’horizon nord', zenith: 'Aurore au-dessus de la ville' }[sky.kind],
  )

  let lastActive = performance.now()
  function wake() {
    lastActive = performance.now()
    idle = false
  }

  function go(v: View) {
    labels = []
    view = v
    arrived = false
    card = null
    stage?.goTo(v)
    wake()
  }

  function choose(id: CityId) {
    city = id
    card = null
    arrived = false
    stage?.setCity(id)
  }

  function setBase(v: number) {
    base = v
    storm.setBase(v)
  }

  function blow() {
    stage?.keyboardGust(GESTURE.keyboardStrength)
  }

  function key(e: KeyboardEvent) {
    wake()
    if (open) return
    if (e.key === 'Escape') {
      if (card) card = null
      else if (view === 'sol') go('espace')
    }
    const t = e.target as HTMLElement
    if (t.closest('input,button')) return
    if (e.key === ' ' || (e.key === 'Enter' && view === 'espace')) {
      e.preventDefault()
      blow()
    }
    const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]
    if (step && view === 'sol') stage?.look(step[0], step[1])
  }

  onMount(() => {
    try {
      stage = new Stage(canvas, storm, {
        color: (color, x, y) => (card = { color, x, y }),
        landed: () => (arrived = true),
        gust: (s) => {
          played = true
          hint = null
          sound.gust(s)
        },
      })
    } catch (err) {
      console.error(err)
      failed = true
      return
    }

    let lastStrength = 0
    storm.on((e, s) => {
      if (e === 'souffle') {
        lastStrength = s
        captions.push('souffle', 6)
      }
      if (e === 'impact') captions.push('impact', 14)
      if (e === 'tension') captions.push('tension', 9)
      if (e === 'claquement') captions.now('claquement')
      if (e === 'embrasement') captions.push('embrasement')
    })

    // Boucle d'interface : les textes et le son lisent l'état, la tempête avance ici.
    let raf = 0
    let last = performance.now()
    let hintAt = last + GESTURE.hintDelay * 1000
    let slow = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min((now - last) / 1000, 0.25)
      last = now
      if (stage) stage.paused = open
      if (open) return
      storm.update(dt)
      const s = storm.state
      sound.update(s, dt, view === 'sol' ? Math.max(citySky(city, s.kp).red, 0.05) : 1)
      captions.tick(dt, view)
      slow += dt
      if (slow < 0.12) return
      slow = 0
      if (Math.abs(kp - s.kp) > 0.02) kp = s.kp

      const focused = !!document.activeElement?.closest('.ui') && document.activeElement.matches(':focus-visible')
      idle = now - lastActive > UI.idleDelay * 1000 && !focused && !card

      // Phrases liées à un état plutôt qu'à un instant.
      if (view === 'espace') {
        if (s.kp > 6.2) captions.push('descente')
        if (played && s.boost > 0.2 && lastStrength < 0.45 && !s.snaps && s.kp > 1.3 && s.pressure < 0.35) captions.push('faible')
      } else if (arrived) {
        const c = citySky(city, s.kp)
        if (city === 'bruxelles' && c.red > 0.3) captions.now('lueur')
        else if (city === 'bruxelles' && c.kind !== 'rien') { /* on attend que la lueur soit franche */ }
        else captions.push(city, 5)
        if (c.kind === 'zenith' && s.kp > 5 && s.green > 0.8) captions.push('frange')
      }
      if (s.red - s.green > 0.14 && s.snaps > 0 && s.sinceSnap > 6) captions.push('lenteur')

      if (view === 'espace' && !played && now > hintAt && stage) {
        hintAt = now + GESTURE.hintPeriod * 1000
        const a = stage.sunAxis()
        const reach = Math.min(a.unit * 5.2, a.dx > 0.95 ? a.earth.x - 40 : (a.earth.x - 34) / a.dx, a.dy > 0.05 ? (a.earth.y - 96) / a.dy : Infinity)
        hint = { x: a.earth.x - a.dx * reach, y: a.earth.y - a.dy * reach, dx: a.dx * reach * 0.62, dy: a.dy * reach * 0.62, run: now }
      }
      labels = view === 'espace' && !idle && stage
        ? cityIds.flatMap((id) => {
            const p = stage!.cityOnScreen(id)
            return p ? [{ id, ...p }] : []
          })
        : []
    }
    raf = requestAnimationFrame(loop)
    if (import.meta.env.DEV) Object.assign(window, { aurore: { storm, stage, go, choose, setBase, blow } })
    return () => {
      cancelAnimationFrame(raf)
      stage?.destroy()
    }
  })
</script>

<svelte:window onkeydown={key} onpointermove={wake} onpointerdown={wake} />

<main class={{ idle }}>
  <canvas
    bind:this={canvas}
    onpointerdown={() => (card = null)}
    aria-label={view === 'espace'
      ? 'La Terre de nuit dans son champ magnétique. Appuyez sur Espace pour envoyer une bouffée de vent solaire.'
      : `Le ciel de ${CITIES[city].name}, vers le nord. ${status}.`}
  ></canvas>

  {#if failed}
    <p class="failed">Cette expérience a besoin de WebGL 2, que votre navigateur ne propose pas ici. Essayez avec un navigateur à jour.</p>
  {:else}
    {#each labels as l (l.id)}
      <span class="city {l.id}" style="transform:translate({l.x}px,{l.y}px)" transition:fade={{ duration: 600 }}>{CITIES[l.id].name}</span>
    {/each}

    {#if hint && !played && view === 'espace'}
      {#key hint.run}
        <div class="hint" style="left:{hint.x}px;top:{hint.y}px;--dx:{hint.dx}px;--dy:{hint.dy}px;--a:{Math.atan2(hint.dy, hint.dx)}rad;--l:{Math.hypot(hint.dx, hint.dy)}px" aria-hidden="true">
          <i class="trail"></i><i class="finger"></i>
        </div>
      {/key}
    {/if}

    <header class="ui">
      <h1>Aurores</h1>
      <nav>
        <button aria-pressed={soundOn} onclick={() => (soundOn = sound.toggle())}>{soundOn ? 'Couper le son' : 'Activer le son'}</button>
        <button onclick={() => (open = true)}>Comprendre</button>
      </nav>
    </header>

    <div class="caption" aria-live="polite">
      {#if !played && hint && !captions.current && view === 'espace'}
        <p transition:fade={{ duration: 700 }}>Maintenez côté Soleil, puis glissez vers la Terre.</p>
      {:else if captions.current && !card}
        {#key captions.current}
          <p in:fade={{ duration: 900, delay: 600 }} out:fade={{ duration: 600 }}>{CAPTIONS[captions.current].text}</p>
        {/key}
      {/if}
    </div>

    {#if card && c}
      <aside class="card" role="status" transition:fade={{ duration: 300 }}>
        <div class="top"><h2 class={card.color}>{c.name}</h2><button onclick={() => (card = null)}>Fermer</button></div>
        <dl>
          <div><dt>Origine</dt><dd>{c.source}</dd></div>
          <div><dt>Altitude</dt><dd>{c.altitude}</dd></div>
          <div><dt>Longueur d’onde</dt><dd>{c.wave}</dd></div>
        </dl>
        <p>{c.why}</p>
      </aside>
      <i class="ping {card.color}" style="left:{card.x}px;top:{card.y}px"></i>
    {/if}

    <footer class={['ui', { covered: !!card }]}>
      {#if view === 'sol'}
        <div class="places">
          <div class="cities" role="radiogroup" aria-label="Lieu d’observation">
            {#each cityIds as id (id)}
              <label class={{ on: city === id }}>
                <input type="radio" name="ville" value={id} checked={city === id} onchange={() => choose(id)} />{CITIES[id].name}
              </label>
            {/each}
          </div>
          <p class="status">{status}</p>
        </div>
      {/if}
      <KpSlider {base} {kp} onset={setBase} />
      <div class="actions">
        <button class={['blow', { quiet: view === 'espace' }]} onclick={blow}>Souffler</button>
        {#if view === 'espace'}
          <button class="main" onclick={() => go('sol')}>Voir depuis le sol</button>
        {:else}
          <button class="main" onclick={() => go('espace')}>Revenir dans l’espace</button>
        {/if}
      </div>
    </footer>
  {/if}
</main>

{#if open}
  <Comprendre seen={captions.seen} onclose={() => { open = false; wake() }} />
{/if}

<style>
  main { position: fixed; inset: 0; overflow: hidden; user-select: none; -webkit-user-select: none; }
  main.idle { cursor: none; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
  canvas:active { cursor: grabbing; }
  .failed { position: absolute; inset: 0; margin: auto; height: fit-content; max-width: 32ch; text-align: center; font: 19px/1.5 var(--text); }

  .ui { position: absolute; left: 0; right: 0; transition: opacity 1.4s ease, visibility 0s; pointer-events: none; }
  .ui > :global(*) { pointer-events: auto; }
  .idle .ui { opacity: 0; }
  header { top: 0; display: flex; justify-content: space-between; align-items: center; padding: max(14px, env(safe-area-inset-top)) 24px 14px; }
  h1 { font: 400 20px var(--text); margin: 0; }
  nav { display: flex; gap: 22px; }
  nav button { padding: 11px 0; font-size: 14px; color: var(--dim); }
  nav button:hover { color: var(--ink); }

  footer { bottom: 0; display: grid; grid-template-columns: 1fr minmax(120px, 300px) 1fr; align-items: end; gap: 24px; padding: 60px 24px max(18px, env(safe-area-inset-bottom)); }
  footer :global(.kp) { grid-column: 2; }
  .places { grid-column: 1; }
  .actions { grid-column: 3; justify-self: end; display: flex; gap: 12px; align-items: center; }
  .actions button { padding: 11px 18px; border-radius: 22px; border: 1px solid var(--line); background: rgb(6 10 18 / 0.5); font-size: 14px; white-space: nowrap; transition: border-color 0.3s; }
  .actions button:hover { border-color: rgb(190 208 235 / 0.55); }
  /* Dans l'espace, le geste suffit : ce bouton n'apparaît qu'au clavier. */
  .blow.quiet:not(:focus-visible) { position: absolute; opacity: 0; pointer-events: none; }
  .cities { display: flex; gap: 18px; }
  .cities label { cursor: pointer; font-size: 15px; color: var(--dim); padding: 8px 0 5px; border-bottom: 1.5px solid transparent; transition: color 0.3s; }
  .cities label.on { color: var(--ink); border-color: currentColor; }
  .cities label:has(:focus-visible) { outline: 1.5px solid var(--ink); outline-offset: 4px; border-radius: 4px; }
  .cities input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .status { margin: 6px 0 9px; font-size: 13px; color: var(--dim); }

  .caption { position: absolute; left: 24px; right: 24px; bottom: 98px; display: grid; justify-items: center; pointer-events: none; }
  .caption p { grid-area: 1 / 1; margin: 0; max-width: 34em; text-align: center; font: 400 20px/1.45 var(--text); text-wrap: balance; text-shadow: 0 0 14px rgb(3 5 10 / 0.95), 0 0 3px rgb(3 5 10 / 0.8); }

  .city { position: absolute; left: 0; top: 0; font-size: 11.5px; line-height: 1; color: var(--ink); opacity: 0.72; pointer-events: none; text-shadow: 0 0 5px var(--night), 0 0 2px var(--night); }
  .city::before { content: ''; position: absolute; left: -2px; top: -2px; width: 4px; height: 4px; border-radius: 50%; background: var(--ink); }
  .city { text-indent: 8px; margin-top: -5px; }
  .city::before { top: 3px; }
  /* Édimbourg s'écrit à gauche : sur le globe, Bruxelles est juste en dessous. */
  .edimbourg { text-indent: 0; margin-left: -62px; padding-right: 6px; }
  .edimbourg::before { left: 60px; }

  .hint { position: absolute; pointer-events: none; }
  .hint i { position: absolute; }
  .finger { width: 34px; height: 34px; margin: -17px; border-radius: 50%; border: 1px solid rgb(255 236 210 / 0.7); background: radial-gradient(rgb(255 232 200 / 0.5), rgb(255 232 200 / 0.06) 70%); animation: slide 3.4s both; }
  .trail { height: 1.5px; width: var(--l); transform-origin: 0 50%; rotate: var(--a); background: linear-gradient(90deg, transparent, rgb(255 236 210 / 0.75)); animation: trail 3.4s both; }
  @keyframes slide {
    0% { opacity: 0; transform: scale(1.7); }
    14%, 36% { opacity: 1; transform: scale(0.82); }
    66% { opacity: 0.9; transform: translate(var(--dx), var(--dy)) scale(0.82); }
    84%, 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(1.7); }
  }
  @keyframes trail {
    0%, 36% { clip-path: inset(-2px 100% -2px 0); opacity: 1; }
    66% { clip-path: inset(-2px 0 -2px 0); opacity: 1; }
    100% { clip-path: inset(-2px 0 -2px 0); opacity: 0; }
  }

  .card { position: absolute; left: 24px; bottom: 112px; width: min(360px, calc(100% - 48px)); padding: 18px 20px 20px; border-radius: 14px; background: rgb(7 11 20 / 0.88); border: 1px solid var(--line); user-select: text; }
  .top { display: flex; justify-content: space-between; align-items: baseline; }
  .card h2 { font: 400 25px/1.2 var(--text); margin: 0; }
  .card button { font-size: 13px; color: var(--dim); padding: 6px 0; }
  .card dl { margin: 10px 0 12px; font-size: 14px; }
  .card dl div { display: grid; grid-template-columns: 118px 1fr; padding: 3px 0; }
  .card dt { color: var(--dim); }
  .card dd { margin: 0; }
  .card p { margin: 0; font: 16px/1.5 var(--text); }
  .vert { color: #86eba6; } .rouge { color: #f0827f; } .bleu { color: #a7a6fb; } .rose { color: #f5a3c8; }
  .ping { position: absolute; width: 26px; height: 26px; margin: -13px; border-radius: 50%; border: 1.5px solid currentColor; pointer-events: none; animation: ping 0.9s ease-out both; }
  @keyframes ping { from { transform: scale(0.3); opacity: 0; } }

  @media (max-width: 700px), (max-width: 860px) and (orientation: portrait) {
    header { padding-inline: 18px; }
    footer { grid-template-columns: 1fr; justify-items: center; gap: 12px; padding: 40px 18px max(16px, env(safe-area-inset-bottom)); }
    footer :global(.kp), .places, .actions { grid-column: 1; justify-self: center; }
    .places { text-align: center; }
    .status { margin: 6px 0 0; }
    .caption { bottom: 168px; }
    .caption p { font-size: 18px; }
    .card { left: 18px; right: 18px; width: auto; bottom: 18px; }
    .covered { visibility: hidden; }
  }
  @media (max-width: 700px), (max-width: 860px) and (orientation: portrait) {
    main:has(.places) .caption { bottom: 226px; }
  }
  @media (max-height: 480px) {
    .cities { gap: 12px; }
    .actions { gap: 8px; }
    .actions button { padding: 9px 13px; font-size: 13px; }
    .caption { bottom: 84px; }
    .caption p { font-size: 16px; }
    .card { bottom: 12px; max-height: calc(100% - 24px); overflow: auto; }
    footer { padding-bottom: 10px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .finger, .trail { animation: none; }
    .finger { opacity: 0.8; }
    .trail { opacity: 0.7; }
  }
</style>
