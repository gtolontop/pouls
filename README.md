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

## Arborescence

```
brand/             logo, badge, icône et charte graphique
site/              site vitrine en HTML, CSS et JS, sans build
├── assets/            style.css, app.js, polices, favicon, logo
├── mentions-legales/
├── confidentialite/
└── 404.html
deploy/            serveur du site et son service systemd
```

## Lancer le site

```sh
python3 deploy/serve.py        # http://127.0.0.1:8120
```

En production, `deploy/pouls-site.service` sert `site/` sans cache derrière le tunnel Cloudflare :
une modification des fichiers est en ligne au rechargement suivant.

## Charte

| Nuit | Cyan | Blanc | Alerte |
|:-:|:-:|:-:|:-:|
| `#0A1628` | `#22D3EE` | `#F3F7FA` | `#EF4444` |

Titres en **Space Grotesk** Bold, texte en **Inter** Regular et SemiBold. Planche complète : [brand/charte.png](brand/charte.png).
