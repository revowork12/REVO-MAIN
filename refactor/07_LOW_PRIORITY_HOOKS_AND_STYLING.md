# LOW PRIORITY: Custom Hooks and Styling Consistency

## Part A: Reusable useLocalStorage Hook

### Current Issues

**Problems Identified**:
- localStorage operations scattered throughout components
- No error handling for localStorage failures
- No type safety for stored values
- Duplicate serialization/deserialization logic

**Current Patterns**:

```tsx
// Pattern 1: MenuDisplay.tsx
useEffect(() => {
  const savedBasket = localStorage.getItem('orderBasket')
  if (savedBasket) {
    try {
      const parsedBasket = JSON.parse(savedBasket)
      setOrderBasket(parsedBasket)
    } catch (error) {
      console.error('Error loading basket:', error)
    }
  }
}, [])

useEffect(() => {
  if (orderBasket.length > 0) {
    localStorage.setItem('orderBasket', JSON.stringify(orderBasket))
  } else {
    localStorage.removeItem('orderBasket')
  }
}, [orderBasket])

// Pattern 2: customer/home/page.tsx
useEffect(() => {
  const savedColors = localStorage.getItem('themeColors')
  if (savedColors) {
    try {
      const parsedColors = JSON.parse(savedColors)
      setColors(parsedColors)
    } catch (error) {
      console.error('Error parsing theme colors:', error)
    }
  }
}, [])
```

---

### Proposed Solution

#### Create useLocalStorage Hook

**File**: `hooks/useLocalStorage.ts`

```typescript
'use client'

import { useState, useEffect, useCallback, Dispatch, SetStateAction } from 'react'

export interface UseLocalStorageOptions<T> {
  serializer?: (value: T) => string
  deserializer?: (value: string) => T
  initializeWithValue?: boolean
  syncData?: boolean
}

/**
 * Custom hook for managing localStorage with React state
 * 
 * Features:
 * - Type-safe storage
 * - Automatic serialization/deserialization
 * - Error handling
 * - SSR-safe
 * - Optional sync across tabs
 * 
 * @example
 * const [value, setValue, remove] = useLocalStorage('key', defaultValue)
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  options: UseLocalStorageOptions<T> = {}
): [T, Dispatch<SetStateAction<T>>, () => void] {
  const {
    serializer = JSON.stringify,
    deserializer = JSON.parse,
    initializeWithValue = true,
    syncData = true,
  } = options

  // Get stored value or initial value
  const readValue = useCallback((): T => {
    // Prevent build error "window is undefined"
    if (typeof window === 'undefined') {
      return initialValue
    }

    try {
      const item = window.localStorage.getItem(key)
      return item ? deserializer(item) : initialValue
    } catch (error) {
      console.warn(`Error reading localStorage key "${key}":`, error)
      return initialValue
    }
  }, [initialValue, key, deserializer])

  const [storedValue, setStoredValue] = useState<T>(() => {
    if (initializeWithValue) {
      return readValue()
    }
    return initialValue
  })

  // Return a wrapped version of useState's setter function that
  // persists the new value to localStorage
  const setValue: Dispatch<SetStateAction<T>> = useCallback(
    (value) => {
      // Prevent build error "window is undefined"
      if (typeof window === 'undefined') {
        console.warn(
          `Tried setting localStorage key "${key}" even though environment is not a client`
        )
        return
      }

      try {
        // Allow value to be a function so we have the same API as useState
        const newValue = value instanceof Function ? value(storedValue) : value

        // Save to localStorage
        window.localStorage.setItem(key, serializer(newValue))

        // Save state
        setStoredValue(newValue)

        // Dispatch a custom event so other useLocalStorage hooks can sync
        if (syncData) {
          window.dispatchEvent(
            new CustomEvent('local-storage', {
              detail: { key, newValue },
            })
          )
        }
      } catch (error) {
        console.warn(`Error setting localStorage key "${key}":`, error)
      }
    },
    [key, storedValue, serializer, syncData]
  )

  // Remove the value from localStorage
  const removeValue = useCallback(() => {
    if (typeof window === 'undefined') {
      return
    }

    try {
      window.localStorage.removeItem(key)
      setStoredValue(initialValue)

      if (syncData) {
        window.dispatchEvent(
          new CustomEvent('local-storage', {
            detail: { key, newValue: initialValue },
          })
        )
      }
    } catch (error) {
      console.warn(`Error removing localStorage key "${key}":`, error)
    }
  }, [key, initialValue, syncData])

  // Sync state with localStorage changes (from other tabs/windows)
  useEffect(() => {
    if (!syncData) return

    const handleStorageChange = (e: StorageEvent | CustomEvent) => {
      if ('key' in e) {
        // Native storage event (from other tabs)
        if (e.key !== key) return
        
        try {
          const newValue = e.newValue ? deserializer(e.newValue) : initialValue
          setStoredValue(newValue)
        } catch (error) {
          console.warn(`Error syncing localStorage key "${key}":`, error)
        }
      } else {
        // Custom event (from same tab)
        const detail = (e as CustomEvent).detail
        if (detail.key !== key) return
        setStoredValue(detail.newValue)
      }
    }

    // Listen for changes from other tabs
    window.addEventListener('storage', handleStorageChange as EventListener)
    
    // Listen for changes from same tab
    window.addEventListener('local-storage', handleStorageChange as EventListener)

    return () => {
      window.removeEventListener('storage', handleStorageChange as EventListener)
      window.removeEventListener('local-storage', handleStorageChange as EventListener)
    }
  }, [key, initialValue, deserializer, syncData])

  // Initialize value on mount
  useEffect(() => {
    if (!initializeWithValue) {
      setStoredValue(readValue())
    }
  }, [])

  return [storedValue, setValue, removeValue]
}

// Specialized hooks for common use cases

/**
 * Hook for storing objects in localStorage
 */
export function useLocalStorageObject<T extends object>(
  key: string,
  initialValue: T
) {
  return useLocalStorage<T>(key, initialValue)
}

/**
 * Hook for storing arrays in localStorage
 */
export function useLocalStorageArray<T>(key: string, initialValue: T[] = []) {
  return useLocalStorage<T[]>(key, initialValue)
}

/**
 * Hook for storing boolean values in localStorage
 */
export function useLocalStorageBoolean(key: string, initialValue: boolean = false) {
  return useLocalStorage<boolean>(key, initialValue, {
    serializer: (value) => String(value),
    deserializer: (value) => value === 'true',
  })
}

/**
 * Hook for storing numbers in localStorage
 */
export function useLocalStorageNumber(key: string, initialValue: number = 0) {
  return useLocalStorage<number>(key, initialValue, {
    serializer: (value) => String(value),
    deserializer: (value) => Number(value),
  })
}
```

---

#### Usage Examples

**Example 1: Cart/Basket State**

```tsx
// Before (MenuDisplay.tsx)
const [orderBasket, setOrderBasket] = useState<CartItem[]>([])

useEffect(() => {
  const savedBasket = localStorage.getItem('orderBasket')
  if (savedBasket) {
    try {
      const parsedBasket = JSON.parse(savedBasket)
      setOrderBasket(parsedBasket)
    } catch (error) {
      console.error('Error loading basket:', error)
    }
  }
}, [])

useEffect(() => {
  if (orderBasket.length > 0) {
    localStorage.setItem('orderBasket', JSON.stringify(orderBasket))
  } else {
    localStorage.removeItem('orderBasket')
  }
}, [orderBasket])

// After
import { useLocalStorageArray } from '@/hooks/useLocalStorage'
import type { CartItem } from '@/types'

const [orderBasket, setOrderBasket, clearBasket] = useLocalStorageArray<CartItem>(
  'orderBasket',
  []
)

// Usage remains the same
setOrderBasket([...orderBasket, newItem])

// Clear basket after order
clearBasket()
```

**Example 2: Theme Preferences**

```tsx
// Before
const [isDarkMode, setIsDarkMode] = useState(true)

useEffect(() => {
  const saved = localStorage.getItem('darkMode')
  if (saved !== null) {
    setIsDarkMode(saved === 'true')
  }
}, [])

useEffect(() => {
  localStorage.setItem('darkMode', String(isDarkMode))
}, [isDarkMode])

// After
import { useLocalStorageBoolean } from '@/hooks/useLocalStorage'

const [isDarkMode, setIsDarkMode] = useLocalStorageBoolean('darkMode', true)
```

**Example 3: User Preferences Object**

```tsx
import { useLocalStorageObject } from '@/hooks/useLocalStorage'

interface UserPreferences {
  language: string
  notifications: boolean
  volume: number
}

const [preferences, setPreferences, resetPreferences] = useLocalStorageObject<UserPreferences>(
  'userPreferences',
  {
    language: 'en',
    notifications: true,
    volume: 50,
  }
)

// Update specific preference
setPreferences(prev => ({ ...prev, volume: 80 }))

// Reset to defaults
resetPreferences()
```

---

## Part B: Styling Consistency Improvements

### Current Issues

**Problems Identified**:
- Mix of inline styles and Tailwind classes
- Inconsistent hover states
- Different focus ring implementations
- Varying button styles across components
- Inconsistent disabled states

**Examples**:

```tsx
// Inconsistent button styles:
<button className="px-4 py-2 bg-secondary text-primary rounded-lg font-bold hover:bg-secondary-600">
<button className="px-6 py-3 rounded-xl font-bold text-xl">
<button style={{ backgroundColor: colors.secondary, color: colors.primary }}>

// Inconsistent focus states:
<input className="focus:ring-2 focus:ring-blue-500" />
<input className="focus:outline-none focus:border-secondary" />

// Mix of styling approaches:
<div className="bg-red-500" />
<div style={{ background: 'linear-gradient(...)' }} />
```

---

### Proposed Solutions

#### 1. Standardize Focus Ring Styles

**File**: `app/globals.css` (add to existing)

```css
@layer utilities {
  /* Consistent focus rings */
  .focus-ring {
    @apply focus:outline-none focus:ring-2 focus:ring-secondary focus:ring-offset-2;
  }
  
  .focus-ring-error {
    @apply focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2;
  }
  
  .focus-ring-primary {
    @apply focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2;
  }
  
  /* Dark mode variants */
  .dark .focus-ring {
    @apply focus:ring-offset-gray-900;
  }
}
```

#### 2. Create Consistent Hover/Active States

```css
@layer utilities {
  /* Interactive element states */
  .interactive {
    @apply transition-all duration-200 ease-in-out;
    @apply hover:scale-105 active:scale-95;
  }
  
  .interactive-subtle {
    @apply transition-colors duration-200;
    @apply hover:bg-opacity-80 active:bg-opacity-90;
  }
  
  /* Card hover effects */
  .card-hover {
    @apply transition-all duration-300;
    @apply hover:shadow-lg hover:-translate-y-1;
  }
}
```

#### 3. Standardize Disabled States

```css
@layer utilities {
  .disabled-state {
    @apply disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none;
  }
}
```

#### 4. Create Gradient Utilities

```css
@layer utilities {
  /* Consistent gradients */
  .gradient-customer {
    background: linear-gradient(135deg, #8B0000 0%, #B22222 50%, #DC143C 100%);
    background-attachment: fixed;
  }
  
  .gradient-dark {
    @apply bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900;
  }
  
  .gradient-overlay {
    background: linear-gradient(to bottom, transparent 0%, rgba(0, 0, 0, 0.7) 100%);
  }
}
```

#### 5. Standardize Truncation

```css
@layer utilities {
  /* Text truncation */
  .truncate-1 {
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 1;
    -webkit-box-orient: vertical;
  }
  
  .truncate-2 {
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  
  .truncate-3 {
    overflow: hidden;
    text-overflow: ellipsis;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
  }
}
```

#### 6. Create Scrollbar Styles

```css
@layer utilities {
  /* Custom scrollbars */
  .scrollbar-thin {
    scrollbar-width: thin;
    scrollbar-color: rgba(156, 163, 175, 0.5) transparent;
  }
  
  .scrollbar-thin::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }
  
  .scrollbar-thin::-webkit-scrollbar-track {
    background: transparent;
  }
  
  .scrollbar-thin::-webkit-scrollbar-thumb {
    background: rgba(156, 163, 175, 0.5);
    border-radius: 3px;
  }
  
  .scrollbar-thin::-webkit-scrollbar-thumb:hover {
    background: rgba(156, 163, 175, 0.7);
  }
  
  .scrollbar-hide {
    -ms-overflow-style: none;
    scrollbar-width: none;
  }
  
  .scrollbar-hide::-webkit-scrollbar {
    display: none;
  }
}
```

#### 7. Update Components to Use Utilities

**Before**:
```tsx
<button 
  className="px-4 py-2 bg-secondary rounded-lg font-bold transition-all duration-300 hover:bg-secondary-600 hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-secondary"
>
  Submit
</button>
```

**After**:
```tsx
<Button variant="secondary">Submit</Button>

// Or if not using Button component:
<button className="px-4 py-2 bg-secondary rounded-lg font-bold interactive focus-ring disabled-state">
  Submit
</button>
```

---

### Migration Checklist

#### useLocalStorage Hook
- [ ] Create `hooks/useLocalStorage.ts`
- [ ] Update MenuDisplay to use useLocalStorageArray for basket
- [ ] Update theme preference storage to use useLocalStorageBoolean
- [ ] Replace all localStorage.getItem/setItem with hook
- [ ] Test cross-tab synchronization

#### Styling Utilities
- [ ] Add utility classes to `globals.css`
- [ ] Create gradient utilities
- [ ] Create focus ring utilities
- [ ] Create interactive state utilities
- [ ] Update Button component to use utilities
- [ ] Update Input component to use utilities
- [ ] Replace inline styles with utility classes where appropriate
- [ ] Standardize all focus states
- [ ] Standardize all disabled states

---

## Benefits

### useLocalStorage Hook
✅ **Type Safety**: TypeScript ensures correct types
✅ **Error Handling**: Built-in error handling
✅ **SSR Safe**: Works with Next.js server-side rendering
✅ **Sync Support**: Optional cross-tab synchronization
✅ **DRY Code**: No more repeated localStorage logic
✅ **Easy Testing**: Mock localStorage in tests

### Styling Utilities
✅ **Consistency**: Same styles everywhere
✅ **Maintainability**: Change once, apply everywhere
✅ **Performance**: CSS classes better than inline styles
✅ **Accessibility**: Consistent focus rings
✅ **Reduced Bundle**: Tailwind optimizes utility usage
✅ **Developer Experience**: Clear, semantic class names

---

## Breaking Changes

**Risk Level**: VERY LOW

**Potential Issues**:
- Components using localStorage directly need refactoring
- No functional breaking changes

**Mitigation**:
- Gradual migration
- Both old and new patterns can coexist
- Test thoroughly after each migration

---

## Implementation Checklist

### Phase 1: Create Foundation
- [ ] Create `hooks/useLocalStorage.ts`
- [ ] Add utility classes to `globals.css`
- [ ] Test hooks in isolation
- [ ] Document usage patterns

### Phase 2: Migrate Components
- [ ] Update MenuDisplay for cart storage
- [ ] Update theme preference storage
- [ ] Replace inline styles with utilities
- [ ] Standardize focus states
- [ ] Standardize hover states

### Phase 3: Documentation
- [ ] Create usage examples
- [ ] Update component documentation
- [ ] Create style guide

**Estimated Effort**: 2-3 days
**Risk**: VERY LOW (all additive changes)
