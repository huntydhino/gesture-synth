import clipCaptureProcessorUrl from "./clip-capture-processor.js?url&no-inline";
import { HandLandmarker, FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { isTauri } from "@tauri-apps/api/core";

// ---- DOM references ----
const videoEl = document.getElementById("webcam");
const canvasEl = document.getElementById("overlay");
const ctx = canvasEl.getContext("2d");
const pixelationCanvas = document.createElement("canvas");
const pixelationCtx = pixelationCanvas.getContext("2d");
const grainCanvas = document.createElement("canvas");
const grainCtx = grainCanvas.getContext("2d");
let grainImageData = null;

const gestureGuideEl = document.getElementById("gestureGuide");
const guideToggleEl = document.getElementById("guideToggle");
const soundButtonEl = document.getElementById("soundButton");
const soundPanelEl = document.getElementById("soundPanel");
const closeSoundPanelEl = document.getElementById("closeSoundPanel");
const soundPresetStatusEl = document.getElementById("soundPresetStatus");
const chordDisplayEl = document.getElementById("chordDisplay");
const volumeBarEls = Array.from(document.querySelectorAll(".vol-bar"));
const qualityDisplayEl = document.getElementById("qualityDisplay");
const faceTiltDisplayEl = document.getElementById("faceTiltDisplay");
const startOverlayEl = document.getElementById("startOverlay");
const startStatusEl = document.getElementById("startStatus");
<<<<<<< HEAD
const clipBpmInput = document.getElementById("clipBpm");
const clipBarsInput = document.getElementById("clipBars");
const saveRecentClipButton = document.getElementById("saveRecentClip");
const clipStatus = document.getElementById("clipStatus");
const clipBeat = document.getElementById("clipBeat");
const clipBeatLabel = document.getElementById("clipBeatLabel");
=======
const isDesktopApp = isTauri();
const clipDurationInput = document.getElementById("clipDuration");
const saveRecentClipButton = document.getElementById("saveRecentClip");
const clipStatus = document.getElementById("clipStatus");
const startVideoRecordingButton = document.getElementById("startVideoRecording");
const stopVideoRecordingButton = document.getElementById("stopVideoRecording");
const videoRecordingStatus = document.getElementById("videoRecordingStatus");
>>>>>>> 22991af73999594045b02cfe41b37eda30096f60
const gestureProcessingToggle = document.getElementById("gestureProcessingToggle");
const drumButton = document.getElementById("drumButton");
const drumPanel = document.getElementById("drumPanel");
const closeDrumPanel = document.getElementById("closeDrumPanel");
const drumGrid = document.getElementById("drumGrid");
const drumBpmInput = document.getElementById("drumBpm");
const drumStatus = document.getElementById("drumStatus");
const playDrumsButton = document.getElementById("playDrums");

function trackClarityEvent(eventName) {
  if (typeof window.clarity === "function") {
    window.clarity("event", eventName);
  }
}

// NEW
const helpButton = document.getElementById("helpButton");
const helpModal = document.getElementById("helpModal");
const closeHelp = document.getElementById("closeHelp");
const lyricsButton = document.getElementById("lyricsButton");
const lyricsPanel = document.getElementById("lyricsPanel");
const closeLyrics = document.getElementById("closeLyrics");
const lyricsSearchForm = document.getElementById("lyricsSearchForm");
const lyricsQuery = document.getElementById("lyricsQuery");
const lyricsStatus = document.getElementById("lyricsStatus");
const lyricsResults = document.getElementById("lyricsResults");
const karaokeOverlay = document.getElementById("karaokeOverlay");
const karaokeLines = document.getElementById("karaokeLines");
const karaokeToggle = document.getElementById("karaokeToggle");
const closeKaraoke = document.getElementById("closeKaraoke");

// ---- Finger landmark indices ----
const FINGERS = {
  index:  { pip: 6, tip: 8 },
  middle: { pip: 10, tip: 12 },
  ring:   { pip: 14, tip: 16 },
  pinky:  { pip: 18, tip: 20 },
};

function isFingerExtended(landmarks, name) {
  const { pip, tip } = FINGERS[name];
  return landmarks[tip].y < landmarks[pip].y;
}

function isThumbExtended(landmarks, handedness) {
  const thumbTip = landmarks[4];
  const thumbIp = landmarks[3];

  if (handedness === "Right") {
    return thumbTip.x > thumbIp.x;
  } else {
    return thumbTip.x < thumbIp.x;
  }
}

function getChordQuality(landmarks) {
  const wrist = landmarks[0];
  const middleMcp = landmarks[9]; // middle finger MCP joint
  return middleMcp.x > wrist.x ? "minor" : "major";
}

function classifyChord(landmarks, handedness) {
  const thumb = isThumbExtended(landmarks, handedness);
  const index = isFingerExtended(landmarks, "index");
  const middle = isFingerExtended(landmarks, "middle");
  const ring = isFingerExtended(landmarks, "ring");
  const pinky = isFingerExtended(landmarks, "pinky");

  const quality = getChordQuality(landmarks);

  if (index && pinky && !middle && !ring && !thumb) {
    return quality === "major" ? "VI" : "vi";
  }

  if (index && pinky && !middle && !ring && thumb) {
    return quality === "major" ? "VII" : "vii";
  }

  const count = [thumb, index, middle, ring, pinky].filter(Boolean).length;
  const ROMAN = { 1: "I", 2: "II", 3: "III", 4: "IV", 5: "V" };
  const base = ROMAN[count];
  if (!base) return null;

  return quality === "major" ? base : base.toLowerCase();
}

function getHandHorizontalTilt(landmarks, handedness) {
  // Safe structure guardrails to prevent engine freezing
  if (!landmarks || typeof landmarks.length === "undefined" || landmarks.length < 18) {
    return 0;
  }

  try {
    const wrist = landmarks[0];     // Wrist Base
    const middleMcp = landmarks[9];  // Middle Knuckle (Left pillar)
    const ringMcp = landmarks[13];  // Ring Knuckle (Right pillar)

    if (!wrist || !middleMcp || !ringMcp) return 0;

    // Determine the left boundary and right boundary in coordinate space
    const minX = Math.min(middleMcp.x, ringMcp.x);
    const maxX = Math.max(middleMcp.x, ringMcp.x);

    let tiltFactor = 0;
    // Max travel distance past the boundaries before hitting 100%
    const MAX_TRAVEL = 0.12; 

    if (wrist.x < minX) {
      // Wrist has slipped out to the left of the hand structure
      tiltFactor = (wrist.x - minX) / MAX_TRAVEL;
    } else if (wrist.x > maxX) {
      // Wrist has slipped out to the right of the hand structure
      tiltFactor = (wrist.x - maxX) / MAX_TRAVEL;
    } else {
      // Wrist is safely between the knuckles -> Dead-zone active!
      tiltFactor = 0;
    }

    // Clamp value safely between -1.0 and 1.0
    tiltFactor = Math.max(-1, Math.min(1, tiltFactor));

    // Keep your working structural layout rule for right-hand inversion
    if (handedness === "Right") {
      tiltFactor = -tiltFactor;
    }

    return tiltFactor;

  } catch (error) {
    console.error("Buffered tilt calculation failed:", error);
    return 0;
  }
}

// ---- Independent Gesture Stabilizers ----

// Musical state: needs confidence before changing
const CHORD_HOLD_TIME_MS = 100;

// Expression controls: should feel immediate
const VIBE_NULL_WINDOW_MS = 50;
// ============================
// CHORD STATE STABILIZER
// ============================

let stableChordState = null;
let candidateChordState = null;
let candidateChordSince = 0;
let lastChordSeenValidTime = 0;


function sameChordState(a, b) {

  if (a === null && b === null) return true;
  if (a === null || b === null) return false;

  return (
    a.chord === b.chord &&
    a.isMajorMode === b.isMajorMode &&
    a.qualityIndex === b.qualityIndex &&
    a.thumbDown === b.thumbDown
  );
}


function stabilizeChordState(rawState, now) {

  if (rawState !== null) {
    lastChordSeenValidTime = now;
  }


  let effectiveState = rawState;


  // prevent MediaPipe flicker
  if (
    rawState === null &&
    now - lastChordSeenValidTime < VIBE_NULL_WINDOW_MS
  ) {
    effectiveState = candidateChordState;
  }


  if (
    !sameChordState(
      effectiveState,
      candidateChordState
    )
  ) {

    candidateChordState = effectiveState;
    candidateChordSince = now;

  }


  if (
    now - candidateChordSince >= CHORD_HOLD_TIME_MS
  ) {

    stableChordState = candidateChordState;

  }


  return stableChordState;
}

// ---- Right hand: volume from height ----
function getVolumeFromHeight(landmarks) {
  const wrist = landmarks[0];
  const TOP = 0.05;
  const BOTTOM = 0.95;

  const clamped = Math.max(TOP, Math.min(BOTTOM, wrist.y));
  const t = (clamped - TOP) / (BOTTOM - TOP);
  return 1 - t;
}

function updateVolumeMeter(volume01) {
  const litCount = Math.round(volume01 * volumeBarEls.length);
  volumeBarEls.forEach((bar) => {
    const index = Number(bar.dataset.index);
    bar.classList.toggle("lit", index >= volumeBarEls.length - litCount);
  });
}

// ---- Right hand: quality (1-4 fingers = major, minor, dominant, diminished) ----
function getRightHandQualityIndex(landmarks) {
  const index = isFingerExtended(landmarks, "index");
  const middle = isFingerExtended(landmarks, "middle");
  const ring = isFingerExtended(landmarks, "ring");
  const pinky = isFingerExtended(landmarks, "pinky");

  return [index, middle, ring, pinky].filter(Boolean).length;
}


// ---- Camera setup ----
async function setupCamera() {
  if (!window.isSecureContext) {
    throw new Error("camera-insecure-context");
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("camera-unavailable");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      facingMode: { ideal: "user" },
      frameRate: { ideal: 30, max: 60 },
    },
    audio: false,
  });
  videoEl.srcObject = stream;
  return new Promise((resolve) => {
    videoEl.onloadedmetadata = () => {
      videoEl.play();
      resolve();
    };
  });
}



// ---- MediaPipe setup ----
async function setupVisionTasks() {
  const vision = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm"
  );
  const [handLandmarker, faceLandmarker] = await Promise.all([
    HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    }),
    FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numFaces: 1,
    }),
  ]);
  return { handLandmarker, faceLandmarker };
}

// ADD THIS
const GESTURE_GUIDE = [
  { degree: 1, gesture: "one" },
  { degree: 2, gesture: "two" },
  { degree: 3, gesture: "three" },
  { degree: 4, gesture: "four" },
  { degree: 5, gesture: "five" },
  { degree: 6, gesture: "pinky + index" },
  { degree: 7, gesture: "pinky + index + thumb" }
];

const MAJOR_SCALE = {
  A:  ["A","B","C#","D","E","F#","G#"],
  Bb: ["Bb","C","D","Eb","F","G","A"],
  B:  ["B","C#","D#","E","F#","G#","A#"],
  C:  ["C","D","E","F","G","A","B"],
  Db: ["Db","Eb","F","Gb","Ab","Bb","C"],
  D:  ["D","E","F#","G","A","B","C#"],
  Eb: ["Eb","F","G","Ab","Bb","C","D"],
  E:  ["E","F#","G#","A","B","C#","D#"],
  F:  ["F","G","A","Bb","C","D","E"],
  Gb: ["Gb","Ab","Bb","Cb","Db","Eb","F"],
  G:  ["G","A","B","C","D","E","F#"],
  Ab: ["Ab","Bb","C","Db","Eb","F","G"]
};

function updateGestureGuide() {
  if (!gestureGuideEl) return;

  const scale = MAJOR_SCALE[currentKeyName];

  gestureGuideEl.innerHTML = GESTURE_GUIDE
    .map(({ degree, gesture }) => `
      <div class="gesture-guide-row">
        <span class="gesture-guide-note">
          ${scale[degree - 1]}
        </span>

        <span class="gesture-guide-gesture">
          ${gesture}
        </span>
      </div>
    `)
    .join("");
}

// ---- Chord -> note frequencies ----
// Semitone offset of each scale degree from the tonic, in a major scale.
// This stays fixed -- what changes is which frequency counts as "0".
const DEGREE_SEMITONES = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9 ,7: -1};

const keySelectEl = document.getElementById("keySelect");

let currentTonicFreq = Number(keySelectEl.value);

let currentKeyName =
  keySelectEl.selectedOptions[0].dataset.note;

  updateGestureGuide();

  keySelectEl.addEventListener("change", () => {

  currentTonicFreq = Number(keySelectEl.value);

  currentKeyName =
    keySelectEl.selectedOptions[0].dataset.note;

  updateGestureGuide();

});

const toneSelectEl = document.getElementById("toneSelect");
const soundControls = {
  cutoff: document.getElementById("soundCutoff"),
  resonance: document.getElementById("soundResonance"),
  detune: document.getElementById("soundDetune"),
  space: document.getElementById("soundSpace"),
};
const soundControlOutputs = {
  cutoff: document.getElementById("soundCutoffValue"),
  resonance: document.getElementById("soundResonanceValue"),
  detune: document.getElementById("soundDetuneValue"),
  space: document.getElementById("soundSpaceValue"),
};
const SOUND_PRESETS = {
  warm: { name: "Warm Synth", waveform: "triangle", cutoff: 1200, resonance: 0.7, detune: 0, space: 0 },
  bright: { name: "Bright Synth", waveform: "sawtooth", cutoff: 1800, resonance: 1, detune: 0, space: 8 },
  retro: { name: "Retro Synth", waveform: "square", cutoff: 900, resonance: 1.8, detune: 0, space: 0 },
  soft: { name: "Soft Sine", waveform: "sine", cutoff: 1500, resonance: 0.7, detune: 0, space: 16 },
  glass: { name: "Glass Pad", waveform: "triangle", cutoff: 3000, resonance: 1.2, detune: 9, space: 32 },
  bass: { name: "Deep Bass", waveform: "sawtooth", cutoff: 550, resonance: 1.2, detune: -4, space: 2 },
};
let currentWaveform = SOUND_PRESETS[toneSelectEl.value].waveform;
let currentSoundSettings = { ...SOUND_PRESETS[toneSelectEl.value] };

function updateSoundControlOutputs() {
  soundControlOutputs.cutoff.value = `${Math.round(currentSoundSettings.cutoff)} Hz`;
  soundControlOutputs.resonance.value = currentSoundSettings.resonance.toFixed(1);
  soundControlOutputs.detune.value = `${currentSoundSettings.detune} cents`;
  soundControlOutputs.space.value = `${currentSoundSettings.space}%`;
}

function applySoundPreset() {
  currentSoundSettings = { ...SOUND_PRESETS[toneSelectEl.value] };
  currentWaveform = currentSoundSettings.waveform;
  for (const [setting, control] of Object.entries(soundControls)) {
    control.value = String(currentSoundSettings[setting]);
  }
  soundPresetStatusEl.textContent = `${currentSoundSettings.name} preset`;
  updateSoundControlOutputs();
  synth.applySoundSettings(currentSoundSettings);
  synth.currentKey = null;
}

toneSelectEl.addEventListener("change", applySoundPreset);

for (const [setting, control] of Object.entries(soundControls)) {
  control.addEventListener("input", () => {
    const value = Number(control.value);
    currentSoundSettings[setting] = value;
    soundPresetStatusEl.textContent = "Custom sound";
    updateSoundControlOutputs();
    synth.applySoundSettings(currentSoundSettings);
  });
}

updateSoundControlOutputs();

function getDegreeFreq(degree) {
  const semitones = DEGREE_SEMITONES[degree];

  let tonic = currentTonicFreq;

  // Drop these keys one octave
  if (
    tonic === 369.99 || // Gb/F#
    tonic === 392.00 || // G
    tonic === 415.30    // Ab/G#
  ) {
    tonic /= 2;
  }

  return tonic * Math.pow(2, semitones / 12);
}

const NUMERAL_TO_DEGREE = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7
};



function getChordName(roman, isMajorMode) {

  if (!roman || roman === "--") {
    return "";
  }

  const degree =
    NUMERAL_TO_DEGREE[roman.toUpperCase()];

  if (!degree) {
    return "";
  }

  const root =
    MAJOR_SCALE[currentKeyName][degree - 1];


  return isMajorMode
    ? root
    : root + "m";

}


// Generate all fundamental raw intervals relative to the degree root
function getChordTones(numeralStr, isMajorMode) {
  if (!numeralStr || numeralStr === "--") return null;

  const degree = NUMERAL_TO_DEGREE[numeralStr.toUpperCase()];
  if (!degree) return null;

  const root = getDegreeFreq(degree); 

  // Define scale intervals using precise semitone adjustments
  const thirdSemitones = isMajorMode ? 4 : 3;
  const fifthSemitones = 7; // Fixed perfect 5th for modes 1, 2, 3

  // Extension semitones (11 for Major 7th, 10 for Dominant 7, 9 for Diminished 7)
  const maj7Semitones = 11;
  const dom7Semitones = 10;
  const dim7Semitones = 9;

  // Build the tone collection
  const third = root * Math.pow(2, thirdSemitones / 12);
  const fifth = root * Math.pow(2, fifthSemitones / 12);
  
  const octaveRoot = root * 2;
  const octaveThird = third * 2;

  // Special extension notes
  const maj7Tone = root * Math.pow(2, maj7Semitones / 12);
  const dom7Tone = root * Math.pow(2, dom7Semitones / 12);
  const dim7Tone = root * Math.pow(2, dim7Semitones / 12);

  // If left hand mode is minor, case 4 needs a diminished 5th (tritone) for the Diminished 7th chord
  const dim5Tone = root * Math.pow(2, 6 / 12);

  return { 
    root, third, fifth, octaveRoot, octaveThird, 
    maj7Tone, dom7Tone, dim7Tone, dim5Tone 
  };
}

// Map the 4 right-hand finger variations depending entirely on the left-hand tilt mode
function getSolidNotes(tones, rightHandCount, isMajorMode) {
  if (!tones) return [];
  
  const { 
    root, third, fifth, octaveRoot, octaveThird, 
    maj7Tone, dom7Tone, dim7Tone, dim5Tone 
  } = tones;

  if (isMajorMode) {
    switch (rightHandCount) {
      case 1: // Major chord (root, fifth, octave, octave third)
        return [root, fifth, octaveRoot, octaveThird];
      case 2: // 1st inversion (third, fifth, octave, octave third)
        return [third, fifth, octaveRoot, octaveThird];
      case 3: // Major 7th (root, third, fifth, maj7)
        return [root, third, fifth, maj7Tone];
      case 4: // Dominant 7th (root, third, fifth, dom7)
        return [root, third, fifth, dom7Tone];
      default: 
        return [root, fifth, octaveRoot, octaveThird];
    }
  } else {
    // Minor Mode Routing
    switch (rightHandCount) {
      case 1: // Minor chord (root, fifth, octave, octave minor third)
        return [root, fifth, octaveRoot, octaveThird];
      case 2: // 1st inversion (minor third, fifth, octave, octave minor third)
        return [third, fifth, octaveRoot, octaveThird];
      case 3: // Minor 7th (root, third, fifth, dom7)
        return [root, third, fifth, dom7Tone]; 
      case 4: // Diminished 7th (root, minor third, diminished fifth, dim7)
        return [root, third, dim5Tone, dim7Tone];
      default: 
        return [root, fifth, octaveRoot, octaveThird];
    }
  }
}

// ---- Synth engine: oscillators -> lowpass filter -> master volume -> stereo panner ----
class SynthEngine {
  constructor() {
    this.ctx = null;
    this.filter = null;
    this.waveShaper = null;
    this.masterGain = null;
    this.panner = null;
    this.reverb = null;
    this.reverbGain = null;
    this.outputGain = null;
    this.recordingDestination = null;
    this.oscillators = [];
    this.currentKey = null;
  }

  ensureContext() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();

    this.waveShaper = this.ctx.createWaveShaper();
    this.waveShaper.curve = null;
    this.waveShaper.oversample = "4x"; // Reduces aliasing harshness

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = currentSoundSettings.cutoff;
    this.filter.Q.value = currentSoundSettings.resonance;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;
    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = this.createReverbImpulse(2.4, 2.8);
    this.reverbGain = this.ctx.createGain();
    this.reverbGain.gain.value = currentSoundSettings.space / 100;
    this.outputGain = this.ctx.createGain();

    // Signal chain: oscillators -> waveshaper -> filter -> masterGain -> panner -> output
    if (this.ctx.createStereoPanner) {
      this.panner = this.ctx.createStereoPanner();
      this.panner.pan.value = 0;
      this.waveShaper.connect(this.filter);
      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.panner);
      this.panner.connect(this.outputGain);
    } else {
      this.waveShaper.connect(this.filter);
      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.outputGain);
    }
    const spatialOutput = this.panner || this.masterGain;
    spatialOutput.connect(this.reverb);
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.outputGain);
    this.outputGain.connect(this.ctx.destination);
    this.recordingDestination = this.ctx.createMediaStreamDestination();
    this.outputGain.connect(this.recordingDestination);
  }

  createReverbImpulse(duration, decay) {
    const length = Math.floor(this.ctx.sampleRate * duration);
    const impulse = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
      const samples = impulse.getChannelData(channel);
      for (let index = 0; index < length; index += 1) {
        const remaining = 1 - index / length;
        samples[index] = (Math.random() * 2 - 1) * Math.pow(remaining, decay);
      }
    }
    return impulse;
  }

  applySoundSettings(settings) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(settings.cutoff, now, 0.05);
    this.filter.Q.setTargetAtTime(settings.resonance, now, 0.05);
    this.reverbGain.gain.setTargetAtTime(settings.space / 100, now, 0.05);
    this.oscillators.forEach((oscillator) => {
      oscillator.detune.setTargetAtTime(settings.detune, now, 0.05);
    });
  }

  updateHeadTilt(tiltFactor) {
    if (!this.ctx || !this.panner) return;
    // tiltFactor: -1.0 (left tilt) to +1.0 (right tilt)
    const targetPan = Math.max(-0.85, Math.min(0.85, tiltFactor * 0.85));
    this.panner.pan.setTargetAtTime(targetPan, this.ctx.currentTime, 0.04);
  }

  updateVolume(volume01) {
    if (!this.ctx) return;
    // Smooth gain transitions to prevent audio clicking
    this.masterGain.gain.setTargetAtTime(volume01, this.ctx.currentTime, 0.03);
  }
  setVolume(volume01) {
    if (!this.ctx) return;
    const clamped = Math.max(0, Math.min(1, volume01));
    this.masterGain.gain.linearRampToValueAtTime(clamped, this.ctx.currentTime + 0.05);
  }

  updateFilterSweep(tiltFactor) {
    if (!this.filter || !this.ctx) return;

    const { cutoff, resonance } = currentSoundSettings;
    let targetFrequency = cutoff;
    let targetQ = resonance;

    if (tiltFactor < 0) {
      const intensity = Math.abs(tiltFactor); 
      targetFrequency = cutoff * (1 - intensity * 0.792);
      targetQ = resonance + (intensity * 1.5 * resonance) / 0.7;
    } 
    else if (tiltFactor > 0) {
      targetFrequency = cutoff * (1 + tiltFactor * 3.167);
      targetQ = resonance + (tiltFactor * 4.5 * resonance) / 0.7;
    }

    const now = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(Math.min(12000, Math.max(100, targetFrequency)), now, 0.04);
    this.filter.Q.setTargetAtTime(Math.min(12, Math.max(0.1, targetQ)), now, 0.04);
  }

  playNotes(freqs) {
    if (!this.ctx || freqs.length === 0) return;

    if (!hasPlayedFirstSound) {
      hasPlayedFirstSound = true;
      trackClarityEvent("first_sound");
    }

    const key = freqs.map((f) => f.toFixed(1)).join(",");
    if (key === this.currentKey) return;

    this.oscillators.forEach((osc) => { try { osc.stop(); } catch {} });
    this.oscillators = freqs.map((freq) => {
      const osc = this.ctx.createOscillator();
      osc.type = currentWaveform;
      osc.frequency.value = freq;
      osc.detune.value = currentSoundSettings.detune;
      osc.connect(this.waveShaper); // was: this.filter
      osc.start();
      return osc;
    });
    this.currentKey = key;
  }

  stop() {
    this.setVolume(0);
    this.oscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {}
    });
    this.oscillators = [];
    this.currentKey = null;
  }
}

const synth = new SynthEngine();

const DRUM_STEPS = 8;
const DRUM_TRACKS = [
  { id: "kick", label: "Kick" },
  { id: "snare", label: "Snare" },
  { id: "closedHat", label: "Closed Hat" },
  { id: "openHat", label: "Open Hat" },
  { id: "tom", label: "Tom" },
];
const drumPattern = Object.fromEntries(
  DRUM_TRACKS.map(({ id }) => [id, Array(DRUM_STEPS).fill(false)])
);
let drumMasterGain = null;
let drumNoiseBuffer = null;
let drumScheduler = null;
let drumIsPlaying = false;
let nextDrumStep = 0;
let nextDrumStepTime = 0;

function buildDrumGrid() {
  DRUM_TRACKS.forEach((track) => {
    const row = document.createElement("div");
    row.className = "drum-grid-row";

    const label = document.createElement("span");
    label.className = "drum-track-label";
    label.textContent = track.label;
    row.append(label);

    for (let step = 0; step < DRUM_STEPS; step += 1) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "drum-step";
      cell.dataset.track = track.id;
      cell.dataset.step = String(step);
      cell.setAttribute("aria-label", `${track.label}, step ${step + 1}`);
      cell.setAttribute("aria-pressed", "false");
      row.append(cell);
    }

    drumGrid.append(row);
  });
}

function ensureDrumAudio() {
  const audioContext = synth.ctx;
  if (!audioContext) return false;

  if (!drumMasterGain) {
    drumMasterGain = audioContext.createGain();
    drumMasterGain.gain.value = 0.75;
    drumMasterGain.connect(synth.outputGain);

    drumNoiseBuffer = audioContext.createBuffer(
      1,
      audioContext.sampleRate,
      audioContext.sampleRate
    );
    const noise = drumNoiseBuffer.getChannelData(0);
    for (let index = 0; index < noise.length; index += 1) {
      noise[index] = Math.random() * 2 - 1;
    }
  }

  return true;
}

function playDrumTone(startFrequency, endFrequency, duration, volume, time) {
  const audioContext = synth.ctx;
  const oscillator = audioContext.createOscillator();
  const envelope = audioContext.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(startFrequency, time);
  oscillator.frequency.exponentialRampToValueAtTime(endFrequency, time + duration);
  envelope.gain.setValueAtTime(volume, time);
  envelope.gain.exponentialRampToValueAtTime(0.001, time + duration);
  oscillator.connect(envelope);
  envelope.connect(drumMasterGain);
  oscillator.start(time);
  oscillator.stop(time + duration + 0.01);
}

function playDrumNoise(duration, cutoff, volume, time) {
  const audioContext = synth.ctx;
  const source = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const envelope = audioContext.createGain();

  source.buffer = drumNoiseBuffer;
  filter.type = "highpass";
  filter.frequency.setValueAtTime(cutoff, time);
  envelope.gain.setValueAtTime(volume, time);
  envelope.gain.exponentialRampToValueAtTime(0.001, time + duration);
  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(drumMasterGain);
  source.start(time);
  source.stop(time + duration + 0.01);
}

function playDrumHit(trackId, scheduledTime = synth.ctx.currentTime) {
  const time = Math.max(scheduledTime, synth.ctx.currentTime + 0.005);

  switch (trackId) {
    case "kick":
      playDrumTone(155, 48, 0.22, 0.9, time);
      break;
    case "snare":
      playDrumNoise(0.18, 1400, 0.48, time);
      playDrumTone(190, 125, 0.1, 0.28, time);
      break;
    case "closedHat":
      playDrumNoise(0.045, 7500, 0.3, time);
      break;
    case "openHat":
      playDrumNoise(0.24, 6500, 0.32, time);
      break;
    case "tom":
      playDrumTone(190, 78, 0.24, 0.65, time);
      break;
  }
}

function setDrumPlayhead(step) {
  drumGrid.querySelectorAll(".drum-step").forEach((cell) => {
    cell.classList.toggle("playing-step", Number(cell.dataset.step) === step);
  });
}

function getDrumBpm() {
  const bpm = Number(drumBpmInput.value);
  const normalizedBpm = Math.max(40, Math.min(240, Math.round(bpm || 120)));
  drumBpmInput.value = String(normalizedBpm);
  return normalizedBpm;
}

function scheduleDrumSteps() {
  if (!drumIsPlaying || !synth.ctx) return;

  const audioContext = synth.ctx;
  const scheduleUntil = audioContext.currentTime + 0.12;

  while (nextDrumStepTime < scheduleUntil) {
    setDrumPlayhead(nextDrumStep);
    DRUM_TRACKS.forEach(({ id }) => {
      if (drumPattern[id][nextDrumStep]) {
        playDrumHit(id, nextDrumStepTime);
      }
    });

    nextDrumStep = (nextDrumStep + 1) % DRUM_STEPS;
    nextDrumStepTime += 60 / getDrumBpm() / 2;
  }
}

async function toggleDrumPlayback() {
  if (drumIsPlaying) {
    stopDrumPlayback();
    return;
  }
  if (!ensureDrumAudio()) {
    drumStatus.textContent = "Start camera first.";
    return;
  }

  if (synth.ctx.state === "suspended") await synth.ctx.resume();
  drumIsPlaying = true;
  nextDrumStep = 0;
  nextDrumStepTime = synth.ctx.currentTime + 0.03;
  playDrumsButton.textContent = "Stop";
  playDrumsButton.setAttribute("aria-pressed", "true");
  drumScheduler = setInterval(scheduleDrumSteps, 25);
  scheduleDrumSteps();
}

function stopDrumPlayback() {
  drumIsPlaying = false;
  if (drumScheduler !== null) {
    clearInterval(drumScheduler);
    drumScheduler = null;
  }
  nextDrumStep = 0;
  playDrumsButton.textContent = "Play";
  playDrumsButton.setAttribute("aria-pressed", "false");
  setDrumPlayhead(-1);
}

buildDrumGrid();

drumButton.addEventListener("click", () => {
  const isOpen = drumPanel.classList.toggle("hidden") === false;
  drumButton.setAttribute("aria-expanded", String(isOpen));
  if (isOpen) {
    lyricsPanel.classList.add("hidden");
    lyricsButton.setAttribute("aria-expanded", "false");
  }
});

closeDrumPanel.addEventListener("click", () => {
  drumPanel.classList.add("hidden");
  drumButton.setAttribute("aria-expanded", "false");
  drumButton.focus();
});

drumGrid.addEventListener("click", (event) => {
  const cell = event.target.closest(".drum-step");
  if (!cell) return;

  const trackId = cell.dataset.track;
  const step = Number(cell.dataset.step);
  const isActive = !drumPattern[trackId][step];
  drumPattern[trackId][step] = isActive;
  cell.setAttribute("aria-pressed", String(isActive));

  if (isActive && !drumIsPlaying && ensureDrumAudio()) {
    playDrumHit(trackId);
  }
});

playDrumsButton.addEventListener("click", toggleDrumPlayback);
drumBpmInput.addEventListener("change", getDrumBpm);

let hasPlayedFirstSound = false;
let lastTrackedChord = null;
let startupInProgress = false;
let gestureProcessingEnabled = true;
let clipCaptureNode = null;
let clipCaptureSilentGain = null;
let requestedClipFrames = 0;
<<<<<<< HEAD
let clipBeatAnimation = null;
let clipLoopTiming = null;
=======
let videoRecorder = null;
let videoRecordingChunks = [];
let videoCanvasStream = null;
>>>>>>> 22991af73999594045b02cfe41b37eda30096f60

function setClipStatus(message, isError = false) {
  clipStatus.textContent = message;
  clipStatus.dataset.state = isError ? "error" : "ready";
}

function encodeWav(left, right, sampleRate) {
  const channelCount = 2;
  const bytesPerSample = 2;
  const dataLength = left.length * channelCount * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);
  const writeText = (offset, text) => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channelCount * bytesPerSample, true);
  view.setUint16(32, channelCount * bytesPerSample, true);
  view.setUint16(34, bytesPerSample * 8, true);
  writeText(36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let index = 0; index < left.length; index += 1) {
    const leftSample = Math.max(-1, Math.min(1, left[index]));
    const rightSample = Math.max(-1, Math.min(1, right[index]));
    view.setInt16(offset, leftSample < 0 ? leftSample * 0x8000 : leftSample * 0x7fff, true);
    view.setInt16(offset + 2, rightSample < 0 ? rightSample * 0x8000 : rightSample * 0x7fff, true);
    offset += 4;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function saveWavClip({ left, right, sampleRate, frames }) {
  saveRecentClipButton.disabled = false;
  if (frames < requestedClipFrames) {
    const capturedSeconds = (frames / sampleRate).toFixed(1);
    setClipStatus(`Only ${capturedSeconds}s captured so far. Keep Gesture Synth running, then try again.`);
    return;
  }

  const blob = encodeWav(new Float32Array(left), new Float32Array(right), sampleRate);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  link.href = url;
  link.download = `gesture-synth-${timestamp}.wav`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  setClipStatus(`Saved a ${clipLoopTiming.bars}-bar loop at ${clipLoopTiming.bpm} BPM to your downloads.`);
  clipLoopTiming = null;
}

async function initializeRecentClipCapture() {
  if (clipCaptureNode) return;
  if (!synth.ctx.audioWorklet || typeof AudioWorkletNode === "undefined") {
    throw new Error("Recent clip capture requires a browser with AudioWorklet support.");
  }

  await synth.ctx.audioWorklet.addModule(clipCaptureProcessorUrl);
  clipCaptureNode = new AudioWorkletNode(synth.ctx, "recent-clip-capture", {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [2],
    channelCount: 2,
    channelCountMode: "explicit",
  });
  clipCaptureNode.port.onmessage = (event) => {
    if (event.data.type === "clip-data") saveWavClip(event.data);
  };
  clipCaptureSilentGain = synth.ctx.createGain();
  clipCaptureSilentGain.gain.value = 0;
  clipCaptureNode.connect(clipCaptureSilentGain);
  clipCaptureSilentGain.connect(synth.ctx.destination);
  synth.outputGain.connect(clipCaptureNode);
  saveRecentClipButton.disabled = false;
  setClipStatus("Choose a tempo and loop length, then record on the visual count-in.");
}

function updateClipBeat() {
  if (!clipLoopTiming) return;

  const { beatDuration, countInStartTime, captureStartTime, endTime, bars } = clipLoopTiming;
  const audioTime = synth.ctx.currentTime;
  if (audioTime >= endTime) {
    clipBeatAnimation = null;
    clipBeat.querySelectorAll(".clip-beat").forEach((beat) => beat.classList.remove("active"));
    clipBeatLabel.textContent = "Loop captured";
    return;
  }

  const elapsed = Math.max(0, audioTime - countInStartTime);
  const beatInCycle = Math.floor(elapsed / beatDuration) % 4;
  const isRecording = audioTime >= captureStartTime;
  const currentBar = isRecording
    ? Math.min(bars, Math.floor((audioTime - captureStartTime) / (beatDuration * 4)) + 1)
    : 0;
  clipBeat.querySelectorAll(".clip-beat").forEach((beat, index) => {
    beat.classList.toggle("active", index === beatInCycle);
  });
  clipBeatLabel.textContent = isRecording
    ? `Recording · bar ${currentBar}/${bars}`
    : `Count-in · beat ${beatInCycle + 1}`;

  if (audioTime < endTime) {
    clipBeatAnimation = requestAnimationFrame(updateClipBeat);
  }
}

saveRecentClipButton.addEventListener("click", () => {
  const bpm = Number(clipBpmInput.value);
  const bars = Number(clipBarsInput.value);
  if (!Number.isInteger(bpm) || bpm < 40 || bpm > 240) {
    setClipStatus("Choose a tempo from 40 to 240 BPM.", true);
    return;
  }
  if (![1, 2, 4].includes(bars)) {
    setClipStatus("Choose a loop length of 1, 2, or 4 bars.", true);
    return;
  }
  if (!clipCaptureNode || !synth.ctx) {
<<<<<<< HEAD
    setClipStatus("Start Gesture Synth before recording a loop.", true);
=======
    setClipStatus("Start camera before saving.", true);
>>>>>>> 22991af73999594045b02cfe41b37eda30096f60
    return;
  }

  const beatDuration = 60 / bpm;
  const barDuration = beatDuration * 4;
  const countInStartTime = synth.ctx.currentTime + 0.1;
  const captureStartTime = countInStartTime + barDuration;
  const frames = Math.round(barDuration * bars * synth.ctx.sampleRate);
  requestedClipFrames = frames;
  clipLoopTiming = {
    beatDuration,
    countInStartTime,
    captureStartTime,
    endTime: captureStartTime + frames / synth.ctx.sampleRate,
    bars,
    bpm,
  };
  const startFrame = Math.round(captureStartTime * synth.ctx.sampleRate);

  saveRecentClipButton.disabled = true;
  setClipStatus(`Count in for one bar, then perform your ${bars}-bar loop at ${bpm} BPM.`);
  clipCaptureNode.port.postMessage({ type: "capture-loop", startFrame, frames });
  clipBeatAnimation = requestAnimationFrame(updateClipBeat);
});

function setVideoRecordingStatus(message, isError = false) {
  videoRecordingStatus.textContent = message;
  videoRecordingStatus.dataset.state = isError ? "error" : "ready";
}

function getPreferredVideoRecordingMimeType() {
  if (!window.MediaRecorder) return "";

  const mimeTypes = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];

  return mimeTypes.find((mimeType) => MediaRecorder.isTypeSupported(mimeType)) || "";
}

startVideoRecordingButton.addEventListener("click", async () => {
  if (videoRecorder || typeof canvasEl.captureStream !== "function") {
    setVideoRecordingStatus("Video recording is not available in this browser.", true);
    return;
  }
  if (!synth.ctx || !synth.recordingDestination) {
    setVideoRecordingStatus("Start camera before recording.", true);
    return;
  }
  if (synth.ctx.state === "suspended") await synth.ctx.resume();

  const mimeType = getPreferredVideoRecordingMimeType();
  if (!window.MediaRecorder) {
    setVideoRecordingStatus("MediaRecorder is not supported by this browser.", true);
    return;
  }

  try {
    videoCanvasStream = canvasEl.captureStream(30);
    synth.recordingDestination.stream.getAudioTracks().forEach((track) => {
      videoCanvasStream.addTrack(track);
    });

    videoRecordingChunks = [];
    videoRecorder = new MediaRecorder(videoCanvasStream, mimeType ? { mimeType } : undefined);
    videoRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) videoRecordingChunks.push(event.data);
    };
    videoRecorder.onstop = () => {
      const actualMimeType = videoRecorder.mimeType || mimeType || "video/mp4";
      const isMp4 = actualMimeType.includes("mp4");
      const extension = isMp4 ? "mp4" : "webm";
      const blob = new Blob(videoRecordingChunks, { type: actualMimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      link.href = url;
      link.download = `gesture-synth-${timestamp}.${extension}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);

      videoCanvasStream.getTracks().forEach((track) => track.stop());
      videoCanvasStream = null;
      videoRecorder = null;
      videoRecordingChunks = [];
      startVideoRecordingButton.disabled = false;
      stopVideoRecordingButton.disabled = true;
      setVideoRecordingStatus(`Saved local ${extension.toUpperCase()} video recording.`);
    };
    videoRecorder.onerror = (event) => {
      console.error("Video recording failed:", event.error);
      setVideoRecordingStatus("Video recording failed.", true);
    };

    videoRecorder.start(1000);
    startVideoRecordingButton.disabled = true;
    stopVideoRecordingButton.disabled = false;
    setVideoRecordingStatus("Recording video and audio locally.");
  } catch (error) {
    console.error("Video recording could not start:", error);
    setVideoRecordingStatus(error.message || "Video recording could not start.", true);
  }
});

stopVideoRecordingButton.addEventListener("click", () => {
  if (!videoRecorder || videoRecorder.state === "inactive") return;
  videoRecorder.stop();
  stopVideoRecordingButton.disabled = true;
  setVideoRecordingStatus("Finalizing recording.");
});

gestureProcessingToggle.addEventListener("click", () => {
  gestureProcessingEnabled = !gestureProcessingEnabled;
  gestureProcessingToggle.setAttribute("aria-pressed", String(gestureProcessingEnabled));
  gestureProcessingToggle.textContent = gestureProcessingEnabled
    ? "Gesture on"
    : "Gesture off";
  if (!gestureProcessingEnabled) {
    synth.stop();
    lastTrackedChord = null;
    chordDisplayEl.textContent = "--";
    qualityDisplayEl.textContent = "--";
    volumeBarEls.forEach((bar) => bar.classList.remove("lit"));
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  }
});

startOverlayEl.addEventListener("click", async (event) => {
  if (event.target.closest("a") || startupInProgress) return;

  startupInProgress = true;
  startStatusEl.textContent = isDesktopApp
    ? "Starting camera, hand tracking, and face tracking. Allow camera access if your operating system asks."
    : "Starting camera, hand tracking, and face tracking. Allow camera access when your browser asks.";
  try {
    synth.ensureContext();
    try {
      await initializeRecentClipCapture();
    } catch (error) {
      console.error("Recent clip capture could not start:", error);
      saveRecentClipButton.disabled = true;
      setClipStatus(error.message, true);
    }
    await main();
    document.getElementById("stage").classList.add("session-active");
    startOverlayEl.style.display = "none";
    canvasEl.classList.remove("dimmed");
  } catch (error) {
    console.error("Gesture Synth startup failed:", error);
    if (error.name === "NotAllowedError") {
      startStatusEl.textContent = isDesktopApp
        ? "Camera access was blocked. Check your system camera privacy settings and device permissions, then click here to retry."
        : "Camera access was blocked. Allow camera access for this site in your browser settings, then click here to retry.";
    } else if (error.name === "NotFoundError") {
      startStatusEl.textContent = "No camera was found. Connect a camera and click here to retry.";
    } else if (error.name === "NotReadableError") {
      startStatusEl.textContent = "The camera is in use by another app. Close it and click here to retry.";
    } else if (error.message === "camera-insecure-context") {
      startStatusEl.textContent = "Camera access requires HTTPS (or localhost). Open the secure test-site URL and try again.";
    } else if (error.message === "camera-unavailable") {
      startStatusEl.textContent = "Camera access is unavailable in this browser. Try a current browser over HTTPS.";
    } else {
      startStatusEl.textContent = "Startup failed. Check camera permissions and your connection, then click here to retry.";
    }
    startupInProgress = false;
  }
});

guideToggleEl.addEventListener("click", () => {
  const isHidden = gestureGuideEl.classList.toggle("hidden");

  if (!isHidden) {
    soundPanelEl.classList.add("hidden");
    soundButtonEl.setAttribute("aria-expanded", "false");
    trackClarityEvent("guide_opened");
  }

  guideToggleEl.textContent = isHidden ? "Open Guide" : "Close Guide";
});

soundButtonEl.addEventListener("click", () => {
  const isOpen = soundPanelEl.classList.toggle("hidden") === false;
  soundButtonEl.setAttribute("aria-expanded", String(isOpen));
  if (isOpen) {
    gestureGuideEl.classList.add("hidden");
    guideToggleEl.textContent = "Open Guide";
  }
});

closeSoundPanelEl.addEventListener("click", () => {
  soundPanelEl.classList.add("hidden");
  soundButtonEl.setAttribute("aria-expanded", "false");
  soundButtonEl.focus();
});

helpButton.addEventListener("click", () => {
  trackClarityEvent("help_opened");
  helpModal.classList.remove("hidden");
});

closeHelp.addEventListener("click", (e) => {
  e.stopPropagation();
  helpModal.classList.add("hidden");
});

// Optional: click outside the card to close
helpModal.addEventListener("click", (e) => {
  if (e.target === helpModal) {
    helpModal.classList.add("hidden");
  }
});

lyricsButton.addEventListener("click", () => {
  const isOpen = lyricsPanel.classList.toggle("hidden") === false;
  lyricsButton.setAttribute("aria-expanded", String(isOpen));
  if (isOpen) {
    drumPanel.classList.add("hidden");
    drumButton.setAttribute("aria-expanded", "false");
    lyricsQuery.focus();
  }
});

closeLyrics.addEventListener("click", () => {
  lyricsPanel.classList.add("hidden");
  lyricsButton.setAttribute("aria-expanded", "false");
  lyricsButton.focus();
});

let lyricEntries = [];
let nextLyricIndex = 0;
let elapsedBeforePause = 0;
let playbackStartedAt = 0;
let playbackTimer = null;

function showLyricWindow(currentIndex, behavior = "smooth") {
  const rows = karaokeLines.children;
  Array.from(rows).forEach((row) => row.classList.remove("current", "next"));

  const currentRow = rows[currentIndex];
  if (!currentRow) return;
  currentRow.classList.add("current");

  const nextRow = rows[currentIndex + 1];
  if (nextRow) nextRow.classList.add("next");

  karaokeLines.scrollTo({
    top: currentRow.offsetTop - karaokeLines.offsetTop,
    behavior,
  });
}

function pauseLyrics() {
  if (playbackTimer === null) return;
  clearTimeout(playbackTimer);
  playbackTimer = null;
  elapsedBeforePause += (performance.now() - playbackStartedAt) / 1000;
  karaokeToggle.textContent = "Play";
}

function revealNextLyrics() {
  const elapsed = elapsedBeforePause + (performance.now() - playbackStartedAt) / 1000;

  while (nextLyricIndex < lyricEntries.length && lyricEntries[nextLyricIndex].time <= elapsed) {
    showLyricWindow(nextLyricIndex);
    nextLyricIndex += 1;
  }

  if (nextLyricIndex >= lyricEntries.length) {
    playbackTimer = null;
    karaokeToggle.textContent = "Play";
    return;
  }

  const delay = (lyricEntries[nextLyricIndex].time - elapsed) * 1000;
  playbackTimer = setTimeout(revealNextLyrics, Math.max(40, delay));
}

function toggleLyricsPlayback() {
  if (playbackTimer !== null) {
    pauseLyrics();
    return;
  }

  if (lyricEntries.length === 0) return;
  if (nextLyricIndex >= lyricEntries.length) {
    nextLyricIndex = 0;
    elapsedBeforePause = 0;
    showLyricWindow(0, "instant");
  }

  playbackStartedAt = performance.now();
  karaokeToggle.textContent = "Pause";
  revealNextLyrics();
}

karaokeToggle.addEventListener("click", toggleLyricsPlayback);

closeKaraoke.addEventListener("click", () => {
  pauseLyrics();
  karaokeOverlay.classList.add("hidden");
});

function getLyricEntries(result) {
  const syncedLyrics = result.syncedLyrics || "";
  const timestampPattern = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  const timedEntries = [];

  syncedLyrics.split(/\r?\n/).forEach((line) => {
    const timestamps = [...line.matchAll(timestampPattern)];
    const text = line.replace(timestampPattern, "").trim();
    if (!text || timestamps.length === 0) return;

    timestamps.forEach((match) => {
      const fraction = match[3] || "0";
      const fractionSeconds = Number(fraction) / (10 ** fraction.length);
      timedEntries.push({
        text,
        time: Number(match[1]) * 60 + Number(match[2]) + fractionSeconds,
      });
    });
  });

  if (timedEntries.length > 0) {
    timedEntries.sort((left, right) => left.time - right.time);
    const firstTimestamp = timedEntries[0].time;
    return timedEntries.map((entry) => ({ ...entry, time: entry.time - firstTimestamp }));
  }

  return (result.plainLyrics || syncedLyrics)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text, index) => ({ text, time: index * 3.5 }));
}

function renderLyricsResult(result, selectedButton) {
  lyricsResults.querySelectorAll(".lyrics-result").forEach((button) => {
    button.setAttribute("aria-pressed", String(button === selectedButton));
  });

  lyricEntries = getLyricEntries(result);
  if (lyricEntries.length === 0) {
    lyricsStatus.textContent = "This result does not include readable lyrics.";
    return;
  }

  pauseLyrics();
  nextLyricIndex = 0;
  elapsedBeforePause = 0;
  karaokeLines.replaceChildren();
  lyricEntries.forEach(({ text }) => {
    const row = document.createElement("li");
    row.textContent = text;
    karaokeLines.append(row);
  });
  showLyricWindow(0, "instant");
  karaokeToggle.textContent = "Play";
  karaokeOverlay.classList.remove("hidden");
  lyricsPanel.classList.add("hidden");
  lyricsButton.setAttribute("aria-expanded", "false");
}

lyricsSearchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const query = lyricsQuery.value.trim();
  if (!query) return;

  lyricsStatus.textContent = "Searching LRCLIB...";
  lyricsResults.replaceChildren();

  try {
    const response = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`LRCLIB returned ${response.status}`);

    const results = await response.json();
    if (!Array.isArray(results) || results.length === 0) {
      lyricsStatus.textContent = "No matches found. Try a different song or artist.";
      return;
    }

    const availableResults = results.filter((result) => result.plainLyrics || result.syncedLyrics);
    if (availableResults.length === 0) {
      lyricsStatus.textContent = "Matches found, but none include readable lyrics.";
      return;
    }

    lyricsStatus.textContent = `${availableResults.length} result${availableResults.length === 1 ? "" : "s"}. Select one to read.`;
    availableResults.slice(0, 20).forEach((result) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "lyrics-result";
      button.setAttribute("aria-pressed", "false");
      button.textContent = `${result.trackName || result.name || "Untitled track"} - ${result.artistName || "Unknown artist"}`;
      button.addEventListener("click", () => renderLyricsResult(result, button));
      lyricsResults.append(button);
    });
  } catch (error) {
    console.error("Lyrics search failed:", error);
    lyricsStatus.textContent = "Lyrics could not be loaded. Check your connection and try again.";
  }
});

// Computes the largest aspect-preserving rectangle that fits inside the
// destination. Unlike a cover crop, this keeps the complete camera frame.
function computeContainRect(srcW, srcH, dstW, dstH) {
  const srcRatio = srcW / srcH;
  const dstRatio = dstW / dstH;

  if (srcRatio > dstRatio) {
    const dWidth = dstW;
    const dHeight = dstW / srcRatio;
    return { dx: 0, dy: (dstH - dHeight) / 2, dWidth, dHeight };
  }

  const dHeight = dstH;
  const dWidth = dstH * srcRatio;
  return { dx: (dstW - dWidth) / 2, dy: 0, dWidth, dHeight };
}

function drawGrainOverlay(volume01, canvasWidth, canvasHeight) {
  if (!grainCtx || volume01 <= 0) return;

  const grainWidth = Math.max(1, Math.ceil(canvasWidth / 3));
  const grainHeight = Math.max(1, Math.ceil(canvasHeight / 3));
  if (!grainImageData || grainCanvas.width !== grainWidth || grainCanvas.height !== grainHeight) {
    grainCanvas.width = grainWidth;
    grainCanvas.height = grainHeight;
    grainImageData = grainCtx.createImageData(grainWidth, grainHeight);
  }

  const pixels = grainImageData.data;
  for (let index = 0; index < pixels.length; index += 4) {
    const value = Math.floor(Math.random() * 256);
    pixels[index] = value;
    pixels[index + 1] = value;
    pixels[index + 2] = value;
    pixels[index + 3] = 255;
  }
  grainCtx.putImageData(grainImageData, 0, 0);

  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = Math.min(1, volume01) * 0.45;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(grainCanvas, 0, 0, canvasWidth, canvasHeight);
  ctx.restore();
}

// ---- Face tracking & head tilt calculation ----
function getHeadTiltFromFaceLandmarks(landmarks) {
  if (!landmarks || landmarks.length < 300) return null;

  // Key eye landmarks:
  // Subject right eye (camera left): outer 33, inner 133
  // Subject left eye (camera right): outer 263, inner 362
  const pRightOuter = landmarks[33];
  const pRightInner = landmarks[133];
  const pLeftOuter = landmarks[263];
  const pLeftInner = landmarks[362];

  if (!pRightOuter || !pRightInner || !pLeftOuter || !pLeftInner) return null;

  const eyeR = {
    x: (pRightOuter.x + pRightInner.x) * 0.5,
    y: (pRightOuter.y + pRightInner.y) * 0.5,
  };
  const eyeL = {
    x: (pLeftOuter.x + pLeftInner.x) * 0.5,
    y: (pLeftOuter.y + pLeftInner.y) * 0.5,
  };

  const dx = eyeL.x - eyeR.x;
  const dy = eyeL.y - eyeR.y;

  // Under horizontal mirror (scale(-1, 1)):
  // Tilting head toward right shoulder lowers the right eye (eyeR.y increases).
  // On screen, right eye is lower than left eye -> clockwise tilt (positive angle).
  const rawAngleRad = Math.atan2(eyeR.y - eyeL.y, dx);
  const rawAngleDeg = rawAngleRad * (180 / Math.PI);

  return {
    rawAngleDeg,
    eyeR,
    eyeL,
    forehead: landmarks[10],
    chin: landmarks[152],
    cheekR: landmarks[234],
    cheekL: landmarks[454],
    nose: landmarks[1],
  };
}

function drawFaceOverlay(ctx, faceLandmarks, headTiltData, dx, dy, dWidth, dHeight) {
  if (!faceLandmarks || faceLandmarks.length < 300) return;

  const toCanvas = (p) => {
    return {
      x: dx + p.x * dWidth,
      y: dy + p.y * dHeight,
    };
  };

  const { tiltFactor, direction } = headTiltData;
  const absTilt = Math.abs(tiltFactor);

  // Dynamic dot color & glow reacting to head tilt
  let dotColor, glowColor;
  if (direction === "center") {
    dotColor = "rgba(172, 213, 177, 0.86)";
    glowColor = "#acd5b1";
  } else if (direction === "left") {
    dotColor = `rgba(224, 160, 183, ${0.75 + absTilt * 0.25})`;
    glowColor = "#e0a0b7";
  } else {
    dotColor = `rgba(172, 213, 177, ${0.75 + absTilt * 0.25})`;
    glowColor = "#acd5b1";
  }

  // Key tracked value points for head tracking
  const trackedIndices = [
    33, 133,   // Right eye outer & inner corners
    263, 362,  // Left eye outer & inner corners
    1,         // Nose tip
    10,        // Forehead center
    152,       // Chin center
    234,       // Right cheek
    454,       // Left cheek
    61, 291,   // Mouth corners
  ];

  const dotRadius = 4 + absTilt * 1.5;

  ctx.save();
  ctx.fillStyle = dotColor;
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = absTilt > 0.1 ? 4 + absTilt * 6 : 0;

  // Draw dots at the tracked value points
  for (const idx of trackedIndices) {
    const pt = faceLandmarks[idx];
    if (pt) {
      const { x, y } = toCanvas(pt);
      ctx.beginPath();
      ctx.arc(x, y, dotRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw eye centers (calculated tilt tracking points)
  if (headTiltData.eyeR && headTiltData.eyeL) {
    const ptR = toCanvas(headTiltData.eyeR);
    const ptL = toCanvas(headTiltData.eyeL);

    ctx.beginPath();
    ctx.arc(ptR.x, ptR.y, dotRadius * 0.85, 0, Math.PI * 2);
    ctx.arc(ptL.x, ptL.y, dotRadius * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawFrame(handResults, faceResults, canvasWidth, canvasHeight, filterTilt = 0, volume01 = 0, headTiltData = null) {
  const srcW = videoEl.videoWidth;
  const srcH = videoEl.videoHeight;
  if (!srcW || !srcH) return;

  const { dx, dy, dWidth, dHeight } = computeContainRect(srcW, srcH, canvasWidth, canvasHeight);

  ctx.save();
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.fillStyle = "#111511";
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  ctx.translate(canvasWidth, 0);
  ctx.scale(-1, 1);

  if (filterTilt < 0) {
    const blurRadius = Math.abs(filterTilt) * 14;
    ctx.filter = `blur(${blurRadius}px)`;
    ctx.drawImage(
      videoEl,
      0,
      0,
      srcW,
      srcH,
      dx - blurRadius,
      dy - blurRadius,
      dWidth + blurRadius * 2,
      dHeight + blurRadius * 2
    );
  } else {
    ctx.filter = "none";
    const pixelSize = Math.round(1 + filterTilt * 30);
    if (pixelSize < 2 || !pixelationCtx) {
      ctx.drawImage(videoEl, 0, 0, srcW, srcH, dx, dy, dWidth, dHeight);
    } else {
      const pixelWidth = Math.max(1, Math.ceil(canvasWidth / pixelSize));
      const pixelHeight = Math.max(1, Math.ceil(canvasHeight / pixelSize));
      if (pixelationCanvas.width !== pixelWidth || pixelationCanvas.height !== pixelHeight) {
        pixelationCanvas.width = pixelWidth;
        pixelationCanvas.height = pixelHeight;
      }

      pixelationCtx.drawImage(videoEl, 0, 0, srcW, srcH, 0, 0, pixelWidth, pixelHeight);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(pixelationCanvas, 0, 0, pixelWidth, pixelHeight, dx, dy, dWidth, dHeight);
    }
  }

  ctx.filter = "none";
  drawGrainOverlay(volume01, canvasWidth, canvasHeight);

  // Draw hand landmarks
  ctx.fillStyle = "rgba(172, 213, 177, 0.58)";
  if (handResults && handResults.landmarks) {
    for (const landmarks of handResults.landmarks) {
      for (const point of landmarks) {
        const canvasX = dx + point.x * dWidth;
        const canvasY = dy + point.y * dHeight;

        ctx.beginPath();
        ctx.arc(canvasX, canvasY, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// ---- Main loop ----
function resizeCanvas() {
  canvasEl.width = window.innerWidth;
  canvasEl.height = window.innerHeight;
}

async function main() {
  await setupCamera();
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  const { handLandmarker, faceLandmarker } = await setupVisionTasks();

  let lastVideoTime = -1;
  
  // Persistent structural cache to keep landmark data accessible across high-speed ticks
  let cachedLeftLandmarks = null;
  let cachedRightLandmarks = null;
  let cachedFaceLandmarks = null;
  let smoothedHeadTiltDeg = 0;
  let lastFaceSeenTime = 0;
  const TILT_DEADZONE_DEG = 3.0;
  const MAX_TILT_DEG = 25.0;

  let cachedHeadTiltData = {
    angleDeg: 0,
    tiltFactor: 0,
    direction: "center",
    faceLandmarks: null,
    hasFace: false,
  };

  function loop() {
  const timestampNow = performance.now();
  if (!gestureProcessingEnabled) {
    requestAnimationFrame(loop);
    return;
  }

  // ============================
  // 1. UPDATE MEDIAPIPE FRAME
  // ============================

  if (videoEl.currentTime !== lastVideoTime) {
    lastVideoTime = videoEl.currentTime;

    const handResults = handLandmarker.detectForVideo(videoEl, timestampNow);
    const faceResults = faceLandmarker.detectForVideo(videoEl, timestampNow);

    cachedLeftLandmarks = null;
    cachedRightLandmarks = null;

    handResults.landmarks.forEach((landmarks, i) => {
      const handedness = handResults.handedness[i][0].categoryName;

      if (handedness === "Left") {
        cachedLeftLandmarks = landmarks;
      }

      if (handedness === "Right") {
        cachedRightLandmarks = landmarks;
      }
    });

    cachedFaceLandmarks = (faceResults.faceLandmarks && faceResults.faceLandmarks.length > 0)
      ? faceResults.faceLandmarks[0]
      : null;

    const filterTilt = cachedRightLandmarks
      ? getHandHorizontalTilt(cachedRightLandmarks, "Right")
      : 0;
    const volume01 = cachedRightLandmarks
      ? getVolumeFromHeight(cachedRightLandmarks)
      : 0;

    // Process head tilt
    const rawHeadData = cachedFaceLandmarks
      ? getHeadTiltFromFaceLandmarks(cachedFaceLandmarks)
      : null;

    if (rawHeadData) {
      lastFaceSeenTime = timestampNow;
      smoothedHeadTiltDeg = smoothedHeadTiltDeg * 0.72 + rawHeadData.rawAngleDeg * 0.28;
    } else if (timestampNow - lastFaceSeenTime > 200) {
      smoothedHeadTiltDeg = smoothedHeadTiltDeg * 0.85;
      if (Math.abs(smoothedHeadTiltDeg) < 0.2) smoothedHeadTiltDeg = 0;
    }

    let tiltFactor = 0;
    let tiltDirection = "center";
    if (Math.abs(smoothedHeadTiltDeg) > TILT_DEADZONE_DEG) {
      const sign = Math.sign(smoothedHeadTiltDeg);
      const mag = (Math.abs(smoothedHeadTiltDeg) - TILT_DEADZONE_DEG) / (MAX_TILT_DEG - TILT_DEADZONE_DEG);
      tiltFactor = Math.max(-1, Math.min(1, sign * mag));
      tiltDirection = tiltFactor > 0 ? "right" : "left";
    }

    cachedHeadTiltData = {
      angleDeg: smoothedHeadTiltDeg,
      tiltFactor,
      direction: tiltDirection,
      faceLandmarks: cachedFaceLandmarks,
      hasFace: !!rawHeadData,
    };

    drawFrame(handResults, faceResults, canvasEl.width, canvasEl.height, filterTilt, volume01, cachedHeadTiltData);
  }


  // ============================
  // 2. RAW GESTURE STATES
  // ============================

  let currentChord = null;
  let isMajorMode = true;

  let qualityIndex = 0;
  let thumbDown = false;


  let rawChordState = null;


  // ============================
// BUILD MUSICAL CHORD STATE
// ============================

let rawChord = null;
let rawMode = true;
let rawQualityIndex = 0;
let rawThumbDown = false;


// LEFT HAND = ROOT CHORD

if (cachedLeftLandmarks) {

  const leftTilt =
    getHandHorizontalTilt(
      cachedLeftLandmarks,
      "Left"
    );


  rawChord =
    classifyChord(
      cachedLeftLandmarks,
      "Left"
    );


  rawMode =
    leftTilt >= 0;

}


// RIGHT HAND = VOICING

if (cachedRightLandmarks) {

  rawQualityIndex =
    getRightHandQualityIndex(
      cachedRightLandmarks
    );


  rawThumbDown =
    isThumbExtended(
      cachedRightLandmarks,
      "Right"
    );

}


// Combine into ONE musical object

if (rawChord) {

  rawChordState = {

    chord: rawChord,

    isMajorMode: rawMode,

    qualityIndex: rawQualityIndex,

    thumbDown: rawThumbDown

  };

}


  // ============================
  // 3. STABILIZE HANDS
  // ============================

  const stableChordState =
  stabilizeChordState(
    rawChordState,
    timestampNow
  );


  if (stableChordState) {

  currentChord =
    stableChordState.chord;


  isMajorMode =
    stableChordState.isMajorMode;


  qualityIndex =
    stableChordState.qualityIndex;


  thumbDown =
    stableChordState.thumbDown;

}


  // ============================
  // 4. UI UPDATE
  // ============================

  if (currentChord) {
  const chordName =
    getChordName(
      currentChord,
      isMajorMode
    );

  chordDisplayEl.textContent =
    `${chordName}(${currentChord})`;
  } else {
    chordDisplayEl.textContent = "--";
  }


  const MAJOR_LABELS = {
    1: "Major",
    2: "Major 1st Inv",
    3: "Major 7th",
    4: "Dominant 7th"
  };


  const MINOR_LABELS = {
    1: "Minor",
    2: "Minor 1st Inv",
    3: "Minor 7th",
    4: "Diminished 7th"
  };


  const activeLabel =
    isMajorMode
      ? MAJOR_LABELS[qualityIndex]
      : MINOR_LABELS[qualityIndex];


  qualityDisplayEl.textContent =
    activeLabel
      ? `${activeLabel}${thumbDown ? " (-8ve)" : ""}`
      : "--";

  if (faceTiltDisplayEl) {
    if (cachedHeadTiltData.hasFace) {
      if (cachedHeadTiltData.direction === "center") {
        faceTiltDisplayEl.textContent = "Head: 0° (Center)";
        faceTiltDisplayEl.style.color = "var(--text)";
      } else if (cachedHeadTiltData.direction === "left") {
        faceTiltDisplayEl.textContent = `Head: ◀ -${Math.round(Math.abs(cachedHeadTiltData.angleDeg))}° (Pan L)`;
        faceTiltDisplayEl.style.color = "#e0a0b7";
      } else {
        faceTiltDisplayEl.textContent = `Head: +${Math.round(Math.abs(cachedHeadTiltData.angleDeg))}° ▶ (Pan R)`;
        faceTiltDisplayEl.style.color = "#acd5b1";
      }
    } else {
      faceTiltDisplayEl.textContent = "Head: --";
      faceTiltDisplayEl.style.color = "var(--muted-text)";
    }
  }

  // ============================
  // 5. AUDIO ENGINE
  // ============================

  // Update head-tilt stereo panning
  synth.updateHeadTilt(cachedHeadTiltData.tiltFactor);

  if (cachedRightLandmarks) {

    const currentVolume =
      getVolumeFromHeight(
        cachedRightLandmarks
      );


    updateVolumeMeter(currentVolume);


    const horizontalTilt =
      getHandHorizontalTilt(
        cachedRightLandmarks,
        "Right"
      );


    const tiltPercentage =
      Math.round(horizontalTilt * 100);


    const targetEl =
      document.getElementById(
        "distortionDisplay"
      );


    if (targetEl) {

      targetEl.textContent =
        `Filter: ${tiltPercentage > 0 ? "+" : ""}${tiltPercentage}%`;

    }


    synth.updateFilterSweep(
      horizontalTilt
    );


    if (
      currentChord &&
      qualityIndex >= 1
    ) {

      const chordTrackingKey =
        `${currentChord}-${isMajorMode ? "major" : "minor"}-${qualityIndex}-${thumbDown ? "low" : "normal"}`;

      if (chordTrackingKey !== lastTrackedChord) {
        lastTrackedChord = chordTrackingKey;
        trackClarityEvent("chord_changed");
      }

      const tones =
        getChordTones(
          currentChord,
          isMajorMode
        );


      let notes =
        getSolidNotes(
          tones,
          qualityIndex,
          isMajorMode
        );


      if (thumbDown) {
        notes =
          notes.map(
            freq => freq / 2
          );
      }


      synth.playNotes(notes);
      synth.setVolume(
        currentVolume
      );


    } else {

      synth.setVolume(0);

    }


  } else {

    synth.setVolume(0);

  }



  requestAnimationFrame(loop);
}
  
  loop();
}


