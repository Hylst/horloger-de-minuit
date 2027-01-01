## Version 1.5.0

- ✅ Qualite Basse en rendu direct : 114 i/s en 1440 x 900 sur iGPU Intel UHD (contre 28 i/s en 1.4.0)
- ✅ Qualite Haute allegee (MSAA 2x, pixel ratio 1,25, flou 8 echantillons, ombres statiques 1024) : environ 40 i/s en 1440 x 900
- ✅ Fusion statique du diorama, compaction des figures et regroupement des halos : 459 maillages, environ 345 appels de dessin par image
- ✅ Deux PointLights seulement (tour et brasero), lampadaires en emissif et flaques de lumiere au sol
- ✅ Mode Auto adaptatif aux FPS reels et changement de qualite a chaud fiabilise
- ✅ Reglage « Flou de miniature » desactivable et persiste
- ✅ Ecran de chargement et compteur de performance dans `?debug`
- ✅ 39 tests Vitest et 18 parcours Playwright

# Fonctionnalités de L'Horloger de Minuit

## Version 1.4.0

- ✅ Contrôles clavier : ZQSD/WASD par position physique, caméra A/E sur AZERTY et Q/E sur QWERTY, sans conflit
- ✅ Réglages au clavier : les flèches règlent les volumes, le jeu ne bouge plus pendant les réglages, Échap ferme et le focus revient au canvas
- ✅ Murmure du temps : premier indice immédiat par quartier, puis 20 secondes entre les indices avec compte à rebours
- ✅ Objectif et progression visibles : but sur l'écran titre et dans l'aide, compteur `0/4 sceaux` sous la montre, annonces `aria-live`
- ✅ Revivre l'instant avec confirmation en deux clics avant d'effacer la progression
- ✅ 27 tests Vitest et 15 parcours Playwright (dont 4 dédiés au confort clavier, aux réglages, aux indices et à la confirmation)

## Version 1.3.1

- ✅ Boutons d'indice, de son et de réglages du bandeau supérieur à 44 px minimum sur mobile
- ✅ 26 tests Vitest et 11 E2E Playwright (cibles du bandeau vérifiées en 390 x 844)

## Version 1.3.0

- ✅ PWA installable : manifeste, icones 192/512/maskable, service worker avec precache du jeu et hors ligne apres la premiere visite
- ✅ Cache versionne par hash du contenu et purge des anciens caches a l'activation, sans rechargement force
- ✅ Zones sures et unites dynamiques sur barre tactile, camera tactile, reglages et ecran titre, `pointercancel` libere les commandes tactiles
- ✅ 26 tests Vitest et 11 E2E Playwright (hors ligne, matrice mobile et paysage, bureau 1920 x 1080)

- **Diorama 3D procédural** : village octogonal enneigé, rivière gelée, chalets, sapins, lampadaires, tour de l'horloge et ciel animé avec aurores.
- **Bulle Chronos** : fenêtre temporelle locale autour de l'Horloger qui rembobine ou avance les mécanismes à portée.
- **Sablier d'Ancre** : fige un objet dans la bulle pour agir sur le reste de la scène.
- **Objets rembobinables lisibles** : pendant la bulle, un panneau nomme chaque objet à portée avec son état (pont levé ou abaissé, patineur, toile, cadeaux, père, boule, automates) et signale ceux que le Sablier retient ; au carillon, les formes rond, losange et triangle doublent les couleurs des gemmes et des cloches.
- **Quatre quartiers** : le Pont du Patineur, la Cascade de Cadeaux, l'Avalanche et l'Étoile du Sapin, le Carillon des Automates.
- **Séquence de minuit** : les quatre sceaux brisés libèrent la console de la tour et une finale avec onde lumineuse, cloches et traîneau.
- **Audio procédural Web Audio** : vent polaire, balancier, boîte à musique réversible, cloches, pas et validation.
- **Interface horlogère** : montre à gousset animée, engrenages de quartiers, murmure du temps et narration contextuelle.
- **Sauvegarde et reprise** : quartiers brisés et fin conservés dans `horloger-de-minuit-v1` (version 1, tolérante aux données abîmées), reprise au lancement, mode Minuit libre après la première fin, Revivre l'instant qui efface la progression sans toucher aux réglages.
- **Réglages persistés** : volumes Musique et Effets séparés, sourdine, qualité graphique Auto, Basse ou Haute, flou de miniature désactivable, panneau nommé et fermable avec Échap.
- **Audio évolutif** : la boîte à musique accélère et s'enrichit avec les sceaux brisés, une nappe d'ambiance change selon le quartier, le tout réparti entre bus Musique et Effets.
- **Tactile** : commandes à l'écran de 48 px minimum, caméra tactile à quatre boutons de 44 px (orbite et zoom), adaptation 320 x 568 et 390 x 844, titre sans débordement.
- **Accessibilité** : boutons nommés, panneau des objets rembobinables nommé et lisible sans couleur, aide par bouton, crédits lisibles, mouvement réduit (attribut `data-reduced-motion`, caméra de titre fixe, orbite de finale coupée, animations CSS neutralisées).
- **Sans ressource externe** : aucune requête réseau au runtime, polices locales.
