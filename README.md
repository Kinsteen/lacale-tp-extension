# La Cale Torrent Validator

Extension Chrome pour la validation automatique des uploads torrent sur La Cale.

> **⚠️ Avertissement**
>
> Cette extension est **en cours de développement** et ne détecte pas toutes les erreurs possibles.
>
> Elle est plus efficace pour **détecter des problèmes** que pour **valider complètement** un upload.
> Un upload sans erreur affichée peut tout de même contenir des problèmes non détectés.
>
> **Vérifiez toujours manuellement** avant de valider ou rejeter un torrent.

## Fonctionnalités

- **Validation du titre** : Vérifie le format du nom (séparateurs, caractères interdits, capitalisation, team)
- **Validation des tags** : Compare les tags sélectionnés avec le contenu du NFO et du titre
- **Validation du NFO** : Vérifie la présence des informations techniques (vidéo, audio, sous-titres)
- **Validation de la description** : Vérifie les sections requises (TMDB, détails techniques)
- **Validation des fichiers** : Détecte les fichiers interdits (sous-titres externes, exécutables)
- **Génération de message** : Crée automatiquement un message de correction à copier

## Installation

### Chrome / Chromium / Brave / Edge

1. Téléchargez ou clonez ce repository :
   ```bash
   git clone https://github.com/votre-repo/tp-extension.git
   ```

2. Ouvrez votre navigateur et accédez à la page des extensions :
   - Chrome : `chrome://extensions`
   - Brave : `brave://extensions`
   - Edge : `edge://extensions`

3. Activez le **Mode développeur** (toggle en haut à droite)

4. Cliquez sur **Charger l'extension non empaquetée**

5. Sélectionnez le dossier `tp-extension`

6. L'extension est maintenant installée

### Firefox

Cette extension utilise Manifest V3 et n'est pas compatible avec Firefox pour le moment.

## Utilisation

1. Naviguez vers une page torrent sur La Cale (`https://la-cale.space/torrents/*`)

2. Un panneau de validation apparaît automatiquement sur le côté droit de la page

3. Le panneau affiche :
   - **Statut global** : Vert (OK), Jaune (Avertissements), Rouge (Erreurs)
   - **Checklist** : État de chaque catégorie (Titre, Tags, NFO, Prez, Fichiers)
   - **Problèmes détectés** : Liste détaillée des erreurs et avertissements
   - **Message** : Texte pré-formaté à copier pour informer l'uploader

4. Cliquez sur **Copier le message** pour copier le texte dans le presse-papier

5. Utilisez le bouton **Rafraîchir** pour relancer la validation après modification

### Masquer/Afficher le panneau

- Cliquez sur la flèche sur le bord du panneau pour le masquer
- L'état est sauvegardé entre les sessions

## Règles de validation

### Titre

- Séparateurs : `.` ou espace uniquement, `-` réservé à la team
- Caractères interdits : `,;{}[]:`
- Pas d'accents ni d'apostrophes (remplacer par `.`)
- Pas d'extension de fichier dans le titre de la page
- Première lettre de chaque mot en majuscule

### Tags

- Doivent correspondre aux informations du NFO
- Résolution, codec vidéo, codec audio, langues, source

### NFO

- Doit contenir les informations vidéo (codec, résolution)
- Doit lister les pistes audio avec codec et langue
- Doit lister les sous-titres
- Format XML interdit (texte brut uniquement)

### Description

- Sélection TMDB obligatoire (année, genre, synopsis)
- Section DÉTAILS avec : Qualité, Format, Codec Vidéo, Codec Audio, Langues, Sous-titres, Taille

### Fichiers

- Sous-titres externes interdits (.srt, .ass, .ssa)
- Fichiers exécutables interdits (.exe, .bat, .sh)
- Exception : releases Scene et FULL Disc

## Structure du projet

```
tp-extension/
├── manifest.json           # Configuration de l'extension
├── src/
│   ├── constants.js        # Tags valides et constantes
│   ├── extractor.js        # Extraction des données de la page
│   ├── content.js          # Point d'entrée
│   ├── messages.js         # Génération des messages
│   ├── ui.js               # Interface utilisateur
│   ├── parsers/
│   │   ├── title.js        # Parser du titre
│   │   └── nfo.js          # Parser du NFO
│   └── validators/
│       ├── title.js        # Validation du titre
│       ├── nfo.js          # Validation du NFO
│       ├── tags.js         # Validation des tags
│       ├── description.js  # Validation de la description
│       └── files.js        # Validation des fichiers
└── styles/
    └── panel.css           # Styles du panneau
```

## Développement

L'extension ne nécessite aucune dépendance externe. Pour modifier le code :

1. Modifiez les fichiers sources
2. Rechargez l'extension dans `chrome://extensions` (icône de rechargement)
3. Rafraîchissez la page torrent pour voir les changements

## Licence

Usage privé - La Cale
