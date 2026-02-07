# AIOS Protocol Version History

This document tracks the evolution of the AIOS protocol from VDOM-based (1.0) to TML-based (2.0).

---

## Current Version: 2.0.0 (TML-Based)

**Status**: Active
**Date**: 2024
**Focus**: Declarative markup, physical constraints, perception loops

### Key Features

- **TML (Terminal Markup Language)**: XML-like syntax for UI definition
- **Perception Loop**: Automatic snapshot injection into agent context
- **Visual Heat**: Metabolism-based energy/heat calculation
- **Physical Constraints**: Hard 30x20 terminal boundaries

### Architecture Changes

```
VDOM (1.0)                    TML (2.0)
────────────────────────────────────────────────────────
IUIState                      ITMLState
├── root: IVirtualNode        ├── content: string (TML markup)
├── focusedId                 ├── snapshot: string (clean ASCII)
└── theme                     ├── ansi: string (rendered ANSI)
                              └── metadata: { pixelDensity, visualHeat }
```

---

## Version 1.0 (VDOM-Based)

**Status**: Deprecated
**Focus**: Virtual DOM, component-based UI

### Components

| Component | Description |
|-----------|-------------|
| `box` | Container with optional border |
| `text` | Text content with color/bold options |
| `list` | Selectable item list |
| `input` | Text input field |

---

## Migration Guide

### VDOM to TML Component Mapping

| VDOM (1.0) | TML (2.0) |
|-----------|-----------|
| `type: 'box'` | `<Box>...</Box>` |
| `type: 'text'` | Text content or `<Text>...</Text>` |
| `type: 'list'` | `<List>...</List>` |
| `type: 'input'` | `<Input />` |
| `props: { title }` | `<Box title="...">` |
| `props: { borderStyle }` | `<Box border="single\|double\|round\|none">` |
| `props: { color }` | `<Color fg="...">` or `<Box color="...">` |
| `props: { bold }` | `<Effect bold>` |

### Code Examples

**Before (VDOM)**:
```typescript
const state: IUIState = {
  root: {
    type: 'box',
    props: {
      title: 'Hello',
      borderStyle: 'single',
      flexDirection: 'column'
    },
    children: [
      { type: 'text', props: { content: 'World', color: 'green' } }
    ]
  },
  lastUpdated: Date.now()
};
```

**After (TML)**:
```typescript
const state: ITMLState = {
  type: 'tml',
  content: '<Box title="Hello" border="single">\n  <Color fg="green">World</Color>\n</Box>',
  snapshot: '┌ Hello ─┐\n│ World  │\n└────────┘',
  ansi: '\u001b[32m...\u001b[0m',
  metadata: {
    pixelDensity: 0.3,
    visualHeat: 15,
    lastUpdated: Date.now()
  }
};
```

---

## Version Compatibility

| AIOS Version | Protocol | Features | Status |
|-------------|----------|----------|--------|
| 1.0.x | VDOM | IBox, IText, IList, IInput | Deprecated |
| 2.0.x | TML | TML tags, snapshots, perception | Active |

### Breaking Changes

**2.0.0**:
- Removed `IVirtualNode` hierarchy in favor of TML markup
- Removed `IUIState` in favor of `ITMLState`
- Added required `type: 'tml'` discriminator
- Added `snapshot` field for perception loops

---

## Future Roadmap

### 2.1.0 (Planned)
- Interactive element focus management
- Animation frame support
- Extended color palette (256 colors)

### 3.0.0 (Conceptual)
- WebGL terminal renderer
- Audio feedback integration
- Multi-session windowing

---

## Design Principles

1. **Physicalism**: The terminal is a physical device with immutable boundaries
2. **Perception**: No action without perception - agent sees what user sees
3. **Metabolism**: Energy consumption incentivizes minimal UI design
4. **Constraints**: Hard limits drive creativity and performance

---

## References

- [TML Specification](./INTERACTION_SPEC.md)
- [Core Types](./core.d.ts)
- [TML Types](./tml.d.ts)
- [Constants](./constants.ts)
