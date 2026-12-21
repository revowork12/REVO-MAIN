# MEDIUM PRIORITY: Centralize UI Constants

## Current Issues

**Problems Identified**:
- Magic numbers scattered throughout components
- Breakpoints hardcoded in multiple places
- Z-index values not coordinated
- Transition durations inconsistent
- Animation timings vary across components

**Examples**:

```tsx
// Scattered magic numbers:
<div className="px-6 py-3">  // What do these values mean?
<div style={{ zIndex: 50 }}>  // Why 50?
<div style={{ transitionDuration: '300ms' }}>  // Why 300ms?

// Hardcoded breakpoints:
const isMobile = window.innerWidth < 768  // Magic number

// Inconsistent z-indexes:
// Modal: z-50
// Toast: z-50  // ❌ Conflict!
// Dropdown: z-40
```

**Impact**:
- Inconsistent spacing and sizing
- Z-index conflicts causing UI bugs
- Difficult to maintain responsive design
- Animation timing feels inconsistent

---

## Proposed Solution

### 1. Create Centralized Constants File

**File**: `lib/constants/ui.ts`

```typescript
/**
 * UI Constants for REVOXZECHAI
 * 
 * Centralized source of truth for all UI-related constants including
 * spacing, breakpoints, z-indexes, animations, and sizing values.
 */

// =============================================================================
// SPACING & SIZING
// =============================================================================

export const SPACING = {
  // Base spacing scale (matches Tailwind)
  0: '0',
  0.5: '0.125rem',  // 2px
  1: '0.25rem',     // 4px
  1.5: '0.375rem',  // 6px
  2: '0.5rem',      // 8px
  2.5: '0.625rem',  // 10px
  3: '0.75rem',     // 12px
  3.5: '0.875rem',  // 14px
  4: '1rem',        // 16px
  5: '1.25rem',     // 20px
  6: '1.5rem',      // 24px
  7: '1.75rem',     // 28px
  8: '2rem',        // 32px
  9: '2.25rem',     // 36px
  10: '2.5rem',     // 40px
  11: '2.75rem',    // 44px
  12: '3rem',       // 48px
  14: '3.5rem',     // 56px
  16: '4rem',       // 64px
  20: '5rem',       // 80px
  24: '6rem',       // 96px
  28: '7rem',       // 112px
  32: '8rem',       // 128px
  
  // Semantic spacing
  xs: '0.5rem',     // 8px
  sm: '1rem',       // 16px
  md: '1.5rem',     // 24px
  lg: '2rem',       // 32px
  xl: '3rem',       // 48px
  '2xl': '4rem',    // 64px
  '3xl': '6rem',    // 96px
} as const

export const CONTAINER_SIZES = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1536px',
  full: '100%',
} as const

export const ICON_SIZES = {
  xs: 12,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
  '2xl': 48,
} as const

export const BUTTON_HEIGHTS = {
  sm: '32px',
  md: '40px',
  lg: '48px',
  xl: '56px',
} as const

export const INPUT_HEIGHTS = {
  sm: '36px',
  md: '44px',
  lg: '52px',
} as const

// =============================================================================
// BREAKPOINTS
// =============================================================================

export const BREAKPOINTS = {
  xs: 0,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1536,
} as const

export const BREAKPOINT_QUERIES = {
  xs: `(min-width: ${BREAKPOINTS.xs}px)`,
  sm: `(min-width: ${BREAKPOINTS.sm}px)`,
  md: `(min-width: ${BREAKPOINTS.md}px)`,
  lg: `(min-width: ${BREAKPOINTS.lg}px)`,
  xl: `(min-width: ${BREAKPOINTS.xl}px)`,
  '2xl': `(min-width: ${BREAKPOINTS['2xl']}px)`,
} as const

// =============================================================================
// Z-INDEX LAYERS
// =============================================================================

export const Z_INDEX = {
  // Base layers
  base: 0,
  below: -1,
  
  // Content layers
  content: 1,
  elevated: 10,
  
  // Navigation
  header: 20,
  sidebar: 20,
  
  // Overlays
  dropdown: 30,
  sticky: 35,
  overlay: 40,
  
  // Modals & Dialogs
  modalBackdrop: 50,
  modal: 60,
  
  // Notifications
  toast: 70,
  notification: 70,
  
  // Tooltips & Popovers
  tooltip: 80,
  popover: 80,
  
  // Top-level (should be used sparingly)
  topLevel: 90,
  max: 99,
} as const

// =============================================================================
// ANIMATIONS & TRANSITIONS
// =============================================================================

export const TRANSITIONS = {
  // Durations (in milliseconds)
  duration: {
    instant: 0,
    fastest: 100,
    fast: 150,
    normal: 200,
    moderate: 300,
    slow: 500,
    slowest: 700,
  },
  
  // Easing functions
  easing: {
    linear: 'linear',
    easeIn: 'cubic-bezier(0.4, 0, 1, 1)',
    easeOut: 'cubic-bezier(0, 0, 0.2, 1)',
    easeInOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
    sharp: 'cubic-bezier(0.4, 0, 0.6, 1)',
    spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  },
  
  // Common transition properties
  properties: {
    all: 'all',
    colors: 'background-color, border-color, color, fill, stroke',
    opacity: 'opacity',
    shadow: 'box-shadow',
    transform: 'transform',
  },
} as const

export const ANIMATION_VARIANTS = {
  // Fade animations
  fadeIn: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
  },
  
  // Scale animations
  scaleIn: {
    initial: { opacity: 0, scale: 0.9 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.9 },
  },
  
  // Slide animations
  slideUp: {
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: 20 },
  },
  slideDown: {
    initial: { opacity: 0, y: -20 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -20 },
  },
  slideLeft: {
    initial: { opacity: 0, x: 20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: 20 },
  },
  slideRight: {
    initial: { opacity: 0, x: -20 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -20 },
  },
} as const

// =============================================================================
// BORDER RADIUS
// =============================================================================

export const BORDER_RADIUS = {
  none: '0',
  sm: '0.25rem',    // 4px
  base: '0.5rem',   // 8px
  md: '0.75rem',    // 12px
  lg: '1rem',       // 16px
  xl: '1.5rem',     // 24px
  '2xl': '2rem',    // 32px
  '3xl': '3rem',    // 48px
  full: '9999px',
  
  // Component-specific
  button: '0.5rem',
  card: '0.75rem',
  input: '0.5rem',
  modal: '1rem',
} as const

// =============================================================================
// SHADOWS
// =============================================================================

export const SHADOWS = {
  none: 'none',
  xs: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  sm: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
  base: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
  md: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
  lg: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
  xl: '0 25px 50px -12px rgb(0 0 0 / 0.25)',
  '2xl': '0 30px 60px -15px rgb(0 0 0 / 0.3)',
  inner: 'inset 0 2px 4px 0 rgb(0 0 0 / 0.05)',
} as const

// =============================================================================
// TYPOGRAPHY
// =============================================================================

export const FONT_SIZES = {
  xs: '0.75rem',      // 12px
  sm: '0.875rem',     // 14px
  base: '1rem',       // 16px
  lg: '1.125rem',     // 18px
  xl: '1.25rem',      // 20px
  '2xl': '1.5rem',    // 24px
  '3xl': '1.875rem',  // 30px
  '4xl': '2.25rem',   // 36px
  '5xl': '3rem',      // 48px
  '6xl': '3.75rem',   // 60px
  '7xl': '4.5rem',    // 72px
  '8xl': '6rem',      // 96px
  '9xl': '8rem',      // 128px
} as const

export const FONT_WEIGHTS = {
  thin: 100,
  extralight: 200,
  light: 300,
  normal: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
  black: 900,
} as const

export const LINE_HEIGHTS = {
  none: 1,
  tight: 1.25,
  snug: 1.375,
  normal: 1.5,
  relaxed: 1.625,
  loose: 2,
} as const

export const LETTER_SPACING = {
  tighter: '-0.05em',
  tight: '-0.025em',
  normal: '0',
  wide: '0.025em',
  wider: '0.05em',
  widest: '0.1em',
} as const

// =============================================================================
// OPACITY
// =============================================================================

export const OPACITY = {
  0: '0',
  5: '0.05',
  10: '0.1',
  20: '0.2',
  25: '0.25',
  30: '0.3',
  40: '0.4',
  50: '0.5',
  60: '0.6',
  70: '0.7',
  75: '0.75',
  80: '0.8',
  90: '0.9',
  95: '0.95',
  100: '1',
} as const

// =============================================================================
// COMPONENT-SPECIFIC CONSTANTS
// =============================================================================

export const NAVBAR_HEIGHT = 64
export const SIDEBAR_WIDTH = 256
export const FOOTER_HEIGHT = 80
export const MOBILE_MENU_WIDTH = 280

export const MODAL_SIZES = {
  sm: '400px',
  md: '600px',
  lg: '800px',
  xl: '1000px',
  full: '100%',
} as const

export const TOAST_DURATION = {
  short: 2000,
  normal: 3000,
  long: 5000,
  persistent: Infinity,
} as const

export const DEBOUNCE_DELAYS = {
  search: 300,
  input: 500,
  scroll: 150,
  resize: 200,
} as const

// =============================================================================
// GRID SYSTEM
// =============================================================================

export const GRID_COLUMNS = {
  default: 12,
  mobile: 4,
  tablet: 8,
  desktop: 12,
} as const

export const GRID_GAPS = {
  xs: '0.5rem',
  sm: '1rem',
  md: '1.5rem',
  lg: '2rem',
  xl: '3rem',
} as const

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * Check if viewport matches a breakpoint
 */
export function isBreakpoint(breakpoint: keyof typeof BREAKPOINTS): boolean {
  if (typeof window === 'undefined') return false
  return window.innerWidth >= BREAKPOINTS[breakpoint]
}

/**
 * Get responsive value based on current viewport
 */
export function getResponsiveValue<T>(
  values: Partial<Record<keyof typeof BREAKPOINTS, T>>,
  fallback: T
): T {
  if (typeof window === 'undefined') return fallback
  
  const width = window.innerWidth
  const breakpointKeys = Object.keys(BREAKPOINTS) as Array<keyof typeof BREAKPOINTS>
  
  // Sort breakpoints from largest to smallest
  const sortedBreakpoints = breakpointKeys.sort(
    (a, b) => BREAKPOINTS[b] - BREAKPOINTS[a]
  )
  
  for (const bp of sortedBreakpoints) {
    if (width >= BREAKPOINTS[bp] && values[bp] !== undefined) {
      return values[bp]!
    }
  }
  
  return fallback
}

/**
 * Create transition string
 */
export function createTransition(
  property: string = 'all',
  duration: number = TRANSITIONS.duration.normal,
  easing: string = TRANSITIONS.easing.easeInOut
): string {
  return `${property} ${duration}ms ${easing}`
}

/**
 * Get z-index value safely
 */
export function getZIndex(layer: keyof typeof Z_INDEX): number {
  return Z_INDEX[layer]
}

// =============================================================================
// TYPE EXPORTS
// =============================================================================

export type Spacing = keyof typeof SPACING
export type Breakpoint = keyof typeof BREAKPOINTS
export type ZIndexLayer = keyof typeof Z_INDEX
export type TransitionDuration = keyof typeof TRANSITIONS.duration
export type TransitionEasing = keyof typeof TRANSITIONS.easing
export type BorderRadius = keyof typeof BORDER_RADIUS
export type Shadow = keyof typeof SHADOWS
export type FontSize = keyof typeof FONT_SIZES
export type FontWeight = keyof typeof FONT_WEIGHTS
```

---

### 2. Create Breakpoint Hook

**File**: `hooks/useBreakpoint.ts`

```typescript
'use client'

import { useState, useEffect } from 'react'
import { BREAKPOINTS, type Breakpoint } from '@/lib/constants/ui'

export function useBreakpoint() {
  const [currentBreakpoint, setCurrentBreakpoint] = useState<Breakpoint>('xl')

  useEffect(() => {
    const updateBreakpoint = () => {
      const width = window.innerWidth
      
      if (width >= BREAKPOINTS['2xl']) {
        setCurrentBreakpoint('2xl')
      } else if (width >= BREAKPOINTS.xl) {
        setCurrentBreakpoint('xl')
      } else if (width >= BREAKPOINTS.lg) {
        setCurrentBreakpoint('lg')
      } else if (width >= BREAKPOINTS.md) {
        setCurrentBreakpoint('md')
      } else if (width >= BREAKPOINTS.sm) {
        setCurrentBreakpoint('sm')
      } else {
        setCurrentBreakpoint('xs')
      }
    }

    updateBreakpoint()
    window.addEventListener('resize', updateBreakpoint)
    return () => window.removeEventListener('resize', updateBreakpoint)
  }, [])

  return {
    current: currentBreakpoint,
    isXs: currentBreakpoint === 'xs',
    isSm: currentBreakpoint === 'sm',
    isMd: currentBreakpoint === 'md',
    isLg: currentBreakpoint === 'lg',
    isXl: currentBreakpoint === 'xl',
    is2xl: currentBreakpoint === '2xl',
    isMobile: ['xs', 'sm'].includes(currentBreakpoint),
    isTablet: ['md'].includes(currentBreakpoint),
    isDesktop: ['lg', 'xl', '2xl'].includes(currentBreakpoint),
  }
}
```

**Usage**:
```tsx
import { useBreakpoint } from '@/hooks/useBreakpoint'

export default function MyComponent() {
  const bp = useBreakpoint()

  return (
    <div>
      {bp.isMobile && <MobileView />}
      {bp.isDesktop && <DesktopView />}
    </div>
  )
}
```

---

### 3. Create Media Query Hook

**File**: `hooks/useMediaQuery.ts`

```typescript
'use client'

import { useState, useEffect } from 'react'

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false)

  useEffect(() => {
    const mediaQuery = window.matchMedia(query)
    setMatches(mediaQuery.matches)

    const handler = (event: MediaQueryListEvent) => {
      setMatches(event.matches)
    }

    // Modern browsers
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handler)
      return () => mediaQuery.removeEventListener('change', handler)
    }
    // Legacy browsers
    else {
      mediaQuery.addListener(handler)
      return () => mediaQuery.removeListener(handler)
    }
  }, [query])

  return matches
}
```

**Usage**:
```tsx
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { BREAKPOINT_QUERIES } from '@/lib/constants/ui'

export default function MyComponent() {
  const isMobile = useMediaQuery(`(max-width: 768px)`)
  const isLargeScreen = useMediaQuery(BREAKPOINT_QUERIES.lg)

  return (
    <div>
      {isMobile ? <MobileLayout /> : <DesktopLayout />}
    </div>
  )
}
```

---

### 4. Update Components to Use Constants

#### Before (Toast Component):

```tsx
export default function Toast({ message, type, onClose, duration = 3000 }: ToastProps) {
  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 pointer-events-none">
      <div className={`${bgColor} text-white px-8 py-4 rounded-lg shadow-2xl`}>
        {message}
      </div>
    </div>
  )
}
```

#### After:

```tsx
import { Z_INDEX, SPACING, BORDER_RADIUS, TOAST_DURATION } from '@/lib/constants/ui'

export default function Toast({ 
  message, 
  type, 
  onClose, 
  duration = TOAST_DURATION.normal 
}: ToastProps) {
  return (
    <div 
      className="fixed inset-0 flex items-center justify-center pointer-events-none"
      style={{ zIndex: Z_INDEX.toast }}
    >
      <div 
        className={`${bgColor} text-white shadow-2xl pointer-events-auto`}
        style={{
          padding: `${SPACING[4]} ${SPACING[8]}`,
          borderRadius: BORDER_RADIUS.lg,
        }}
      >
        {message}
      </div>
    </div>
  )
}
```

#### Before (Modal Component):

```tsx
<div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
  <div className="bg-white rounded-lg shadow-2xl p-6 max-w-md">
    {children}
  </div>
</div>
```

#### After:

```tsx
import { Z_INDEX, MODAL_SIZES, OPACITY } from '@/lib/constants/ui'

<div 
  className="fixed inset-0 bg-black flex items-center justify-center"
  style={{ 
    zIndex: Z_INDEX.modalBackdrop,
    opacity: OPACITY[50],
  }}
>
  <div 
    className="bg-white rounded-lg shadow-2xl p-6"
    style={{ 
      zIndex: Z_INDEX.modal,
      maxWidth: MODAL_SIZES.md,
    }}
  >
    {children}
  </div>
</div>
```

---

### 5. Create CSS Variables Integration

**File**: `app/globals.css` (add to existing file)

```css
@layer base {
  :root {
    /* Z-Index layers */
    --z-base: 0;
    --z-elevated: 10;
    --z-header: 20;
    --z-dropdown: 30;
    --z-sticky: 35;
    --z-overlay: 40;
    --z-modal-backdrop: 50;
    --z-modal: 60;
    --z-toast: 70;
    --z-tooltip: 80;
    --z-max: 99;
    
    /* Transitions */
    --transition-fast: 150ms;
    --transition-normal: 200ms;
    --transition-slow: 500ms;
    
    /* Spacing */
    --spacing-xs: 0.5rem;
    --spacing-sm: 1rem;
    --spacing-md: 1.5rem;
    --spacing-lg: 2rem;
    --spacing-xl: 3rem;
    
    /* Border Radius */
    --radius-sm: 0.25rem;
    --radius-base: 0.5rem;
    --radius-md: 0.75rem;
    --radius-lg: 1rem;
    --radius-xl: 1.5rem;
    
    /* Component Heights */
    --navbar-height: 64px;
    --sidebar-width: 256px;
    --footer-height: 80px;
  }
}

/* Utility classes using constants */
.z-dropdown { z-index: var(--z-dropdown); }
.z-modal-backdrop { z-index: var(--z-modal-backdrop); }
.z-modal { z-index: var(--z-modal); }
.z-toast { z-index: var(--z-toast); }
.z-tooltip { z-index: var(--z-tooltip); }
```

---

### 6. Update Tailwind Config

**File**: `tailwind.config.js`

```javascript
const { BREAKPOINTS, Z_INDEX, TRANSITIONS, SPACING } = require('./lib/constants/ui')

module.exports = {
  theme: {
    extend: {
      zIndex: Z_INDEX,
      transitionDuration: Object.fromEntries(
        Object.entries(TRANSITIONS.duration).map(([key, value]) => [key, `${value}ms`])
      ),
      transitionTimingFunction: TRANSITIONS.easing,
      spacing: SPACING,
      screens: Object.fromEntries(
        Object.entries(BREAKPOINTS).map(([key, value]) => [key, `${value}px`])
      ),
    },
  },
}
```

---

## Usage Examples

### Example 1: Consistent Z-Index

```tsx
import { Z_INDEX } from '@/lib/constants/ui'

// Modal backdrop
<div style={{ zIndex: Z_INDEX.modalBackdrop }}>...</div>

// Modal content
<div style={{ zIndex: Z_INDEX.modal }}>...</div>

// Toast notification
<div style={{ zIndex: Z_INDEX.toast }}>...</div>
```

### Example 2: Responsive Breakpoints

```tsx
import { useBreakpoint } from '@/hooks/useBreakpoint'

export default function ResponsiveComponent() {
  const { isMobile, isDesktop } = useBreakpoint()

  return (
    <div>
      {isMobile && <MobileMenu />}
      {isDesktop && <DesktopMenu />}
    </div>
  )
}
```

### Example 3: Consistent Transitions

```tsx
import { TRANSITIONS, createTransition } from '@/lib/constants/ui'

<button
  style={{
    transition: createTransition('all', TRANSITIONS.duration.normal, TRANSITIONS.easing.easeInOut)
  }}
>
  Hover me
</button>
```

### Example 4: Semantic Spacing

```tsx
import { SPACING } from '@/lib/constants/ui'

<div 
  style={{ 
    padding: SPACING.md,
    margin: `${SPACING.lg} 0`,
    gap: SPACING.sm,
  }}
>
  Content
</div>
```

---

## Migration Strategy

### Phase 1: Create Constants (No Breaking Changes)
1. Create `lib/constants/ui.ts`
2. Create breakpoint hooks
3. Update `globals.css` with CSS variables
4. Update `tailwind.config.js`

### Phase 2: Update New Code
1. Use constants in all new components
2. Use hooks for responsive logic
3. Reference z-index values from constants

### Phase 3: Refactor Existing Components (Gradual)
**Replace patterns like**:
- `z-50` → `style={{ zIndex: Z_INDEX.modal }}`
- `window.innerWidth < 768` → `useBreakpoint().isMobile`
- `300ms` → `TRANSITIONS.duration.normal`
- Magic numbers → Named constants

### Phase 4: Document
1. Create usage guide
2. Update component documentation
3. Add examples to Storybook (if applicable)

---

## Benefits

✅ **Consistency**: Same values used everywhere
✅ **Maintainability**: Change once, apply everywhere
✅ **Type Safety**: TypeScript ensures correct usage
✅ **No Conflicts**: Z-index coordination prevents bugs
✅ **Readability**: Named constants are self-documenting
✅ **Responsive**: Centralized breakpoint management
✅ **Performance**: CSS variables for runtime changes

---

## Breaking Changes

**Risk Level**: VERY LOW

**Potential Issues**:
- Components with hardcoded values will continue to work
- Gradual migration required

**Mitigation**:
- All changes are additive
- No existing code breaks
- Migrate gradually over time

---

## Implementation Checklist

- [ ] Create `lib/constants/ui.ts`
- [ ] Create `hooks/useBreakpoint.ts`
- [ ] Create `hooks/useMediaQuery.ts`
- [ ] Update `app/globals.css` with CSS variables
- [ ] Update `tailwind.config.js`
- [ ] Update Toast component to use constants
- [ ] Update ConfirmModal component to use constants
- [ ] Update all modal/overlay components with proper z-index
- [ ] Replace hardcoded breakpoints with hooks
- [ ] Replace magic numbers with named constants
- [ ] Document usage patterns
- [ ] Create migration guide

**Estimated Effort**: 1-2 days
**Risk**: VERY LOW (additive changes only)
