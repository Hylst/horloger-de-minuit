# À propos de L'Horloger de Minuit

L'Horloger de Minuit est un diorama 3D contemplatif et casse-tête de Noël. Le village est figé à 23:59:58, deux secondes avant le jour nouveau, et quatre sceaux de glace bloquent l'aiguille de la tour. Le joueur incarne l'Horloger, un petit personnage à manteau bleu nuit et monocle de laiton, et manipule le temps à l'intérieur d'une bulle autour de lui.

Chaque quartier repose sur une causalité simple : un moulin qui abaisse un pont, une toile qui retient des cadeaux, une avalanche retenue par un brasero, un carillon d'automates. En rembobinant ou en avançant l'instant dans la Bulle Chronos, le joueur modifie l'état des objets voisins. Le Sablier d'Ancre permet de figer un mécanisme pendant que la Bulle se déplace.
Pendant la Bulle, un panneau « Objets rembobinables » liste les mécanismes à portée et leur état lisible ; au Carillon des Automates, chaque cloche et sa gemme portent une forme (rond, losange, triangle) qui double la couleur pour lire l'ordre sans dépendre des teintes.

Le jeu est intégralement procédural : aucun modèle ni fichier audio externe. Les graphismes 3D, les textures, les particules et la bande-son Web Audio sont générés à l'exécution. Les polices Cinzel et Cormorant Garamond sont servies localement sous licence OFL. La progression et les réglages (volumes séparés, sourdine, qualité graphique, flou de miniature) sont conservés localement dans une sauvegarde versionnée ; après une première fin, le mode Minuit libre rouvre le village.

Jeu imaginé et dirigé par Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes générés par IA, sons synthétisés en Web Audio.

Le jeu est installable comme PWA en plein écran et se relance hors ligne après une première visite. L'objectif, la progression des sceaux, les indices progressifs et la confirmation avant de revivre l'instant accompagnent le joueur sans rien retirer de la contemplation du diorama. La qualité Basse propose un rendu direct très fluide sur iGPU et mobile, et la qualité Haute un post-traitement allégé avec ombres statiques.
