# Structure de L'Horloger de Minuit

- `index.html` : page unique, métadonnées SEO, Open Graph, Twitter et polices locales.
- `vite.config.ts` : base `/horloger-de-minuit/`, React, Tailwind, single-file et Terser.
- `src/App.tsx` : monte le moteur dans un repère `<main>` nommé et expose `window.__hm`.
- `src/game/GameEngine.js` : boucle, machine à états, caméra, entrées clavier, souris et tactiles, post-traitement tilt-shift.
- `src/game/Config.js` : constantes, géométrie de l'octogone, formatage de l'heure locale et fonctions pures.
- `src/game/TemporalCausalityEngine.js` : entités temporelles, graphe de dépendances, bulle et sablier.
- `src/game/VillageDioramaBuilder.js` : construction du village, du ciel, des quartiers et de la finale.
- `src/game/QuarterNorth.js`, `QuarterEast.js`, `QuarterSouth.js`, `QuarterWest.js` : les quatre énigmes et leurs mécanismes.
- `src/game/ClockTower.js`, `ClockmakerAvatar.js`, `Sleigh.js`, `Architecture.js`, `Characters.js` : modèles procéduraux.
- `src/game/Procedural.js`, `Particles.js`, `TemporalVisuals.js` : textures canvas, matériaux, particules et effets.
- `src/game/ProceduralAudioSynth.js` : synthèse audio Web Audio et libération du contexte.
- `src/game/UIManager.js`, `ui.css` : interface DOM, montre à gousset, narration, crédits, caméra tactile, réglages et commandes tactiles.
- `src/game/storage.js` : sauvegarde versionnée `horloger-de-minuit-v1` (quartiers, fin, réglages), normalisation et tolérance aux données abîmées.
- `src/game/quality.js` : préréglages de qualité Auto, Basse et Haute (pixel ratio, ombres, bloom, flou).
- `src/game/Config.test.ts`, `storage.test.ts`, `quality.test.ts`, `audio.test.ts` : 22 tests Vitest.
- `e2e/horloger-de-minuit.spec.ts` : tests Playwright, axe-core et mobile.
- `public/fonts/` : Cinzel et Cormorant Garamond locales avec licences OFL.
- `.github/workflows/ci.yml` : typecheck, Vitest, build et Playwright.
