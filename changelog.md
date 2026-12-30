# Version 1.4.0 (30/12/2026)

- Contrôles clavier : déplacements ZQSD et WASD reconnus par la position physique des touches, caméra au clavier avec A/E sur AZERTY et Q/E sur QWERTY, sans conflit avec les déplacements. Aide et écran titre mis à jour.
- Réglages : le panneau ouvert garde le clavier pour les curseurs (les flèches règlent les volumes), le jeu ne bouge plus et la Bulle ne s'ouvre plus pendant les réglages ; Échap ferme et le focus revient au canvas.
- Murmure du temps : le premier indice d'un quartier est donné tout de suite, les suivants demandent 20 secondes d'observation avec compte à rebours affiché ; l'état prêt du bouton suit cette règle.
- Objectif et progression : but du jeu affiché sur l'écran titre et dans l'aide, compteur de sceaux dans la montre (`0/4 sceaux`, puis `4/4 sceaux · monte à la tour`), messages d'indice, de narration et de toast annoncés en `aria-live`.
- Revivre l'instant : un premier clic demande confirmation avant d'effacer la progression, un second clic dans les cinq secondes efface et relance.
- Documentation source alignée (PWA plein écran, 27 tests Vitest, 15 parcours Playwright).

# Version 1.3.1 (24/12/2026)

- Boutons du bandeau supérieur tactile portés à 44 px minimum : indice « Murmure du temps », son et réglages ronds, sans débordement en 392 px de large.
- Test E2E mobile étendu aux cibles `#hm-mute` et `#hm-hint` (44 px minimum).
- Indice clavier « H : commandes » masqué sur pointeur grossier (inutile au doigt et trop petit en paysage).

# Version 1.3.0 (24/12/2026)

- PWA installable et hors ligne : manifeste, icones 192, 512 et maskable, service worker genere au build qui precache le HTML, les icones, les polices et les ressources locales du jeu ; cache versionne par hash et purge des anciens caches a l'activation.
- Zones sures `env(safe-area-inset-*)` et unites dynamiques sur barre tactile, camera tactile, reglages et ecran titre, liberation des entrees tactiles sur `pointercancel`.
- Tests : 26 tests Vitest dont 4 sur le manifeste et le service worker, 11 E2E Playwright dont un rechargement hors ligne et une matrice responsive ; build environ 1002 Ko (270 Ko gzip).

# Version 1.2.0 (23/12/2026)

- Panneau « Objets rembobinables » dans la Bulle Chronos : nom et état lisible de chaque objet à portée (pont levé ou abaissé, patineur, toile, cadeaux, père, boule, automates) et mention « figé par le sablier ».
- Lisibilité sans couleur au Carillon des Automates : formes rond, losange et triangle sur les gemmes du cadran et au-dessus des cloches, reprises dans les noms accessibles.
- Parcours E2E complet des quatre énigmes et de la finale avec les seules commandes réelles (clic sur le sol, ZQSD, Espace, Q, D, Maj, F, E), sans écriture de l'état du jeu ; 22 tests Vitest et 8 parcours Playwright avec axe-core.

# Version 1.1.1 (23/12/2026)

- Mouvement réduit : attribut `data-reduced-motion` sur le conteneur, caméra de titre fixe (plus de dérive sinusoïdale) et orbite automatique de la finale coupée ; les animations CSS restent neutralisées.
- Test E2E dédié (7 parcours Playwright avec axe-core, 22 tests Vitest).

# Version 1.1.0 (23/12/2026)

- Sauvegarde locale versionnée `horloger-de-minuit-v1` : quartiers résolus et fin conservés, reprise au lancement, bouton Minuit libre après la première fin, Revivre l'instant qui garde les réglages.
- Réglages persistés : volumes Musique et Effets séparés, sourdine, qualité graphique Auto, Basse ou Haute (pixel ratio, ombres, bloom, flou réduit), panneau nommé et fermable avec Échap.
- Audio évolutif : la boîte à musique accélère et ajoute une quinte à partir de deux sceaux, nappe d'ambiance propre à chaque quartier, bus Musique et Effets séparés.
- Caméra tactile : quatre boutons de 44 px (orbite gauche et droite, zoom avant et arrière) sans bloquer le zoom de page.
- 22 tests Vitest (sauvegarde, qualité, audio) et 6 parcours Playwright avec axe-core, dont réglages persistés, reprise, Minuit libre et 320 x 568.

# Version 1.0.0 (23/12/2026)

- Première intégration à Hylst Games : base `/horloger-de-minuit/`, SEO complet, polices Cinzel et Cormorant Garamond locales (OFL).
- Diorama 3D procédural : village octogonal, tour de l'horloge, quatre quartiers, ciel étoilé, aurores et neige.
- Bulle Chronos avec rembobinage et avance locaux, Sablier d'Ancre, quatre énigmes de causalité et séquence de minuit.
- Commandes tactiles à l'écran : toucher pour marcher, Bulle, ◀ / ▶, Sablier et Action.
- Crédits visibles sur l'accueil et la fin, boutons nommés, aide accessible, mouvement réduit respecté.
- Fermeture du contexte audio et nettoyage des écouteurs à la destruction du moteur.
- 10 tests Vitest et 3 tests E2E Playwright avec axe-core.
