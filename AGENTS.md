# Project Architecture and Development Guide

## Overview
This project is a Three.js-based 3D game with modular architecture. The game features a rotating series of moonlit landscapes that transition automatically every 30 seconds, creating an endless, atmospheric journey.

## AI Agent Instructions
- **Always** update this `AGENTS.md` file whenever a significant change is made to the project architecture, features, or development workflow.

## Project Structure
```
/index.html          # Main entry point with import map
/js/
├── core.js         # Core game systems and state management
├── scene.js        # Base scene class for extensibility
├── forest.js       # Forest scene implementation
├── town.js         # Town scene implementation
├── hills.js        # Hills scene implementation
├── music.js        # Music engine and soundscapes
├── utils.js        # Shared utility functions
└── main.js         # Main game coordination module
```

## Key Features

### Modular Architecture
- **Separation of Concerns**: Each module has a distinct responsibility
- **Extensibility**: Easy to add new scenes by creating new scene classes
- **Reusability**: Core systems are reusable across different scenes
- **Maintainability**: Code is organized for easier debugging and updates

### Dynamic Scene Rotation
- **Automatic Transitions**: The game cycles through all available scenes every 30 seconds.
- **Seamless Experience**: Transitions are handled via a fade effect to maintain immersion.
- **Manual Control**: Players can escape to the scene selection menu at any time to choose a specific location.

### Scene Management
- **BaseScene Class**: Provides common interface for all scenes
- **Scene Factory Pattern**: Scene creation follows a consistent pattern
- **Dynamic Loading**: Scenes can be added/removed dynamically

### Three.js Integration
- All modules properly import Three.js
- Consistent use of Three.js modules and components
- Performance optimized rendering pipeline

## How to Add New Scenes

1. Create a new scene class that extends `BaseScene`
2. Implement the required methods:
   - `initScene()` - Initialize scene-specific components
3. Add the scene to the scene manager in `main.js`
4. Add scene selection event listeners (if applicable for the menu)

## Key Technical Details

### Core Systems
- `gameState` - Central game state management
- `initRenderer()` - Initializes WebGL renderer
- `initCamera()` - Sets up perspective camera
- `initControls()` - Configures pointer lock controls

### Scene Structure
- All scenes extend `BaseScene` class
- Each scene provides `initScene()` method
- Scene data includes: name, key, sub, spawn position, groundY function, collide function, and ticks

### Game Loop Components
- Animation frame handling
- Input processing
- Scene rendering
- Physics simulation

## Best Practices

1. **Module Imports**: Always import Three.js and other dependencies at the top of modules
2. **Consistent APIs**: Follow the scene interface pattern for all new scenes
3. **Performance**: Minimize object creation in animation loops
4. **Error Handling**: Wrap async operations in try/catch blocks where appropriate
5. **State Management**: Use `gameState` for global state that needs to be shared

## Running the Project

1. Start HTTP server:
   ```bash
   npx http-server -p 8000
   ```

2. Access at http://localhost:8000

## Extending the Project

### Adding New Scenes
1. Create a new scene file following the existing pattern
2. Extend `BaseScene` class
3. Implement scene-specific logic
4. Register the scene in `main.js`

### Adding New Features
1. For rendering features: Add to scene-specific modules
2. For game logic: Add to `core.js` or `main.js`
3. For input handling: Add to event listeners in `main.js`

## Performance Considerations

1. Reuse objects when possible
2. Minimize DOM operations
3. Optimize shader materials
4. Use instanced rendering for repeated objects

## File Organization Rules

1. All Three.js imports must use the standard importmap
2. Scene classes should be in `js/` directory
3. Core modules should be in `js/` directory
4. Main coordination logic in `main.js`
5. All modules should export their functionality clearly
