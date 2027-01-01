# L'Horloger de Minuit

**Un diorama 3D de village suspendu deux secondes avant minuit, à remettre en marche quartier par quartier.**

Joue sur : [games.hylst.fr/horloger-de-minuit/](https://games.hylst.fr/horloger-de-minuit/)

Le village est figé à 23:59:58. Quatre sceaux de glace retiennent l'aiguille de la grande horloge. Promenez l'Horloger dans les ruelles, ouvrez la Bulle Chronos autour des mécanismes et rembobinez ou avancez l'instant pour résoudre les quatre scènes, puis remontez le mécanisme au sommet de la tour. L'objectif et la progression des sceaux sont rappelés sur l'écran titre, dans l'aide et sous la montre à gousset.

## Comment jouer

- Approchez-vous d'un quartier : la vignette de narration indique le mécanisme à réveiller.
- Maintenez Espace (ou activez le bouton Bulle sur mobile) pour ouvrir la Bulle Chronos autour de l'Horloger.
- Maintenez D ou la flèche droite pour avancer l'instant, Q ou la flèche gauche pour le rembobiner. Maj ralentit le réglage.
- Posez le Sablier d'Ancre avec F pour figer un mécanisme dans la Bulle, puis déplacez la Bulle pour libérer le reste.
- Pendant la Bulle, le panneau « Objets rembobinables » liste les mécanismes à portée, leur état et ceux que le Sablier retient. Au Carillon des Automates, les formes rond, losange et triangle permettent de lire l'ordre sans dépendre des couleurs.
- Chaque quartier résolu brise un sceau de glace. Une fois les quatre sceaux brisés, montez à la console de la tour et appuyez sur E pour lancer la séquence de minuit.
- Le bouton Murmure du temps donne tout de suite le premier indice du quartier où vous vous trouvez ; les indices suivants demandent 20 secondes d'observation, avec un compte à rebours affiché si vous redemandez trop tôt.
- Le bouton Réglages règle les volumes Musique et Effets séparément, coupe le son, choisit la qualité graphique Auto, Basse ou Haute et permet de couper le flou de miniature. La qualité Basse utilise un rendu direct sans post-traitement ; le mode Auto choisit Basse sur tactile ou appareil modeste puis adapte la qualité aux FPS réels. La progression (quartiers brisés) et les réglages sont sauvegardés localement dans une clé versionnée tolérante aux données abîmées ; Revivre l'instant efface la progression mais garde les réglages.
- Après une première fin, le bouton Minuit libre rouvre le village entier avec les quatre sceaux déjà brisés. Le bouton Revivre l'instant demande une confirmation avant d'effacer la progression.

## Contrôles

| Action | Clavier et souris | Tactile |
| --- | --- | --- |
| Se déplacer | ZQSD, WASD ou flèches (touches physiques), ou clic sur le sol | Toucher le sol |
| Tourner la caméra | Clic droit glissé, ou A / E sur AZERTY et Q / E sur QWERTY | Boutons ⟲ et ⟳ |
| Zoom | Molette | Boutons + et − |
| Bulle Chronos | Maintenir Espace | Bouton Bulle |
| Avancer ou rembobiner | D / flèche droite, Q / flèche gauche | Boutons ◀ et ▶ maintenus |
| Sablier d'Ancre | F ou clic molette | Bouton Sablier |
| Remonter le mécanisme | E près de la console | Bouton Action |
| Aide et son | H, M, boutons dédiés | Boutons dédiés |
| Rejouer | Bouton Revivre l'instant (confirmation en deux clics) | Bouton Revivre l'instant (confirmation en deux clics) |

## Structure

```
horloger-de-minuit-game-development/
├── index.html               # Page unique, SEO complet et polices locales
├── package.json
├── vite.config.ts           # base /horloger-de-minuit/, single-file et Terser
├── playwright.config.ts
├── vitest.config.mts
├── public/
│   ├── favicon.png
│   ├── apple-touch-icon.png
│   ├── icon.webp
│   ├── og-image.png
│   └── fonts/               # Cinzel et Cormorant Garamond, licences OFL
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── index.css
│   └── game/
│       ├── GameEngine.js
│       ├── GameEngine.d.ts
│       ├── UIManager.js
│       ├── Config.js
│       ├── Config.test.ts
│       ├── storage.js
│       ├── storage.test.ts
│       ├── quality.js
│       ├── quality.test.ts
│       ├── merge.js
│       ├── merge.test.ts
│       ├── TemporalCausalityEngine.js
│       ├── VillageDioramaBuilder.js
│       ├── ClockTower.js
│       ├── ClockmakerAvatar.js
│       ├── QuarterNorth.js
│       ├── QuarterEast.js
│       ├── QuarterSouth.js
│       ├── QuarterWest.js
│       ├── Architecture.js
│       ├── Characters.js
│       ├── Procedural.js
│       ├── ProceduralAudioSynth.js
│       ├── Particles.js
│       ├── TemporalVisuals.js
│       ├── Sleigh.js
│       └── ui.css
├── e2e/                     # Tests Playwright et axe-core
└── .github/workflows/ci.yml
```

## PWA et hors ligne

- `public/manifest.webmanifest` : nom, icones 192, 512 et maskable, affichage plein écran (`display: fullscreen`, `display_override` avec `fullscreen` en tête).
- `scripts/build-sw.mjs` : genere `dist/sw.js` apres le build avec un cache versionne par hash du contenu.
- Le service worker precache le jeu complet ; apres une premiere visite en ligne, le jeu se relance hors ligne.
- `src/pwa.ts` enregistre le service worker en production, sans bloquer le demarrage.

## Développement

```bash
npm ci
npm run dev        # serveur Vite local
npm run typecheck
npm test           # Vitest
npm run build      # build single-file dans dist/
npx playwright test  # nécessite Chromium (npx playwright install chromium)
```
