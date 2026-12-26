<script lang="ts">
  let { base, kp, onset }: { base: number; kp: number; onset: (v: number) => void } = $props()
  const NAMES = ['calme', 'calme', 'brise', 'brise soutenue', 'agité', 'tempête', 'tempête marquée', 'forte tempête', 'tempête sévère', 'tempête extrême']
  const level = $derived(Math.round(kp))
</script>

<div class="kp">
  <label for="kp">
    <span>Force de la tempête</span>
    <span class="value"><b>Kp {level}</b> {NAMES[level]}</span>
  </label>
  <div class="track" style="--now:{kp / 9}">
    <input
      id="kp" type="range" min="0" max="9" step="1" value={Math.round(base)}
      aria-valuetext="Kp {Math.round(base)}, {NAMES[Math.round(base)]}"
      oninput={(e) => onset(Number(e.currentTarget.value))}
    />
  </div>
</div>

<style>
  .kp { width: min(300px, 100%); }
  label { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; color: var(--dim); white-space: nowrap; }
  .value { color: var(--ink); }
  b { font-weight: 600; font-variant-numeric: tabular-nums; margin-right: 3px; }
  .track { position: relative; height: 36px; }
  .track::before, .track::after {
    content: ''; position: absolute; left: 8px; right: 8px; top: 17px; height: 2px; border-radius: 2px; background: var(--line); pointer-events: none;
  }
  /* Le trait clair suit le niveau réel, qui monte avec les gestes puis redescend. */
  .track::after { background: var(--ink); opacity: 0.75; transform-origin: left; transform: scaleX(var(--now)); }
  input { appearance: none; position: absolute; inset: 0; width: 100%; height: 36px; margin: 0; background: none; cursor: pointer; z-index: 1; touch-action: none; }
  input::-webkit-slider-thumb { appearance: none; width: 16px; height: 16px; border-radius: 50%; background: var(--ink); box-shadow: 0 0 0 5px rgb(4 6 12 / 0.55); }
  input::-moz-range-thumb { width: 16px; height: 16px; border: 0; border-radius: 50%; background: var(--ink); box-shadow: 0 0 0 5px rgb(4 6 12 / 0.55); }
</style>
