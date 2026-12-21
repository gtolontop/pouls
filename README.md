<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="brand/logo-dark.svg"><img src="brand/logo-light.svg" alt="Pouls" width="360"></picture>

<br><br>

<picture><source media="(prefers-color-scheme: dark)" srcset="brand/badge-dark.svg"><img src="brand/badge-light.svg" alt="Pouls" height="28"></picture>

### Le pouls de l'hôpital, en temps réel.

Pouls simule votre hôpital et chiffre le temps d'attente<br>
que chaque décision fait gagner, avant de la prendre.

[hopital.votrefacade.com](https://hopital.votrefacade.com)

</div>

<br>

## Comment ça marche

1. **Modéliser** : services, lits, soignants et parcours patients reproduisent l'hôpital.
2. **Simuler** : Pouls fait tourner des journées entières, pics d'arrivées et urgences compris.
3. **Comparer** : chaque scénario tourne contre la situation actuelle, dans les mêmes conditions.
4. **Décider** : le temps d'attente gagné est chiffré avant de changer quoi que ce soit.

## Le service simulé

La page d'accueil fait vivre un service d'urgences complet, en 3D isométrique.

- **Les patients** arrivent à pied, en ambulance privée, avec les pompiers ou le SMUR. Ils s'enregistrent, passent au tri, attendent (téléphone, distributeur, « C'est encore long ? »), sont appelés par leur nom, examinés, radiographiés, plâtrés ou recousus. Ils rentrent chez eux, montent dans les étages, ou repartent sans avoir vu de médecin.
- **L'équipe** : médecins, infirmières, infirmière d'accueil, aides-soignants, brancardiers, manipulateurs radio, technicien de laboratoire, agents d'accueil, d'entretien et de sécurité. Chacun suit un scénario ; en touchant quelqu'un, on lit ce qu'il fait et pourquoi.
- **Pouls** rejoue les douze heures à venir avec l'équipe prévue, puis avec chaque renfort possible, et propose le changement le plus utile.

Les personnages, les objets, les véhicules et le décor sont modélisés dans Blender. Les mouvements sont calculés en direct dans le navigateur.

## Arborescence

```
site/                  le site, en HTML, CSS et JS, sans build
├── assets/hero/           le service simulé
│   ├── main.js                la page, la caméra, le dessin, les panneaux
│   ├── sim.js                 la simulation : un scénario par personne
│   ├── engine.js              le moteur de Pouls : patients, durées, conseils
│   ├── data.js                les données du modèle et leurs sources ; les constantes des patients
│   ├── plan.js                le plan : murs, meubles, lieux, chemins
│   ├── anim.js  cast.js       les poses et la marche ; les tenues et les soins visibles
│   └── gl.js                  le rendu WebGL 2
├── assets/art/            ce que Blender produit : décor et modèles en maillages, lumière du sol
└── assets/                style.css, app.js, polices, logo
art/                   les sources Blender et les essais
building/              le journal du chantier, en captures (index.html)
brand/                 logo, badge et charte graphique
deploy/                serveur du site, service systemd, mise en ligne
```

## Lancer le site

```sh
python3 deploy/serve.py        # http://127.0.0.1:8120
```

## Mettre en ligne

```sh
python deploy/deploy.py live   # chaque fichier enregistré dans site/ est en ligne dans la seconde
python deploy/deploy.py ship   # pousse les commits et aligne le serveur dessus
```

Les pages ouvertes se rechargent seules. `live` n'envoie pas un script qui contient une erreur de syntaxe ; `ship` s'arrête si le
serveur a une modification qui n'est pas dans le commit. En production, `deploy/pouls-site.service` sert `site/` sans cache,
derrière le tunnel Cloudflare.

## Refaire les images et les modèles

Il faut Blender 5 et Python avec Pillow.

```sh
node art/export_plan.mjs                                       # plan.js → art/scene.json
blender -b --factory-startup -P art/models.py                  # personnages, objets, véhicules
blender -b --factory-startup -P art/build.py                   # le décor (set.bin.gz) et sa lumière, dans art/out/
python art/export_assets.py                                    # art/out/ → site/assets/art/
```

Le décor et les personnages sont dessinés en direct, à deux points par pixel ; seule la lumière du sol est précalculée
(`light.webp`). `scene.webp` est une capture, montrée aux navigateurs sans WebGL 2. Après un nouvel export, monter le `?v=`
dans `index.html` et `main.js`.

## Essayer

```sh
node art/essai.mjs 72     # 72 minutes de jeu sans dessin (14 heures d'horloge) : personne ne reste coincé, durées des trajets
node art/calibrage.mjs    # le modèle comparé à l'enquête Urgences 2023 de la DREES, ligne à ligne
node art/moteur.mjs       # le conseil de Pouls, et le temps qu'il lui faut
```

`art/atelier.html` montre toutes les poses, les tenues et les objets (servir la racine du dépôt, puis ouvrir
`/art/atelier.html?what=poses`, `cast`, `care` ou `props`). Si le plan change les trajets, reporter les durées mesurées par
`essai.mjs` dans `P`, en tête de `engine.js`.

## Ce qui est réel, ce qui ne l'est pas

Toutes les données sont dans `data.js`, marquées `[D]` (mesurées) ou `[H]` (hypothèses).

- **Mesuré** : modes d'arrivée, répartition jour et nuit, âges, motifs principaux, niveaux de tri, part des examens,
  hospitalisations, départs sans soins, délais à chaque étape, attente d'un lit. Source : DREES, enquête Urgences 2023,
  [n° 1334](https://drees.solidarites-sante.gouv.fr/publications-communique-de-presse/etudes-et-resultats/250319_ER_urgences-la-moitie-des-patients-y-restent-plus-de-trois-heures-en-2023),
  [n° 1372](https://drees.solidarites-sante.gouv.fr/publications-communique-de-presse/etudes-et-resultats/260602-urgences-duree-de-passage-augmente-en-dix-ans-patients-parcours-longs),
  [n° 1373](https://drees.solidarites-sante.gouv.fr/publications-communique-de-presse/etudes-et-resultats/260602-attente-urgences-durees-contrastees).
  Tri : grille [FRENCH](https://www.sfmu.org/upload/referentielsSFMU/2019%2012%2006%20FRENCH%20pour%20PDF%20A4%20V1.2%20site.pdf) de la SFMU.
  Score d'alerte : [NEWS2](https://www.rcp.ac.uk/media/a4ibkkbf/news2-final-report_0_0.pdf).
- **Hypothèse** : la durée de chaque geste, les effectifs, les coûts, l'effet du jour de la semaine, l'évolution des
  constantes et leur réponse aux traitements. Réglées pour que l'ensemble retombe sur les mesures.
- **Absent** : les décès, l'UHCD de surveillance (elle ne sert ici qu'à attendre un lit), les transferts vers un autre hôpital.

Un seul service est simulé, de 62 passages par jour ; il n'en représente aucun en particulier. Ce n'est pas un outil médical.

En `1:1`, une seconde vaut une seconde. En accéléré, la marche reste à vitesse humaine et le retard qu'elle prend sur
l'horloge est rendu sur le geste suivant.

## Charte

| Nuit | Cyan | Blanc | Alerte |
|:-:|:-:|:-:|:-:|
| `#0A1628` | `#22D3EE` | `#F3F7FA` | `#EF4444` |

Titres en **Space Grotesk** Bold, texte en **Inter** Regular et SemiBold. Planche complète : [brand/charte.png](brand/charte.png).
