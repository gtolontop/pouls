// Les données du modèle : qui vient, quand, dans quel état, et combien de temps prend chaque geste.
//
// [D] = mesuré. DREES, enquête Urgences 2023 (58 500 patients, 719 services) : Études et Résultats n° 1334 (mars 2025),
//       1372 et 1373 (juin 2026). Échelle de tri : SFMU, FRENCH V1.1. Score d'alerte : Royal College of Physicians, NEWS2.
// [H] = hypothèse. Aucune source publique ne donne le chiffre : il est choisi pour que l'ensemble retombe sur les mesures [D].
// node art/calibrage.mjs compare le modèle aux mesures.

export const P = {
  CC: 2, BOX: 6, SAUV: 2, UHCD: 3,   // salles du circuit court, box, déchocage, lits d'UHCD : le plan dessiné
  // Les gestes, en minutes (médianes ; chaque patient a son facteur, voir draw). [H]
  CALL: 5,                            // s'asseoir, être appelé, entrer au tri
  TRI: 8, TRI_AMB: 6,                 // le tri par l'infirmière d'accueil (la SFMU compte 5 à 8 patients par heure et par infirmière)
  EXAM: [0, 14, 21, 28, 38],           // premier examen médical, dossier compris, par gravité
  SYN: 10,                             // le médecin relit les résultats, conclut, explique
  INST: 9, ECG: 4,                    // installation, constantes, prise de sang, perfusion ; l'ECG en plus
  LAB: 70,                            // du prélèvement au résultat, transport compris (44 à 107 min en médiane dans la littérature)
  RADIO: 7, SCAN: 14,                 // le temps en salle
  READ: { radio: 18, radioW: 18, scan: 50 }, // jusqu'au compte rendu
  AVIS: 65,                           // un spécialiste rappelle, ou descend
  FIND: 10,                           // [D] trouver un lit d'étage quand il y en a un (médiane)
  OUT: 12,                             // ordonnance, courrier, départ
  // Les trajets, mesurés dans la simulation visible (node art/essai.mjs).
  WALK: 8, CCWALK: 8, DOCWALK: 1, IDEWALK: 1, RADIO_WALK: 8, RADIO_TRIP: 8, SCAN_TRIP: 8, HOSP_TRIP: 10, AWAY: 9, UHCD_TRIP: 9,
  AMB: .27,                           // [D] 13 % en ambulance, 13 % par les pompiers, 1 % par le SMUR
  REO: .068,                          // part des cas légers venus à pied réorientés vers la ville ; [D] 3,4 % de l'ensemble
  TARGET: [0, 120, 60, 20, 1],        // délai maximal avant le médecin, par gravité (FRENCH)
  PSA: 240,                           // ce que coûte, en minutes, un patient parti sans soins [H]
  COST: { doc: 100, ide: 45, iao: 50, br: 35, uhcd: 110 }, // euros de l'heure [H]
  MIN_STAFF: { doc: 1, ide: 1, iao: 1, br: 1, uhcd: 0 },
  MAX_STAFF: { doc: 6, ide: 6, iao: 2, br: 4, uhcd: 1 },
  DAY: 62,                            // passages par jour : un service de 41 à 80 passages
  // [D] 74 % des arrivées entre 8 h et 20 h, 10 % entre minuit et 8 h, 4,6 % entre 8 h et 9 h ; la forme entre ces repères est [H].
  HOURS: [2.1, 1.6, 1.25, 1, .9, .9, 1, 1.25, 4.6, 6.4, 7, 6.6, 5.7, 6.1, 6.6, 6.3, 6.4, 6.5, 6.2, 5.6, 5.1, 4.4, 3.7, 2.8],
  // Lundi à dimanche : le pic du lundi est documenté, sa hauteur est [H] ; les étages libèrent moins de lits le week-end [H].
  WEEK: [1.1, 1, .99, .98, 1, .97, .96], WEEK_BEDS: [1, 1, 1, 1, 1.1, .6, .5],
  // Les lits que les étages libèrent, heure par heure : les sorties se font l'après-midi [H].
  AVAL: [.2, .2, .1, .1, .1, .1, .2, .3, .4, .6, .9, 1, .8, .9, 1.4, 1.6, 1.6, 1.4, 1.1, .8, .6, .5, .4, .3],
  AVAL_MAX: 2                         // au-delà, un lit libre part à une hospitalisation programmée [H],
};
P.LAMBDA = P.HOURS.map((h) => h / 100 * P.DAY);
export const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
// L'enquête a eu lieu un mardi ; le jeu commence un mardi.
export const dayOf = (t) => (((Math.floor(t / 1440) + 1) % 7) + 7) % 7;

// Les motifs : ce que la personne montre ou raconte, jamais le diagnostic, qui vient après l'examen (DETAIL). [nom, poids à pied, poids en véhicule, gravités 1..4, âges [min, médian, max], bio, ECG, radio, scanner ou écho, avis, hospitalisation]
export const MOTIFS = [
  ["Cheville tordue", 9, 1, [0.93, 0.07, 0, 0], [9, 27, 65], 0, 0, .86, 0, 0, .01],
  ["Plaie à suturer", 8, 1.3, [0.842, 0.14, 0.018, 0], [2, 31, 88], .02, 0, .15, 0, .1, .03],
  ["Douleur abdominale", 7.8, 3, [0.56, 0.35, 0.09, 0], [8, 36, 90], .85, .12, 0, .42, .22, .18],
  ["Douleur thoracique", 4.6, 4.2, [0.365, 0.38, 0.225, 0.03], [18, 52, 92], .97, 1, .7, .12, .18, .24],
  ["Chute de personne âgée", 1, 6, [0.397, 0.44, 0.153, 0.01], [75, 86, 100], .75, .55, .9, .45, .15, .36],
  ["Fièvre", 8, 1.5, [0.716, 0.23, 0.054, 0], [0, 12, 90], .5, .06, .42, .05, .04, .13],
  ["Malaise", 2.1, 3.7, [0.455, 0.4, 0.14, 0.005], [14, 52, 94], .85, 1, .06, .16, .1, .19],
  ["Essoufflement", 1.9, 3.7, [0.289, 0.32, 0.351, 0.04], [1, 62, 96], .85, .75, .92, .16, .15, .42],
  ["Choc à la tête", 4.8, 3.2, [0.697, 0.23, 0.068, 0.005], [1, 24, 95], .12, 0, .04, .45, .06, .08],
  ["Poignet douloureux", 6.4, .8, [0.651, 0.34, 0.009, 0], [5, 33, 90], .06, 0, 1, .03, .25, .07],
  ["Douleur du flanc", 2.6, .8, [0.34, 0.48, 0.18, 0], [20, 43, 70], 1, 0, 0, .62, .12, .1],
  ["Maux de tête", 2.7, 0.7, [0.649, 0.27, 0.081, 0], [8, 36, 82], .45, .03, 0, .38, .12, .08],
  ["Mal de gorge", 6.5, 0, [0.97, 0.03, 0, 0], [2, 16, 50], .04, 0, 0, 0, .03, .01],
  ["Intoxication", 0.6, 2.6, [0.396, 0.35, 0.234, 0.02], [15, 34, 65], .8, .75, 0, .06, .4, .22],
  ["AVC suspecté", .3, 1.6, [0, .05, .47, .48], [42, 74, 97], 1, 1, .02, 1, .95, .82],
  ["Détresse vitale", 0, .55, [0, 0, 0, 1], [30, 70, 92], 1, 1, .5, .4, .8, .95],
  ["Lombalgie", 4.2, 1.2, [0.881, 0.11, 0.009, 0], [18, 44, 82], .08, 0, .12, .04, .03, .03],
  ["Brûlure", 1.2, .25, [0.793, 0.18, 0.027, 0], [1, 28, 75], 0, 0, 0, 0, .12, .05],
  ["Cheville déformée", 2.5, 1.7, [0.502, 0.48, 0.018, 0], [10, 44, 88], .12, 0, 1, .06, .5, .24],
  ["Accident de la route", 0, 1.2, [0.288, 0.39, 0.252, 0.07], [15, 33, 82], .8, .3, .85, .5, .3, .3],
  ["Vomissements, diarrhée", 4.2, 0.4, [0.861, 0.13, 0.009, 0], [0, 7, 80], .4, 0, 0, .03, .02, .06],
  ["Angoisse, sensation d'étouffer", 2.7, 1.7, [0.59, 0.32, 0.09, 0], [14, 33, 75], .35, .35, 0, .01, .3, .06],
  ["Altération de l'état général", 1, 3.6, [0.339, 0.48, 0.171, 0.01], [48, 82, 100], .97, .75, .7, .28, .18, .54],
  ["Réaction allergique", 2.6, .7, [0.787, 0.14, 0.063, 0.01], [1, 27, 75], .06, .08, 0, 0, .04, .04],
  ["Brûlures urinaires", 3.8, 0.5, [0.753, 0.22, 0.027, 0], [2, 40, 92], .95, 0, 0, .15, .08, .1],
  ["Palpitations", 1.3, 0.8, [0.423, 0.37, 0.202, 0.005], [17, 54, 90], .9, 1, .15, .02, .22, .16],
  // À partir d'ici, poids, fréquences et âges sont [H], choisis pour que l'ensemble retombe sur les mesures (node art/calibrage.mjs).
  ["Sifflements, asthme connu", 1.6, .8, [.3, .42, .25, .03], [2, 24, 78], .4, .15, .4, 0, .05, .16],
  ["Convulsion", .4, 1.9, [.1, .47, .36, .07], [1, 24, 90], .85, .55, .05, .5, .3, .34],
  ["Sucre trop bas", .3, .9, [.25, .45, .25, .05], [9, 64, 94], .8, .35, 0, .03, .08, .2],
  ["Épaule déformée", .8, .5, [.2, .74, .06, 0], [15, 31, 88], .03, .05, 1, .03, .15, .05],
  ["Saignement de nez", 1.5, .5, [.72, .23, .05, 0], [3, 61, 94], .32, .03, 0, 0, .15, .06],
  ["Corps étranger", 1.6, .1, [.76, .2, .04, 0], [1, 5, 70], 0, 0, .55, 0, .25, .06],
  ["Pleurs du nourrisson", 1.3, .05, [.86, .13, .01, 0], [0, .1, .4], .12, 0, 0, .15, .08, .1],
  ["Morsure", 1.5, .2, [.83, .16, .01, 0], [3, 32, 82], .08, 0, .2, 0, .12, .07],
  ["Électrisation", .4, .3, [.55, .34, .09, .02], [3, 33, 68], .3, 1, 0, 0, .08, .12],
  ["Accident de baignade", .05, .3, [.2, .42, .26, .12], [2, 21, 78], .8, .7, .9, .1, .2, .55],
  ["Fumées ou monoxyde", .4, .5, [.3, .43, .22, .05], [3, 38, 86], .95, .85, .2, .02, .2, .26],
  ["Coup de chaleur", .3, .5, [.08, .47, .37, .08], [6, 67, 95], .97, .8, .15, .12, .12, .5],
  ["Bébé qui respire vite", 1.5, .15, [0, .56, .42, .02], [0, .5, 1.4], .15, 0, .12, 0, .05, .6],
  ["Coude douloureux de l'enfant", 1.1, 0, [.97, .03, 0, 0], [1, 2.6, 5], 0, 0, .12, 0, .02, 0],
  ["Plaie du visage", 2.6, .7, [.87, .12, .01, 0], [1, 14, 90], .02, 0, .03, .06, .08, .02],
  ["Œil rouge ou douloureux", 2.6, .05, [.82, .1, .08, 0], [3, 38, 86], .02, 0, 0, .02, .28, .02],
  ["Rétention d'urine", .6, .4, [.28, .69, .03, 0], [45, 74, 96], .7, .05, 0, .2, .2, .14],
  ["Mollet douloureux", 1.4, .3, [.66, .31, .03, 0], [20, 61, 94], .75, .05, .05, .75, .08, .1],
  ["Sang dans les selles ou vomi", .5, .8, [.12, .4, .4, .08], [22, 69, 95], 1, .5, .03, .28, .4, .7],
  ["Grossesse, douleurs ou saignement", 1.3, .2, [.04, .4, .55, .01], [18, 30, 44], .85, 0, 0, .95, .5, .07],
  ["Douleur dentaire", 1.8, .02, [.93, .06, .01, 0], [6, 34, 78], .06, 0, .05, .02, .12, .03],
  ["Bouton gonflé et chaud", 1.6, .05, [.86, .13, .01, 0], [8, 35, 82], .2, 0, 0, .06, .2, .12],
  ["Vertige rotatoire", 1.1, .8, [.58, .36, .06, 0], [22, 60, 92], .55, .6, 0, .28, .15, .14],
  ["Choc sur les côtes", 1.7, .6, [.68, .27, .05, 0], [16, 49, 92], .15, .25, .95, .12, .06, .09],
];
export const AVP = 19, TRAUMA = [0, 1, 4, 8, 9, 17, 18, 19, 29, 33, 39, 40, 49], GASTRO = [2, 20, 44], CARDIO = [3, 6, 15, 25, 43];
// Un motif qui ne concerne que les femmes (1) ou, presque toujours, les hommes (0).
export const SEXE = { 42: 0, 45: 1 };

// Le soin qui suit la décision du médecin : [minutes, où, ce qu'on fait]. platre : dans la salle des plâtres.
export const CARE = [
  [9, "box", "Pose d'une attelle"], [18, "box", "Points de suture"], [6, "box", "Antalgique"], [5, "box", "Traitement"], [9, "box", "Pansements"], [5, "box", "Paracétamol"], [4, "box", "Surveillance allongée"],
  [12, "box", "Traitement et réévaluation"], [8, "box", "Surveillance et consignes"], [22, "platre", "Pose du plâtre"], [7, "box", "Antalgique"], [5, "box", "Antalgique"], [3, "box", "Ordonnance"], [6, "box", "Perfusion"], [5, "box", "Traitement"],
  [8, "box", "Traitement"], [6, "box", "Antalgique"], [15, "box", "Pansement de brûlure"], [24, "platre", "Pose du plâtre"], [12, "box", "Pansements"],
  [5, "box", "Réhydratation"], [8, "box", "Écoute et anxiolytique"], [8, "box", "Perfusion"], [6, "box", "Antihistaminique"], [4, "box", "Antibiotique"], [5, "box", "Traitement"],
  [12, "box", "Aérosols"], [6, "box", "Surveillance du réveil"], [6, "box", "Resucrage"], [18, "box", "Épaule remise en place"], [12, "box", "Méchage du nez"], [8, "box", "Retrait du corps étranger"], [7, "box", "Conseils aux parents"], [13, "box", "Lavage et pansement"],
  [9, "box", "Pansement et surveillance"], [10, "box", "Oxygène et réchauffement"], [14, "box", "Oxygène au masque"], [14, "box", "Refroidissement"], [8, "box", "Lavage de nez"], [4, "box", "Coude remis en place"], [16, "box", "Points ou colle"], [8, "box", "Lavage de l'œil"],
  [12, "box", "Sondage urinaire"], [6, "box", "Antalgique"], [8, "box", "Perfusion"], [5, "box", "Antalgique"], [5, "box", "Antalgique"], [16, "box", "Incision et mèche"], [8, "box", "Manœuvre de repositionnement"], [6, "box", "Antalgique"],
];

// Les gestes de médecin : recoudre, remettre en place, inciser. Tous les autres soins reviennent à l'infirmière.
export const SOIN_MED = [1, 29, 31, 39, 40, 47, 48];

// Ce que l'on lit sur la fiche : [bilan demandé, radio, scanner ou écho, premier traitement, conclusion simple, conclusion si hospitalisé]
export const DETAIL = [
  ["", "Cheville", "", "Glace, paracétamol", "Entorse, pas de fracture", "Entorse grave"],
  ["NFS, coagulation", "Main", "", "Nettoyage, anesthésie locale", "Plaie simple, suturée", "Atteinte d'un tendon"],
  ["NFS, CRP, lipase", "", "Scanner abdominal", "Paracétamol, antispasmodique", "Douleur sans gravité", "Appendicite"],
  ["Troponine, NFS", "Thorax", "Angioscanner", "Aspirine si coronaire", "Douleur pariétale", "Syndrome coronarien"],
  ["NFS, ionogramme, CPK", "Bassin, hanche", "Scanner cérébral", "Paracétamol, réchauffement", "Contusions", "Fracture du col du fémur"],
  ["NFS, CRP, hémocultures", "Thorax", "Échographie", "Paracétamol", "Infection virale", "Pneumopathie"],
  ["Glycémie, troponine, NFS", "Thorax", "Scanner cérébral", "Position allongée, glycémie", "Malaise vagal", "Trouble du rythme"],
  ["Gaz du sang, BNP, NFS", "Thorax", "Angioscanner", "Oxygène, aérosol", "Bronchite", "Décompensation cardiaque"],
  ["NFS, coagulation", "Rachis cervical", "Scanner cérébral et cervical", "Paracétamol, surveillance", "Traumatisme bénin", "Hématome intracrânien"],
  ["NFS", "Poignet", "Scanner du poignet", "Immobilisation, antalgique", "Fracture non déplacée", "Fracture à opérer"],
  ["Créatinine, bandelette", "", "Scanner sans injection", "Anti-inflammatoire", "Calcul, sortie sous traitement", "Calcul infecté"],
  ["NFS, CRP", "", "Scanner cérébral", "Paracétamol, repos au calme", "Migraine", "Bilan en neurologie"],
  ["NFS", "", "", "Test rapide, paracétamol", "Angine", "Phlegmon"],
  ["Paracétamolémie, alcoolémie", "", "Scanner cérébral", "Surveillance, perfusion", "Surveillance terminée", "Intoxication à surveiller"],
  ["Coagulation, glycémie", "Thorax", "Imagerie cérébrale", "Alerte neurovasculaire", "AVC écarté, suivi prévu", "AVC ischémique"],
  ["Gaz du sang, lactates", "Thorax", "Scanner corps entier", "Réanimation", "Stabilisé", "Admis en réanimation"],
  ["Bandelette, CRP", "Rachis lombaire", "Scanner lombaire", "Antalgique, rester actif", "Lumbago", "Hernie déficitaire"],
  ["", "", "", "Refroidissement, antalgique", "Brûlure superficielle", "Brûlure profonde"],
  ["NFS, coagulation", "Cheville", "Scanner de la cheville", "Immobilisation, antalgique", "Fracture non déplacée", "Fracture à opérer"],
  ["NFS, groupe, lactates", "Thorax, bassin", "Scanner corps entier", "Collier, antalgique", "Contusions", "Fractures multiples"],
  ["Ionogramme, NFS", "", "Échographie", "Solution de réhydratation", "Gastro-entérite", "Déshydratation"],
  ["Ionogramme, TSH", "", "Scanner cérébral", "Mise au calme", "Crise passée", "Hospitalisé en psychiatrie"],
  ["NFS, ionogramme, CRP", "Thorax", "Scanner abdominal", "Perfusion", "Retour avec aides", "Bilan en gériatrie"],
  ["Tryptase", "", "", "Adrénaline si sévère, puis antihistaminique", "Urticaire", "Réaction sévère surveillée"],
  ["Bandelette, ECBU, CRP", "", "Échographie rénale", "Paracétamol", "Infection urinaire traitée", "Pyélonéphrite"],
  ["Ionogramme, troponine, TSH", "Thorax", "Échographie cardiaque", "Repos, scope", "Extrasystoles bénignes", "Fibrillation auriculaire"],
  ["Gaz du sang, potassium", "Thorax", "", "Aérosol, corticoïde", "Crise résolue", "Asthme aigu grave"],
  ["Glycémie, ionogramme", "Thorax", "Scanner cérébral", "Glycémie, mise en sécurité", "Crise isolée ou fébrile, avis prévu", "Épilepsie à équilibrer"],
  ["Glycémie, créatinine", "", "Scanner cérébral", "Sucre, ou glucose en perfusion", "Hypoglycémie corrigée", "Hypoglycémie prolongée"],
  ["NFS", "Épaule", "Scanner de l'épaule", "Antalgique, immobilisation", "Épaule remise en place", "Fracture-luxation"],
  ["NFS, coagulation, groupe", "", "", "Compression dix minutes", "Saignement arrêté", "Saignement qui reprend sous mèche"],
  ["", "Cou, thorax, abdomen", "", "À jeun, surveillance", "Corps étranger retiré ou sans danger", "Retrait sous anesthésie"],
  ["Bandelette, CRP", "", "Échographie", "Examen complet, au calme", "Coliques, examen normal", "Surveillance en pédiatrie"],
  ["CRP", "Zone mordue", "", "Lavage abondant, vaccin vérifié", "Plaie lavée, suivi prévu", "Plaie profonde à opérer"],
  ["Troponine, CPK", "", "", "Électrocardiogramme, pansement", "Tracé normal, sortie", "Surveillance du rythme"],
  ["Gaz du sang, ionogramme", "Thorax", "Scanner cérébral", "Oxygène, réchauffement", "Aucun signe respiratoire", "Eau dans les poumons"],
  ["Carboxyhémoglobine, lactates", "Thorax", "Scanner cérébral", "Oxygène au masque, haut débit", "Sortie, logement contrôlé", "Avis pour caisson hyperbare"],
  ["Ionogramme, créatinine, CPK", "Thorax", "Scanner cérébral", "Refroidissement immédiat", "Épuisement dû à la chaleur", "Coup de chaleur"],
  ["Gaz du sang", "Thorax", "", "Lavage de nez, saturation", "Bronchiolite sans gravité", "Bronchiolite sous oxygène"],
  ["", "Coude", "", "Examen, jeu pour vérifier", "Coude remis en place", "Fracture du coude"],
  ["NFS, coagulation", "Face", "Scanner du visage", "Nettoyage, anesthésie locale", "Plaie refermée", "Plaie à reprendre au bloc"],
  ["NFS, CRP", "", "Scanner des orbites", "Collyre anesthésique, examen", "Corps étranger retiré", "Atteinte profonde de l'œil"],
  ["Créatinine, ECBU", "", "Échographie de la vessie", "Sondage urinaire", "Vessie vidée, consultation prévue", "Reins à surveiller"],
  ["D-dimères, créatinine", "Thorax", "Écho-doppler veineux", "Repos, antalgique", "Pas de phlébite", "Phlébite étendue"],
  ["NFS, groupe, coagulation", "Thorax", "Angioscanner abdominal", "Deux voies veineuses", "Saignement bénin arrêté", "Hémorragie digestive, endoscopie"],
  ["Bêta-hCG, groupe rhésus", "", "Échographie pelvienne", "Paracétamol", "Échographie rassurante", "Grossesse extra-utérine"],
  ["NFS, CRP", "Panoramique dentaire", "Scanner du visage", "Paracétamol, bain de bouche", "Abcès simple, dentiste demain", "Infection étendue de la face"],
  ["Glycémie, CRP", "", "Échographie des parties molles", "Antalgique", "Abcès vidé", "Abcès à opérer"],
  ["Glycémie, ionogramme", "", "IRM cérébrale", "Mise au calme, antivertigineux", "Vertige bénin de position", "Cause neurologique à explorer"],
  ["NFS, troponine", "Thorax", "Scanner du thorax", "Antalgique", "Côtes contuses", "Plusieurs côtes cassées"],
];

/* ---------- L'état du patient ---------- */
// Ce que chaque motif dérègle, à pleine intensité : fréquence cardiaque, tension, fréquence respiratoire, saturation, température,
// conscience (Glasgow) ; puis la douleur (0 à 10) et la fièvre, présentes dès les cas légers. [H], bornés par les seuils de la grille FRENCH.
const SIG = {
  0: [8, 4, 2, 0, 0, 0, 5, 0], 1: [10, 4, 2, 0, 0, 0, 4, 0], 2: [24, -14, 5, 0, .4, 0, 6, .3], 3: [26, 18, 8, -5, 0, 0, 6, 0], 4: [16, 10, 4, -3, -.6, -1, 5, 0], 5: [42, -26, 11, -5, .6, -1, 2, 2],
  6: [-18, -34, 2, -2, 0, -2, 1, 0], 7: [34, 12, 19, -11, .3, -1, 2, .4], 8: [8, 14, 2, -1, 0, -4, 5, 0], 9: [14, 8, 3, 0, 0, 0, 6, 0], 10: [22, 18, 5, 0, .2, 0, 8, .1], 11: [8, 20, 2, 0, .2, -1, 7, .1],
  12: [10, 0, 2, 0, .1, 0, 5, 1.6], 13: [16, -20, -5, -6, -.5, -6, 1, 0], 14: [10, 48, 4, -3, 0, -4, 1, 0], 15: [30, -48, 8, -12, -.6, -9, 0, 0], 16: [8, 6, 2, 0, 0, 0, 7, 0], 17: [22, 0, 4, 0, 0, 0, 7, 0],
  18: [16, 10, 3, 0, 0, 0, 7, 0], 19: [40, -38, 10, -7, -.5, -4, 7, 0], 20: [28, -20, 4, 0, .2, 0, 4, 1], 21: [34, 16, 12, 0, 0, 0, 1, 0], 22: [20, -20, 6, -5, .3, -2, 2, .5], 23: [36, -34, 11, -7, 0, 0, 2, 0], 24: [24, -16, 5, 0, 1.8, 0, 5, .2], 25: [72, -18, 5, -3, 0, 0, 1, 0],
  26: [34, 10, 19, -10, .1, -1, 2, .1], 27: [32, 14, 6, -6, .3, -6, 2, .5], 28: [24, 10, 3, 0, -.4, -7, 1, 0], 29: [18, 12, 4, 0, 0, 0, 8, 0], 30: [16, 22, 2, 0, 0, 0, 1, 0], 31: [18, 4, 7, -5, 0, 0, 3, 0],
  32: [20, 0, 5, 0, .2, 0, 4, 0], 33: [12, 6, 2, 0, .1, 0, 5, 0], 34: [22, 8, 3, -1, 0, -1, 4, 0], 35: [22, -20, 14, -13, -3, -5, 1, 0], 36: [28, -8, 8, -1, 0, -4, 5, 0], 37: [44, -28, 10, -3, 4, -5, 3, .6],
  38: [30, 0, 22, -9, .3, 0, 1, .5], 39: [12, 0, 3, 0, 0, 0, 4, 0], 40: [10, 6, 2, 0, 0, 0, 4, 0], 41: [6, 6, 1, 0, 0, 0, 6, 0], 42: [22, 28, 4, 0, .2, 0, 8, .1], 43: [14, 4, 5, -3, .2, 0, 4, .2],
  44: [40, -40, 8, -2, -.3, -1, 3, 0], 45: [26, -24, 4, 0, .1, 0, 5, 0], 46: [10, 8, 1, 0, .4, 0, 7, .3], 47: [16, -8, 3, 0, .6, 0, 6, .5], 48: [10, 14, 2, 0, 0, 0, 1, 0], 49: [18, 8, 9, -6, 0, 0, 6, 0],
};
const K = [0, .15, .45, .8, 1.15], clampv = (v, a, b) => Math.max(a, Math.min(b, v));
/** Les constantes d'un patient au départ. hr, sbp, dbp, rr, spo2, temp, gcs, pain. */
export const vitals = (info, r = Math.random) => {
  const a = info.age, n = () => r() + r() + r() - 1.5, s = SIG[info.motif];
  const base = { hr: a < 2 ? 132 : a < 6 ? 108 : a < 12 ? 92 : a < 16 ? 82 : 74, sbp: a < 16 ? 88 + 2 * a : 116 + (a - 16) * .38, rr: a < 2 ? 34 : a < 6 ? 25 : a < 12 ? 20 : 15, spo2: a > 75 ? 96.2 : 98.2, temp: 36.8 };
  base.hr += 9 * n(); base.sbp += 11 * n(); base.rr += 1.6 * n(); base.spo2 += .8 * n(); base.temp += .3 * n();
  const v = { base, s, k: K[info.grav] * (1 + .16 * n()), pain0: clampv(s[6] + 1.6 * n(), 0, 10), tx: {}, worse: 0 }; aim(v); for (const q of KEYS) v[q] = v.to[q]; return v;
};
const KEYS = ["hr", "sbp", "dbp", "rr", "spo2", "temp", "gcs", "pain"];
// Vers quoi il tend : son état de fond, ce que la maladie dérègle, ce que le traitement corrige.
const aim = (v) => {
  const { base: b, s, tx } = v, k = v.k + v.worse, f = tx.fluid ? .4 : 1, o = tx.o2 ? .3 : 1, g = tx.stable ? .35 : 1, p = tx.pain ? .35 : 1;
  const sbp = b.sbp + s[1] * k * f * g; v.to = { hr: b.hr + s[0] * k * (.45 + .3 * f + .25 * p) * g, sbp, dbp: sbp * .6 + 3, rr: Math.max(6, b.rr + s[2] * k * (.5 + .5 * o)), spo2: Math.min(100, b.spo2 + s[3] * k * o), temp: b.temp + (s[4] * k + s[7]) * (tx.temp ? .35 : 1), gcs: Math.max(3, 15 + s[5] * k * g), pain: clampv(v.pain0 * p, 0, 10) };
};
const TAU = { hr: 6, sbp: 9, dbp: 9, rr: 6, spo2: 3, temp: 45, gcs: 15, pain: 18 };
/** Fait vivre les constantes pendant m minutes. */
export const live = (v, m) => { aim(v); for (const q of KEYS) v[q] += (v.to[q] - v[q]) * (1 - Math.exp(-m / TAU[q])); };
/** NEWS2 (Royal College of Physicians, 2017, échelle SpO2 n° 1). Pour les 16 ans et plus. */
export const news2 = (v, o2 = !!v.tx?.o2) => {
  const h = Math.round(v.hr), b = Math.round(v.sbp), r = Math.round(v.rr), s = Math.round(v.spo2), t = Math.round(v.temp * 10) / 10;
  return (r <= 8 ? 3 : r <= 11 ? 1 : r <= 20 ? 0 : r <= 24 ? 2 : 3) + (s <= 91 ? 3 : s <= 93 ? 2 : s <= 95 ? 1 : 0) + (o2 ? 2 : 0) + (b <= 90 ? 3 : b <= 100 ? 2 : b <= 110 ? 1 : b <= 219 ? 0 : 3)
    + (h <= 40 ? 3 : h <= 50 ? 1 : h <= 90 ? 0 : h <= 110 ? 1 : h <= 130 ? 2 : 3) + (Math.round(v.gcs) < 15 ? 3 : 0) + (t <= 35 ? 3 : t <= 36 ? 1 : t <= 38 ? 0 : t <= 39 ? 1 : 2);
};
/** Le niveau de tri de la grille FRENCH. JAMAIS5 : la grille ne met jamais ces motifs au dernier niveau. */
const JAMAIS5 = [3, 6, 7, 9, 10, 13, 18, 26, 27, 28, 36, 42, 44, 45];
export const triLevel = (i) => (i.grav === 4 ? "1" : i.grav === 3 ? "2" : i.grav === 2 ? (i.age > 75 || i.uTri < .45 ? "3A" : "3B") : i.uTri < .62 || JAMAIS5.includes(i.motif) ? "4" : "5");
