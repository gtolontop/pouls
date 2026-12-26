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

## Le jeu

Sur la page d'accueil, Pouls dirige un hôpital entier. **Jouer** vous donne sa place, le temps d'une garde : une heure
d'hôpital, de une à trois minutes. Un clic et elle commence. Des tâches apparaissent ; vous choisissez qui y va. À la fin, Pouls rejoue la même garde, et le bilan
montre ce que l'écart a coûté, tranche par tranche, et l'emploi du temps de chacun, le vôtre et le sien.

- **L'hôpital** se compose de salles, tirées et placées au hasard : accueil, tri, urgences, déchocage, imagerie, laboratoire,
  bloc, réveil, réanimation, étages, maternité, pédiatrie, dialyse, oncologie, rééducation, psychiatrie, pharmacie.
  Seize services de plus font vivre le reste (plâtres, échographie, stérilisation, SAMU, cafétéria...). `murs.js` calcule tous les murs d'un seul
  tenant : pas de murs doublés aux jonctions.
  De deux à cinq ailes, en douze silhouettes, reliées par des galeries : les couloirs tournent et changent à chaque garde.
- **Sur téléphone**, la partie se joue en paysage, en plein écran, avec la même scène que sur ordinateur.
- **La garde** aussi est tirée au sort : quarante-neuf situations, vingt sortes d'hôpitaux (de 14 à 62 salles, `profils.js` ; sources et hypothèses dans `art/hopitaux.md`), quatre affluences, des incidents qui s'enchaînent, une seule difficulté sur le site ; les autres niveaux servent aux essais. Une graine redonne la même :
  `/?garde=12-express`. Le décor suit : neige et souffle par verglas, ventilateurs par canicule, lampadaires la nuit.
- **Les patients** ont cinquante motifs possibles, des antécédents et des barrières (`contexte.js`), révélés à mesure qu'on les soigne. La gravité est inconnue avant le tri : pour le joueur, pour Pouls et pour la règle.
- **Les dialogues** (`dialogues.js`, près de mille) dépendent du motif, de l'âge, du caractère et de ce qui est arrivé pendant la garde ; ils ne disent que ce que le joueur sait déjà.
- **Les malades** se tiennent selon leur mal (`MAL` dans `anim.js`, `MAUX` dans `cast.js`) et repartent chacun à sa façon (`repart`) : plâtre, botte,
  béquilles, canne, déambulateur.
- **La première garde** s'apprend en jouant : un patient arrive de la rue, on le suit, l'horloge attend chaque geste (`suivreGuide`).
- **La fin** tient dans une petite carte ; le détail est à la demande.
- **Chacun ne garde qu'une tâche ou deux d'avance**, sauf urgence vitale : impossible de tout lancer d'un coup.
- **Chaque retour est vrai** : coche, « Soigné », « Pris à temps », « Trop tard », bord rouge, vibration, « Vous passez devant Pouls »
  ne se déclenchent que sur un événement du moteur. Le mouvement se coupe avec le réglage « animations réduites ».
- **Pouls** reçoit les mêmes patients aux mêmes minutes et ne connaît pas la suite. À chaque événement, il choisit à la fois qui
  part et pour quelle tâche : gravité, attente, trajet, ce que la tâche débloque.
- **Le temps est exact** : le moteur ne dessine rien, il se rejoue à l'identique, si bien que « vous jusqu'à 9 h 15, Pouls
  ensuite » se calcule vraiment. Chaque ligne du bilan rouvre la scène à cet instant, avec votre choix et celui de Pouls.

Attente moyenne par patient sur 200 gardes par affluence, contre une équipe qui réagit aussitôt et prend toujours la tâche la plus
ancienne, urgences vitales d'abord (`art/jeu.mjs`) :

| | Premier arrivé, premier servi | Pouls | Gardes où Pouls fait mieux |
|:-|-:|-:|-:|
| Express (le jeu) | 21,9 min | 19,1 min | 93 % |
| Calme | 41,6 min | 35,9 min | 86 % |
| Chargée | 54,0 min | 48,4 min | 86 % |
| Saturée | 67,8 min | 60,3 min | 86 % |
| Crise | 74,4 min | 66,5 min | 87 % |

En express, le gain dépend surtout de la taille : 6 % dans un petit hôpital, 11 % dans un moyen, 18 % dans un grand ; dans un petit hôpital, sur trois heures, il va de 5 % à une légère perte (2 % de plus en garde saturée, sur 15 gardes).
Les urgences vitales vues après plus de 7 minutes passent de 0,69 à 0,50 par garde ; en ne comptant que les minutes où quelqu'un pouvait venir, comme dans le jeu, de 0,64 à 0,10. Graines 700000 à 700199, jamais vues au réglage (`node art/jeu.mjs 200 700000`).

Une garde sur douze porte un événement rare, tiré de sa graine par un tirage à part (`evenements.js`) : accident de car, canicule, grippe, longue panne du scanner. Le tableau ne compte que les gardes ordinaires ; en les laissant venir (`EVENEMENT=oui node art/jeu.mjs 200 700000`), l'express passe à 22,0 et 19,3 min, 93 % de gardes gagnées. Pour en voir un : `?garde=12-express&evenement=car` (ou `canicule`, `grippe`, `scanner`, `non`).

Dans les grands hôpitaux seulement, une arrivée vitale vient parfois du ciel (`helico.js`, une grande garde sur huit) : c'est une ambulance déjà prévue par la garde, au même instant, avec le même patient. L'appareil se pose avant, l'équipe descend par l'ascenseur et entre dans le sas à la minute dite ; aucun temps ne change. `?garde=22-express&evenement=helico` pour le voir.

## Les urgences, heure par heure

La page [`/urgences/`](https://hopital.votrefacade.com/urgences/) simule un seul service, calé sur l'enquête nationale.

- **Les patients** arrivent à pied, en ambulance privée, avec les pompiers ou le SMUR. Ils s'enregistrent, passent au tri, attendent (téléphone, distributeur, « C'est encore long ? »), sont appelés par leur nom, examinés, radiographiés, plâtrés ou recousus. Ils rentrent chez eux, montent dans les étages, ou repartent sans avoir vu de médecin.
- **L'équipe** : médecins, infirmières, infirmière d'accueil, aides-soignants, brancardiers, manipulateurs radio, technicien de laboratoire, agents d'accueil, d'entretien et de sécurité. Chacun suit un scénario ; en touchant quelqu'un, on lit ce qu'il fait et pourquoi.
- **Pouls** rejoue les douze heures à venir avec l'équipe prévue, puis avec chaque renfort possible, et propose le changement le plus utile.

Les personnages, les objets, les véhicules et le décor sont modélisés dans Blender. Les mouvements sont calculés en direct dans le navigateur.

## Arborescence

```
site/                  le site, en HTML, CSS et JS, sans build
├── assets/jeu/            le jeu
│   ├── partie.js              les écrans, la caméra, les gestes, les panneaux
│   ├── attente.js             pendant le chargement : le plan du même hôpital se dessine, puis la scène vient par-dessus
│   ├── moteur.js              la garde : patients, tâches, trajets, événements ; aucun dessin
│   ├── pouls.js               l'algorithme, et la règle « premier arrivé » qui lui sert de repère
│   ├── mesure.js              un hôpital à la taille demandée, soixante gardes avec et sans Pouls ; mesure-worker.js le calcule à part
│   ├── pourquoi.js            la raison de chaque envoi de Pouls, en une phrase, tirée des termes qui l'ont décidé
│   ├── contexte.js            antécédents, barrières, accompagnants
│   ├── dialogues.js           les échanges et la mémoire des personnages
│   ├── garde.js               le tirage d'une garde ; les situations et les affluences
│   ├── evenements.js rares.js les événements rares : ce qu'ils changent à la garde, ce que l'on en voit
│   ├── helico.js              l'hélicoptère des grands hôpitaux : le vol, la plateforme, l'ascenseur
│   ├── modules.js  hopital.js les salles ; leur assemblage et les chemins
│   ├── meteo.js               la lumière et le temps du dehors ; ?heure=jour|soir|nuit et ?temps=clair|pluie|neige les forcent
│   ├── vue.js  chemins.js     ce que l'on voit : gestes, brancards, ménage, visites, secours, rue
│   ├── ville.js  conduite.js  la ville et ses rues ; comment on y conduit : trajectoires, volant, freins, ressorts
│   ├── reperes.js  bilan.js   les bulles et les noms ; le bilan de fin de garde
│   ├── rejeu.js               la garde rejouée par la règle et par Pouls, le coût de vos ordres ; rejeu-worker.js le calcule à part, pendant que vous jouez
│   └── icones.js  son.js      les icônes ; les sons, et ce que l'on entend selon ce que l'on voit
├── assets/hero/           les urgences seules, et ce que le jeu en partage (gl, anim, cast, data)
│   ├── main.js                la page, la caméra, le dessin, les panneaux
│   ├── sim.js                 la simulation : un scénario par personne
│   ├── engine.js              le moteur de Pouls : patients, durées, conseils
│   ├── data.js                les données du modèle et leurs sources ; les constantes des patients
│   ├── plan.js                leur plan : murs, meubles, lieux, chemins
│   ├── anim.js  cast.js       les poses, la marche, les pieds tenus au sol ; les tenues et les soins visibles
│   ├── gl.js                  le rendu WebGL 2
│   ├── maille.js              les fichiers de maillage, dépliés dans l'ouvrier de relief.js
│   └── relief.js              de près, les rondeurs recalculées à part, sans rien télécharger
├── assets/art/            ce que Blender produit : décor et modèles en maillages, lumière du sol
├── assets/img/            les images des pages, prises dans le vrai moteur ; l'image de partage
├── assets/                style.css (toutes les pages), jeu.css, page.js, polices, icônes
├── votre-hopital.js .css  la page Votre hôpital : la saisie, le résultat (resultat.js : comment il se dit ; cout.js : le temps libéré ; rapport.js : la page A4)
├── assets/donnees/        la page Vos données : lire l'export (fichier.js), régler et comparer (calage.js), montrer (page.js)
├── urgences/              la page des urgences seules
├── votre-hopital/         la même simulation, à la taille que l'on indique
├── vos-donnees/           la même question, avec un export de l'hôpital
├── mentions-legales/  confidentialite/  404.html
└── robots.txt  sitemap.xml
art/                   les sources Blender (maillage.py nettoie et allège les modèles) et les essais
building/              le journal du chantier, en captures (index.html)
brand/                 logo, badge et charte graphique
deploy/                serveur du site, service systemd, mise en ligne
```

## Les pages

Toutes partagent la même barre, le même pied de page et `style.css`. Sans build : la barre et le pied sont recopiés dans chaque
fichier, une modification se reporte donc dans les sept.

- **Accueil** : le jeu, la méthode, le parcours d'un patient, les résultats, les urgences, un projet, les questions, le contact.
  Les chiffres viennent de `art/jeu.mjs` ; s'ils changent, reporter le tableau, les trois grands chiffres et la garde n° 56.
- **Urgences** : le service simulé, son mode d'emploi, l'écart avec l'enquête (`art/calibrage.mjs`) et les limites.
- **Votre hôpital** : trois nombres (passages, box, médecins), soixante gardes jouées avec et sans Pouls dans le navigateur, puis le jeu dans cet
  hôpital (`/#chez=70-9-2-4-2`). Rien n'est écrit d'avance dans la page : tout vient de `jeu/mesure.js`, que `art/mesure.mjs` vérifie.
- **Contact** : `contact@votrefacade.com`, en lien `mailto:`, sans formulaire. Les balises `email_off` empêchent Cloudflare de le masquer.
- **Mentions légales** : reprises de votrefacade.com ; si elles changent là-bas, les reporter ici et dans Confidentialité.
- **Confidentialité** : décrit les trois clés que le jeu garde dans le navigateur. Une nouvelle clé s'y ajoute.

Sur l'accueil, la caméra filme seule ce que Pouls décide (`cinema` dans `partie.js`) : elle suit un soignant jusqu'à son geste,
puis passe au suivant, avec une vue d'ensemble de temps en temps. La souris reprend la main ; au doigt, la page défile.

En jeu, toucher un patient le choisit, et la caméra l'accompagne jusqu'à sa sortie (`accompagner` dans `partie.js`). Glisser, pincer, la molette ou
une flèche la libèrent ; toucher le patient à nouveau la rappelle. En mouvements réduits, elle recadre d'un coup, et seulement quand il sort du champ.

## Vos données

La page [`/vos-donnees/`](https://hopital.votrefacade.com/vos-donnees/) lit un export de passages (CSV, ou RPU en XML) et cherche de meilleurs horaires. Le fichier ne quitte pas le
navigateur : la page s'interdit toute connexion (`Content-Security-Policy`, `connect-src 'none'`), si bien que le rechargement en direct n'y marche pas.

1. `fichier.js` devine les colonnes, lit les dates et les échelles de tri, et compte ce qu'il écarte.
2. `calage.js` règle le moteur des urgences (`hero/engine.js`) sur les deux premiers tiers des journées : temps des médecins, délais des examens, lits libérés.
3. Il vérifie le dernier tiers, au total et par tranche de trois heures. Trop loin, il ne compare rien.
4. Il cherche les horaires sur les premières journées et les mesure sur les dernières, avec trois réglages presque équivalents. Un gain n'est annoncé que s'il tient avec les trois.

`node art/donnees.mjs` fabrique un hôpital dont on connaît les vrais réglages : décaler un médecin y fait gagner 17 minutes, la page en annonce 18 (de 10 à 26). Sur neuf autres hôpitaux fabriqués (`TAILLES=oui`), elle en retrouve sept ; dix gains annoncés, le vrai est dans la fourchette huit fois, un peu en dessous les deux autres. Elle refuse des délais
tirés au hasard, et une équipe mal déclarée. **Aucun vrai fichier d'hôpital n'a encore été essayé.**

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
node art/export_plan.mjs                                       # plan.js, modules.js → art/scene.json, art/kit.json
blender -b --factory-startup -P art/models.py                  # personnages, objets, véhicules (et art/helico.py)
blender -b --factory-startup -P art/build.py                   # le décor (set.bin.gz) et sa lumière, dans art/out/
python art/export_assets.py                                    # art/out/ → site/assets/art/
blender -b --factory-startup -P art/ville.py                   # la ville : maisons, mobilier, véhicules ; y greffe les plantes
python art/flore.py                                            # les plantes seules, dans ville.bin.gz : quelques secondes, sans Blender
node art/urgences.mjs                                          # le bâtiment de /urgences/ sans son terrain ; la ville du jeu l'entoure
blender -b --factory-startup -P art/build.py -- --kit --out site/assets/art     # les salles du jeu, une par une
python art/export_assets.py kit                                # leur lumière, dans kit.webp
```

Le décor et les personnages sont dessinés en direct, à deux points par pixel ; seule la lumière du sol est précalculée
(`light.webp`). `scene.webp` est une capture, montrée aux navigateurs sans WebGL 2. Après un nouvel export, monter le `?v=`
dans `index.html` et `main.js`.

## Essayer

```sh
node art/jeu.mjs 200      # Pouls contre « premier arrivé, premier servi », sur 200 gardes par affluence
node art/triche.mjs       # Pouls ne lit jamais l'avenir : on change la suite, ses décisions passées ne bougent pas
node art/pourquoi.mjs     # les raisons que Pouls donne : raconter ne change aucun ordre, et le compte des termes est juste
node art/reglage.mjs      # cherche de meilleurs poids pour Pouls, sur d'autres gardes
node art/essai.mjs 72     # 72 minutes de jeu sans dessin (14 heures d'horloge) : personne ne reste coincé, durées des trajets
node art/mesure.mjs       # la page Votre hôpital, recalculée sans navigateur
node art/donnees.mjs      # la page Vos données : lecture, réglage, refus, et le gain annoncé face au vrai
node art/calibrage.mjs    # le modèle comparé à l'enquête Urgences 2023 de la DREES, ligne à ligne
node art/hopitaux.mjs     # mille hôpitaux : ce qu'ils ont, en quoi ils diffèrent, face aux statistiques de la DREES
node art/plans.mjs        # le tirage des plans : tout y est, rien ne se chevauche, tout se rejoint
node art/enchasses.mjs 6 2  # les objets posés l'un dans l'autre, en ville et dans les salles
python art/confondues.py    # les faces de deux couleurs trop proches, que le téléphone confondrait
node art/conduite.mjs     # regarde rouler la ville : chocs, glissades, virages trop serrés, à-coups, roues sur le trottoir
node art/contacts.mjs 1-8 express  # regarde vivre le service, sans navigateur : brancards et gens qui se touchent, arrêts brusques, attentes
node art/moteur.mjs       # le conseil de Pouls, et le temps qu'il lui faut
python art/sons.py        # les sons, coupés et mis au même niveau depuis les originaux ; écrit art/sons.md, la liste des sources (tout est CC0)
python art/vignettes.py   # les illustrations détourées des cartes (Blender et le moteur du jeu)
python art/figurines.py   # les petits personnages que habiller.js place au hasard dans la page ; ?figurines=12 fixe le tirage
```

`triche.mjs`, `ville.mjs`, `plans.mjs`, `conduite.mjs` et `contacts.mjs` se partagent entre quatre fils (`art/ouvriers.mjs`) ; la sortie est celle d'un seul. `OUVRIERS=1` ou `OUVRIERS=8` pour changer.

`art/atelier.html` montre toutes les poses, les tenues et les objets (servir la racine du dépôt, puis ouvrir
`/art/atelier.html?what=poses`, `cast`, `care`, `mal`, `malassis`, `sorties`, `neuf` ou `props`). Si le plan change les trajets, reporter les durées mesurées par
`essai.mjs` dans `P`, en tête de `engine.js`.

## Ce qui est réel, ce qui ne l'est pas

**Dans le jeu**, les motifs, les âges et les gravités suivent les données ci-dessous ; les effectifs, la durée des gestes, les
distances et les événements sont des hypothèses de jeu. Le temps gagné se compare à une même garde jouée autrement, pas à un
hôpital réel.

**Aux urgences, heure par heure :**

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
