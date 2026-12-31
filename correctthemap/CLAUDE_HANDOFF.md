# Correct the map — dossier de reprise

Dernière mise à jour de ce document : 30 décembre 2026.

> **Attention :** depuis la simplification de fin décembre 2026 (dernière section), il n'y a plus ni
> jeu (questions, zones, victoire), ni bouton « explication », ni lecture audio des vœux. Les sections
> plus anciennes qui en parlent décrivent l'état précédent.

## Objet du projet

Microsite cartographique plein écran permettant :

1. de transformer continûment une planisphère Mercator en Eckert IV avec une glissière ;
2. d'enrouler la planisphère sur un globe orthographique interactif ;
3. de faire tourner et zoomer le globe avec inertie.

Le site actuellement publié est visible à :

- https://maximej.github.io/map-morph-site/
- dépôt historique : https://github.com/maximej/map-morph-site

Cette copie se trouve désormais dans :

`/Users/postemotion1/Dev/CarteDeVoeux2026/correctthemap`

Le dépôt historique a volontairement été conservé intact. Le répertoire parent
`/Users/postemotion1/Dev/CarteDeVoeux2026` est déjà un dépôt Git ; ne pas créer
un dépôt Git imbriqué ici sans décision explicite.

## État fonctionnel actuel

- Interface volontairement minimale : carte, glissière, bouton globe et cartouche « Correct the map ».
- Barre de commandes responsive : sur une ligne en grand écran ; les deux boutons passent sous la glissière
  quand la place manque (tablette, téléphone à l'horizontale) ; en grille sous 640 px, où les libellés
  peuvent passer sur deux lignes. Panneau large de 960 px au plus.
- Fond : une sphère céleste (`drawSky` dans `app.js`, sur le canevas `#sky` derrière la carte ; étoiles et
  sprites dans `src/sky.js`, d'après `IMG/Sky constellations/ISS_Constellations_Sky_PolarStar_centered.pdf`).
  Rayon `CELESTIAL` (1,15) fois la demi-diagonale de l'écran, donc plus large que l'écran ; même centre et
  même rotation que le globe ; dégradé bleu radial ; 420 étoiles réparties sur la sphère, réduites
  (sprites à 70 %), seules celles de la face avant, atténuées vers le bord. Elle tourne avec le globe
  (glisser, inertie, enroulement). En mode planisphère la rotation est nulle : le ciel est une image fixe,
  redessinée seulement quand sa clé (taille, centre, rotation) change. Plus de ciel CSS ni de scintillement.
  La carte garde son fond beige : `drawLayer` remplit l'intérieur du contour (`Sphere`) en `PAPER`, les
  tampons sont transparents autour, et le canevas principal est effacé à chaque image. Pendant
  l'enroulement, le contour de la projection intermédiaire se replie : le beige de la carte plane s'efface
  en fondu (`flatPaper`, wrapT de .04 à .3), puis celui du globe apparaît avec lui (wrapT de .55 à .70).
- Couleurs de l'interface (panneau, boutons, glissière, légende, étiquette, épingles) tirées de la charte
  commune des vœux, d'après `IMG/ref/MonumentValley` : encre `#383f52`, panneaux menthe pâle `#f4feee`
  cadrés de bleu-vert `#51acad` avec halo, boutons bleu-vert foncé `#32717b`, bouton actif, curseur,
  chiffres et étiquette violet `#6c60a9`. La carte garde ses couleurs (beige, continents bleus) et le ciel
  reste bleu nuit.
- Cartouche « Bonne année 2027 » (`h1.greeting`) en haut, aussi large que le panneau du bas, hauteur
  fixe de 84 px, texte centré (46 px, réduit en `cqi` seulement si la largeur manque), lueur rose
  lavande qui pulse doucement (`greeting-glow`, 5 s, arrêtée si « réduire les animations ») ; la question du jeu s'affiche dessous (`header.top`).
  La carte plane se centre dans la bande libre entre les deux (`band`, mesurée dans `resize`, place
  de la légende comprise) ; le globe revient au centre de l'écran. En téléphone à l'horizontale aussi, les
  cartouches restent centrés (demande explicite) ; la carte plane y est donc petite.
- Jeu (`QUESTIONS`, `win` dans `app.js`) : à la place de la légende, quand les postes sont affichés, une
  question tirée au hasard (« Où est l'ambassade du Soudan ? » → Khartoum ; « Où est l'ambassade la plus
  éloignée de Paris ? » → Wellington, 18 990 km à vol d'oiseau, devant Canberra, Suva, Port-Vila et Apia).
  Une mauvaise épingle ouvre seulement son étiquette. La bonne : commandes, question et étiquette
  s'effacent (`.is-won`, `inert`), la carte s'enroule en globe qui tourne lentement (`SPIN`) dans une lueur
  pulsante (`drawWinGlow`), « Gagné ! » s'affiche au centre 2 s, puis plus aucune interaction. À la place des commandes
  apparaît la citation de Jean-Noël Barrot (`#quote`, septembre 2026, la Fabrique de la diplomatie).
- Bouton « explication » (à droite de « enrouler le globe / dérouler la carte ») : petite fenêtre de moins
  d’environ 570 caractères, vulgarisé (peau d’orange, Groenland et Afrique), sur Mercator, Eckert IV (adopté
  par le MEAE depuis la campagne « Correct the map » ; projection à surfaces égales ; ne pas la dire « comme Equal Earth », retiré à la demande) et le globe ; se ferme par ×, Échap ou un clic ailleurs.
- Interface en français (« afficher / cacher les postes », « enrouler le globe / dérouler la carte »,
  question du jeu) ; seul le titre « Correct the map » reste en anglais.
- Transition Mercator → Eckert IV calculée géométriquement, sans fondu d'images de référence.
- Globe orthographique avec rotation libre, inertie et zoom à la molette.
- Côtes uniquement : aucune frontière intérieure entre pays.
- Palette bleu/ivoire et mise en page responsive.
- Antarctique inclus dans les données mondiales.
- Les contours extérieurs disparaissent rapidement pendant l'enroulement.
- La face arrière est occultée avant l'arrivée finale du globe.

Séquence actuelle de l'enroulement :

- de 0 à 55 % : courbure de la surface vers l'orthographique ;
- de 55 à 70 % : remplacement progressif par l'hémisphère frontal découpé ;
- de 70 à 100 % : poursuite de la position, de l'échelle et de la rotation avec la seule face frontale.

## Architecture

```text
correctthemap/
├── assets/
│   └── world-lowres.json       # TopoJSON mondial utilisé par le site
├── dataSource/                 # Données métier préexistantes, non intégrées au site
│   ├── POSTES_MEAE_2026-10.csv
│   └── reseau_mae.xlsx
├── docs/                       # Build statique courant pour GitHub Pages
├── scripts/
│   └── build.mjs               # Bundle esbuild + copie vers dist/ et docs/
├── src/
│   ├── app.js                  # Rendu Canvas, interactions et animation
│   ├── index.html              # Interface
│   ├── projection-math.js      # Mercator, Eckert IV et interpolation
│   └── styles.css              # Direction artistique et responsive
├── package.json
├── package-lock.json
├── test.mjs
└── CLAUDE_HANDOFF.md
```

`dist/` est généré par le build et n'est pas nécessaire dans Git. `docs/` est
également régénéré, mais reste utile pour une publication GitHub Pages directe.

## Choix techniques importants

### Projection plane

`src/projection-math.js` interpole les coordonnées projetées de Mercator vers
Eckert IV. La latitude Mercator est limitée à ±85,05112878° afin d'éviter les
singularités aux pôles.

### Passage au globe

Les anciens essais appliquaient un masque sphérique à une projection hybride.
Chrome et Firefox produisaient alors des coupes franches différentes. La version
actuelle évite ce chemin :

- un buffer dessine la surface interpolée non découpée ;
- un second buffer dessine une vraie projection orthographique frontale ;
- les deux partagent exactement échelle, translation et rotation lors du relais ;
- les buffers ont un fond ivoire opaque pour éviter les bandes d'alpha et flashes blancs.

Ne pas réintroduire `context.clip()` autour du chemin `Sphere` sur la projection
plane : c'était la cause directe de cartes invisibles ou coupées selon le navigateur.

### Dimensionnement

L'échelle plane utilise les dimensions mathématiques interpolées des deux
projections. Mercator limitée à ±85,05° est presque carrée ; Eckert IV est plus
large et plus basse. Le calcul actuel garde leur emprise complète dans le canvas.

## Installation et commandes

```bash
cd /Users/postemotion1/Dev/CarteDeVoeux2026/correctthemap
npm ci
npm test
npm run build
python3 -m http.server 4173 --directory docs
```

Puis ouvrir `http://127.0.0.1:4173/`.

Le build supprime et recrée uniquement `dist/` et `docs/`. Il ne touche pas à
`dataSource/`.

## Tests existants

`npm test` exécute quatre tests Node :

1. présence des deux interactions principales ;
2. absence de frontières intérieures et invariants du compositing ;
3. monotonie et valeurs finies de l'interpolation Mercator/Eckert jusqu'aux pôles ;
4. contenu du JSON des postes : seulement les champs publiés, ambassades fermées exclues, liens France Diplomatie.

Les tests ne remplacent pas une validation visuelle multi-navigateur. Une
installation Firefox locale a présenté une incompatibilité interne de versions
(application 159.0 contre moteur 158.0.1), ce qui a empêché les captures headless
automatisées. Les retours visuels Firefox ont donc été fournis manuellement.

## Postes diplomatiques et consulaires (épingles)

Ajouté le 4 novembre 2026. Le bouton « afficher les postes / cacher les postes » fait apparaître des épingles
sur la carte plane comme sur le globe (face avant seulement ; elles rapetissent vers le bord).
Elles tombent en cascade d'ouest en est, et la question du jeu s'affiche en haut de l'écran.

- Source : `dataSource/POSTES_MEAE_2026-10.csv` (243 villes), converti au build par
  `scripts/postes.mjs` en `assets/postes.json` (dans `dist/` et `docs/` seulement).
- Seuls le nom de la ville, le pays, les coordonnées (arrondies à 4 décimales), le type et le site
  internet du poste sont publiés.
- Lien : `scripts/reseau.mjs` lit `dataSource/reseau_mae.xlsx` (lecteur zip/XML intégré, sans dépendance)
  et prend la colonne « Sites internet » (pas la « Fiche annuaire ») ; s'il y a plusieurs adresses, celle
  qui nomme la ville du poste, sinon la première. Ligne retenue — ambassade : même pays d'adresse ou même
  ville ; consulat général : même ville, ou moins de 60 km dans le même pays ; sections consulaires et
  représentations permanentes ignorées ; un poste ambassade + consulat renvoie à l'ambassade. 231 postes
  sur 235 ont leur site ; Vatican, Mossoul, Khartoum et Nuuk renvoient à l'annuaire de France Diplomatie
  (`GENERIC_LINK`). Liens tous vérifiés (HTTP 200) le 9 novembre 2026.
- Gardés : ambassades ouvertes (`AMBASSADE = 1`, postes de présence diplomatique compris) et
  consulats généraux (`CONS_GAL = 1`) : 161 ambassades, 96 consulats, dont 22 villes avec les deux
  (dessinées en ambassade).
- Exclus : les 4 ambassades marquées « Ambassade fermée » (Niamey, Sanaa, Damas, Kaboul), les
  représentations permanentes sans ambassade ni consulat (Paris, Strasbourg, Nouméa) et le Bureau de France d'Hyderabad.
- Les coordonnées sont celles du centre de la ville (Natural Earth), pas l'adresse des bâtiments.
- Un clic (ou un toucher) sur une épingle affiche le nom du poste, son type et son pays dans une
  étiquette, qui est un lien (« site du poste ↗ », ou « annuaire France Diplomatie ↗ » ; nouvel onglet) ; une seule à la fois. Recliquer la même épingle ou cliquer ailleurs la ferme ; un glisser fait tourner le globe sans
  la fermer. L'étiquette suit l'épingle et se masque quand celle-ci passe sur la face cachée.
- Réglages dans `src/app.js` : `PIN` (taille et couleurs par type), `PIN_SWEEP`, `PIN_DURATION`.

Performance (mesurée dans Chrome, 1400 × 850, écran Retina, globe avec épingles) : environ 7 ms
de calcul par image pendant la rotation, contre environ 21 ms avant ces trois réglages :

- seul le buffer visible est dessiné (la carte plane n'est plus calculée sous le globe arrivé) ;
- glisser et molette demandent au plus un dessin par image affichée (`requestDraw`) ;
- chaque type d'épingle est pré-dessiné une fois (sprite), puis recopié.

Allègements du 10 novembre 2026 (captures avant/après identiques, hormis les panneaux là où le globe
passe derrière eux) ; avec un processeur ralenti 4 fois en Retina, tout tient à 60 images/s, contre
15 à 30 avant (cascade des épingles 15, enroulement 20, rotation 30) :

1. seules les terres (`objects.land`, 5 270 points) sont dessinées, plus les 177 pays (11 224 points) ;
   `scripts/build.mjs` (`landOnly`) publie une carte réduite à cet objet : 22 Ko compressés au lieu de 38 ;
2. la carte reste dans ses tampons tant que la vue ne change pas (`drawn`) : cascade, épingle choisie et
   lueur de victoire ne redessinent que les épingles, par-dessus ; pendant le fondu carte/globe, les
   épingles du globe sont dessinées dans son tampon pour s'estomper avec lui ;
3. Eckert IV lu dans une table (`eckert4Raw` de `projection-math.js`, 8 193 latitudes, écart < 0,02 px)
   au lieu de la méthode de Newton de d3, 20 fois plus lent ; une seule projection aux deux extrémités ;
4. plus de `backdrop-filter` (recalculé à chaque image quand le ciel tourne) : panneaux en couleur unie
   `--panel-bg` (#e2ede2, la menthe à 92 % sur le ciel) ;
5. lueur de « Bonne année » animée en opacité sur `::after` (géré par la carte graphique), plus en
   `box-shadow` (repeint en continu).

Suite (même jour) :

6. dégradé du ciel peint une fois par taille d'écran (`skyBackground`, avec la marge `skyShift` pour
   suivre le centre de la carte), puis recopié ; étoiles projetées à la main (`geoRotation` + formule
   orthographique) au lieu de `geoDistance` + projection d3 ;
7. tampons de la carte à la taille de l'écran seulement quand ils servent (`sizeBuffer`) : un seul
   hors fondu carte/globe, soit ≈ 19 Mo de mémoire en moins sur un écran Retina ;
8. `<link rel="preload">` pour la carte et les postes dans `index.html` : téléchargés en même temps que
   le code (en 3G lente simulée, données prêtes 0,3 s plus tôt).

Mesure 6-7 : environ 5 % de calcul en moins pendant la rotation du globe ; au repos, la page ne calcule
plus rien (1 ms de tâches sur 3 s).

## Données métier présentes dans le nouveau dossier

Les fichiers `dataSource/POSTES_MEAE_2026-10.csv` et
`dataSource/reseau_mae.xlsx` existaient avant la migration. Ils ont été préservés.
Les deux sont lus au build (voir ci-dessus) ; aucun n'est copié dans le build public, seul le JSON réduit l'est.

Avant de les intégrer :

- vérifier leur caractère publiable et les éventuelles données sensibles ;
- définir la correspondance géographique attendue ;
- produire si possible un JSON statique minimal lors du build plutôt que charger
  directement les fichiers bruts côté navigateur.

## Déploiement actuel

Le site public continue d'être construit depuis le dépôt historique
`maximej/map-morph-site`, branche `main`, répertoire `/docs`.

La copie `CarteDeVoeux2026/correctthemap` n'est pas encore reliée à GitHub Pages.
Pour en faire la nouvelle source officielle, il faudra choisir entre :

1. déplacer la configuration Pages vers le dépôt `CarteDeVoeux2026` ;
2. conserver le dépôt public historique et synchroniser cette copie vers celui-ci ;
3. créer un nouveau dépôt autonome pour `correctthemap`.

Ne pas publier automatiquement les fichiers de `dataSource/`.

## Historique utile

Dernier commit local du dépôt historique copié :

`eebc1e5 feat: occlude rear before globe arrival`

Jalons importants précédents :

- `20a58ed` : buffers séparés et globe orthographique natif ;
- `9bdde24` : suppression du masque Canvas invalide ;
- `939c1ac` : rotation polaire débloquée et transition adoucie ;
- `842cf28` : suppression du flash blanc ;
- `e0ecf34` : suppression des sautes de clipping.

## Prochaines étapes recommandées

1. Valider visuellement la transition complète dans les versions courantes de Chrome, Firefox et Safari.
2. Ajouter un test navigateur automatisé capturant 0, 25, 50, 70 et 100 % de l'enroulement.
3. Rendre les épingles accessibles au clavier et aux lecteurs d'écran.
4. Séparer les paramètres d'animation en constantes nommées pour faciliter la direction artistique.
5. Décider quel dépôt devient la source canonique avant tout nouveau déploiement.

## Contraintes à préserver

- Ne pas réintroduire les frontières administratives intérieures.
- Ne pas afficher simultanément les deux faces du globe à l'état final.
- Ne pas utiliser de fondu entre quatre images cartographiques pré-rendues.
- Garder une expérience mobile responsive.
- Préserver `dataSource/` tant que son usage n'est pas spécifié.


## Pose du globe

À chaque enroulement (`animateWrap(1)`), le globe revient à `HOME` = France au centre (`[-2.5, -46.5, 0]`) et au zoom 1,
par le plus court chemin, pendant l'animation. À la victoire aussi, même déjà en globe : la rotation lente ne
démarre qu'une fois la France revenue au centre, en accélérant doucement. En petit paysage, `.stage{min-height:0}` évite que les commandes soient
coupées sous l'écran.

## Typo et commandes (novembre 2026)

- Typo Marianne (`assets/fonts/`, copiée depuis « Marianne web » à la racine du dépôt) : Regular 400
  pour le texte de l'explication, Medium italique 500 pour la citation, Bold 700 pour les boutons et
  la question, ExtraBold 800 pour le titre. Le build la copie dans `docs/assets/fonts/`.
- Le titre (`.top`, z-index 5) passe devant tout ; la fenêtre d'explication s'arrête sous le titre
  et la question.
- En globe, le curseur de projection est masqué (`.stage.globe .slider-row`) ; « dérouler la carte »
  ramène la carte en Eckert IV à 100 % et remesure la bande libre (`measureBand`).
- Bouton « afficher / cacher le réseau diplomatique » (au lieu de « les postes »).

## Adresse, question, citation, rotation (décembre 2026)

- Adresse courte https://maximej.github.io/voeux-2027/correctthemap/ : le build écrit aussi
  `correctthemap/index.html`, copie de la page avec `<base href="docs/">` (tout se charge depuis
  `docs/`). L'ancienne adresse `…/correctthemap/docs/` marche toujours. Ne pas modifier ce fichier
  à la main : il est régénéré par `npm run build`.
- La question (`.quiz`) a la largeur de son texte (au plus la largeur de l'écran moins 24 px).
- Citation finale : retour à la ligne entre les deux phrases, date « 4 septembre 2026 ».
- Globe : rotation lente permanente (`IDLE_SPIN` = `SPIN` × 0,3) jusqu'à la victoire ; elle attend la
  fin de l'enroulement, s'arrête quand on tient ou lance le globe et repart 2 s après (`IDLE_PAUSE`).
  Désactivée si le système demande moins d'animations.

## Simplification (30 décembre 2026)

- Retirés : les questions et tout le jeu (`QUESTIONS`, zones gagnantes, `win`, « Gagné ! », lueur et
  rotation de victoire, rebond des épingles), le bouton « explication » et sa fenêtre, le bouton
  d'écoute et le fichier `assets/voeux-2027.mp3` (le WAV de studio reste dans `assets/`, jamais publié).
- La citation de Jean-Noël Barrot (`#quote`) est affichée dès le départ, dans le cartouche au-dessus
  des commandes (à la place de la question). Hauteur limitée (`min(30vh, 220px)`) : au-delà, elle
  défile, avec un dégradé en bas (`.has-more`, mis à jour par `updateQuoteScroll`) qui signale la suite.
  En paysage bas, citation et commandes sont côte à côte ; la citation prend la hauteur des commandes
  (`contain: size`) et défile.
- Étiquettes des postes : le lien est toujours actif, libellé « découvrez le site ↗ » (ou « annuaire
  France Diplomatie ↗ » pour les postes sans site propre).
- Rotation lente permanente du globe : `IDLE_SPIN` = 0,0018 °/ms, reprise 2 s après qu'on l'a lâché.
- Grandes polices système (Android, réglage « taille du texte ») : les commandes ne débordent plus.
  La grille des commandes a une colonne `minmax(0, 1fr)`, les boutons (deux désormais) peuvent passer
  à la ligne, le titre « Correct the map » aussi. Vérifié en simulant des polices à 130 % et 150 %.
- Sur téléphone, la carte reste l'élément central : si le cartouche de texte laisse moins de 45 % de
  la hauteur de l'écran à la carte (`MIN_BAND`), il est réduit à 3 lignes (`QUOTE_LINES`) et défile
  (`fitQuote`, appelée à chaque redimensionnement).
- Titre de l'onglet : « Vœux 2027 », comme la page d'accueil du dépôt. Plus aucune mention
  « Correct the map » dans la page (le titre au-dessus des commandes est retiré) ; seul le dossier
  `correctthemap/` garde ce nom.
- Cartouche de texte : citation en italique (Medium italique, violet), « Jean-Noël Barrot » en gras,
  puis à la ligne le contexte en Marianne Thin (`font-weight: 100`, `assets/fonts/Marianne-Thin.woff2`).
- Sites des postes (31 décembre 2026) : la liste publiée vient désormais de `dataSource/postes.json`
  (235 postes, adresses en `*.diplomatie.gouv.fr`, toutes vérifiées en ligne), copiée telle quelle
  (5 champs) par `readPostes`. L'ancienne méthode (CSV + site retrouvé dans `reseau_mae.xlsx`, qui
  donnait les anciennes adresses `ambafrance.org` / `consulfrance.org`) ne sert que si ce fichier manque.
