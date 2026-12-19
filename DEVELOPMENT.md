# Development Setup for AI Agents

## Quick Start Guide

1. **Clone the repository**
2. **Install dependencies**: `npm install`
3. **Start development server**: `npx http-server -p 8000`

## Project Structure Overview

```
/                       # Project root
├── index.html          # Main entry point with import map
├── js/                 # JavaScript modules
│   ├── main.js         # Main game coordination module (entry point)
│   ├── core.js         # Core game systems and state management
│   ├── scenes/         # Scene implementations + shared base class
│   │   ├── base.js     # BaseScene class for extensibility
│   │   ├── forest.js   # Forest scene implementation
│   │   ├── town.js     # Town scene implementation
│   │   ├── hills.js    # Hills scene implementation
│   │   ├── hillpath.js # THE RIDGEWAY scene implementation
│   │   └── graveyard.js # THE HOLLOW GRAVEYARD scene implementation (digging with E)
│   ├── world/          # Shared 3D content builders used by the scenes
│   │   ├── environment.js  # Night sky rig: NIGHT_SKY colour, fog, starfield, moon, moonlight
│   │   ├── worldgen.js     # Static scenery builders (terrain, rocks, pines, fireflies)
│   │   ├── buildings.js    # Shared prop builders (stone hut, bread oven)
│   │   └── textures.js     # Canvas texture factory + glow sprites
│   ├── audio/
│   │   └── music.js    # Strudel-powered music engine + per-scene profiles
│   └── utils/
│       ├── mathx.js    # Tiny math helpers (clamp01, smooth)
│       └── collide.js  # Runtime collision push-outs (circle + AABB)
├── tests/              # Automated tests (see tests/README.md)
│   ├── run.mjs         # npm test — syntax check + deterministic hillpath layout checks
│   ├── hillpath-layout.test.mjs
│   └── smoke/          # npm run smoke / smoke:town — headless browser walkthroughs
├── AGENTS.md           # Development guidelines for AI agents
└── package.json        # Dependencies and scripts
```

## Module Dependencies

All modules use ES6 modules with proper Three.js imports:
- `three`: Core Three.js library
- `three/addons/`: Three.js addon modules
- Each module is self-contained with clear exports

## Key Development Practices

### Adding New Scenes
1. Create a new scene file in `js/scenes/` extending `BaseScene` (from `js/scenes/base.js`)
2. Implement `initScene()` method with scene-specific components
3. Register scene in `js/main.js` scene manager
4. Add scene selection event listeners

### Code Style
- All Three.js imports must use the standard importmap
- Follow the existing modular pattern
- Use clear, descriptive function and variable names
- Maintain consistent indentation (2 spaces)

### Testing
- Run `npm test` — syntax-checks every module plus deterministic THE RIDGEWAY layout checks (no dependencies, fast)
- Optionally run `npm run smoke` for a headless-browser walkthrough (requires a running dev server and Chromium via Playwright); see `tests/README.md`
- Test all interactions in browser environment through the local HTTP server

## Environment Setup

### For Development

Node is pinned in `.nvmrc` — run `nvm use` after cloning so your local version matches CI, which installs Node from that same file (`node-version-file`).

```bash
# Install dependencies
npm install

# Start local server
npx http-server -p 8000

# Access at http://localhost:8000
```

### For Production
- Ensure all Three.js dependencies are properly loaded
- Verify CORS policies are not blocking local files
- Test in multiple browsers

## Common Commands

```bash
# Run development server
npx http-server -p 8000

# Check if server is running
curl -I http://localhost:8000

# Install project dependencies
npm install
```

## Troubleshooting

### CORS Issues
If you encounter CORS errors:
1. Always run through `http-server` or similar local server
2. Never open index.html directly with file:// protocol
3. Browser security blocks local file access for Three.js

### Module Loading Issues
If modules fail to load:
1. Verify all file paths are correct
2. Check that `index.html` has proper importmap configuration
3. Ensure server is running on localhost

## Best Practices for AI Agents

1. **Understand the Modular Pattern**: 
   - Each module has a single responsibility
   - Follow the existing file structure: scenes in `js/scenes/`, shared 3D builders in `js/world/`, music in `js/audio/`, small helpers in `js/utils/`

2. **Respect the Architecture**:
   - Add new scenes by extending BaseScene (`js/scenes/base.js`)
   - Use the scene manager for dynamic loading
   - Maintain consistent API interfaces

3. **Performance Considerations**:
   - Reuse objects when possible
   - Minimize DOM operations
   - Use instanced rendering for repeated objects

4. **Testing in Browser Environment**:
   - Always test with HTTP server
   - Use browser developer tools for debugging
   - Verify Three.js dependencies load properly

## Example: Creating a New Scene

```javascript
// Create js/scenes/new-scene.js
import { BaseScene } from './base.js';

export class NewScene extends BaseScene {
  constructor() {
    super('new', 'NEW SCENE', 'Description of new scene');
  }

  initScene() {
    // Implement scene initialization
    const scene = new THREE.Scene();
    // ... scene setup code
    this.scene = scene;
    return this;
  }
}
```

## Extensibility Points

1. **Scene Management**: 
   - Add new scenes to the scene manager in main.js
   - Implement scene-specific rendering and logic

2. **Game Systems**:
   - Extend core.js for new game mechanics
   - Add new event handlers in main.js

3. **Visual Effects**:
   - Add new materials and shaders in scene modules
   - Create new visual components following existing patterns

## Version Control

- Commit changes to Git with descriptive messages
- Follow semantic versioning for major changes
- Test all changes before committing