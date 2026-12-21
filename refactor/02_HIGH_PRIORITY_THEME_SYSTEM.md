# HIGH PRIORITY: Unify Theme System

## Current Issues

**Problems Identified**:
- Theme colors defined in 4+ different places:
  - `tailwind.config.js` (primary source)
  - `lib/constants.ts` (legacy colors)
  - `app/customer/home/page.tsx` (inline theme state)
  - `components/RootLayoutClient.tsx` (hardcoded colors)
  - Multiple components with hardcoded color strings
- Inconsistent color usage between dark/light themes
- No centralized theme context
- Inline styles mixed with Tailwind classes
- CSS variables not fully utilized

**Current Color Definitions**:

```javascript
// tailwind.config.js
colors: {
  primary: '#F1EAB1',
  secondary: '#E34727',
  accent: '#000000',
  // ... shades
}

// lib/constants.ts (OUTDATED)
export const COLORS = {
  primary: '#013328',
  secondary: '#CB8B65',
  // ...
}

// app/customer/home/page.tsx
const [colors, setColors] = useState({
  primary: '#D32F2F',
  secondary: '#F1EAB1',
  accent: '#000000'
})
```

**Impact**:
- Difficult to maintain consistent branding
- Theme changes require updates in multiple files
- Can't easily add dark mode support
- Performance overhead from inline styles

---

## Proposed Solution

### 1. Centralize Theme Configuration

**File**: `lib/theme/config.ts`

```typescript
export const themeConfig = {
  colors: {
    // Brand colors (from tailwind.config.js)
    primary: {
      DEFAULT: '#F1EAB1',
      50: '#fefcf5',
      100: '#fdf8e8',
      200: '#fbf1d1',
      300: '#f9eaba',
      400: '#f5e5a3',
      500: '#F1EAB1',
      600: '#edd08c',
      700: '#e8b667',
      800: '#e29c42',
      900: '#dc821d',
    },
    secondary: {
      DEFAULT: '#E34727',
      50: '#fef2f2',
      100: '#fde8e8',
      200: '#fbd5d5',
      300: '#f8b4b4',
      400: '#f87171',
      500: '#E34727',
      600: '#dc2626',
      700: '#b91c1c',
      800: '#991b1b',
      900: '#7f1d1d',
    },
    accent: {
      DEFAULT: '#000000',
      50: '#f7f7f7',
      100: '#e3e3e3',
      200: '#c8c8c8',
      300: '#a4a4a4',
      400: '#818181',
      500: '#666666',
      600: '#515151',
      700: '#434343',
      800: '#383838',
      900: '#000000',
    },
    // Layout-specific backgrounds
    customer: {
      gradient: {
        from: '#8B0000',
        via: '#B22222',
        to: '#DC143C',
      },
    },
    dashboard: {
      dark: '#0f172a',
    },
  },
  spacing: {
    // Consistent spacing scale
    xs: '0.5rem',  // 8px
    sm: '1rem',    // 16px
    md: '1.5rem',  // 24px
    lg: '2rem',    // 32px
    xl: '3rem',    // 48px
    '2xl': '4rem', // 64px
  },
  typography: {
    fontFamily: {
      primary: ['Montserrat', 'sans-serif'],
      display: ['Montserrat', 'sans-serif'],
    },
    fontSize: {
      xs: '0.75rem',   // 12px
      sm: '0.875rem',  // 14px
      base: '1rem',    // 16px
      lg: '1.125rem',  // 18px
      xl: '1.25rem',   // 20px
      '2xl': '1.5rem', // 24px
      '3xl': '1.875rem', // 30px
      '4xl': '2.25rem',  // 36px
      '5xl': '3rem',     // 48px
    },
    fontWeight: {
      normal: 400,
      medium: 600,
      bold: 700,
      black: 800,
    },
  },
  borderRadius: {
    sm: '0.25rem',  // 4px
    md: '0.5rem',   // 8px
    lg: '0.75rem',  // 12px
    xl: '1rem',     // 16px
    '2xl': '1.5rem', // 24px
    full: '9999px',
  },
  shadows: {
    sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
    md: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
    lg: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
    xl: '0 20px 25px -5px rgb(0 0 0 / 0.1)',
    '2xl': '0 25px 50px -12px rgb(0 0 0 / 0.25)',
  },
  zIndex: {
    base: 0,
    dropdown: 10,
    sticky: 20,
    fixed: 30,
    modalBackdrop: 40,
    modal: 50,
    popover: 60,
    tooltip: 70,
  },
  breakpoints: {
    sm: '640px',
    md: '768px',
    lg: '1024px',
    xl: '1280px',
    '2xl': '1536px',
  },
  animations: {
    transition: {
      fast: '150ms',
      base: '300ms',
      slow: '500ms',
    },
    easing: {
      default: 'cubic-bezier(0.4, 0, 0.2, 1)',
      in: 'cubic-bezier(0.4, 0, 1, 1)',
      out: 'cubic-bezier(0, 0, 0.2, 1)',
      inOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
    },
  },
} as const

export type ThemeConfig = typeof themeConfig
```

---

### 2. Create Theme Context

**File**: `lib/theme/ThemeProvider.tsx`

```tsx
'use client'

import { createContext, useContext, useState, useEffect, ReactNode } from 'react'

type ThemeMode = 'light' | 'dark'

interface ThemeContextType {
  mode: ThemeMode
  toggleMode: () => void
  setMode: (mode: ThemeMode) => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('dark')
  const [mounted, setMounted] = useState(false)

  // Load saved theme preference
  useEffect(() => {
    setMounted(true)
    const savedMode = localStorage.getItem('theme-mode') as ThemeMode | null
    if (savedMode) {
      setModeState(savedMode)
    }
  }, [])

  // Save theme preference and apply to document
  const setMode = (newMode: ThemeMode) => {
    setModeState(newMode)
    localStorage.setItem('theme-mode', newMode)
    
    // Apply to document root
    if (newMode === 'dark') {
      document.documentElement.classList.add('dark')
    } else {
      document.documentElement.classList.remove('dark')
    }
  }

  const toggleMode = () => {
    setMode(mode === 'light' ? 'dark' : 'light')
  }

  // Don't render until mounted to avoid hydration mismatch
  if (!mounted) {
    return null
  }

  const value = {
    mode,
    toggleMode,
    setMode,
  }

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}
```

---

### 3. Create Theme Hook for Components

**File**: `lib/theme/useThemeColors.ts`

```typescript
import { useTheme } from './ThemeProvider'
import { themeConfig } from './config'

export function useThemeColors() {
  const { mode } = useTheme()
  const isDark = mode === 'dark'

  return {
    isDark,
    mode,
    // Text colors
    textPrimary: isDark ? 'text-white' : 'text-gray-900',
    textSecondary: isDark ? 'text-gray-400' : 'text-gray-600',
    textTertiary: isDark ? 'text-gray-500' : 'text-gray-500',
    
    // Background colors
    bgPrimary: isDark ? 'bg-gray-900' : 'bg-gray-50',
    bgSecondary: isDark ? 'bg-gray-800' : 'bg-white',
    bgTertiary: isDark ? 'bg-gray-700' : 'bg-gray-100',
    
    // Border colors
    borderPrimary: isDark ? 'border-gray-700' : 'border-gray-200',
    borderSecondary: isDark ? 'border-gray-600' : 'border-gray-300',
    
    // Card styles
    cardBg: isDark ? 'bg-gray-800' : 'bg-white',
    cardBorder: isDark ? 'border-gray-700' : 'border-gray-200',
    cardShadow: isDark ? '' : 'shadow-md',
    
    // Hover states
    hoverBg: isDark ? 'hover:bg-gray-700' : 'hover:bg-gray-100',
    
    // Brand colors (always the same)
    primary: themeConfig.colors.primary,
    secondary: themeConfig.colors.secondary,
    accent: themeConfig.colors.accent,
  }
}
```

---

### 4. Update Tailwind Config

**File**: `tailwind.config.js`

```javascript
const { themeConfig } = require('./lib/theme/config')

/** @type {import('tailwindcss').Config} */
module.exports = {
  // Enable dark mode
  darkMode: 'class',
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: themeConfig.colors,
      fontFamily: themeConfig.typography.fontFamily,
      spacing: themeConfig.spacing,
      borderRadius: themeConfig.borderRadius,
      boxShadow: themeConfig.shadows,
      zIndex: themeConfig.zIndex,
      screens: themeConfig.breakpoints,
      transitionDuration: themeConfig.animations.transition,
    },
  },
  plugins: [],
}
```

---

### 5. Update Root Layout

**File**: `app/layout.tsx`

```tsx
import type { Metadata } from 'next'
import './globals.css'
import { AuthProvider } from '@/lib/auth-context'
import { ThemeProvider } from '@/lib/theme/ThemeProvider'
import RootLayoutClient from '@/components/RootLayoutClient'

export const metadata: Metadata = {
  title: 'CAFFENIO - Order smart. Eat smart.',
  description: 'Authentic CAFFENIO ordering service',
  icons: {
    icon: '/518984502_17926357314087102_5401699308437446866_n.jpg',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        <meta name="theme-color" content="#8B0000" />
      </head>
      <body className="font-montserrat min-h-screen">
        <ThemeProvider>
          <AuthProvider>
            <RootLayoutClient>
              {children}
            </RootLayoutClient>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
```

---

### 6. Refactor Components to Use Theme System

**Before**: `components/owner/MenuManagement.tsx`

```tsx
export default function MenuManagement({ isDarkTheme = true }: { isDarkTheme?: boolean }) {
  // Theme colors scattered throughout
  const bgColor = isDarkTheme ? 'bg-gray-900' : 'bg-gray-50'
  const textPrimary = isDarkTheme ? 'text-white' : 'text-gray-900'
  const textSecondary = isDarkTheme ? 'text-gray-400' : 'text-gray-600'
  const cardBg = isDarkTheme ? 'bg-gray-800' : 'bg-white'
  const cardBorder = isDarkTheme ? 'border-gray-700' : 'border-gray-200'
  const cardShadow = isDarkTheme ? '' : 'shadow-md'
  
  // ... component code
}
```

**After**: `components/owner/MenuManagement.tsx`

```tsx
import { useThemeColors } from '@/lib/theme/useThemeColors'

export default function MenuManagement() {
  const theme = useThemeColors()
  
  // Clean, centralized theme access
  return (
    <div className={theme.bgPrimary}>
      <div className={`${theme.cardBg} ${theme.cardBorder} ${theme.cardShadow}`}>
        <h3 className={theme.textPrimary}>Menu Items</h3>
        <p className={theme.textSecondary}>Manage your menu</p>
      </div>
    </div>
  )
}
```

---

### 7. Remove Deprecated Color Constants

**File**: `lib/constants.ts`

```typescript
// BEFORE:
export const COLORS = {
  primary: '#013328',
  secondary: '#CB8B65',
  background: '#013328',
  text: '#000000',
  navy: '#013328',
  cream: '#CB8B65',
} as const

// AFTER (remove this - use theme system instead):
// DEPRECATED: Use import { themeConfig } from '@/lib/theme/config' instead
```

---

### 8. Refactor Customer Home Page

**Before**: `app/customer/home/page.tsx`

```tsx
export default function CustomerHome() {
  const [colors, setColors] = useState({
    primary: '#D32F2F',
    secondary: '#F1EAB1',
    accent: '#000000'
  })

  useEffect(() => {
    const savedColors = localStorage.getItem('themeColors')
    if (savedColors) {
      try {
        const parsedColors = JSON.parse(savedColors)
        setColors(parsedColors)
        document.documentElement.style.setProperty('--color-primary', parsedColors.primary)
        // ...
      } catch (error) {
        console.error('Error parsing theme colors:', error)
      }
    }
  }, [])

  return (
    <>
      <style jsx>{`
        .dynamic-bg-primary { background-color: ${colors.primary}; }
        .dynamic-text-secondary { color: ${colors.secondary}; }
        // ... more inline styles
      `}</style>
      <div className="dynamic-bg-primary">...</div>
    </>
  )
}
```

**After**: `app/customer/home/page.tsx`

```tsx
import { themeConfig } from '@/lib/theme/config'

export default function CustomerHome() {
  const colors = themeConfig.colors
  
  return (
    <div className="min-h-screen flex flex-col justify-center bg-gradient-to-br from-[#8B0000] via-[#B22222] to-[#DC143C] relative overflow-hidden">
      {/* Grid Background */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-40"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(241, 234, 177, 0.5) 3px, transparent 3px),
            linear-gradient(to bottom, rgba(241, 234, 177, 0.5) 3px, transparent 3px)
          `,
          backgroundSize: '65px 65px',
        }}
      />
      
      <div className="container mx-auto px-6 py-12 relative z-10">
        <h1 className="text-7xl md:text-8xl lg:text-9xl font-black tracking-tight mb-4 text-primary drop-shadow-lg">
          CAFFENIO
        </h1>
        <Link
          href="/customer/menu"
          className="inline-block px-12 py-4 rounded-xl font-bold text-xl uppercase tracking-widest bg-secondary text-primary hover:scale-105 transition-all duration-300 shadow-lg"
        >
          Order Now
        </Link>
      </div>
    </div>
  )
}
```

---

## Migration Guide

### Step 1: Create Theme Files (No Breaking Changes)
1. Create `lib/theme/config.ts`
2. Create `lib/theme/ThemeProvider.tsx`
3. Create `lib/theme/useThemeColors.ts`

### Step 2: Update Root Layout
1. Wrap app with `ThemeProvider` in `app/layout.tsx`
2. Test that app still works

### Step 3: Update Tailwind Config
1. Import theme config
2. Update extends section
3. Run `npm run build` to verify

### Step 4: Refactor Components (Gradual)
**Priority Order**:
1. Dashboard components (MenuManagement, OrdersManagement)
2. Customer components (MenuDisplay)
3. Layout components
4. Page components

**Refactor Pattern** for each component:
```tsx
// 1. Remove prop: { isDarkTheme = true }
// 2. Add hook: const theme = useThemeColors()
// 3. Replace: const bgColor = isDarkTheme ? 'bg-gray-900' : 'bg-gray-50'
//    With: theme.bgPrimary
// 4. Test component in both light and dark modes
```

### Step 5: Remove Legacy Code
1. Remove `COLORS` from `lib/constants.ts`
2. Remove inline theme state from customer home
3. Remove hardcoded colors from RootLayoutClient

---

## Benefits

✅ **Single Source of Truth**: All theme values in one config file
✅ **Type Safety**: TypeScript ensures correct usage
✅ **Consistency**: Same colors across all components
✅ **Maintainability**: Update once, apply everywhere
✅ **Dark Mode Ready**: Built-in light/dark mode support
✅ **Performance**: No inline styles, better CSS optimization
✅ **Scalability**: Easy to add new themes or customize

---

## Breaking Changes

**Risk Level**: LOW

**Potential Issues**:
- Components expecting `isDarkTheme` prop will need refactoring
- LocalStorage key for theme changes from `themeColors` to `theme-mode`
- Removed `COLORS` constant from `lib/constants.ts`

**Mitigation**:
- Keep `isDarkTheme` prop support during migration period
- Add backward compatibility wrapper if needed
- Update gradually, one component at a time

---

## Implementation Checklist

- [ ] Create `lib/theme/config.ts`
- [ ] Create `lib/theme/ThemeProvider.tsx`
- [ ] Create `lib/theme/useThemeColors.ts`
- [ ] Update `app/layout.tsx` with ThemeProvider
- [ ] Update `tailwind.config.js`
- [ ] Refactor MenuManagement component
- [ ] Refactor OrdersManagement component
- [ ] Refactor MenuDisplay component
- [ ] Refactor customer home page
- [ ] Remove deprecated COLORS constant
- [ ] Update documentation
- [ ] Test all components in both themes

**Estimated Effort**: 3-4 days
**Risk**: LOW (gradual migration, backward compatible during transition)
