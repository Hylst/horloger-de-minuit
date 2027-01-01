## Performance 1.5.0 (01/01/2027)

- [x] Qualite Basse en rendu direct (sans composer, MSAA, bloom, flou ni ombres), pixel ratio 1.
- [x] Qualite Haute allegee : MSAA 2x, pixel ratio 1,25, flou 8 taps fixe, ombres statiques 1024.
- [x] Fusion statique par matiere, compaction des figures et groupes mobiles, halos statiques regroupes.
- [x] Deux PointLights maximum : halos, emissif et flaques au sol pour les lampadaires, l'avatar et le sablier.
- [x] Mode Auto adaptatif aux FPS reels et bascule de qualite a chaud sans rechargement.
- [x] Reglage « Flou de miniature » desactivable et persiste, ecran de chargement, compteur de perf en `?debug`.
- [x] 39 tests Vitest et 18 parcours Playwright (dont 3 dedies performance, flou et chargement).
- [ ] Validation sur smartphone Android reel et test de l'adaptation Auto sur appareil lent.

## Confort et lisibilité 1.4.0 (30/12/2026)

- [x] Déplacements ZQSD/WASD par codes physiques et caméra A/E ou Q/E selon le clavier.
- [x] Réglages : flèches sur les curseurs, jeu bloqué pendant les réglages, Échap et retour du focus au canvas.
- [x] Murmure du temps : premier indice immédiat, puis 20 s entre les indices avec compte à rebours.
- [x] Objectif et progression `0/4` à `4/4 sceaux` visibles, messages en `aria-live`.
- [x] Confirmation en deux clics avant de revivre l'instant.
- [ ] Validation sur smartphone Android réel (installation PWA, mode avion, rotation, tactile).

## Correctif tactile 1.3.1 (24/12/2026)

- [x] Boutons `#hm-hint`, `#hm-mute` et `.hm-btn.round` portés à 44 px minimum.
- [x] Test E2E mobile des cibles du bandeau supérieur.
- [ ] Validation sur smartphone Android reel (installation PWA, mode avion, rotation, tactile).

## PWA et confort mobile 1.3.0 (24/12/2026)

- [x] Manifeste PWA, icones 192/512/maskable et metadonnees iOS/Android.
- [x] Service worker genere au build, precache du jeu, cache versionne et purge des anciens caches.
- [x] Test Playwright du rechargement hors ligne et matrice mobile, paysage et bureau.
- [x] Zones sures et unites dynamiques sur barre tactile, camera tactile, reglages et ecran titre, liberation sur `pointercancel`.
- [ ] Validation sur smartphone Android reel (installation PWA, mode avion, rotation, tactile).

# Suivi de L'Horloger de Minuit

## Fait le 23/12/2026

- Intake de l'archive `lhorloger-de-minuit.zip`, déplacée dans `_archives/zip/done/`.
- Base `/horloger-de-minuit/`, SEO complet, polices locales, crédits et boutons nommés.
- Commandes tactiles et mise en page mobile, fermeture du contexte audio, nettoyage des écouteurs.
- 10 tests Vitest et 3 tests E2E Playwright avec axe-core.

## Améliorations du 23/12/2026 (vagues 2 à 4)

- [x] Caméra tactile à quatre boutons de 44 px (orbite et zoom), vérifiée en E2E et par `check-touch`.
- [x] Sauvegarde versionnée `horloger-de-minuit-v1` (quartiers, fin, réglages), reprise au lancement, Revivre l'instant qui garde les réglages, mode Minuit libre.
- [x] Volumes Musique et Effets séparés et persistés, sourdine persistée, boîte à musique qui accélère avec les sceaux, nappe propre à chaque quartier.
- [x] Qualité graphique Auto, Basse ou Haute (pixel ratio, ombres, bloom, flou), panneau Réglages nommé, fermable avec Échap.
- [x] 22 tests Vitest (storage, quality, audio) et 6 E2E Playwright avec axe-core, couverture `check-save-resilience`.

## Compléments du 23/12/2026 (version 1.2.0)

- [x] Panneau « Objets rembobinables » dans la bulle : nom, état lisible et mention du Sablier pour chaque objet à portée.
- [x] Formes rond, losange et triangle sur les gemmes et les cloches des automates, lisibles sans couleur.
- [x] Parcours E2E complet des quatre énigmes et de la finale par les seules commandes (clic sur le sol, ZQSD, Espace, Q, D, Maj, F, E), sans écriture de l'état ; 22 tests Vitest et 8 parcours Playwright.

## Reste éventuel

- Vérification sur un appareil tactile réel, hors navigateur simulé.
- Deux quartiers supplémentaires et un réglage de difficulté plus tard, si le jeu doit s'étoffer.
- Éventuelles optimisations de rendu sur GPU très modestes.
