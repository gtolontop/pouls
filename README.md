<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/logo-dark.svg"><img src="docs/readme/logo-light.svg" alt="Pouls" width="420"></picture>

### Le pouls de l'hôpital, en temps réel.

Un jumeau numérique en Python qui fait tourner un hôpital<br>
et prouve combien de temps d'attente il fait gagner.

[Site](https://hopital.votrefacade.com) · [Charte graphique](docs/brand/README.md)

</div>

<br>

## Comment ça marche

1. **Modéliser** : services, lits, soignants et flux de patients reproduisent l'hôpital réel.
2. **Simuler** : le jumeau fait tourner des journées entières, arrivées et urgences comprises.
3. **Comparer** : chaque scénario (un lit de plus, un horaire décalé, une autre priorisation) tourne contre la situation actuelle.
4. **Prouver** : le temps d'attente gagné est mesuré, scénario par scénario.

## Arborescence

```
site/              site vitrine (HTML, CSS, JS), servi sur hopital.votrefacade.com
docs/
├── brand/         charte graphique : logo, couleurs, typographie
└── readme/        visuels du README
```

## Commandes

| Commande | Quoi |
|---|---|
| `python3 site/serve.py` | sert le site sur http://127.0.0.1:8120, sans cache |

## Charte

| Nuit | Cyan | Blanc | Alerte |
|---|---|---|---|
| `#0A1628` | `#22D3EE` | `#F3F7FA` | `#EF4444` |

Titres en **Space Grotesk** Bold, texte en **Inter** Regular / SemiBold.
