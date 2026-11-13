# Boule à neige

Quatrième jeu des vœux 2027 : une boule à neige avec un bâtiment, à retourner pour faire neiger.
Voir [ROADMAP.md](ROADMAP.md).

Les bâtiments : les 16 sites du label [« Patrimoine et Diplomatie »](https://www.diplomatie.gouv.fr/fr/le-ministere/lieux-emblematiques/patrimoine-et-diplomatie-un-label-pour-les-sites-de-l-histoire-de-la-diplomatie-francaise),
dessinés en flat design dans une même palette ; chacun a dans [`assets/buildings.json`](assets/buildings.json)
le lien vers sa notice (`source`).

En ligne : https://maximej.github.io/voeux-2027/boule-a-neige/

## Jouer

- **Choisir le lieu** : toucher (ou cliquer) le bâtiment, puis en choisir un autre dans la liste.
  Un seul bâtiment à la fois, au centre de la boule ; la page s'ouvre sur un lieu au hasard.
- **Faire neiger** : secouer le téléphone (iPhone : « Activer le mouvement » d'abord), toucher ou
  cliquer la boule, ou ↑ ↓ au clavier ; ← → la secouent de côté.
- **Parallaxe** : le décor suit légèrement la souris (ordinateur) ou l'inclinaison du téléphone
  (gyroscope, 33° dans chaque direction pour l'amplitude maximale). Les reflets du verre glissent
  légèrement en sens inverse, et toute la boule (sphère, socle, neige) pivote un peu en 3D (9° au
  plus), comme un objet vu de côté. Ce mouvement entraîne aussi la neige : l'eau suit la boule avec
  un temps de retard, emporte les flocons dans l'autre sens et, si le geste est assez vif, soulève
  ceux posés au sol (`snow.sway` dans `config.js`).

Pas d'adresse de partage : une ancienne adresse `?b=…` est effacée à l'ouverture.

## Lancer en local

```sh
python3 -m http.server 8000   # depuis la racine du dépôt, puis http://localhost:8000/boule-a-neige/
```

Les capteurs de mouvement exigent une page en HTTPS : sur téléphone, les secousses ne se testent
que sur la version en ligne.

## Fichiers

```text
index.html
assets/
  buildings.json        les 16 sites (identifiant, ville, nom, notice, et `scale` pour grossir un dessin)
  buildings/<id>.svg    leurs dessins, flat design, cadre 200 × 300, pied centré en bas
  apercu.jpg            image d'aperçu pour les messageries
src/
  config.js             place du bâtiment, couleurs, neige, retournement, secousses, message
  main.js               branchements
  scene/Scene.js        la boule en SVG (ciel, sol, bâtiments, verre, socle)
  scene/Motion.js       retournement et secousse de côté
  scene/Parallax.js     décalage des niveaux de profondeur
  snow/Snow.js          les flocons (Canvas)
  input/Controls.js     clavier, clic, toucher
  input/ShakeSensor.js  secousses du téléphone
  input/TiltInput.js    souris ou gyroscope, pour la parallaxe
  ui/Picker.js          choix du lieu
  styles/main.css
```

Pour ajouter ou remplacer un dessin : un SVG au gabarit (`viewBox="0 0 200 300"`, pied du bâtiment
centré en bas, aplats sans contour), sans identifiants internes.
