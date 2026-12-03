# Gesture Synth

Gesture Synth is a browser-based musical instrument with optional native Windows and Linux desktop builds. It uses a camera to track hand and face gestures and combines real-time MediaPipe detection with Web Audio synthesis so users can shape chords, voicing, expression, and stereo panning without a physical MIDI controller.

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
- Dark, minimal interface with pastel pink and sage accents
- Real-time hand and face tracking with MediaPipe
- Web Audio API synthesis
<<<<<<< HEAD
- Six sound presets with live brightness, resonance, detune, and reverb controls
=======
- Optional drums, lyrics, karaoke, and gesture guidance
<<<<<<< HEAD
- PedalsFX effects processor with selectable audio input or Wii guitar controller, real-time effects, and input/output meters; its engine stays active when returning to Gesture Synth
=======
>>>>>>> 22991af73999594045b02cfe41b37eda30096f60
- PedalsFX bass effects processor with selectable audio input, real-time effects, and input/output meters; its engine stays active when returning to Gesture Synth
>>>>>>> c36a16307fcb4f4596c3618a93bfcfe38cf5239b
- Optional desktop VST3 effects insert with native plug-in parameter controls and live audio input/output
- PedalsFX comb filter and Dirac-comb impulse-train effects
- Record tempo-synced 1-, 2-, or 4-bar Gesture Synth loops with a visual count-in, save as WAV, and loop them through PedalsFX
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

Camera and audio access require a user gesture. Browser builds use browser site permissions; desktop builds route camera requests through the native webview. If desktop camera access is blocked, check your OS privacy settings and device permissions, then retry.

PedalsFX can also use a Bluetooth Wii guitar controller through the browser Gamepad API. Pair it in your system Bluetooth settings, choose **Wii guitar controller** as the input source, press a controller button, refresh the controller list, and select the guitar. BTN_1–BTN_5 are frets, BTN_DPAD_UP/DOWN strum, BTN_START/SELECT shift octave, ABS_X bends pitch, ABS_Y adds vibrato, and ABS_HAT1X shifts pitch by semitones.

## Requirements

- A modern desktop or mobile browser
- A webcam
- Node.js 20 or newer
- npm

For the best experience, use HTTPS or localhost and allow camera access when prompted.

### Windows desktop VST3 host

The browser version cannot load native plug-ins. For VST3 hosting on Windows, install Rust and the Microsoft C++ Build Tools, then run:

```bash
npm install
npm run desktop:dev
```

In PedalsFX, open **VST3 Studio**, import a `.vst3` file or bundle folder, then start the insert to process live audio through the default input and output devices. Use headphones to prevent feedback. Native plug-ins execute on your computer, so only load plug-ins you trust.

Create a distributable desktop build with `npm run desktop:build`. The existing browser development and GitHub Pages builds remain browser-only.

### Arch Linux / CachyOS desktop build

Install the Tauri Linux prerequisites and a Rust stable toolchain. On Arch-based systems, the required system packages are:

```bash
sudo pacman -Syu
sudo pacman -S --needed \
  webkit2gtk-4.1 base-devel curl wget file openssl \
  appmenu-gtk-module libappindicator-gtk3 librsvg xdotool \
  rustup nodejs npm
rustup default stable
```

From the repository root, install the project dependencies and build the native Pacman package:

```bash
npm install
npm run desktop:build:linux
```

The `.pkg.tar.zst` release package is written to `src-tauri/target/release/bundle/pacman/`. Install it with:

```bash
sudo pacman -U src-tauri/target/release/bundle/pacman/*.pkg.tar.zst
```

This creates a package for the Linux architecture it was built on. Niri requires no special build configuration. Plug-ins must match the host OS and architecture; Linux VST3 hosting has not yet been runtime-tested.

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
- Tauri and Rust for optional native desktop builds and VST3 hosting
- MediaPipe Hand Landmarker
- MediaPipe Face Landmarker
- Vite

## Privacy

Gesture tracking is intended to run in the browser. Camera frames are processed for hand and face tracking; do not upload private or sensitive recordings to this project.

## License

Gesture Synth is distributed under the terms in [LICENSE](LICENSE). It permits personal, educational, and non-commercial use. Attribution is required when distributing adaptations or derivative versions. Commercial use requires permission from the author.

---

# Français

Gesture Synth est un instrument de musique fonctionnant dans le navigateur, avec des versions natives facultatives pour Windows et Linux. Il utilise une caméra pour suivre les gestes des mains et de la tête, puis combine MediaPipe à la synthèse Web Audio afin de permettre le contrôle des accords, du phrasé, de l’expression et du panoramique stéréo sans contrôleur MIDI.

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
- Interface sombre et minimaliste avec des accents rose pâle et vert sauge
- Suivi en temps réel des mains et du visage avec MediaPipe
- Synthèse audio avec l’API Web Audio
- Insert VST3 natif pour les versions de bureau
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

L’accès à la caméra et la lecture audio nécessitent une interaction. Les versions navigateur utilisent les permissions du site; les versions de bureau transmettent la demande caméra à la webview native. Si l’accès est bloqué, vérifiez les réglages de confidentialité de l’OS et les droits du périphérique, puis réessayez.

## Exigences

- Un navigateur récent pour ordinateur ou appareil mobile
- Une caméra
- Node.js 20 ou une version ultérieure
- npm

Pour obtenir les meilleurs résultats, utilisez HTTPS ou localhost et autorisez l’accès à la caméra lorsque le navigateur le demande.

### Version de bureau Arch Linux / CachyOS

Installez les prérequis Tauri pour Linux et Rust stable. Sur une distribution basée sur Arch :

```bash
sudo pacman -Syu
sudo pacman -S --needed \
  webkit2gtk-4.1 base-devel curl wget file openssl \
  appmenu-gtk-module libappindicator-gtk3 librsvg xdotool \
  rustup nodejs npm
rustup default stable
```

Depuis la racine du dépôt, installez les dépendances du projet puis créez le paquet Pacman natif :

```bash
npm install
npm run desktop:build:linux
```

Le paquet `.pkg.tar.zst` est généré dans `src-tauri/target/release/bundle/pacman/` et s’installe avec `sudo pacman -U src-tauri/target/release/bundle/pacman/*.pkg.tar.zst`. Niri ne nécessite aucune configuration spéciale. Les greffons doivent correspondre au système et à l’architecture de l’hôte; l’hébergement VST3 sous Linux n’a pas encore été testé en conditions réelles.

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
- Tauri et Rust pour les versions natives et l’hébergement VST3
- MediaPipe Hand Landmarker
- MediaPipe Face Landmarker
- Vite

## Confidentialité

Le suivi gestuel est conçu pour s’exécuter dans le navigateur. Les images de la caméra servent à détecter les mains et le visage; évitez de téléverser des enregistrements privés ou sensibles dans ce projet.

## Licence

Gesture Synth est distribué selon les conditions du fichier [LICENSE](LICENSE). Son utilisation personnelle, éducative et non commerciale est permise. Une attribution est requise lors de la distribution d’adaptations ou de versions dérivées. Toute utilisation commerciale nécessite l’autorisation de l’auteur.
