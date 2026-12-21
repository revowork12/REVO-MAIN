# Quick Reference Guide - REVOXZECHAI Refactor

This is a quick reference for developers implementing the refactor. For detailed explanations, see the full documentation.

---

## 🚀 Getting Started (5 minutes)

### Install Dependencies
```bash
npm install class-variance-authority clsx tailwind-merge
```

### Create Utility File
**File**: `lib/utils.ts`
```typescript
import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

---

## 📦 Import Patterns

### Types
```typescript
// ✅ Always use 'type' keyword for imports
import type { MenuItem, Order, CartItem } from '@/types'
import type { ToastState, LoadingState } from '@/types/ui'
```

### Components
```typescript
import Button from '@/components/ui/Button'
import Card, { CardHeader, CardTitle } from '@/components/ui/Card'
import { SkeletonCard } from '@/components/ui/Skeleton'
import { NoItemsYet } from '@/components/ui/EmptyState'
```

### Hooks
```typescript
import { useThemeColors } from '@/lib/theme/useThemeColors'
import { useLocalStorage } from '@/hooks/useLocalStorage'
import { useLoading } from '@/hooks/useLoading'
import { useBreakpoint } from '@/hooks/useBreakpoint'
```

### Constants
```typescript
import { Z_INDEX, SPACING, TRANSITIONS } from '@/lib/constants/ui'
import { themeConfig } from '@/lib/theme/config'
```

---

## 🎨 Common Patterns

### Button Usage
```tsx
// Basic
<Button variant="primary">Click Me</Button>

// With loading
<Button variant="secondary" isLoading={isSubmitting}>
  Submit Order
</Button>

// With icon
<Button variant="danger" leftIcon={<Trash2 />}>
  Delete
</Button>

// Sizes
<Button size="sm">Small</Button>
<Button size="lg">Large</Button>

// Full width
<Button fullWidth>Full Width Button</Button>
```

### Card Usage
```tsx
import Card, { CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/Card'

<Card isDark={isDarkMode} hover>
  <CardHeader>
    <CardTitle>Order #123</CardTitle>
  </CardHeader>
  <CardContent>
    <p>Content here</p>
  </CardContent>
  <CardFooter>
    <Button>Action</Button>
  </CardFooter>
</Card>
```

### Input Usage
```tsx
import Input from '@/components/ui/Input'

<Input
  label="Email Address"
  type="email"
  value={email}
  onChange={(e) => setEmail(e.target.value)}
  error={errors.email}
  helperText="We'll never share your email"
  isDark={isDarkMode}
/>
```

### Theme Usage
```tsx
import { useThemeColors } from '@/lib/theme/useThemeColors'

function MyComponent() {
  const theme = useThemeColors()
  
  return (
    <div className={theme.bgPrimary}>
      <h1 className={theme.textPrimary}>Title</h1>
      <p className={theme.textSecondary}>Description</p>
    </div>
  )
}
```

### Loading States
```tsx
import { useLoading } from '@/hooks/useLoading'
import { SkeletonCard } from '@/components/ui/Skeleton'
import Grid from '@/components/layouts/Grid'

function MyComponent() {
  const loading = useLoading('Loading items...')
  
  const loadData = async () => {
    const data = await loading.wrap(async () => {
      const response = await fetch('/api/items')
      return response.json()
    })
    
    if (data) setItems(data)
  }
  
  if (loading.isLoading) {
    return (
      <Grid cols={3}>
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </Grid>
    )
  }
  
  if (loading.error) {
    return <div>Error: {loading.error}</div>
  }
  
  return <ItemList items={items} />
}
```

### Empty States
```tsx
import { NoItemsYet, NoResults, NoDataFound } from '@/components/ui/EmptyState'

// No items yet
<NoItemsYet
  itemName="Menu Items"
  onAddNew={() => setShowAddForm(true)}
  isDark={isDarkMode}
/>

// No search results
<NoResults
  onClear={() => setSearchQuery('')}
  isDark={isDarkMode}
/>

// Error state
<NoDataFound
  onRefresh={loadData}
  isDark={isDarkMode}
/>
```

### localStorage Hook
```tsx
import { useLocalStorage, useLocalStorageArray } from '@/hooks/useLocalStorage'

// Simple value
const [isDark, setIsDark] = useLocalStorage('darkMode', true)

// Array
const [cart, setCart, clearCart] = useLocalStorageArray<CartItem>('cart', [])

// Object
const [preferences, setPreferences] = useLocalStorage({
  language: 'en',
  notifications: true,
})

// Add item to cart
setCart([...cart, newItem])

// Clear cart
clearCart()
```

### Responsive Breakpoints
```tsx
import { useBreakpoint } from '@/hooks/useBreakpoint'

function MyComponent() {
  const { isMobile, isTablet, isDesktop } = useBreakpoint()
  
  return (
    <>
      {isMobile && <MobileView />}
      {isTablet && <TabletView />}
      {isDesktop && <DesktopView />}
    </>
  )
}
```

### Layout Components
```tsx
import Container from '@/components/layouts/Container'
import PageHeader from '@/components/layouts/PageHeader'
import Section from '@/components/layouts/Section'
import Grid from '@/components/layouts/Grid'

function MyPage() {
  return (
    <Container size="lg">
      <PageHeader
        title="Dashboard"
        description="Manage your orders"
        backButton
        actions={<Button>Add New</Button>}
      />
      
      <Section title="Recent Orders">
        <Grid cols={3} gap="lg">
          {orders.map(order => (
            <OrderCard key={order.id} order={order} />
          ))}
        </Grid>
      </Section>
    </Container>
  )
}
```

---

## 🎯 Replace These Patterns

### ❌ Old → ✅ New

#### Buttons
```tsx
// ❌ Old
<button className="px-4 py-2 bg-secondary text-primary rounded-lg font-bold hover:bg-secondary-600">
  Submit
</button>

// ✅ New
<Button variant="secondary">Submit</Button>
```

#### Theme Colors
```tsx
// ❌ Old
const bgColor = isDarkTheme ? 'bg-gray-900' : 'bg-gray-50'
const textPrimary = isDarkTheme ? 'text-white' : 'text-gray-900'

// ✅ New
const theme = useThemeColors()
// Use: theme.bgPrimary, theme.textPrimary
```

#### Loading States
```tsx
// ❌ Old
{isLoading && <div>Loading...</div>}

// ✅ New
{loading.isLoading && <SkeletonCard />}
```

#### localStorage
```tsx
// ❌ Old (20+ lines)
useEffect(() => {
  const saved = localStorage.getItem('cart')
  if (saved) {
    try {
      setCart(JSON.parse(saved))
    } catch (error) {
      console.error(error)
    }
  }
}, [])

useEffect(() => {
  localStorage.setItem('cart', JSON.stringify(cart))
}, [cart])

// ✅ New (1 line)
const [cart, setCart] = useLocalStorageArray('cart', [])
```

#### Z-Index
```tsx
// ❌ Old
<div style={{ zIndex: 50 }}>Modal</div>

// ✅ New
import { Z_INDEX } from '@/lib/constants/ui'
<div style={{ zIndex: Z_INDEX.modal }}>Modal</div>
```

#### Breakpoints
```tsx
// ❌ Old
const isMobile = window.innerWidth < 768

// ✅ New
const { isMobile } = useBreakpoint()
```

#### Types
```tsx
// ❌ Old (in component)
interface MenuItem {
  id: number
  name: string
  price: number
}

// ✅ New
import type { MenuItem } from '@/types'
```

---

## 📋 Checklists

### Creating a New Component
- [ ] Use TypeScript with proper types from `@/types`
- [ ] Import theme with `useThemeColors()`
- [ ] Use UI components (Button, Card, Input, etc.)
- [ ] Use constants from `@/lib/constants/ui`
- [ ] Add loading states with Skeleton/Spinner
- [ ] Add empty states with EmptyState
- [ ] Handle errors gracefully
- [ ] Make it responsive with Grid/Container

### Refactoring an Existing Component
- [ ] Move inline type definitions to `@/types`
- [ ] Replace theme color variables with `useThemeColors()`
- [ ] Replace custom buttons with `<Button>`
- [ ] Replace custom cards with `<Card>`
- [ ] Replace loading text with Skeleton loaders
- [ ] Add empty states where appropriate
- [ ] Replace localStorage logic with `useLocalStorage`
- [ ] Replace magic numbers with constants
- [ ] Test thoroughly after changes

---

## 🔧 Common Tasks

### Adding a New Page
```tsx
import Container from '@/components/layouts/Container'
import PageHeader from '@/components/layouts/PageHeader'
import { useThemeColors } from '@/lib/theme/useThemeColors'

export default function MyPage() {
  const theme = useThemeColors()
  
  return (
    <Container size="lg">
      <PageHeader title="My Page" />
      {/* Content */}
    </Container>
  )
}
```

### Creating a Form
```tsx
import { useState } from 'react'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import Card, { CardContent, CardFooter } from '@/components/ui/Card'

export default function MyForm() {
  const [formData, setFormData] = useState({ name: '', email: '' })
  const [errors, setErrors] = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    // Submit logic
    setIsSubmitting(false)
  }
  
  return (
    <Card>
      <form onSubmit={handleSubmit}>
        <CardContent>
          <Input
            label="Name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={errors.name}
          />
          <Input
            label="Email"
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            error={errors.email}
          />
        </CardContent>
        <CardFooter>
          <Button type="submit" isLoading={isSubmitting}>
            Submit
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
```

### Creating a List with Loading/Empty States
```tsx
import { useEffect, useState } from 'react'
import { useLoading } from '@/hooks/useLoading'
import Grid from '@/components/layouts/Grid'
import { SkeletonCard } from '@/components/ui/Skeleton'
import { NoItemsYet } from '@/components/ui/EmptyState'

export default function ItemList() {
  const [items, setItems] = useState([])
  const loading = useLoading('Loading items...')
  
  useEffect(() => {
    loadItems()
  }, [])
  
  const loadItems = async () => {
    const data = await loading.wrap(async () => {
      const res = await fetch('/api/items')
      return res.json()
    })
    if (data) setItems(data)
  }
  
  // Loading
  if (loading.isLoading) {
    return (
      <Grid cols={3}>
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </Grid>
    )
  }
  
  // Error
  if (loading.error) {
    return <div>Error: {loading.error}</div>
  }
  
  // Empty
  if (items.length === 0) {
    return <NoItemsYet itemName="items" onAddNew={() => {}} />
  }
  
  // Success
  return (
    <Grid cols={3}>
      {items.map(item => (
        <ItemCard key={item.id} item={item} />
      ))}
    </Grid>
  )
}
```

---

## 🎨 Theme Colors Reference

```typescript
// Available from useThemeColors()
theme.isDark          // boolean
theme.mode            // 'light' | 'dark'

// Text colors
theme.textPrimary     // Main text
theme.textSecondary   // Secondary text
theme.textTertiary    // Tertiary text

// Backgrounds
theme.bgPrimary       // Main background
theme.bgSecondary     // Secondary background
theme.bgTertiary      // Tertiary background

// Borders
theme.borderPrimary   // Main border
theme.borderSecondary // Secondary border

// Card styles
theme.cardBg          // Card background
theme.cardBorder      // Card border
theme.cardShadow      // Card shadow (empty in dark mode)

// Hover
theme.hoverBg         // Hover background

// Brand colors (always same)
theme.primary         // Primary brand color
theme.secondary       // Secondary brand color
theme.accent          // Accent color
```

---

## 📏 UI Constants Reference

```typescript
import { 
  Z_INDEX,
  SPACING,
  TRANSITIONS,
  BREAKPOINTS,
  BORDER_RADIUS,
  SHADOWS 
} from '@/lib/constants/ui'

// Z-Index layers
Z_INDEX.base          // 0
Z_INDEX.elevated      // 10
Z_INDEX.dropdown      // 30
Z_INDEX.modal         // 60
Z_INDEX.toast         // 70
Z_INDEX.tooltip       // 80

// Spacing
SPACING.xs            // 0.5rem (8px)
SPACING.sm            // 1rem (16px)
SPACING.md            // 1.5rem (24px)
SPACING.lg            // 2rem (32px)
SPACING.xl            // 3rem (48px)

// Transitions
TRANSITIONS.duration.fast      // 150ms
TRANSITIONS.duration.normal    // 200ms
TRANSITIONS.duration.slow      // 500ms

TRANSITIONS.easing.easeIn
TRANSITIONS.easing.easeOut
TRANSITIONS.easing.easeInOut

// Breakpoints
BREAKPOINTS.sm        // 640px
BREAKPOINTS.md        // 768px
BREAKPOINTS.lg        // 1024px
BREAKPOINTS.xl        // 1280px

// Border Radius
BORDER_RADIUS.sm      // 0.25rem
BORDER_RADIUS.md      // 0.75rem
BORDER_RADIUS.lg      // 1rem
BORDER_RADIUS.full    // 9999px
```

---

## 🐛 Troubleshooting

### TypeScript Errors
```bash
# Clear cache and rebuild
rm -rf .next
npm run build
```

### Import Errors
```typescript
// Make sure paths are configured in tsconfig.json
{
  "compilerOptions": {
    "paths": {
      "@/*": ["./*"]
    }
  }
}
```

### Theme Not Working
```tsx
// Make sure ThemeProvider wraps your app
// In app/layout.tsx:
<ThemeProvider>
  <AuthProvider>
    {children}
  </AuthProvider>
</ThemeProvider>
```

### localStorage SSR Error
```typescript
// useLocalStorage hook is SSR-safe
// But if you need to check in useEffect:
useEffect(() => {
  if (typeof window !== 'undefined') {
    // Safe to use localStorage
  }
}, [])
```

---

## 📚 Full Documentation

For detailed explanations and complete code examples:

- [Executive Summary](./00_EXECUTIVE_SUMMARY.md)
- [UI Components](./01_HIGH_PRIORITY_UI_COMPONENTS.md)
- [Theme System](./02_HIGH_PRIORITY_THEME_SYSTEM.md)
- [Type Safety](./03_HIGH_PRIORITY_TYPE_SAFETY.md)
- [Layouts](./04_MEDIUM_PRIORITY_LAYOUTS.md)
- [Loading States](./05_MEDIUM_PRIORITY_LOADING_STATES.md)
- [UI Constants](./06_MEDIUM_PRIORITY_UI_CONSTANTS.md)
- [Hooks & Styling](./07_LOW_PRIORITY_HOOKS_AND_STYLING.md)
- [Roadmap](./08_FOLDER_STRUCTURE_AND_ROADMAP.md)

---

**Quick Start**: Install dependencies → Create utils.ts → Create Button.tsx → Start using! 🚀
