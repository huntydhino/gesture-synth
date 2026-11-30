# Gesture Synth

Gesture Synth is a browser-based musical instrument with an optional Windows desktop build. It uses a camera to track hand and face gestures and combines real-time MediaPipe detection with Web Audio synthesis so users can shape chords, voicing, expression, and stereo panning without a physical MIDI controller.

## Table of Contents

- [Demo](#demo)
- [Features](#features)
- [Controls](#controls)
- [Requirements](#requirements)
- [Getting Started](#getting-started)
- [Production Build](#production-build)
- [Technology](#technology)
- [Privacy](#privacy)
- [License](#license)
- [Français](#français)

## Demo

Watch the [Gesture Synth tutorial on Instagram](https://www.instagram.com/p/DbH1BACxNCG/).

## Features

- Chord selection with the left hand
- Voicing and expression control with the right hand
- Stereo panning and interface reactions based on head tilt
- Real-time hand and face tracking with MediaPipe
- Web Audio API synthesis
- Optional drums, lyrics, karaoke, and gesture guidance
- PedalsFX bass effects processor with selectable audio input, real-time effects, and input/output meters; its engine stays active when returning to Gesture Synth
- Optional Windows desktop VST3 effects insert with native plug-in parameter controls and live audio input/output
- PedalsFX comb filter and Dirac-comb impulse-train effects
- Save a configurable recent Gesture Synth audio clip as WAV and loop it through PedalsFX
- Disable Gesture Synth gesture processing independently of the PedalsFX audio engine
- Record the rendered canvas and synth audio locally, then save the result as MP4 or WebM

## Controls

| Input | Control |
| --- | --- |
| Left hand | Select chords and chord quality |
| Right hand | Control voicing and expression |
| Head tilt | Adjust stereo panning and visual response |
| On-screen controls | Open lyrics, drums, guidance, and audio settings |
| Record video | Start a local recording of the canvas and audio, then save it |

Camera access and audio playback require user interaction in the browser.

## Requirements

- A modern desktop or mobile browser
- A webcam
- Node.js 20 or newer
- npm

For the best experience, use HTTPS or localhost and allow camera access when prompted.

### Windows desktop VST3 host

The browser version cannot load native plug-ins. For VST3 hosting, install Rust and the Microsoft C++ Build Tools, then run on Windows:

```bash
npm install
npm run desktop:dev
```

In PedalsFX, open **VST3 Studio**, import a `.vst3` file or bundle folder, then start the insert to process live audio through the default input and output devices. Use headphones to prevent feedback. Native plug-ins execute on your computer, so only load plug-ins you trust.

Create a distributable desktop build with `npm run desktop:build`. The existing browser development and GitHub Pages builds remain browser-only.

## Getting Started

1. Clone the repository:

   ```bash
   git clone https://github.com/huntydhino/gesture-synth.git
   cd gesture-synth
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open the local URL printed by Vite and allow webcam access.

## Production Build

Create an optimized production build:

```bash
npm run build
```

Preview the build locally:

```bash
npm run preview
```

The generated files are placed in `dist/`.

## Technology

- JavaScript and the Web Audio API
- Tauri and Rust for the optional Windows VST3 host
- MediaPipe Hand Landmarker
- MediaPipe Face Landmarker
- Vite

## Privacy

Gesture tracking is intended to run in the browser. Camera frames are processed for hand and face tracking; do not upload private or sensitive recordings to this project.

## License

Gesture Synth is distributed under the terms in [LICENSE](LICENSE). It permits personal, educational, and non-commercial use. Attribution is required when distributing adaptations or derivative versions. Commercial use requires permission from the author.

---

# Français

Gesture Synth est un instrument de musique fonctionnant dans le navigateur. Il utilise une caméra pour suivre les gestes des mains et de la tête, puis combine MediaPipe à la synthèse Web Audio afin de permettre le contrôle des accords, du phrasé, de l’expression et du panoramique stéréo sans contrôleur MIDI.

## Sommaire

- [Démonstration](#démonstration)
- [Fonctionnalités](#fonctionnalités)
- [Commandes](#commandes)
- [Exigences](#exigences)
- [Démarrage](#démarrage)
- [Version de production](#version-de-production)
- [Technologies](#technologies)
- [Confidentialité](#confidentialité)
- [Licence](#licence-1)

## Démonstration

Consultez le [tutoriel de Gesture Synth sur Instagram](https://www.instagram.com/p/DbH1BACxNCG/).

## Fonctionnalités

- Sélection des accords avec la main gauche
- Contrôle du phrasé et de l’expression avec la main droite
- Ajustement du panoramique stéréo et réaction visuelle selon l’inclinaison de la tête
- Suivi en temps réel des mains et du visage avec MediaPipe
- Synthèse audio avec l’API Web Audio
- Insert VST3 natif pour la version de bureau Windows
- Options pour les percussions, les paroles, le karaoké et les guides gestuels
- Enregistrement local de l’image rendue et du son, avec sauvegarde au format MP4 ou WebM

## Commandes

| Entrée | Fonction |
| --- | --- |
| Main gauche | Sélectionner les accords et leur qualité |
| Main droite | Régler le phrasé et l’expression |
| Inclinaison de la tête | Ajuster le panoramique stéréo et la réaction visuelle |
| Commandes à l’écran | Ouvrir les paroles, les percussions, le guide et les réglages audio |
| Enregistrer la vidéo | Démarrer un enregistrement local de l’image et du son, puis le sauvegarder |

L’accès à la caméra et la lecture audio doivent être autorisés par une interaction avec le navigateur.

## Exigences

- Un navigateur récent pour ordinateur ou appareil mobile
- Une caméra
- Node.js 20 ou une version ultérieure
- npm

Pour obtenir les meilleurs résultats, utilisez HTTPS ou localhost et autorisez l’accès à la caméra lorsque le navigateur le demande.

## Démarrage

1. Clonez le dépôt :

   ```bash
   git clone https://github.com/huntydhino/gesture-synth.git
   cd gesture-synth
   ```

2. Installez les dépendances :

   ```bash
   npm install
   ```

3. Lancez le serveur de développement :

   ```bash
   npm run dev
   ```

4. Ouvrez l’adresse locale affichée par Vite, puis autorisez l’accès à la caméra.

## Version de production

Créez une version de production optimisée :

```bash
npm run build
```

Prévisualisez la version de production localement :

```bash
npm run preview
```

Les fichiers générés sont placés dans le dossier `dist/`.

## Technologies

- JavaScript et l’API Web Audio
- MediaPipe Hand Landmarker
- MediaPipe Face Landmarker
- Vite

## Confidentialité

Le suivi gestuel est conçu pour s’exécuter dans le navigateur. Les images de la caméra servent à détecter les mains et le visage; évitez de téléverser des enregistrements privés ou sensibles dans ce projet.

## Licence

Gesture Synth est distribué selon les conditions du fichier [LICENSE](LICENSE). Son utilisation personnelle, éducative et non commerciale est permise. Une attribution est requise lors de la distribution d’adaptations ou de versions dérivées. Toute utilisation commerciale nécessite l’autorisation de l’auteur.
