# HIGH PRIORITY: Extract Reusable UI Components

## Current Issues

**Duplication Found**:
- Button styles repeated across 15+ files
- Card components with identical structure in MenuDisplay, MenuManagement, OrdersManagement
- Input fields with same validation logic
- Modal patterns repeated (Toast, ConfirmModal are good, but more needed)
- Theme color variables duplicated in multiple components

**Impact**: 
- Maintenance burden (change in one place requires changes in many)
- Inconsistent UI behavior
- Increased bundle size
- Difficult to ensure accessibility compliance

---

## Setup Required

Install additional dependencies for the design system:

```bash
npm install class-variance-authority clsx tailwind-merge
```

---

## 1. Button Component

**File**: `components/ui/Button.tsx`

```tsx
'use client'

import { ButtonHTMLAttributes, forwardRef } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'

const buttonVariants = cva(
  // Base styles
  'inline-flex items-center justify-center rounded-lg font-bold transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-accent hover:bg-primary-600 focus:ring-primary-500',
        secondary: 'bg-secondary text-primary hover:bg-secondary-600 focus:ring-secondary-500',
        danger: 'bg-red-500 text-white hover:bg-red-600 focus:ring-red-500',
        ghost: 'bg-transparent hover:bg-gray-100 dark:hover:bg-gray-800',
        outline: 'border-2 border-current bg-transparent hover:bg-current/10',
      },
      size: {
        sm: 'px-3 py-1.5 text-sm',
        md: 'px-4 py-2 text-base',
        lg: 'px-6 py-3 text-lg',
        xl: 'px-8 py-4 text-xl',
      },
      fullWidth: {
        true: 'w-full',
        false: 'w-auto',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
      fullWidth: false,
    },
  }
)

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      fullWidth,
      isLoading,
      leftIcon,
      rightIcon,
      children,
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <button
        className={buttonVariants({ variant, size, fullWidth, className })}
        ref={ref}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && (
          <svg
            className="animate-spin -ml-1 mr-2 h-4 w-4"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {!isLoading && leftIcon && <span className="mr-2">{leftIcon}</span>}
        {children}
        {!isLoading && rightIcon && <span className="ml-2">{rightIcon}</span>}
      </button>
    )
  }
)

Button.displayName = 'Button'

export default Button
```

**Usage Example**:
```tsx
// Before (scattered across files):
<button className="px-4 py-2 bg-secondary text-primary rounded-lg font-bold hover:bg-secondary-600">
  Order Now
</button>

// After (consistent, reusable):
import Button from '@/components/ui/Button'

<Button variant="secondary" size="md">Order Now</Button>
<Button variant="primary" isLoading={isSubmitting}>Submit Order</Button>
<Button variant="danger" leftIcon={<Trash2 />}>Delete</Button>
```

**Breaking Changes**: None (new component)

---

## 2. Card Component

**File**: `components/ui/Card.tsx`

```tsx
'use client'

import { HTMLAttributes, forwardRef } from 'react'
import { cn } from '@/lib/utils'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  isDark?: boolean
  noPadding?: boolean
  hover?: boolean
}

const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, isDark = true, noPadding = false, hover = false, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          'rounded-lg border transition-all',
          isDark 
            ? 'bg-gray-800 border-gray-700' 
            : 'bg-white border-gray-200 shadow-md',
          !noPadding && 'p-4 sm:p-6',
          hover && 'hover:shadow-lg hover:scale-[1.02]',
          className
        )}
        {...props}
      >
        {children}
      </div>
    )
  }
)

Card.displayName = 'Card'

export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('mb-4', className)} {...props} />
  )
)
CardHeader.displayName = 'CardHeader'

export const CardTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3 ref={ref} className={cn('text-xl font-bold', className)} {...props} />
  )
)
CardTitle.displayName = 'CardTitle'

export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('', className)} {...props} />
  )
)
CardContent.displayName = 'CardContent'

export const CardFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('mt-4 flex items-center gap-2', className)} {...props} />
  )
)
CardFooter.displayName = 'CardFooter'

export default Card
```

**Helper Utility** (`lib/utils.ts`):
```tsx
import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
```

**Usage Example**:
```tsx
// Before (repeated in MenuManagement, OrdersManagement):
<div className={`${cardBg} border ${cardBorder} rounded-lg p-6`}>
  <h3 className={`text-xl font-bold ${textPrimary} mb-4`}>Order #123</h3>
  <div>Content here</div>
</div>

// After:
import Card, { CardHeader, CardTitle, CardContent } from '@/components/ui/Card'

<Card isDark={isDarkTheme}>
  <CardHeader>
    <CardTitle>Order #123</CardTitle>
  </CardHeader>
  <CardContent>Content here</CardContent>
</Card>
```

**Breaking Changes**: None (new component)

---

## 3. Input Component

**File**: `components/ui/Input.tsx`

```tsx
'use client'

import { InputHTMLAttributes, forwardRef } from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helperText?: string
  isDark?: boolean
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, helperText, isDark = true, ...props }, ref) => {
    const inputClasses = cn(
      'w-full px-4 py-2 rounded-lg border transition-all',
      'focus:outline-none focus:ring-2',
      isDark
        ? 'bg-gray-700 border-gray-600 text-white focus:ring-secondary focus:border-secondary'
        : 'bg-white border-gray-300 text-gray-900 focus:ring-primary focus:border-primary',
      error && 'border-red-500 focus:ring-red-500',
      className
    )

    return (
      <div className="w-full">
        {label && (
          <label className={cn(
            'block mb-2 font-medium',
            isDark ? 'text-gray-200' : 'text-gray-700'
          )}>
            {label}
          </label>
        )}
        <input ref={ref} className={inputClasses} {...props} />
        {error && (
          <p className="mt-1 text-sm text-red-500">{error}</p>
        )}
        {helperText && !error && (
          <p className={cn(
            'mt-1 text-sm',
            isDark ? 'text-gray-400' : 'text-gray-600'
          )}>
            {helperText}
          </p>
        )}
      </div>
    )
  }
)

Input.displayName = 'Input'

export default Input
```

**Usage Example**:
```tsx
// Before:
<input 
  className={`w-full px-4 py-2 ${isDarkTheme ? 'bg-gray-700 border-gray-600' : 'bg-white border-gray-300'} rounded-lg`}
  value={itemName}
  onChange={(e) => setItemName(e.target.value)}
/>

// After:
<Input
  label="Item Name"
  value={itemName}
  onChange={(e) => setItemName(e.target.value)}
  isDark={isDarkTheme}
  error={errors.itemName}
/>
```

**Breaking Changes**: None (new component)

---

## 4. Badge Component

**File**: `components/ui/Badge.tsx`

```tsx
'use client'

import { HTMLAttributes, forwardRef } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center justify-center rounded-full font-bold transition-all',
  {
    variants: {
      variant: {
        default: 'bg-gray-500 text-white',
        pending: 'bg-yellow-500 text-yellow-900',
        preparing: 'bg-blue-500 text-white',
        ready: 'bg-green-500 text-white',
        collected: 'bg-purple-500 text-white',
        completed: 'bg-green-600 text-white',
        error: 'bg-red-500 text-white',
        success: 'bg-green-500 text-white',
        warning: 'bg-yellow-500 text-yellow-900',
        info: 'bg-blue-500 text-white',
      },
      size: {
        sm: 'px-2 py-0.5 text-xs',
        md: 'px-3 py-1 text-sm',
        lg: 'px-4 py-2 text-base',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  }
)

export interface BadgeProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

const Badge = forwardRef<HTMLDivElement, BadgeProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(badgeVariants({ variant, size }), className)}
        {...props}
      />
    )
  }
)

Badge.displayName = 'Badge'

export default Badge
```

**Usage Example**:
```tsx
// Before:
<span className="px-3 py-1 bg-blue-500 text-white rounded-full text-sm font-bold">
  Preparing
</span>

// After:
<Badge variant="preparing">Preparing</Badge>
<Badge variant="ready" size="lg">Ready for Pickup</Badge>
```

**Breaking Changes**: None (new component)

---

## 5. Spinner/Loading Component

**File**: `components/ui/Spinner.tsx`

```tsx
'use client'

import { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export interface SpinnerProps extends HTMLAttributes<HTMLDivElement> {
  size?: 'sm' | 'md' | 'lg' | 'xl'
  variant?: 'primary' | 'secondary' | 'white'
}

const sizeClasses = {
  sm: 'h-4 w-4 border-2',
  md: 'h-8 w-8 border-2',
  lg: 'h-12 w-12 border-4',
  xl: 'h-16 w-16 border-4',
}

const variantClasses = {
  primary: 'border-primary border-t-transparent',
  secondary: 'border-secondary border-t-transparent',
  white: 'border-white border-t-transparent',
}

export default function Spinner({ 
  size = 'md', 
  variant = 'primary', 
  className,
  ...props 
}: SpinnerProps) {
  return (
    <div
      className={cn(
        'animate-spin rounded-full',
        sizeClasses[size],
        variantClasses[variant],
        className
      )}
      {...props}
    />
  )
}

// Loading Container for full-page loading states
export function LoadingContainer({ 
  message = 'Loading...', 
  isDark = true 
}: { 
  message?: string
  isDark?: boolean 
}) {
  return (
    <div className={cn(
      'min-h-screen flex items-center justify-center',
      isDark ? 'bg-gray-900' : 'bg-gray-50'
    )}>
      <div className="text-center">
        <Spinner size="lg" variant={isDark ? 'secondary' : 'primary'} className="mx-auto mb-4" />
        <p className={isDark ? 'text-white' : 'text-gray-900'}>{message}</p>
      </div>
    </div>
  )
}
```

**Usage Example**:
```tsx
// Before:
{isLoading && (
  <div className="min-h-screen flex items-center justify-center bg-gray-900">
    <div className="text-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-yellow-400 mx-auto mb-4"></div>
      <p className="text-white">Loading...</p>
    </div>
  </div>
)}

// After:
{isLoading && <LoadingContainer message="Loading dashboard..." isDark={isDarkTheme} />}

// Or inline:
<Button isLoading={isSubmitting}>Submit</Button>
```

**Breaking Changes**: None (new component)

---

## Implementation Steps

1. **Create utility function** (`lib/utils.ts`)
2. **Install dependencies**: `npm install class-variance-authority clsx tailwind-merge`
3. **Create components** in order: Button → Card → Input → Badge → Spinner
4. **Test each component** in isolation
5. **Gradually replace** old patterns:
   - Start with new features
   - Refactor existing components one at a time
   - Run tests after each replacement

**Estimated Effort**: 2-3 days
**Risk**: LOW (additive changes, no breaking changes)
