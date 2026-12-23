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

## Reste éventuel

- Vérification sur un appareil tactile réel, hors navigateur simulé.
- Parcours E2E des quatre énigmes par les seules commandes (aujourd'hui le scénario de reprise place l'état solutionné du Pont puis la mécanique réelle déclenche la résolution).
- Deux quartiers supplémentaires et un réglage de difficulté plus tard, si le jeu doit s'étoffer.
- Éventuelles optimisations de rendu sur GPU très modestes.
