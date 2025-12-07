# 3D Particle Image Viewer
# Antigravity Particle Demo

An interactive 3D particle system that morphs between a face model and procedurally generated fractal shapes, controlled by hand gestures and reacting to audio in real-time.

## Features
- **Hand Tracking:** Uses MediaPipe to track hand gestures (Open/Close palm).
- **Audio Reactivity:** Explodes and morphs particles based on Bass, Mids, and Treble frequencies.
- **Procedural Fractals:** Generates unique Cymatic, Crystal, or Pulse shapes on each interaction.
- **Particle Physics:** Simulates fluid-like plastic deformation and explosive dispersion.

## Prerequisites
- Node.js (v16 or higher recommended)

## Setup & Run

1. **Install Dependencies:**
   ```bash
   npm install
   ```

2. **Start Development Server:**
   ```bash
   npm run dev
   ```

3. **Open in Browser:**
   - Go to `http://localhost:5173` (or the URL shown in terminal).
   - **Allow Camera Access** when prompted.
   - **Click the screen** to start the Audio/Experience (required for browser audio policy).

## Controls
- **Close Hand (Fist):** Resets particles to the Face model.
- **Open Hand (Palm):** Deforms the face into a random Fractal Shape.
- **Open Hand Fully + Spread:** Explodes the particles into space.
- **Music:** The visualization reacts automatically to the beat.
