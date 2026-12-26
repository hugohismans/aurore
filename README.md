# Aurores

On souffle du vent solaire sur la Terre, son champ magnétique réagit, et l'aurore s'allume. Plus la tempête est forte, plus elle descend vers l'Europe, jusqu'en Belgique.

Svelte 5, Vite, TypeScript, Three.js (WebGL 2), Web Audio. Site statique, sans serveur.

```bash
npm install
npm run dev      # développement
npm test         # tests de l'état de la tempête
npm run check    # types
npm run build    # site statique dans dist/
```

## Organisation

| Fichier | Rôle |
| --- | --- |
| `src/config.ts` | toutes les constantes de ressenti, commentées |
| `src/storm/` | état unique de la tempête, latitudes, visibilité par ville, force du geste (sans rendu, testé) |
| `src/render/glsl.ts` | shaders partagés : couleurs selon l'altitude, rayons des rideaux, dipôle déformé |
| `src/render/space.ts` | Terre, lignes de champ, vent, électrons, ovales |
| `src/render/ground.ts`, `landscape.ts` | rideaux vus du sol, silhouettes des trois villes |
| `src/render/stage.ts` | caméras, transition, pointeur, qualité adaptative |
| `src/audio.ts` | son génératif |
| `src/content/` | phrases et fiches des couleurs |

`?qualite=0` (plus fin) à `?qualite=4` (plus léger) fixe la qualité de rendu au lieu de la laisser s'adapter.

## Déploiement

Le workflow `pages.yml` publie sur GitHub Pages à chaque push sur `main`. À activer une fois : Settings, Pages, Source : « GitHub Actions ».

Lumières nocturnes et relief de la Terre : NASA (Black Marble, Blue Marble), via le paquet `three-globe`. Latitudes magnétiques : modèle AACGM-v2.
