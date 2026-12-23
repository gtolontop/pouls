# Les hôpitaux du jeu : ce qui est mesuré, ce qui est supposé

`site/assets/jeu/profils.js` décrit vingt sortes d'hôpitaux. Cette note dit d'où sort chaque nombre. `node art/hopitaux.mjs` tire mille hôpitaux et les
compare aux sources ci-dessous. Ce qui n'a pas de source est marqué **[H]** : une hypothèse, à discuter. Aucun établissement réel n'est nommé ni repris.

## Les sources

| | Source | Année | Ce que l'on en tire |
|:-|:-|:-|:-|
| **S1** | DREES, [Statistique annuelle des établissements de santé](https://data.drees.solidarites-sante.gouv.fr/explore/dataset/708_bases-statistiques-sae/) (SAE), bases statistiques | 2023 | lits, places, salles, machines, par établissement |
| **S2** | DREES, [enquête nationale sur les structures des urgences](https://data.drees.solidarites-sante.gouv.fr/explore/dataset/507_l-enquete-nationale-sur-les-structures-des-urgences-hospitalieres/), volet structure | 13 juin 2023 | équipes présentes, équipements accessibles, passages en 24 h |
| **S3** | DREES, [Études et Résultats n° 1305](https://drees.solidarites-sante.gouv.fr/publications-communique-de-presse/etudes-et-resultats/240711_ER_UrgencesHospitalieres2023) | 2023 (paru en 2024) | 719 points d'accueil ; 8 % ont fermé au moins une fois ; 23 % ont régulé leur accès |

Pour S1 et S2, les nombres ci-dessous sont **nos calculs sur les fichiers publics**, pas des chiffres publiés tels quels. S1 : les 618 établissements qui
déclarent un accueil des urgences (20,9 millions de passages). S2 : 715 points d'accueil. La SAE 2024 n'a pas pu être téléchargée : 2023 est la dernière lue.
Ni l'ATIH, ni la HAS, ni la SFR, ni l'Agence de la biomédecine n'ont servi de source chiffrée : S1 donne déjà les machines, les maternités et les postes de dialyse, établissement par établissement.

## Mesuré : ce qu'ont les hôpitaux qui ont des urgences (S1)

Quantiles sur les 618 établissements, zéros compris.

| | En ont | 10 % | 25 % | médiane | 75 % | 90 % | max |
|:-|-:|-:|-:|-:|-:|-:|-:|
| Salles de radiologie | 89,3 % | 0 | 2 | 3 | 4 | 6 | 17 |
| Scanners | 87,7 % | 0 | 1 | 1 | 2 | 3 | 7 |
| IRM | 71,8 % | 0 | 0 | 1 | 2 | 2 | 6 |
| Salles d'opération | 88,0 % | 0 | 3 | 5 | 10 | 17 | 53 |
| Postes de réveil | 87,1 % | 0 | 6 | 11 | 18 | 30 | 73 |
| Lits de réanimation adulte | 44,0 % | 0 | 0 | 0 | 10 | 19 | 104 |
| Lits de médecine | | 28 | 50 | 98 | 216 | 353 | 773 |
| Lits de chirurgie | 80,1 % | 0 | 15 | 39 | 76 | 133 | 485 |
| Salles d'accouchement | 61,7 % | 0 | 0 | 3 | 5 | 7 | 15 |

- Lits d'obstétrique : 62,9 %. Maternité de type 1 : 124 sites, type 2 : 198, type 3 : 61 ; centre périnatal de proximité : 76 ; aucune : 159.
- Lits de pédiatrie : 44,2 %. Lits de gériatrie : 53,4 %. Soins intensifs de cardiologie : 36,2 %.
- Psychiatrie : 19,6 % ; ceux qui en ont comptent 12 / 22 / 44 / 80 / 105 lits (dixième, quart, médiane, trois quarts, neuf dixièmes), 184 au plus.
- Dialyse en centre : 29,3 % ; ceux qui en ont comptent 11 / 16 / 21 / 28 / 38 postes, 82 au plus. Chimiothérapie autorisée : 56,1 %. Radiothérapie : 8,6 %.
- Traitement des grands brûlés : 2,6 % (16 sites). SAMU : 96 sites. SMUR : 387.
- Statut : public 74,9 %, privé à but lucratif 19,4 %, privé non lucratif 5,7 %.

Écart entre deux vrais hôpitaux : la moitié ont trois salles de radio ou moins, un sur dix en a six ou plus, et l'un en a dix-sept. Les 14 radios et la seule radio de la demande existent donc bien.

## Mesuré : les équipes des urgences à 18 heures (S2)

Présents dans le service, selon les passages en 24 heures : dixième / quart / **médiane** / trois quarts / neuf dixièmes, puis le maximum.

| Passages par jour | Points | Médecins | Infirmiers | Brancardiers |
|:-|-:|:-|:-|:-|
| 40 ou moins | 144 | 1 / 1 / **1** / 2 / 2, max 5 | 1 / 2 / **2** / 3 / 4, max 6 | 0 / 0 / **0** / 0 / 1, max 2 |
| 41 à 80 | 259 | 1 / 2 / **2** / 3 / 3, max 13 | 2 / 3 / **4** / 5 / 5, max 8 | 0 / 0 / **0** / 1 / 1, max 3 |
| 81 à 120 | 168 | 2 / 2 / **3** / 4 / 5, max 8 | 4 / 5 / **6** / 7 / 8, max 15 | 0 / 0 / **1** / 1 / 2, max 5 |
| 121 à 180 | 105 | 3 / 4 / **4** / 6 / 6, max 13 | 6 / 7 / **9** / 10 / 12, max 20 | 0 / 0 / **1** / 2 / 2, max 6 |
| plus de 180 | 34 | 3 / 4 / **6** / 7 / 8, max 11 | 8 / 10 / **11** / 13 / 15, max 18 | 0 / 0 / **2** / 3 / 5, max 8 |

- Passages en 24 h : 30 / 45 / **71** / 107 / 148, 287 au plus.
- Scanner accessible sur place : 97 % (jour et nuit : 94 %) ; IRM : 81 % (jour et nuit : 45 %) ; radio propre au service : 33 %.
- Psychiatre posté aux urgences : 16 %. Avis d'imagerie à distance, le soir : 37 % ; sans restriction d'horaire : 28 % ; jamais : 36 %.
- Centre de traumatologie dédié : 6 % ; accueil des urgences vitales sans centre dédié : 60 %.

S1 et S2 diffèrent sur le scanner (87,7 % et 97 %) parce que S1 compte ce que l'établissement déclare exploiter, et S2 ce que les urgences peuvent utiliser
sur place, y compris une machine tenue par un cabinet ou un groupement. Même raison, selon nous **[H]**, pour les 10,7 % sans radio en S1 : tout hôpital du jeu en a au moins une.

## L'échelle [H]

Un hôpital de trois cents lits ne tient pas sur un écran. Une salle du jeu représente donc :

| Dans le jeu | En vrai |
|:-|:-|
| une radio, un scanner, une IRM | une machine : **un pour un** |
| une salle d'étage (trois lits) | une unité de 20 à 30 lits |
| une chambre de psychiatrie | une dizaine de lits |
| une table de bloc | deux à quatre salles d'opération |
| une salle de dialyse, de chimiothérapie | 4 à 8 postes |
| une salle de maternité | deux ou trois salles d'accouchement et leurs lits |

Au-delà d'une soixantaine de salles, le jeu ralentit et ne se lit plus : les plus grands hôpitaux sont rabotés. Un CHU du jeu a de cinq à neuf radios (médiane réelle 7, maximum 17).

## Les profils

*Part réelle* : la part des 618 établissements de S1. Chacun est classé une seule fois, au premier critère rempli (« au sens large » : tous ceux qui le remplissent) ;
les lignes ⁂ sont comptées à part et recoupent les autres, si bien que la somme dépasse 100 %. Les seuils des critères sont les nôtres **[H]**.
*Au tirage* : la part dans le jeu. **Les profils rares sont relevés exprès, et les fréquents abaissés**, pour que deux gardes de suite ne se ressemblent pas ; c'est un choix de jeu, pas une statistique.

| Profil | Critère dans S1 | Part réelle | Au tirage | Radios réelles (10 / 50 / 90 %) |
|:-|:-|-:|-:|:-|
| Hôpital de proximité | moins de 16 000 passages par an et moins de 80 lits de médecine, chirurgie et obstétrique (MCO) | 11,2 % | 5,3 % | 1 / 2 / 3 |
| Hôpital de campagne | 23 départements ruraux, public, moins de 260 lits MCO **[H]** ⁂ | 8,7 % | 5,3 % | 1 / 2 / 4 |
| Centre hospitalier | tous ceux qui ne répondent à aucun autre critère | 14,2 % | 7,0 % | 1 / 2 / 3 |
| Hôpital de ville | 24 000 passages par an ou plus, sans autre critère | 12,3 % | 7,0 % | 2 / 3 / 4 |
| Grand centre hospitalier | 330 lits MCO ou plus, sans autre critère ; 138 sites au sens large | 1,8 % | 4,4 % | 3 / 4 / 4 |
| Centre hospitalier universitaire | centre hospitalier régional, 350 lits MCO ou plus | 8,1 % | 6,1 % | 4 / 7 / 10 |
| Pôle de psychiatrie | 60 lits de psychiatrie ou plus | 5,5 % | 4,4 % | 2 / 3 / 6 |
| Grande maternité | six salles d'accouchement ou plus ; 107 sites au sens large | 2,3 % | 4,4 % | 0 / 3 / 7 |
| Pôle mère-enfant | maternité de type 3, ou cinq salles d'accouchement et 20 lits de pédiatrie ; 93 au sens large | 3,6 % | 4,4 % | 2 / 5 / 7 |
| Hôpital d'enfants | urgences pédiatriques sans urgences générales | 2,4 % | 4,4 % | 1 / 5 / 7 |
| Centre gériatrique | 60 lits ou plus de gériatrie et de longue durée, et plus de 35 % des lits MCO | 5,7 % | 4,4 % | 2 / 2 / 4 |
| Clinique chirurgicale | privé à but lucratif | 19,1 % | 7,0 % | 0 / 2 / 4 |
| Centre de traumatologie | centre de traumatologie dédié selon S2 ; 35 sites au sens large | 1,6 % | 4,4 % | 2 / 4 / 5 |
| Pôle de cardiologie | 12 lits de soins intensifs de cardiologie et deux salles de cardiologie interventionnelle ou plus ; 56 au sens large | 2,4 % | 4,4 % | 3 / 5 / 7 |
| Pôle de cancérologie | radiothérapie sur place ; 53 au sens large | 3,7 % | 4,4 % | 2 / 3 / 5 |
| Pôle de dialyse | 25 postes de dialyse en centre ou plus ; 63 au sens large | 1,3 % | 3,5 % | 2 / 4 / 5 |
| Hôpital de montagne | 10 départements de montagne, moins de 260 lits MCO **[H]** | 4,4 % | 5,3 % | 1 / 2 / 3 |
| Hôpital du littoral | 19 départements du littoral, public, moins de 260 lits MCO **[H]** ⁂ | 9,5 % | 5,3 % | 1 / 2 / 4 |
| Hôpital de banlieue | Île-de-France hors Paris, 45 000 passages par an ou plus ⁂ | 4,7 % | 5,3 % | 2 / 3 / 7 |
| Hôpital d'île | Corse et outre-mer ⁂ | 3,2 % | 3,5 % | 1 / 2 / 4 |

Montagne, littoral, campagne et île sont approchés par le département **[H]** : S1 ne dit pas si un hôpital est au pied des pistes.

### Ce qui est supposé dans les profils [H]

- **Les fourchettes de chaque liste** suivent les quantiles du profil réel quand il existe (radio, scanner, IRM, réanimation, bloc), ramenés à l'échelle ci-dessus ; les autres salles sont choisies pour que le profil se reconnaisse.
- **La montagne** a trois ou quatre radios, contre deux en médiane réelle, et deux ou trois salles de plâtre : relevé exprès, pour que le profil se voie.
- **Le nombre de box** n'est publié ni par S1 ni par S2 : 4 à 17 dans le jeu, à proportion des passages.
- **Les brancardiers** sont plus nombreux que dans S2, où la moitié des services n'en ont aucun à 18 h : dans le jeu, eux seuls poussent les brancards ; en vrai, aides-soignants et infirmiers le font aussi.
- **Les agents** (un ou deux) ne sont pas mesurés par S2.
- **L'affluence** suit la moyenne de l'équipe habituelle et de l'équipe du jour. Une fois sur cinq l'équipe est plus courte d'une personne, une fois sur cinq plus large.
- **Les motifs propres à chaque profil** (fractures en montagne, chutes en gériatrie, bébés dans un hôpital d'enfants) et la part des patients qu'ils touchent. Le reste suit le modèle de `/urgences/`, calé sur l'enquête de 2023.
- **Les délais** : ambulance de transfert 15 minutes, avis à distance 9 minutes, une demi-heure sans lit avant de chercher ailleurs. Resserrés, comme tout le jeu, pour tenir en une heure.

## Quand une salle manque

| Il manque | Le jeu fait |
|:-|:-|
| scanner et IRM | cas sérieux : transfert vers un hôpital équipé ; cas léger : avis d'un radiologue à distance |
| IRM seulement | un scanner à la place |
| bloc | transfert, une fois l'opération décidée |
| réanimation | on stabilise sur place, puis le SMUR emmène le patient |
| psychiatrie | transfert |
| maternité | examen aux urgences, puis ambulance vers une maternité |
| pédiatrie | transfert de l'enfant à hospitaliser |
| médecine, chirurgie, cardiologie ou gériatrie | un lit d'un service voisin |
| un lit, depuis une demi-heure | un lit est trouvé dans un autre hôpital |

Tout cela est dans `moteur.js`, donc identique pour le joueur, pour la règle et pour Pouls.
