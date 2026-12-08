# Spriter Pro

A web-based sprite animation editor with bone-based animation, IK support, and multi-format export.

## Features

### Animation System
- **Bone-based animation**: Create hierarchical bone structures with parent-child relationships
- **Keyframe interpolation**: Support for linear, quadratic (smoothstep), cubic, and instant curves
- **Sprite slots**: Attach images to bones or place them in world space
- **Multiple animations**: Create and manage multiple animation sequences in one project

### Tools
- **Select tool**: Move, rotate, and scale bones and sprite slots
- **Add Bone tool**: Create new bones in the hierarchy
- **Pan tool**: Navigate the viewport
- **IK Drag tool**: Inverse kinematics for natural bone movement (2-bone solver)

### Viewport
- **Onion skinning**: See previous and next frames for smoother animation
- **Camera frame**: Define your render area
- **Grid system**: Snap to a 50px grid for precise positioning
- **Zoom and pan**: Navigate your workspace with mouse wheel and drag

### Import/Export
- **JSON format**: Save and load projects with full animation data
- **Spriter XML (.scml)**: Import projects from Boomyang Spriter
- **PNG/GIF/WebM export**: Export animations to common formats

## Keyboard Shortcuts

### Tools
| Key | Action |
|-----|--------|
| `S` | Select (default tool) |
| `R` | Rotate mode |
| `T` | Scale mode |
| `B` | Add Bone mode |
| `H` | Pan mode |
| `I` | IK Drag mode |

### Animation
| Key | Action |
|-----|--------|
| `A` | Toggle Auto-Key (create keys on movement) |
| `O` | Toggle Onion Skin |
| `X` | Toggle Snap to Grid |

### Playback
| Key | Action |
|-----|--------|
| `Space` | Play / Pause animation |

### Editing
| Key | Action |
|-----|--------|
| `Del` / `Backspace` | Delete selected |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `Ctrl+S` | Save Project |
| `Shift+S` | Add Sprite Slot |

### View
| Key | Action |
|-----|--------|
| `G` | Toggle Grid |
| `C` | Toggle Camera Frame |
| `F` | Fit Camera in View |
| `1` | Reset Zoom to 100% |
| `Mouse Wheel` | Zoom in/out |
| `Shift+Mouse Wheel` | Pan |

### Import/Export
| Key | Action |
|-----|--------|
| `Ctrl+O` | Open Project (JSON) |
| `Ctrl+Shift+O` | Import Spriter XML (.scml) |
| `Ctrl+E` | Export (PNG / GIF / WebM) |

## Usage

1. **Start the development server**: `pnpm dev`
2. **Build for production**: `pnpm build`
3. **View in browser**: Open `http://localhost:5173`

## Project Structure

```
Sprite-Editor/
├── lib/                    # Shared libraries
│   ├── api-client-react/   # React API client
│   ├── api-spec/          # OpenAPI specification
│   ├── api-zod/           # Zod validation schemas
│   └── db/                # Database schema
├── artifacts/
│   ├── spriter/           # Main application
│   │   ├── src/
│   │   │   ├── components/ # React components
│   │   │   ├── spriter/    # Core animation logic
│   │   │   └── types.ts    # TypeScript types
│   │   └── dist/          # Build output
│   ├── api-server/        # API server
│   └── mockup-sandbox/    # Mockup examples
└── scripts/               # Utility scripts
```

## Building

The project uses a monorepo structure with pnpm workspaces.

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Type check all packages
pnpm typecheck

# Run the spriter app
cd artifacts/spriter
pnpm dev
```

## License

MIT
