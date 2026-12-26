<script lang="ts">
  import { onMount } from 'svelte'
  import { CAPTIONS, type CaptionId } from '../content/captions'
  let { seen, onclose }: { seen: CaptionId[]; onclose: () => void } = $props()
  let dialog: HTMLDialogElement
  onMount(() => {
    dialog.showModal()
    dialog.scrollTop = 0
  })
</script>

<dialog bind:this={dialog} aria-labelledby="titre" onclose={onclose}>
  <article>
    <header>
      <h1 id="titre" tabindex="-1">Comprendre</h1>
      <button class="close" onclick={() => dialog.close()}>Fermer</button>
    </header>

    <section>
      <h2>Le vent solaire</h2>
      <p>Le Soleil ne donne pas seulement de la lumière. Il souffle aussi, sans arrêt, un vent très léger de particules : surtout des électrons et des protons. Ce vent met d’ordinaire deux à quatre jours pour arriver jusqu’à nous.</p>
      <p>Parfois, le Soleil en projette d’un coup un énorme nuage. S’il vient vers la Terre, une tempête magnétique peut commencer. Sa force se mesure avec l’indice Kp, de 0 à 9.</p>
    </section>

    <section>
      <h2>Le bouclier magnétique</h2>
      <p>La Terre se comporte comme un grand aimant. Son champ magnétique dévie presque tout le vent solaire, qui passe à côté comme l’eau autour d’un rocher.</p>
      <p>Côté Soleil, le bouclier est comprimé. Côté nuit, il est étiré en une queue bien plus longue que la distance de la Terre à la Lune.</p>
    </section>

    <section>
      <h2>La queue qui claque</h2>
      <p>On imagine souvent que le vent solaire tombe tout droit dans les pôles, comme dans un entonnoir. Ce n’est pas ainsi que naît l’essentiel de l’aurore.</p>
      <p>Le vent charge d’abord la queue en énergie. Ses lignes s’étirent, se rapprochent, puis se reconnectent d’un coup, un peu comme un élastique qu’on lâche. Des électrons sont alors accélérés vers la Terre. Ils suivent les lignes du champ, qui plongent dans l’atmosphère en formant un anneau autour de chaque pôle magnétique. Voilà pourquoi l’aurore vit près des pôles, au nord et au sud en même temps.</p>
    </section>

    <section>
      <h2>Les couleurs</h2>
      <p>À la fin de leur course, les électrons heurtent les atomes et les molécules de l’air. Ceux-ci gardent un instant cette énergie, puis la rendent en lumière. La couleur dépend du gaz touché et de l’altitude.</p>
      <figure>
        <svg viewBox="0 0 640 300" role="img" aria-label="Les couleurs selon l’altitude : rouge au-dessus de 200 km, vert de 100 à 200 km, bleu et violet vers 100 km, rose juste sous 100 km.">
          <defs>
            <linearGradient id="col" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#b8323a" stop-opacity="0" />
              <stop offset=".25" stop-color="#b8323a" stop-opacity=".8" />
              <stop offset=".5" stop-color="#8d5a35" stop-opacity=".55" />
              <stop offset=".62" stop-color="#49b56c" stop-opacity=".7" />
              <stop offset=".87" stop-color="#6bee95" />
              <stop offset=".91" stop-color="#7f7ff0" />
              <stop offset=".95" stop-color="#ee7fb0" />
              <stop offset="1" stop-color="#ee7fb0" stop-opacity="0" />
            </linearGradient>
          </defs>
          <rect x="88" y="10" width="92" height="260" fill="url(#col)" />
          <g class="axis">
            <path d="M88 40H76M88 145H76M88 240H76" />
            <text x="68" y="45" text-anchor="end">300 km</text>
            <text x="68" y="150" text-anchor="end">200 km</text>
            <text x="68" y="245" text-anchor="end">100 km</text>
          </g>
          <g class="lab">
            <text x="206" y="72"><tspan class="n">Rouge</tspan> <tspan class="d">oxygène, 630 nm</tspan></text>
            <text x="206" y="94" class="d">lent : près de deux minutes pour briller</text>
            <text x="206" y="182"><tspan class="n">Vert</tspan> <tspan class="d">oxygène, 557,7 nm</tspan></text>
            <text x="206" y="204" class="d">rapide : moins d’une seconde</text>
            <text x="206" y="243"><tspan class="n">Bleu, violet</tspan> <tspan class="d">azote ionisé, 427,8 et 391,4 nm</tspan></text>
            <text x="206" y="270"><tspan class="n">Rose</tspan> <tspan class="d">azote, bord inférieur</tspan></text>
          </g>
        </svg>
      </figure>
      <p>Pourquoi le rouge reste-t-il en haut ? Plus bas, l’air est plus dense. L’atome d’oxygène excité se cogne à un voisin et perd son énergie avant d’avoir pu émettre du rouge. Le vert, lui, part presque aussitôt. C’est la couleur la plus fréquente.</p>
    </section>

    <section>
      <h2>Et en Belgique ?</h2>
      <p>Par temps calme, l’anneau reste au nord, vers 66° de latitude magnétique. Il descend d’environ 2° par niveau de Kp, jusqu’à 48° à Kp 9. La latitude magnétique se compte depuis le pôle magnétique, pas depuis le pôle Nord de nos cartes. Bruxelles est à presque 51° sur la carte, mais seulement vers 47° en latitude magnétique : c’est l’une des raisons pour lesquelles l’aurore y est rare.</p>
      <figure>
        <svg viewBox="0 0 640 230" role="img" aria-label="Depuis Bruxelles, la courbure de la Terre cache le bas vert de l’aurore. Seul le haut rouge dépasse de l’horizon.">
          <defs>
            <linearGradient id="cur" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="#c0363d" stop-opacity="0" />
              <stop offset=".3" stop-color="#c0363d" stop-opacity=".95" />
              <stop offset=".5" stop-color="#7a5a35" stop-opacity=".6" />
              <stop offset=".85" stop-color="#5fdc8b" />
              <stop offset="1" stop-color="#5fdc8b" stop-opacity="0" />
            </linearGradient>
          </defs>
          <g transform="rotate(17 320 800)"><rect x="294" y="-12" width="52" height="172" fill="url(#cur)" /></g>
          <circle cx="320" cy="800" r="620" fill="#0f1828" stroke="#3a4a66" />
          <path d="M150 203L640 63" stroke="#dfe6f1" stroke-opacity=".5" stroke-dasharray="3 6" fill="none" />
          <circle cx="150" cy="203" r="4.5" fill="#dfe6f1" />
          <g class="lab">
            <text x="126" y="180" text-anchor="middle" class="n">Bruxelles</text>
            <text x="286" y="142" text-anchor="middle" class="d">ligne d’horizon</text>
            <text x="506" y="42" text-anchor="end" class="n">rouge visible</text>
            <text x="474" y="168" text-anchor="end" class="n">vert caché</text>
          </g>
        </svg>
        <figcaption>Le schéma exagère la courbure et la hauteur de l’aurore.</figcaption>
      </figure>
      <p>Lors d’une forte tempête, l’aurore se trouve encore à des centaines de kilomètres au nord. La Terre est ronde : le bas vert des rideaux passe sous l’horizon, et seul leur sommet rouge dépasse.</p>
      <p>Dans la nuit du 10 au 11 mai 2024, la plus forte tempête depuis une vingtaine d’années a touché la Terre. L’indice Kp a atteint 9, et des aurores ont été vues depuis la Belgique. Cette nuit-là, l’anneau est descendu si loin que beaucoup d’Européens en ont vu bien plus qu’une lueur.</p>
    </section>

    <section class="note">
      <h2>Ce qui est simplifié</h2>
      <p>Ceci est une visualisation, pas une simulation. Les distances et les tailles ne sont pas à l’échelle, le temps est très accéléré, et l’ovale est plus régulier qu’en vrai. Le déplacement de l’aurore selon le Kp suit une règle approximative de la NOAA. Dans le ciel réel, l’œil voit des couleurs plus pâles, et les lueurs rouges sont souvent plus visibles en photo.</p>
    </section>

    {#if seen.length}
      <section class="notebook">
        <h2>Votre carnet</h2>
        <dl>
          {#each seen as id (id)}
            <dt>{CAPTIONS[id].title}</dt>
            <dd>{CAPTIONS[id].text}</dd>
          {/each}
        </dl>
      </section>
    {/if}

    <section class="sources">
      <h2>Sources</h2>
      <ul>
        <li><a href="https://www.swpc.noaa.gov/content/tips-viewing-aurora" target="_blank" rel="noreferrer">NOAA, conseils pour voir une aurore</a> : limite de l’ovale selon le Kp (66° à Kp 0, 2° par niveau, 48° à Kp 9), visibilité à distance.</li>
        <li><a href="https://www.swpc.noaa.gov/content/aurora-tutorial" target="_blank" rel="noreferrer">NOAA, tutoriel sur l’aurore</a> : rôle de la queue, raie verte à 557,7 nm, durées d’émission. Cette page place le vert de 120 à 400 km et donne plus de 150 secondes pour le rouge ; les valeurs varient selon les sources.</li>
        <li><a href="https://science.nasa.gov/sun/auroras/" target="_blank" rel="noreferrer">NASA, les aurores</a> : couleurs et altitudes retenues ici.</li>
        <li><a href="https://sci.esa.int/web/cluster/-/auroral-substorms-triggered-by-short-circuiting-of-plasma-flows" target="_blank" rel="noreferrer">ESA, mission Cluster</a> : reconnexion dans la queue et accélération des particules vers la Terre.</li>
        <li><a href="https://www.esa.int/Space_Safety/Space_weather/The_May_2024_solar_storm_your_questions_answered" target="_blank" rel="noreferrer">ESA, la tempête de mai 2024</a>.</li>
        <li><a href="https://www.sidc.be/article/extremely-severe-geomagnetic-storm" target="_blank" rel="noreferrer">SIDC, Observatoire royal de Belgique</a> : Kp 9 dans la nuit du 10 au 11 mai 2024.</li>
        <li><a href="https://www.meteo.be/fr/infos/actualite/des-aurores-boreales-dans-le-ciel-belge" target="_blank" rel="noreferrer">IRM, des aurores dans le ciel belge</a> : observations en Belgique.</li>
        <li><a href="https://angeo.copernicus.org/articles/39/849/2021/" target="_blank" rel="noreferrer">Annales Geophysicae, 2021</a> : hauteurs des émissions verte et bleue.</li>
        <li>Latitudes magnétiques des villes calculées avec le modèle AACGM-v2. Lumières nocturnes de la Terre : NASA, Black Marble.</li>
      </ul>
    </section>
    <button class="back" onclick={() => dialog.close()}>Revenir à l’aurore</button>
  </article>
</dialog>

<style>
  dialog {
    width: 100%; max-width: none; height: 100%; max-height: none; margin: 0; padding: 0; border: 0;
    background: rgb(5 8 15 / 0.975); color: var(--ink); overflow-y: auto; overscroll-behavior: contain;
  }
  dialog::backdrop { background: none; }
  dialog[open] { animation: in 0.5s ease-out; }
  @keyframes in { from { opacity: 0; } }
  article { max-width: 640px; margin: 0 auto; padding: clamp(24px, 7vh, 72px) 24px 80px; font: 400 18px/1.62 var(--text); }
  header { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 40px; }
  h1 { font: 400 clamp(34px, 7vw, 46px)/1.1 var(--text); margin: 0; outline: none; }
  h2 { font: 400 25px/1.25 var(--text); margin: 0 0 12px; }
  section { margin-bottom: 52px; }
  p { margin: 0 0 14px; text-wrap: pretty; }
  .close, .back { font: 500 15px var(--ui); padding: 12px 0; text-decoration: underline; text-underline-offset: 5px; text-decoration-color: var(--line); }
  .close:hover, .back:hover { text-decoration-color: currentColor; }
  figure { margin: 26px 0; }
  figcaption { font: 13px/1.4 var(--ui); color: var(--dim); }
  svg { width: 100%; height: auto; display: block; overflow: hidden; }
  text { font: 15px var(--ui); fill: var(--ink); }
  .d, .axis text { fill: var(--dim); }
  .n { font-weight: 600; }
  .axis path { stroke: var(--dim); stroke-opacity: 0.5; }
  .note p, .sources { color: var(--dim); }
  .sources { font: 14px/1.55 var(--ui); }
  .sources h2, .note h2 { color: var(--ink); }
  ul { margin: 0; padding: 0; list-style: none; }
  li { margin-bottom: 10px; }
  a { color: var(--ink); text-decoration-color: var(--dim); text-underline-offset: 3px; }
  dl { margin: 0; }
  dt { font: 600 14px var(--ui); margin-top: 16px; }
  dd { margin: 2px 0 0; }
  @media (max-width: 560px) {
    text { font-size: 21px; }
    .axis text { font-size: 18px; }
    article { font-size: 17px; }
  }
</style>
