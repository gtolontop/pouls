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
node art/essai.mjs 72     # 72 minutes de jeu sans dessin : personne ne reste coincé, durées des trajets
node art/moteur.mjs       # le conseil de Pouls, et le temps qu'il lui faut
```

`art/atelier.html` montre toutes les poses, les tenues et les objets (servir la racine du dépôt, puis ouvrir
`/art/atelier.html?what=poses`, `cast`, `care` ou `props`). Si le plan change les trajets, reporter les durées mesurées par
`essai.mjs` dans `P`, en tête de `engine.js`.

Les durées et les parts d'arrivée sont des ordres de grandeur tirés de l'enquête Urgences 2023 de la DREES et du référentiel
de tri de la SFMU ; elles ne décrivent aucun hôpital en particulier.

## Charte

| Nuit | Cyan | Blanc | Alerte |
|:-:|:-:|:-:|:-:|
| `#0A1628` | `#22D3EE` | `#F3F7FA` | `#EF4444` |

Titres en **Space Grotesk** Bold, texte en **Inter** Regular et SemiBold. Planche complète : [brand/charte.png](brand/charte.png).
