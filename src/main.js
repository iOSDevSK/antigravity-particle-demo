import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { Hands, HAND_CONNECTIONS } from '@mediapipe/hands';
import { Camera } from '@mediapipe/camera_utils';

console.log("Initializing Interactive Particle System...");

const app = document.getElementById('app');
const videoElement = document.getElementById('input-video');
const statusElement = document.getElementById('hand-status');

// --- Configuration ---
const MODEL_PATH = '/model.ply';
const PARTICLE_SIZE_BASE = 0.02;

// --- Interaction State ---
let interactionState = {
  scale: 1.0,        // Global scale of the model
  expansion: 1.0,    // How "exploded" the particles are
  targetScale: 1.0,
  targetExpansion: 1.0,
  gradientColors: [
    new THREE.Color(0x4B00FF),
    new THREE.Color(0x3040ff),
    new THREE.Color(0x0080ff),
    new THREE.Color(0x00A0ff),
    new THREE.Color(0x00BFFF)
  ]
};

// --- Scene Setup ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.FogExp2(0x000000, 0.05);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 3);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
if (app) app.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.autoRotate = true;
controls.autoRotateSpeed = 2.0;

// --- Particle System Globals ---
let particles = null;
let originalPositions = null; // Base shape (Face)
let targetPositions = null;   // Current Random Morph Target (Blob, Twist, etc.)
let randomDirections = null;  // Explosion vectors
let minX = Infinity, rangeX = 1, minY = Infinity, rangeY = 1;

// Global Shape Type State
let currentShapeType = 0;

// --- Generator: Symmetrical Fractal Shapes (Base Setup) ---
function generateNewTargetShape() {
  if (!originalPositions || !targetPositions) return;

  const count = originalPositions.length / 3;
  // 0=Cymatic, 1=Crystal, 2=Fractal, 3=Sphere
  currentShapeType = Math.floor(Math.random() * 4);
  console.log("New Shape Type:", currentShapeType);

  // Reset Target to clean Sphere first (Base for real-time morph)
  for (let i = 0; i < count; i++) {
    const ox = originalPositions[i * 3];
    const oy = originalPositions[i * 3 + 1];
    const oz = originalPositions[i * 3 + 2];
    const len = Math.sqrt(ox * ox + oy * oy + oz * oz);
    if (len < 0.001) continue;

    targetPositions[i * 3] = ox / len; // Normalize X
    targetPositions[i * 3 + 1] = oy / len; // Normalize Y
    targetPositions[i * 3 + 2] = oz / len; // Normalize Z
  }
}

// --- Load Model ---
const modelLoader = new PLYLoader();
modelLoader.load(MODEL_PATH, (geometry) => {
  console.log('Model loaded');
  geometry.computeVertexNormals();
  geometry.center();

  // Scale Logic
  geometry.computeBoundingBox();
  const size = new THREE.Vector3();
  geometry.boundingBox.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z);
  const scaleFactor = 2.0 / maxDim;
  geometry.scale(scaleFactor, scaleFactor, scaleFactor);

  // Store Positions & Init Buffers
  const posAttribute = geometry.attributes.position;
  const count = posAttribute.count;

  originalPositions = new Float32Array(count * 3);
  originalPositions.set(posAttribute.array);

  targetPositions = new Float32Array(count * 3); // Will be filled by generator
  randomDirections = new Float32Array(count * 3);

  const tempVec = new THREE.Vector3();

  for (let i = 0; i < count; i++) {
    // Init Random Dir for Explosion
    const rv = new THREE.Vector3(
      Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5
    ).normalize();
    randomDirections[i * 3] = rv.x;
    randomDirections[i * 3 + 1] = rv.y;
    randomDirections[i * 3 + 2] = rv.z;
  }

  // Generate Initial Target Shape
  generateNewTargetShape();

  // Calculate bounds for Gradient
  minX = Infinity; let maxX = -Infinity;
  minY = Infinity; let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    const x = posAttribute.getX(i);
    const y = posAttribute.getY(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  rangeX = maxX - minX;
  rangeY = maxY - minY;

  // Apply Initial Gradient
  updateGradient();

  const material = new THREE.PointsMaterial({
    size: PARTICLE_SIZE_BASE,
    vertexColors: true,
    map: getSprite(),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.6,
    sizeAttenuation: true
  });

  particles = new THREE.Points(geometry, material);
  scene.add(particles);
  console.log(`Particles ready: ${count}`);

  updateGradient();
},
  undefined,
  (err) => {
    console.error("Error loading PLY:", err);
    // createPlaceholderText("Error loading PLY"); // Removed, as per instruction
  });

// --- update Gradient Function ---
function updateGradient() {
  if (!particles) return;
  const count = particles.geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const grad = interactionState.gradientColors;
  const colorTmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const x = originalPositions[i * 3]; // Use original pos for consistent coloring
    const y = originalPositions[i * 3 + 1];

    const nx = (x - minX) / rangeX;
    const ny = (y - minY) / rangeY;
    const t = (nx + ny) / 2; // Diagonal 0..1

    // Multi-stop gradient (5 colors -> 4 segments)
    if (t <= 0.25) {
      colorTmp.copy(grad[0]).lerp(grad[1], t * 4);
    } else if (t <= 0.5) {
      colorTmp.copy(grad[1]).lerp(grad[2], (t - 0.25) * 4);
    } else if (t <= 0.75) {
      colorTmp.copy(grad[2]).lerp(grad[3], (t - 0.5) * 4);
    } else {
      colorTmp.copy(grad[3]).lerp(grad[4], (t - 0.75) * 4);
    }

    colors[i * 3] = colorTmp.r;
    colors[i * 3 + 1] = colorTmp.g;
    colors[i * 3 + 2] = colorTmp.b;
  }
  particles.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  particles.geometry.attributes.color.needsUpdate = true;
}

// --- UI Event Listeners ---
const pickers = document.querySelectorAll('.gradient-picker');
pickers.forEach(picker => {
  picker.addEventListener('input', (e) => {
    const index = parseInt(e.target.dataset.index);
    interactionState.gradientColors[index].set(e.target.value);
    updateGradient();
  });
});


// --- Helper: Sprite ---
function getSprite() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.15, 'rgba(255,255,255,0.8)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// --- MediaPipe Hands ---
const hands = new Hands({
  locateFile: (file) => {
    // Use standard CDN for simplicity/robustness if local fails, but installing via npm usually works with vite correctly.
    // If npm install worked, we might need to copy wasm files. 
    // Safest for quick prototyping is CDN path for the wasm.
    return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
  }
});

hands.setOptions({
  maxNumHands: 2,
  modelComplexity: 1,
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5
});

hands.onResults(onResults);

function onResults(results) {
  if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
    statusElement.innerText = `Tracking ${results.multiHandLandmarks.length} hand(s)`;
    statusElement.classList.add('active');

    // Logic:
    // 1 Hand: "Openness" controls Explosion (Target Expansion)
    // 2 Hands: Distance controls Target Scale
    const hand1 = results.multiHandLandmarks[0];

    // Calculate "Openness" of first hand (Index Tip vs Wrist distance is a crude proxy, 
    // better is Avg distance of tips from wrist)
    // Let's use Index Finger Tip (8) vs Wrist (0) and Thumb Tip (4) vs Index Base (5)

    // Simple Fist detection: Distance between Tip 8 and Base 0
    // Normalized coord distance.
    const distIndexWrist = dist(hand1[8], hand1[0]);
    // Open hand ~ 0.5+, Fist ~ 0.25 (depends on z, but approximate)
    // Map 0.2 -> 0.0 (Closed), 0.6 -> 1.0 (Open)
    let openFactor = (distIndexWrist - 0.2) * 2.5;
    openFactor = Math.max(0, Math.min(1.5, openFactor)); // Allow slight over-expansion

    interactionState.targetExpansion = 1.0 + (openFactor * 1.5); // 1.0 = normal, 2.5 = exploded

    if (results.multiHandLandmarks.length === 2) {
      const hand1 = results.multiHandLandmarks[0];
      const hand2 = results.multiHandLandmarks[1];

      // Calculate distance between two wrists
      const d = dist(hand1[0], hand2[0]);

      // Map distance:
      // 0.2 (hands close) -> Scale 0.5
      // 0.6 (hands shoulder width) -> Scale 1.0
      // 0.8+ (hands wide) -> Scale 1.5+

      // Formula: (d - 0.2) / 0.4 calculates factor. 0.2 -> 0, 0.6 -> 1.0
      let s = 0.5 + ((d - 0.2) * 1.5);

      // Clamp to reasonable limits
      s = Math.max(0.3, Math.min(2.5, s));

      interactionState.targetScale = s;
    } else {
      // 1 Hand Scale control? Maybe just use Expansion loop above
      interactionState.targetScale = 1.0;
    }

  } else {
    statusElement.innerText = "Waiting for hands...";
    statusElement.classList.remove('active');
    // Reset inputs smoothly
    interactionState.targetExpansion = 1.0;
    interactionState.targetScale = 1.0; // Reset scale when no hands are detected
  }
}

function dist(p1, p2) {
  return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

// Initialize Camera
if (videoElement) {
  const cameraInput = new Camera(videoElement, {
    onFrame: async () => {
      await hands.send({ image: videoElement });
    },
    width: 640,
    height: 480
  });
  cameraInput.start();
}


// --- Audio System ---
let sound, analyser;
let audioInitialized = false;

function initAudio() {
  if (audioInitialized) return;

  // Create listener only once
  const listener = new THREE.AudioListener();
  camera.add(listener);

  sound = new THREE.Audio(listener);
  const audioLoader = new THREE.AudioLoader();

  console.log("Attempting to load music.mp3...");

  // Note: Assuming music.mp3 is in public root
  audioLoader.load('./music.mp3', function (buffer) {
    sound.setBuffer(buffer);
    sound.setLoop(true);
    sound.setVolume(0.5);

    // Try play
    sound.play();
    console.log("Audio playing:", sound.isPlaying);

    if (analyser) {
      // Re-connect if needed
      analyser = new THREE.AudioAnalyser(sound, 32);
    } else {
      analyser = new THREE.AudioAnalyser(sound, 32);
    }

  }, undefined, function (err) {
    console.error("Error loading music:", err);
  });

  audioInitialized = true;
}

// Ensure Audio starts on interaction
const overlay = document.getElementById('start-overlay');
if (overlay) {
  overlay.addEventListener('click', () => {
    overlay.style.opacity = '0';
    setTimeout(() => overlay.style.display = 'none', 500);

    if (!audioInitialized) {
      initAudio();
    } else if (sound && sound.context.state === 'suspended') {
      sound.context.resume();
    }
  });
}
window.addEventListener('click', () => {
  // Fallback for any click
  if (sound && sound.context.state === 'suspended') {
    sound.context.resume();
  }
});

// --- Animation Loop ---
const clock = new THREE.Clock(); // Add Clock if missing in this scope or ensure global
let isShapeReset = true; // Flag to track if we need a new shape
const dummyColor = new THREE.Color();
const hsl = {}; // Reuse object for HSL calculations
// Temp colors for audio reaction so we don't mutate original UI state
const audioGradientColors = [
  new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()
];

function animate() {
  requestAnimationFrame(animate);
  const time = clock.getElapsedTime();

  // Audio Spectrum Data
  let bass = 0, mid = 0, treble = 0;
  // Beat Impulse State
  if (!window.beatImpulse) window.beatImpulse = 0;

  if (analyser) {
    const data = analyser.getFrequencyData(); // Uint8Array(16)

    // Calculate Average Bass (low end 0-2)
    let bSum = 0;
    bSum += data[0];
    bSum += data[1];
    bSum += data[2];
    bass = (bSum / 3) / 255.0; // Normalized 0..1

    // Mids (vocal range)
    mid = data[6] / 255.0;
    // Treble (highs)
    treble = data[10] / 255.0;

    // Sharp Beat Detection Impules
    if (bass > 0.3) {
      // Add sharp kick to impulse
      window.beatImpulse += (bass * 0.2);
    }

    // EXAGGERATED BASS for visibility
    if (bass < 0.15) bass = 0; // Lower noise gate
    else bass = (bass - 0.15) * 3.0; // Huge Boost
    bass = Math.min(1.0, bass);

    // Boost others too
    mid = Math.min(1.0, mid * 2.0);
    treble = Math.min(1.0, treble * 2.0);
  }

  // Decay Impulse rapidly for "snappy" feel
  window.beatImpulse *= 0.85;
  if (window.beatImpulse > 1.5) window.beatImpulse = 1.5; // Cap it

  controls.update();

  // Smooth Interpolation for Interaction
  const lerpSpeed = 0.05;
  interactionState.expansion += (interactionState.targetExpansion - interactionState.expansion) * lerpSpeed;
  interactionState.scale += (interactionState.targetScale - interactionState.scale) * lerpSpeed;

  // Check for Reset to trigger new shape
  if (interactionState.targetExpansion <= 1.05 && !isShapeReset) {
    isShapeReset = true;
    console.log("Resetting shape...");
  }
  if (interactionState.targetExpansion > 1.1 && isShapeReset) {
    isShapeReset = false;
    generateNewTargetShape();
  }

  if (particles && originalPositions && targetPositions) {
    const positions = particles.geometry.attributes.position.array;
    const count = positions.length / 3;

    let openness = (interactionState.expansion - 1.0);
    openness = Math.max(0, openness);

    // --- COLOR UPDATE LOGIC (Kept as is, assuming it works fine) ---
    const colors = particles.geometry.attributes.color.array;
    const baseGrad = interactionState.gradientColors;
    const reactToAudio = openness > 0.05 && audioInitialized;

    if (reactToAudio) {
      for (let k = 0; k < 5; k++) {
        audioGradientColors[k].copy(baseGrad[k]);
        audioGradientColors[k].getHSL(hsl);
        const intensity = Math.min(1.0, openness * 3.0);
        if (k <= 1) {
          hsl.l += bass * 0.6 * intensity;
          hsl.h += bass * 0.1 * intensity;
        } else if (k <= 3) {
          hsl.h += mid * 0.3 * intensity;
          hsl.s += mid * 0.3 * intensity;
        } else {
          hsl.l += treble * 0.8 * intensity;
          hsl.s -= treble * 0.2 * intensity;
        }
        audioGradientColors[k].setHSL(hsl.h, Math.min(1, hsl.s), Math.min(1, hsl.l));
      }

      for (let i = 0; i < count; i++) {
        const ox = originalPositions[i * 3];
        const oy = originalPositions[i * 3 + 1];
        const nx = (ox - minX) / rangeX;
        const ny = (oy - minY) / rangeY;
        const t = (nx + ny) / 2;
        const grad = audioGradientColors;
        if (t <= 0.25) dummyColor.copy(grad[0]).lerp(grad[1], t * 4);
        else if (t <= 0.5) dummyColor.copy(grad[1]).lerp(grad[2], (t - 0.25) * 4);
        else if (t <= 0.75) dummyColor.copy(grad[2]).lerp(grad[3], (t - 0.5) * 4);
        else dummyColor.copy(grad[3]).lerp(grad[4], (t - 0.75) * 4);
        colors[i * 3] = dummyColor.r;
        colors[i * 3 + 1] = dummyColor.g;
        colors[i * 3 + 2] = dummyColor.b;
      }
      particles.geometry.attributes.color.needsUpdate = true;
    } else if (openness < 0.01 && particles.geometry.attributes.color.needsUpdate === false) {
      updateGradient();
    }

    // --- DYNAMIC FRACTAL & POSITION LOGIC ---
    const morphThreshold = 0.75;
    let morphProgress = Math.min(1.0, openness / morphThreshold);
    let explodeFactor = Math.max(0.0, openness - morphThreshold);

    // Audio Modifiers for Shape (Real-time modulation)
    const aBass = bass * 0.5 + (window.beatImpulse * 0.5); // Add Kick Impulse!
    const aMid = mid * 0.5;
    const aTreble = treble * 0.5;

    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      const iy = i * 3 + 1;
      const iz = i * 3 + 2;

      // Original Face Position
      const ox = originalPositions[ix];
      const oy = originalPositions[iy];
      const oz = originalPositions[iz];

      // Base Sphere Normal (Stored in targetPositions now)
      const nx = targetPositions[ix];
      const ny = targetPositions[iy];
      const nz = targetPositions[iz];

      // --- REAL-TIME FRACTAL GENERATION ---
      // Calculate Target Shape (tx,ty,tz) dynamically based on Audio
      let tx, ty, tz;
      let r = 0.8; // Base radius

      // Apply BEAT IMPULSE directly to Radius for "Popping" effect
      const pop = window.beatImpulse * 0.4 * morphProgress;
      r += pop;

      if (currentShapeType === 0) { // Cymatic (Audio Sensitive Petals)
        const theta = Math.atan2(nz, nx);
        const phi = Math.acos(ny);
        // Freq increases with Treble, Amplitude with Bass
        const freq = 6.0 + (aTreble * 4.0);
        const disp = Math.sin(theta * freq) * Math.cos(phi * freq) * (0.3 + aBass);
        r *= (1 + disp); // Multiplicative pop
        tx = nx * r; ty = ny * r; tz = nz * r;

      } else if (currentShapeType === 1) { // Crystal (Fold pulse)
        const angle = Math.atan2(nz, nx);
        // Fold depth reacts to Mid/Vocals
        const fold = Math.abs(Math.cos(angle * 4.0)) * (0.2 + aMid);
        r *= (1.0 + fold);
        tx = nx * r; ty = ny * r; tz = nz * r;
        ty *= 0.8 + (aBass * 0.2); // vertical stretch

      } else if (currentShapeType === 2) { // Fractal Noise (Simulated)
        // Complexity reacts to audio
        let fr = r;
        // Layer 1 (Base) - Bass
        fr += Math.sin(ny * 10.0) * (0.1 + aBass);
        // Layer 2 (Detail) - Treble
        fr += Math.cos(nx * 20.0 + time) * (0.05 + aTreble * 0.1);

        tx = nx * fr; ty = ny * fr; tz = nz * fr;
      } else { // Sphere (Pulsing)
        // Just pure r from above
        tx = nx * r; ty = ny * r; tz = nz * r;
      }

      // 1. Morph Interpolation
      let cbx = ox + (tx - ox) * morphProgress;
      let cby = oy + (ty - oy) * morphProgress;
      let cbz = oz + (tz - oz) * morphProgress;

      // 3. Explode
      if (explodeFactor > 0.01) {
        const dx = randomDirections[ix];
        const dy = randomDirections[iy];
        const dz = randomDirections[iz];

        let totalExplode = explodeFactor;
        totalExplode += bass * 0.8 * explodeFactor;
        // Kick adds extra scatter distance
        totalExplode += window.beatImpulse * 0.5 * explodeFactor;

        // Dynamic Wave
        const wave = Math.sin(time * 3.0 + cby * 5.0) * (0.05 + aMid) * totalExplode;

        cbx += (dx * totalExplode) + wave;
        cby += (dy * totalExplode) + wave;
        cbz += (dz * totalExplode) + wave;
      }

      positions[ix] = cbx;
      positions[iy] = cby;
      positions[iz] = cbz;
    }
    particles.geometry.attributes.position.needsUpdate = true;

    // Container Scale - Beat Kick
    let activeScale = interactionState.scale + (window.beatImpulse * 0.3 * openness);
    particles.scale.setScalar(activeScale);
  }

  renderer.render(scene, camera);
}

// Helper: Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
