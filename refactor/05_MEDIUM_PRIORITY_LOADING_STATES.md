# MEDIUM PRIORITY: Improve Loading States

## Current Issues

**Problems Identified**:
- Inconsistent loading indicators across components
- No skeleton loaders for content placeholders
- Empty states not handled uniformly
- Loading logic duplicated in multiple components
- Poor UX during data fetching

**Current Loading Patterns**:

```tsx
// Pattern 1: Simple text (app/dashboard/page.tsx)
if (loading || isCheckingRole) {
  return (
    <div className={`min-h-screen flex items-center justify-center ${bgColor}`}>
      <div className="text-center">
        <div className={`animate-spin rounded-full h-12 w-12 border-b-2 ${isDarkTheme ? 'border-yellow-400' : 'border-secondary'} mx-auto mb-4`}></div>
        <p className={textPrimary}>{loading ? 'Loading...' : 'Verifying access...'}</p>
      </div>
    </div>
  )
}

// Pattern 2: No loading state (MenuDisplay.tsx)
const [isLoading, setIsLoading] = useState(true)
// Just sets state, no UI feedback

// Pattern 3: No empty state handling
{menuItems.length === 0 && <p>No items found</p>}
```

**Impact**:
- Poor user experience during loading
- Layout shift when content loads
- No visual feedback for empty states
- Inconsistent loading experience

---

## Proposed Solution

### 1. Create Skeleton Loader Component

**File**: `components/ui/Skeleton.tsx`

```tsx
'use client'

import { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'circular' | 'rectangular'
  width?: string | number
  height?: string | number
  animation?: 'pulse' | 'wave' | 'none'
}

export default function Skeleton({
  variant = 'rectangular',
  width,
  height,
  animation = 'pulse',
  className,
  style,
  ...props
}: SkeletonProps) {
  const variantClasses = {
    text: 'h-4 rounded',
    circular: 'rounded-full',
    rectangular: 'rounded-lg',
  }

  const animationClasses = {
    pulse: 'animate-pulse',
    wave: 'animate-shimmer',
    none: '',
  }

  return (
    <div
      className={cn(
        'bg-gray-300 dark:bg-gray-700',
        variantClasses[variant],
        animationClasses[animation],
        className
      )}
      style={{
        width: width,
        height: height,
        ...style,
      }}
      {...props}
    />
  )
}

// Preset skeleton layouts
export function SkeletonCard({ isDark = true }: { isDark?: boolean }) {
  return (
    <div className={cn(
      'rounded-lg border p-4 space-y-3',
      isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
    )}>
      <Skeleton height={20} width="60%" />
      <Skeleton height={16} width="40%" />
      <div className="space-y-2">
        <Skeleton height={12} width="100%" />
        <Skeleton height={12} width="90%" />
        <Skeleton height={12} width="80%" />
      </div>
      <div className="flex gap-2 pt-2">
        <Skeleton height={36} width={100} />
        <Skeleton height={36} width={100} />
      </div>
    </div>
  )
}

export function SkeletonTable({ rows = 5, cols = 4, isDark = true }: { 
  rows?: number
  cols?: number
  isDark?: boolean 
}) {
  return (
    <div className={cn(
      'rounded-lg border overflow-hidden',
      isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
    )}>
      {/* Header */}
      <div className={cn(
        'grid gap-4 p-4 border-b',
        isDark ? 'border-gray-700' : 'border-gray-200'
      )}
      style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} height={16} width="80%" />
        ))}
      </div>
      
      {/* Rows */}
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div 
          key={rowIndex}
          className={cn(
            'grid gap-4 p-4 border-b',
            isDark ? 'border-gray-700' : 'border-gray-200'
          )}
          style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
        >
          {Array.from({ length: cols }).map((_, colIndex) => (
            <Skeleton key={colIndex} height={12} width="70%" />
          ))}
        </div>
      ))}
    </div>
  )
}

export function SkeletonList({ items = 3, isDark = true }: { 
  items?: number
  isDark?: boolean 
}) {
  return (
    <div className="space-y-3">
      {Array.from({ length: items }).map((_, i) => (
        <div 
          key={i}
          className={cn(
            'flex items-center gap-4 p-4 rounded-lg border',
            isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
          )}
        >
          <Skeleton variant="circular" width={48} height={48} />
          <div className="flex-1 space-y-2">
            <Skeleton height={16} width="40%" />
            <Skeleton height={12} width="60%" />
          </div>
          <Skeleton height={32} width={80} />
        </div>
      ))}
    </div>
  )
}
```

Add shimmer animation to `app/globals.css`:

```css
@keyframes shimmer {
  0% {
    background-position: -1000px 0;
  }
  100% {
    background-position: 1000px 0;
  }
}

.animate-shimmer {
  animation: shimmer 2s infinite linear;
  background: linear-gradient(
    to right,
    #f0f0f0 0%,
    #e0e0e0 20%,
    #f0f0f0 40%,
    #f0f0f0 100%
  );
  background-size: 1000px 100%;
}

.dark .animate-shimmer {
  background: linear-gradient(
    to right,
    #374151 0%,
    #4b5563 20%,
    #374151 40%,
    #374151 100%
  );
  background-size: 1000px 100%;
}
```

---

### 2. Create Empty State Component

**File**: `components/ui/EmptyState.tsx`

```tsx
'use client'

import { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import Button from './Button'

export interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  action?: {
    label: string
    onClick: () => void
  }
  className?: string
  isDark?: boolean
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  isDark = true,
}: EmptyStateProps) {
  return (
    <div className={cn('text-center py-12', className)}>
      {icon && (
        <div className="flex justify-center mb-4 text-gray-400 dark:text-gray-600">
          {icon}
        </div>
      )}
      
      <h3 className={cn(
        'text-xl font-bold mb-2',
        isDark ? 'text-white' : 'text-gray-900'
      )}>
        {title}
      </h3>
      
      {description && (
        <p className={cn(
          'mb-6 max-w-md mx-auto',
          isDark ? 'text-gray-400' : 'text-gray-600'
        )}>
          {description}
        </p>
      )}
      
      {action && (
        <Button
          variant="primary"
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      )}
    </div>
  )
}

// Preset empty states
export function NoDataFound({ onRefresh, isDark = true }: { 
  onRefresh?: () => void
  isDark?: boolean
}) {
  return (
    <EmptyState
      icon={
        <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} 
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      }
      title="No Data Found"
      description="There's no data to display at the moment."
      action={onRefresh ? {
        label: 'Refresh',
        onClick: onRefresh,
      } : undefined}
      isDark={isDark}
    />
  )
}

export function NoItemsYet({ 
  onAddNew, 
  isDark = true,
  itemName = "items"
}: { 
  onAddNew: () => void
  isDark?: boolean
  itemName?: string
}) {
  return (
    <EmptyState
      icon={
        <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} 
            d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
        </svg>
      }
      title={`No ${itemName} yet`}
      description={`Get started by adding your first ${itemName.toLowerCase()}.`}
      action={{
        label: `Add ${itemName}`,
        onClick: onAddNew,
      }}
      isDark={isDark}
    />
  )
}

export function NoResults({ onClear, isDark = true }: { 
  onClear?: () => void
  isDark?: boolean
}) {
  return (
    <EmptyState
      icon={
        <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} 
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      }
      title="No Results Found"
      description="Try adjusting your search or filter criteria."
      action={onClear ? {
        label: 'Clear Filters',
        onClick: onClear,
      } : undefined}
      isDark={isDark}
    />
  )
}
```

---

### 3. Create Loading Overlay Component

**File**: `components/ui/LoadingOverlay.tsx`

```tsx
'use client'

import { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import Spinner from './Spinner'

export interface LoadingOverlayProps {
  isLoading: boolean
  children: ReactNode
  message?: string
  fullScreen?: boolean
  blur?: boolean
  isDark?: boolean
}

export default function LoadingOverlay({
  isLoading,
  children,
  message,
  fullScreen = false,
  blur = true,
  isDark = true,
}: LoadingOverlayProps) {
  return (
    <div className={cn('relative', fullScreen && 'min-h-screen')}>
      {children}
      
      {isLoading && (
        <div className={cn(
          'absolute inset-0 flex items-center justify-center z-50',
          'bg-black/20',
          blur && 'backdrop-blur-sm'
        )}>
          <div className={cn(
            'text-center p-6 rounded-lg',
            isDark ? 'bg-gray-800 text-white' : 'bg-white text-gray-900',
            'shadow-xl'
          )}>
            <Spinner size="lg" variant={isDark ? 'secondary' : 'primary'} className="mx-auto mb-4" />
            {message && (
              <p className="font-medium">{message}</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
```

---

### 4. Create useLoading Hook

**File**: `hooks/useLoading.ts`

```typescript
import { useState, useCallback } from 'react'

export interface LoadingState {
  isLoading: boolean
  error: string | null
  message: string
}

export function useLoading(initialMessage = 'Loading...') {
  const [state, setState] = useState<LoadingState>({
    isLoading: false,
    error: null,
    message: initialMessage,
  })

  const startLoading = useCallback((message?: string) => {
    setState({
      isLoading: true,
      error: null,
      message: message || initialMessage,
    })
  }, [initialMessage])

  const stopLoading = useCallback(() => {
    setState(prev => ({
      ...prev,
      isLoading: false,
    }))
  }, [])

  const setError = useCallback((error: string) => {
    setState({
      isLoading: false,
      error,
      message: '',
    })
  }, [])

  const reset = useCallback(() => {
    setState({
      isLoading: false,
      error: null,
      message: initialMessage,
    })
  }, [initialMessage])

  // Wrapper for async operations
  const wrap = useCallback(
    async <T,>(
      fn: () => Promise<T>,
      loadingMessage?: string
    ): Promise<T | null> => {
      try {
        startLoading(loadingMessage)
        const result = await fn()
        stopLoading()
        return result
      } catch (err) {
        const error = err as Error
        setError(error.message || 'An error occurred')
        return null
      }
    },
    [startLoading, stopLoading, setError]
  )

  return {
    ...state,
    startLoading,
    stopLoading,
    setError,
    reset,
    wrap,
  }
}
```

**Usage**:
```tsx
import { useLoading } from '@/hooks/useLoading'

export default function MyComponent() {
  const loading = useLoading('Loading menu items...')

  const loadData = async () => {
    const data = await loading.wrap(async () => {
      const response = await fetch('/api/menu-items')
      return response.json()
    }, 'Fetching menu...')
    
    if (data) {
      setMenuItems(data)
    }
  }

  if (loading.isLoading) {
    return <Spinner message={loading.message} />
  }

  if (loading.error) {
    return <div>Error: {loading.error}</div>
  }

  return <div>Content</div>
}
```

---

### 5. Update Components with Better Loading States

#### MenuManagement Component

**Before**:
```tsx
const [isLoading, setIsLoading] = useState(true)

const loadMenuItems = async () => {
  setIsLoading(true)
  // ... fetch logic
  setIsLoading(false)
}

if (isLoading) {
  return <div>Loading...</div>
}

return (
  <div>
    {menuItems.length === 0 && <p>No items</p>}
    {menuItems.map(item => ...)}
  </div>
)
```

**After**:
```tsx
import { useLoading } from '@/hooks/useLoading'
import { SkeletonCard } from '@/components/ui/Skeleton'
import { NoItemsYet } from '@/components/ui/EmptyState'
import Grid from '@/components/layouts/Grid'

export default function MenuManagement() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const loading = useLoading('Loading menu items...')
  const theme = useThemeColors()

  const loadMenuItems = async () => {
    const data = await loading.wrap(async () => {
      const response = await fetch('/api/menu-items')
      if (!response.ok) throw new Error('Failed to load menu items')
      return response.json()
    })
    
    if (data) {
      setMenuItems(data)
    }
  }

  useEffect(() => {
    loadMenuItems()
  }, [])

  // Loading state with skeleton
  if (loading.isLoading) {
    return (
      <Grid cols={3} gap="lg">
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonCard key={i} isDark={theme.isDark} />
        ))}
      </Grid>
    )
  }

  // Error state
  if (loading.error) {
    return (
      <EmptyState
        icon={<AlertCircle className="w-16 h-16" />}
        title="Failed to Load"
        description={loading.error}
        action={{
          label: 'Try Again',
          onClick: loadMenuItems,
        }}
        isDark={theme.isDark}
      />
    )
  }

  // Empty state
  if (menuItems.length === 0) {
    return (
      <NoItemsYet
        itemName="Menu Items"
        onAddNew={() => setShowAddForm(true)}
        isDark={theme.isDark}
      />
    )
  }

  // Success state with data
  return (
    <Grid cols={3} gap="lg">
      {menuItems.map(item => (
        <Card key={item.id} isDark={theme.isDark}>
          {/* Item content */}
        </Card>
      ))}
    </Grid>
  )
}
```

#### OrdersManagement Component

**Before**:
```tsx
const [isLoading, setIsLoading] = useState(true)

if (isLoading) {
  return <div>Loading orders...</div>
}

return (
  <div>
    {orders.map(order => ...)}
  </div>
)
```

**After**:
```tsx
import { useLoading } from '@/hooks/useLoading'
import { SkeletonTable } from '@/components/ui/Skeleton'
import { NoDataFound } from '@/components/ui/EmptyState'

export default function OrdersManagement() {
  const [orders, setOrders] = useState<Order[]>([])
  const loading = useLoading('Loading orders...')
  const theme = useThemeColors()

  const loadOrders = useCallback(async () => {
    const data = await loading.wrap(async () => {
      const response = await fetch('/api/orders')
      if (!response.ok) throw new Error('Failed to load orders')
      return response.json()
    })
    
    if (data) {
      setOrders(data)
    }
  }, [])

  useEffect(() => {
    loadOrders()
  }, [loadOrders])

  if (loading.isLoading) {
    return <SkeletonTable rows={8} cols={5} isDark={theme.isDark} />
  }

  if (loading.error) {
    return (
      <NoDataFound
        onRefresh={loadOrders}
        isDark={theme.isDark}
      />
    )
  }

  if (orders.length === 0) {
    return (
      <EmptyState
        icon={<Package className="w-16 h-16" />}
        title="No Orders Yet"
        description="New orders will appear here once customers place them."
        isDark={theme.isDark}
      />
    )
  }

  return (
    <div>
      {orders.map(order => (
        <OrderCard key={order.id} order={order} />
      ))}
    </div>
  )
}
```

---

### 6. Create Inline Loading Component

**File**: `components/ui/InlineLoading.tsx`

```tsx
'use client'

import { cn } from '@/lib/utils'
import Spinner from './Spinner'

interface InlineLoadingProps {
  message?: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export default function InlineLoading({
  message,
  size = 'md',
  className,
}: InlineLoadingProps) {
  const sizeClasses = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg',
  }

  const spinnerSizes = {
    sm: 'sm' as const,
    md: 'md' as const,
    lg: 'lg' as const,
  }

  return (
    <div className={cn('flex items-center justify-center gap-3 py-4', className)}>
      <Spinner size={spinnerSizes[size]} />
      {message && (
        <span className={cn('text-gray-600 dark:text-gray-400', sizeClasses[size])}>
          {message}
        </span>
      )}
    </div>
  )
}
```

---

### 7. Create Progressive Loading Component

**File**: `components/ui/ProgressiveLoader.tsx`

```tsx
'use client'

import { ReactNode, useState, useEffect } from 'react'
import { cn } from '@/lib/utils'

interface ProgressiveLoaderProps {
  isLoading: boolean
  skeleton: ReactNode
  children: ReactNode
  delay?: number
  fadeIn?: boolean
}

export default function ProgressiveLoader({
  isLoading,
  skeleton,
  children,
  delay = 0,
  fadeIn = true,
}: ProgressiveLoaderProps) {
  const [showSkeleton, setShowSkeleton] = useState(true)
  const [shouldRender, setShouldRender] = useState(isLoading)

  useEffect(() => {
    if (isLoading) {
      setShouldRender(true)
      setShowSkeleton(true)
    } else {
      setTimeout(() => {
        setShowSkeleton(false)
        setTimeout(() => setShouldRender(false), fadeIn ? 300 : 0)
      }, delay)
    }
  }, [isLoading, delay, fadeIn])

  if (!shouldRender && !isLoading) {
    return (
      <div className={cn(fadeIn && 'animate-fadeIn')}>
        {children}
      </div>
    )
  }

  return <>{showSkeleton ? skeleton : children}</>
}
```

Add fadeIn animation to `app/globals.css`:

```css
@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.animate-fadeIn {
  animation: fadeIn 0.3s ease-in;
}
```

---

## Usage Patterns

### Pattern 1: Full Page Loading
```tsx
import { LoadingContainer } from '@/components/ui/Spinner'

if (isLoading) {
  return <LoadingContainer message="Loading dashboard..." isDark={isDark} />
}
```

### Pattern 2: Section Loading
```tsx
import { SkeletonCard } from '@/components/ui/Skeleton'
import Grid from '@/components/layouts/Grid'

if (isLoading) {
  return (
    <Grid cols={3}>
      {Array.from({ length: 6 }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </Grid>
  )
}
```

### Pattern 3: Inline Loading
```tsx
import InlineLoading from '@/components/ui/InlineLoading'

{isUpdating && <InlineLoading message="Saving..." size="sm" />}
```

### Pattern 4: Empty States
```tsx
import { NoItemsYet } from '@/components/ui/EmptyState'

if (items.length === 0) {
  return <NoItemsYet itemName="Products" onAddNew={handleAddNew} />
}
```

### Pattern 5: Progressive Loading
```tsx
import ProgressiveLoader from '@/components/ui/ProgressiveLoader'
import { SkeletonList } from '@/components/ui/Skeleton'

<ProgressiveLoader
  isLoading={isLoading}
  skeleton={<SkeletonList items={5} />}
>
  <ItemList items={items} />
</ProgressiveLoader>
```

---

## Benefits

✅ **Better UX**: Clear feedback during loading
✅ **No Layout Shift**: Skeleton loaders match final content
✅ **Consistency**: Same loading patterns everywhere
✅ **Professional**: Polished feel with animations
✅ **Accessibility**: Screen reader friendly loading messages
✅ **Maintainability**: Centralized loading logic

---

## Breaking Changes

**Risk Level**: VERY LOW

**Potential Issues**:
- Components with custom loading states may need updates

**Mitigation**:
- All new components, no breaking changes
- Gradual adoption in existing components
- Keep old loading states during migration

---

## Implementation Checklist

- [ ] Create `components/ui/Skeleton.tsx`
- [ ] Create `components/ui/EmptyState.tsx`
- [ ] Create `components/ui/LoadingOverlay.tsx`
- [ ] Create `components/ui/InlineLoading.tsx`
- [ ] Create `components/ui/ProgressiveLoader.tsx`
- [ ] Create `hooks/useLoading.ts`
- [ ] Add animations to `globals.css`
- [ ] Update MenuManagement with better loading
- [ ] Update OrdersManagement with better loading
- [ ] Update MenuDisplay with better loading
- [ ] Update dashboard page with better loading
- [ ] Test all loading states
- [ ] Document usage patterns

**Estimated Effort**: 2-3 days
**Risk**: VERY LOW (new components only)
