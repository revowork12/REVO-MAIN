# MEDIUM PRIORITY: Refactor Layout Components

## Current Issues

**Problems Identified**:
- Layout components have hardcoded styles and colors
- Background gradients defined inline with `style` prop
- Duplicate gradient patterns across customer pages
- No reusable layout wrapper components
- Meta theme colors hardcoded in multiple places

**Current Implementation**:

```tsx
// app/customer/layout.tsx
export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div 
      className="min-h-screen relative"
      style={{
        background: 'linear-gradient(135deg, #8B0000 0%, #B22222 50%, #DC143C 100%)',
        backgroundAttachment: 'fixed'
      }}
    >
      <div 
        className="fixed inset-0 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px)
          `,
          backgroundSize: '50px 50px',
          zIndex: 0
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  )
}

// app/dashboard/layout.tsx
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div 
      className="min-h-screen"
      style={{
        backgroundColor: '#0f172a',
        backgroundAttachment: 'fixed'
      }}
    >
      {children}
    </div>
  )
}
```

**Impact**:
- Difficult to maintain consistent styling
- Inline styles bypass Tailwind optimization
- Can't leverage theme system
- Pattern repetition

---

## Proposed Solution

### 1. Create Base Layout Component

**File**: `components/layouts/BaseLayout.tsx`

```tsx
'use client'

import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface BaseLayoutProps {
  children: ReactNode
  className?: string
  background?: 'gradient' | 'solid' | 'dark' | 'light'
  showPattern?: boolean
  patternType?: 'grid' | 'dots' | 'none'
  fullHeight?: boolean
}

export default function BaseLayout({
  children,
  className,
  background = 'solid',
  showPattern = false,
  patternType = 'grid',
  fullHeight = true,
}: BaseLayoutProps) {
  const backgroundClasses = {
    gradient: 'bg-gradient-to-br from-[#8B0000] via-[#B22222] to-[#DC143C]',
    solid: 'bg-primary',
    dark: 'bg-gray-900',
    light: 'bg-gray-50',
  }

  const patternStyles = {
    grid: {
      backgroundImage: `
        linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px)
      `,
      backgroundSize: '50px 50px',
    },
    dots: {
      backgroundImage: 'radial-gradient(circle, rgba(255, 255, 255, 0.05) 1px, transparent 1px)',
      backgroundSize: '20px 20px',
    },
    none: {},
  }

  return (
    <div
      className={cn(
        'relative',
        fullHeight && 'min-h-screen',
        backgroundClasses[background],
        'bg-fixed',
        className
      )}
    >
      {/* Pattern Overlay */}
      {showPattern && patternType !== 'none' && (
        <div
          className="fixed inset-0 pointer-events-none opacity-40"
          style={patternStyles[patternType]}
        />
      )}

      {/* Content */}
      <div className="relative z-10">{children}</div>
    </div>
  )
}
```

---

### 2. Create Customer Layout Wrapper

**File**: `components/layouts/CustomerLayout.tsx`

```tsx
'use client'

import { ReactNode } from 'react'
import BaseLayout from './BaseLayout'
import { cn } from '@/lib/utils'

interface CustomerLayoutProps {
  children: ReactNode
  showHeader?: boolean
  showBackButton?: boolean
  className?: string
}

export default function CustomerLayout({
  children,
  showHeader = false,
  showBackButton = false,
  className,
}: CustomerLayoutProps) {
  return (
    <BaseLayout
      background="gradient"
      showPattern
      patternType="grid"
      className={className}
    >
      {showHeader && (
        <header className="sticky top-0 z-20 bg-black/20 backdrop-blur-md border-b border-white/10">
          <div className="container mx-auto px-4 py-4 flex items-center justify-between">
            {showBackButton && (
              <button
                onClick={() => window.history.back()}
                className="text-primary hover:text-primary-600 transition-colors"
              >
                ← Back
              </button>
            )}
            <h1 className="text-2xl font-bold text-primary">CAFFENIO</h1>
          </div>
        </header>
      )}
      
      <main className={cn('container mx-auto px-4 py-6', !showHeader && 'pt-0')}>
        {children}
      </main>
    </BaseLayout>
  )
}
```

---

### 3. Create Dashboard Layout Wrapper

**File**: `components/layouts/DashboardLayout.tsx`

```tsx
'use client'

import { ReactNode } from 'react'
import BaseLayout from './BaseLayout'
import { useTheme } from '@/lib/theme/ThemeProvider'
import { cn } from '@/lib/utils'

interface DashboardLayoutProps {
  children: ReactNode
  showSidebar?: boolean
  className?: string
}

export default function DashboardLayout({
  children,
  showSidebar = false,
  className,
}: DashboardLayoutProps) {
  const { mode } = useTheme()

  return (
    <BaseLayout
      background={mode === 'dark' ? 'dark' : 'light'}
      showPattern={false}
      className={className}
    >
      {showSidebar ? (
        <div className="flex min-h-screen">
          {/* Sidebar placeholder - can be expanded later */}
          <aside className={cn(
            'w-64 border-r',
            mode === 'dark' ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
          )}>
            {/* Sidebar content */}
          </aside>
          
          <main className="flex-1">{children}</main>
        </div>
      ) : (
        <main>{children}</main>
      )}
    </BaseLayout>
  )
}
```

---

### 4. Update Customer Layout

**File**: `app/customer/layout.tsx`

**Before**:
```tsx
export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div 
      className="min-h-screen relative"
      style={{
        background: 'linear-gradient(135deg, #8B0000 0%, #B22222 50%, #DC143C 100%)',
        backgroundAttachment: 'fixed'
      }}
    >
      <div 
        className="fixed inset-0 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px)
          `,
          backgroundSize: '50px 50px',
          zIndex: 0
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  )
}
```

**After**:
```tsx
import CustomerLayout from '@/components/layouts/CustomerLayout'

export default function CustomerLayoutWrapper({ 
  children 
}: { 
  children: React.ReactNode 
}) {
  return <CustomerLayout>{children}</CustomerLayout>
}
```

---

### 5. Update Dashboard Layout

**File**: `app/dashboard/layout.tsx`

**Before**:
```tsx
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div 
      className="min-h-screen"
      style={{
        backgroundColor: '#0f172a',
        backgroundAttachment: 'fixed'
      }}
    >
      {children}
    </div>
  )
}
```

**After**:
```tsx
import DashboardLayout from '@/components/layouts/DashboardLayout'

export default function DashboardLayoutWrapper({ 
  children 
}: { 
  children: React.ReactNode 
}) {
  return <DashboardLayout>{children}</DashboardLayout>
}
```

---

### 6. Create Centered Container Component

**File**: `components/layouts/Container.tsx`

```tsx
import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface ContainerProps {
  children: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full'
  className?: string
  padding?: boolean
}

const sizeClasses = {
  sm: 'max-w-2xl',
  md: 'max-w-4xl',
  lg: 'max-w-6xl',
  xl: 'max-w-7xl',
  full: 'max-w-full',
}

export default function Container({
  children,
  size = 'xl',
  className,
  padding = true,
}: ContainerProps) {
  return (
    <div
      className={cn(
        'mx-auto w-full',
        sizeClasses[size],
        padding && 'px-4 sm:px-6 lg:px-8',
        className
      )}
    >
      {children}
    </div>
  )
}
```

**Usage**:
```tsx
import Container from '@/components/layouts/Container'

export default function SomePage() {
  return (
    <Container size="lg">
      <h1>Page Content</h1>
    </Container>
  )
}
```

---

### 7. Create Page Header Component

**File**: `components/layouts/PageHeader.tsx`

```tsx
'use client'

import { ReactNode } from 'react'
import { useThemeColors } from '@/lib/theme/useThemeColors'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: string
  description?: string
  actions?: ReactNode
  backButton?: boolean
  className?: string
}

export default function PageHeader({
  title,
  description,
  actions,
  backButton = false,
  className,
}: PageHeaderProps) {
  const theme = useThemeColors()

  return (
    <div className={cn('mb-6 sm:mb-8', className)}>
      {backButton && (
        <button
          onClick={() => window.history.back()}
          className={cn(
            'mb-4 flex items-center gap-2 transition-colors',
            theme.textSecondary,
            theme.hoverBg,
            'px-3 py-2 rounded-lg'
          )}
        >
          ← Back
        </button>
      )}
      
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className={cn('text-3xl font-bold', theme.textPrimary)}>
            {title}
          </h1>
          {description && (
            <p className={cn('mt-2', theme.textSecondary)}>
              {description}
            </p>
          )}
        </div>
        
        {actions && (
          <div className="flex items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </div>
  )
}
```

**Usage**:
```tsx
import PageHeader from '@/components/layouts/PageHeader'
import Button from '@/components/ui/Button'

export default function MenuManagementPage() {
  return (
    <>
      <PageHeader
        title="Menu Management"
        description="Manage your menu items and categories"
        actions={
          <Button onClick={() => setShowAddForm(true)}>
            Add New Item
          </Button>
        }
      />
      {/* Page content */}
    </>
  )
}
```

---

### 8. Create Section Component

**File**: `components/layouts/Section.tsx`

```tsx
import { ReactNode } from 'react'
import { useThemeColors } from '@/lib/theme/useThemeColors'
import { cn } from '@/lib/utils'

interface SectionProps {
  children: ReactNode
  title?: string
  description?: string
  className?: string
  noPadding?: boolean
}

export default function Section({
  children,
  title,
  description,
  className,
  noPadding = false,
}: SectionProps) {
  const theme = useThemeColors()

  return (
    <section className={cn(!noPadding && 'py-6 sm:py-8', className)}>
      {(title || description) && (
        <div className="mb-4">
          {title && (
            <h2 className={cn('text-2xl font-bold mb-2', theme.textPrimary)}>
              {title}
            </h2>
          )}
          {description && (
            <p className={theme.textSecondary}>{description}</p>
          )}
        </div>
      )}
      {children}
    </section>
  )
}
```

---

### 9. Create Grid Layout Component

**File**: `components/layouts/Grid.tsx`

```tsx
import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface GridProps {
  children: ReactNode
  cols?: 1 | 2 | 3 | 4 | 6 | 12
  gap?: 'sm' | 'md' | 'lg'
  className?: string
}

const colsClasses = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  6: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6',
  12: 'grid-cols-12',
}

const gapClasses = {
  sm: 'gap-2',
  md: 'gap-4',
  lg: 'gap-6',
}

export default function Grid({
  children,
  cols = 3,
  gap = 'md',
  className,
}: GridProps) {
  return (
    <div className={cn('grid', colsClasses[cols], gapClasses[gap], className)}>
      {children}
    </div>
  )
}
```

**Usage**:
```tsx
import Grid from '@/components/layouts/Grid'
import Card from '@/components/ui/Card'

export default function MenuItems() {
  return (
    <Grid cols={3} gap="lg">
      {menuItems.map(item => (
        <Card key={item.id}>
          {/* Item content */}
        </Card>
      ))}
    </Grid>
  )
}
```

---

### 10. Update RootLayoutClient for Better Theme Detection

**File**: `components/RootLayoutClient.tsx`

**Before**:
```tsx
'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

export default function RootLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  
  useEffect(() => {
    if (pathname?.startsWith('/customer')) {
      document.body.style.backgroundColor = '#8B0000'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#8B0000')
    } else if (pathname?.startsWith('/dashboard') || pathname?.startsWith('/sales')) {
      document.body.style.backgroundColor = '#0f172a'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0f172a')
    } else {
      document.body.style.backgroundColor = '#F1EAB1'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#F1EAB1')
    }
  }, [pathname])
  
  return <>{children}</>
}
```

**After**:
```tsx
'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { themeConfig } from '@/lib/theme/config'

const routeThemes = {
  customer: {
    bg: '#8B0000',
    themeColor: '#8B0000',
  },
  dashboard: {
    bg: themeConfig.colors.dashboard.dark,
    themeColor: themeConfig.colors.dashboard.dark,
  },
  sales: {
    bg: themeConfig.colors.dashboard.dark,
    themeColor: themeConfig.colors.dashboard.dark,
  },
  default: {
    bg: themeConfig.colors.primary.DEFAULT,
    themeColor: themeConfig.colors.primary.DEFAULT,
  },
} as const

export default function RootLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  
  useEffect(() => {
    // Determine theme based on route
    let theme = routeThemes.default
    
    if (pathname?.startsWith('/customer')) {
      theme = routeThemes.customer
    } else if (pathname?.startsWith('/dashboard')) {
      theme = routeThemes.dashboard
    } else if (pathname?.startsWith('/sales')) {
      theme = routeThemes.sales
    }
    
    // Apply background
    document.body.style.backgroundColor = theme.bg
    
    // Update meta theme-color
    const metaThemeColor = document.querySelector('meta[name="theme-color"]')
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', theme.themeColor)
    }
  }, [pathname])
  
  return <>{children}</>
}
```

---

## Usage Examples

### Before and After Comparison

**Before** (app/customer/menu/page.tsx):
```tsx
export default function MenuPage() {
  return (
    <div className="min-h-screen px-4 py-6">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl font-bold text-white mb-6">Menu</h1>
        <MenuDisplay onOrderComplete={handleOrder} />
      </div>
    </div>
  )
}
```

**After**:
```tsx
import Container from '@/components/layouts/Container'
import PageHeader from '@/components/layouts/PageHeader'

export default function MenuPage() {
  return (
    <Container size="lg">
      <PageHeader
        title="Menu"
        description="Browse our delicious offerings"
      />
      <MenuDisplay onOrderComplete={handleOrder} />
    </Container>
  )
}
```

---

## Folder Structure

```
components/
├── layouts/
│   ├── BaseLayout.tsx         # Base layout with background options
│   ├── CustomerLayout.tsx     # Customer-specific wrapper
│   ├── DashboardLayout.tsx    # Dashboard-specific wrapper
│   ├── Container.tsx          # Centered container with max-width
│   ├── PageHeader.tsx         # Consistent page headers
│   ├── Section.tsx            # Page sections with titles
│   └── Grid.tsx               # Responsive grid system
├── ui/
│   ├── Button.tsx
│   ├── Card.tsx
│   └── ...
└── ...
```

---

## Migration Guide

### Phase 1: Create Layout Components (No Breaking Changes)
1. Create `components/layouts/` folder
2. Create all layout components
3. Test in isolation

### Phase 2: Update Layout Files
1. Update `app/customer/layout.tsx`
2. Update `app/dashboard/layout.tsx`
3. Update `app/sales/layout.tsx`
4. Test that layouts render correctly

### Phase 3: Update Pages (Gradual)
1. Start with new pages
2. Gradually update existing pages
3. Use Container, PageHeader, Section components

### Phase 4: Clean Up
1. Remove inline styles from RootLayoutClient
2. Verify all routes work correctly
3. Update documentation

---

## Benefits

✅ **Consistency**: Standardized layouts across the app
✅ **Maintainability**: Change layout in one place
✅ **Reusability**: Compose layouts from smaller components
✅ **Theme Integration**: Layouts use centralized theme
✅ **Performance**: Better CSS optimization without inline styles
✅ **Accessibility**: Can add a11y features in one place
✅ **Responsive**: Built-in responsive patterns

---

## Breaking Changes

**Risk Level**: VERY LOW

**Potential Issues**:
- Pages relying on specific layout structure may need updates
- Custom styling in pages may conflict with new layouts

**Mitigation**:
- Keep old layout structure during migration
- Update pages one at a time
- Thoroughly test each updated page

---

## Implementation Checklist

- [ ] Create `components/layouts/` folder
- [ ] Create BaseLayout component
- [ ] Create CustomerLayout component
- [ ] Create DashboardLayout component
- [ ] Create Container component
- [ ] Create PageHeader component
- [ ] Create Section component
- [ ] Create Grid component
- [ ] Update `app/customer/layout.tsx`
- [ ] Update `app/dashboard/layout.tsx`
- [ ] Update RootLayoutClient
- [ ] Test all routes work correctly
- [ ] Update documentation

**Estimated Effort**: 1-2 days
**Risk**: VERY LOW (mostly wrapper components)
