# 3D Particle Image Viewer

This is a 3D particle image viewer built with Three.js and Vite.
It converts an image into a 3D particle cloud where depth is based on pixel brightness.

## Setup

1.  Navigate to this directory:
    ```bash
    cd particle-demo
    ```

2.  Install dependencies:
    ```bash
    npm install
    ```

3.  Run the development server:
    ```bash
    npm run dev
    ```

4.  Open [http://localhost:5173](http://localhost:5173) in your browser.

## Features
- **3D Particles**: Image pixels converted to 3D particles.
- **Depth Effect**: Brighter pixels are extruded in Z-space.
- **Interactive**: Orbit controls (Mouse drag to rotate, Scroll to zoom).
- **Aesthetics**: Glowing particles, starfield background, auto-rotation.
