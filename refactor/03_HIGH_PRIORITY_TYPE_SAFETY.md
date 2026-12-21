# HIGH PRIORITY: Improve Type Safety

## Current Issues

**Problems Identified**:
- Type definitions duplicated across files (MenuItem, Order, etc.)
- Some usage of `any` type (auth-context.tsx, error handlers)
- Missing interfaces for API responses
- Inconsistent type naming conventions
- No centralized type definitions
- Props interfaces defined inline in components

**Examples of Duplication**:

```typescript
// components/customer/MenuDisplay.tsx
interface MenuItem {
  id: number
  name: string
  price: number
  description?: string
  is_available: boolean
  category?: string
}

// components/owner/MenuManagement.tsx
interface MenuItem {
  id: number
  name: string
  price: number
  description?: string
  is_available: boolean
  category?: string
}

// lib/constants.ts
export interface MenuItem {
  id: number
  item_name: string  // ❌ Different property name!
  price: number
  description: string
}
```

**Impact**:
- Risk of inconsistencies between components
- Difficult to maintain and update types
- No single source of truth for data models
- Type errors can slip through

---

## Proposed Solution

### 1. Create Centralized Type Definitions

**File**: `types/index.ts`

```typescript
// =============================================================================
// DATABASE MODELS (match Supabase schema exactly)
// =============================================================================

export interface MenuItem {
  id: number
  name: string
  price: number
  description?: string
  is_available: boolean
  category?: string
  created_at?: string
  updated_at?: string
}

export interface Category {
  id: number
  name: string
  display_order: number
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'collected' | 'completed'

export interface Order {
  id: number
  order_number: string
  verification_code: string
  status: OrderStatus
  total_amount: number
  created_at: string
  updated_at?: string
  completed_at?: string
}

export interface OrderItem {
  id: number
  order_id: number
  order_number: string
  verification_code: string
  menu_item_id: number
  menu_item_name: string
  price_per_item: number
  quantity: number
  total_price: number
  created_at?: string
}

export interface ShopStatus {
  id: number
  is_open: boolean
  updated_at: string
}

export interface UserProfile {
  id: string
  email: string
  role: 'owner' | 'customer'
  created_at: string
}

// =============================================================================
// APPLICATION TYPES (derived from database models)
// =============================================================================

export interface CartItem {
  id: number
  name: string
  price: number
  quantity: number
}

export interface OrderSummary {
  items: CartItem[]
  total: number
}

export interface MenuItemWithVariants extends MenuItem {
  variants?: MenuItemVariant[]
}

export interface MenuItemVariant {
  id: number
  menu_item_id: number
  variant_name: string
  price_adjustment: number
}

// Order with expanded details
export interface OrderWithItems extends Order {
  items: OrderItem[]
}

// =============================================================================
// UI COMPONENT PROPS TYPES
// =============================================================================

export interface ThemeProps {
  isDark?: boolean
}

export interface LoadingProps {
  isLoading: boolean
  message?: string
}

// =============================================================================
// API RESPONSE TYPES
// =============================================================================

export interface ApiResponse<T = unknown> {
  success: boolean
  data?: T
  error?: string
  message?: string
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

// API Error Response
export interface ApiError {
  error: string
  code?: string
  details?: Record<string, unknown>
}

// Menu API Responses
export type GetMenuItemsResponse = ApiResponse<MenuItem[]>
export type CreateMenuItemResponse = ApiResponse<MenuItem>
export type UpdateMenuItemResponse = ApiResponse<MenuItem>
export type DeleteMenuItemResponse = ApiResponse<{ id: number }>

// Order API Responses
export type GetOrdersResponse = ApiResponse<OrderWithItems[]>
export type CreateOrderResponse = ApiResponse<{ 
  order: Order
  orderNumber: string
  verificationCode: string
}>
export type UpdateOrderStatusResponse = ApiResponse<Order>

// Category API Responses
export type GetCategoriesResponse = ApiResponse<Category[]>
export type CreateCategoryResponse = ApiResponse<Category>

// Shop Status API Responses
export type GetShopStatusResponse = ApiResponse<{ is_open: boolean }>
export type UpdateShopStatusResponse = ApiResponse<{ 
  is_open: boolean
  resetMessage?: string
}>

// User/Auth API Responses
export type GetUserRoleResponse = ApiResponse<{ role: string }>

// =============================================================================
// FORM TYPES
// =============================================================================

export interface MenuItemFormData {
  name: string
  price: string | number
  description?: string
  category: string
}

export interface CategoryFormData {
  name: string
  display_order?: number
  is_active?: boolean
}

export interface LoginFormData {
  email: string
  password: string
}

// =============================================================================
// UTILITY TYPES
// =============================================================================

// Make all properties optional (for partial updates)
export type PartialMenuItem = Partial<MenuItem>
export type PartialOrder = Partial<Order>
export type PartialCategory = Partial<Category>

// Pick specific properties
export type MenuItemPreview = Pick<MenuItem, 'id' | 'name' | 'price' | 'is_available'>
export type OrderPreview = Pick<Order, 'id' | 'order_number' | 'status' | 'created_at'>

// Omit specific properties (for create operations without id)
export type NewMenuItem = Omit<MenuItem, 'id' | 'created_at' | 'updated_at'>
export type NewOrder = Omit<Order, 'id' | 'created_at' | 'updated_at'>
export type NewCategory = Omit<Category, 'id' | 'created_at' | 'updated_at'>

// =============================================================================
// TYPE GUARDS (Runtime type checking)
// =============================================================================

export function isMenuItem(obj: unknown): obj is MenuItem {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    'id' in obj &&
    'name' in obj &&
    'price' in obj &&
    typeof (obj as MenuItem).id === 'number' &&
    typeof (obj as MenuItem).name === 'string' &&
    typeof (obj as MenuItem).price === 'number'
  )
}

export function isOrder(obj: unknown): obj is Order {
  return (
    typeof obj === 'object' &&
    obj !== null &&
    'id' in obj &&
    'order_number' in obj &&
    'status' in obj &&
    typeof (obj as Order).id === 'number' &&
    typeof (obj as Order).order_number === 'string'
  )
}

export function isValidOrderStatus(status: string): status is OrderStatus {
  return ['pending', 'preparing', 'ready', 'collected', 'completed'].includes(status)
}

// =============================================================================
// CONSTANTS (Type-safe)
// =============================================================================

export const ORDER_STATUSES: readonly OrderStatus[] = [
  'pending',
  'preparing', 
  'ready',
  'collected',
  'completed',
] as const

export const USER_ROLES = {
  OWNER: 'owner',
  CUSTOMER: 'customer',
} as const

export type UserRole = typeof USER_ROLES[keyof typeof USER_ROLES]
```

---

### 2. Update Auth Context to Remove `any`

**File**: `lib/auth-context.tsx`

**Before**:
```tsx
const signIn = async (email: string, password: string) => {
  // ...
  } catch (err: any) {  // ❌ Using 'any'
    console.error('[auth] unexpected error:', err?.message || err)
    return { error: { message: err?.message || 'Authentication error occurred' } }
  }
}
```

**After**:
```tsx
import type { AuthError } from '@supabase/supabase-js'

interface SignInResult {
  error?: AuthError | { message: string }
}

const signIn = async (email: string, password: string): Promise<SignInResult> => {
  if (!supabase) return { error: { message: 'Supabase not configured' } }

  try {
    // ... validation logic
    
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    })

    if (error) {
      console.error('[auth] signIn error:', error.message)
      return { error }
    }

    if (data?.user && data?.session) {
      setUser(data.user)
      setSession(data.session)
      return {}
    }

    return { error: { message: 'Authentication failed' } }

  } catch (err) {
    // Type-safe error handling
    const error = err as Error
    console.error('[auth] unexpected error:', error.message)
    return { error: { message: error.message || 'Authentication error occurred' } }
  }
}
```

---

### 3. Create Type-Safe API Client

**File**: `lib/api/client.ts`

```typescript
import type { ApiResponse, ApiError } from '@/types'

class ApiClient {
  private baseUrl: string

  constructor(baseUrl = '/api') {
    this.baseUrl = baseUrl
  }

  private async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<ApiResponse<T>> {
    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        headers: {
          'Content-Type': 'application/json',
          ...options?.headers,
        },
        ...options,
      })

      const data = await response.json()

      if (!response.ok) {
        return {
          success: false,
          error: data.error || 'Request failed',
        }
      }

      return {
        success: true,
        data,
      }
    } catch (error) {
      const err = error as Error
      return {
        success: false,
        error: err.message || 'Network error',
      }
    }
  }

  async get<T>(endpoint: string, token?: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
  }

  async post<T>(
    endpoint: string,
    body: unknown,
    token?: string
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
  }

  async put<T>(
    endpoint: string,
    body: unknown,
    token?: string
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body),
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
  }

  async delete<T>(endpoint: string, token?: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
  }
}

export const apiClient = new ApiClient()
```

---

### 4. Create Type-Safe API Service Layer

**File**: `lib/api/menu.service.ts`

```typescript
import { apiClient } from './client'
import type {
  MenuItem,
  GetMenuItemsResponse,
  CreateMenuItemResponse,
  UpdateMenuItemResponse,
  DeleteMenuItemResponse,
  NewMenuItem,
  PartialMenuItem,
} from '@/types'

export const menuService = {
  async getAll(token: string): Promise<GetMenuItemsResponse> {
    return apiClient.get<MenuItem[]>('/menu-items', token)
  },

  async getById(id: number, token: string): Promise<ApiResponse<MenuItem>> {
    return apiClient.get<MenuItem>(`/menu-items/${id}`, token)
  },

  async create(
    item: NewMenuItem,
    token: string
  ): Promise<CreateMenuItemResponse> {
    return apiClient.post<MenuItem>('/menu-items', item, token)
  },

  async update(
    id: number,
    updates: PartialMenuItem,
    token: string
  ): Promise<UpdateMenuItemResponse> {
    return apiClient.put<MenuItem>(`/menu-items/${id}`, updates, token)
  },

  async delete(id: number, token: string): Promise<DeleteMenuItemResponse> {
    return apiClient.delete<{ id: number }>(`/menu-items/${id}`, token)
  },

  async toggleAvailability(
    id: number,
    isAvailable: boolean,
    token: string
  ): Promise<UpdateMenuItemResponse> {
    return this.update(id, { is_available: isAvailable }, token)
  },
}
```

**File**: `lib/api/order.service.ts`

```typescript
import { apiClient } from './client'
import type {
  Order,
  OrderWithItems,
  GetOrdersResponse,
  CreateOrderResponse,
  UpdateOrderStatusResponse,
  OrderStatus,
  OrderSummary,
} from '@/types'

export const orderService = {
  async getAll(token: string): Promise<GetOrdersResponse> {
    return apiClient.get<OrderWithItems[]>('/orders', token)
  },

  async getById(
    orderNumber: string,
    verificationCode: string
  ): Promise<ApiResponse<OrderWithItems>> {
    return apiClient.get<OrderWithItems>(
      `/order-tracking?order_number=${orderNumber}&verification_code=${verificationCode}`
    )
  },

  async create(orderData: OrderSummary): Promise<CreateOrderResponse> {
    return apiClient.post<{
      order: Order
      orderNumber: string
      verificationCode: string
    }>('/orders', orderData)
  },

  async updateStatus(
    orderNumber: string,
    status: OrderStatus,
    token: string
  ): Promise<UpdateOrderStatusResponse> {
    return apiClient.put<Order>(
      `/orders/${orderNumber}`,
      { status },
      token
    )
  },
}
```

---

### 5. Update Component Type Definitions

**File**: `components/customer/MenuDisplay.tsx`

**Before**:
```tsx
interface MenuItem {
  id: number
  name: string
  price: number
  description?: string
  is_available: boolean
  category?: string
}

interface MenuDisplayProps {
  onOrderComplete: (orderData: { items: Array<{ id: number, name: string, price: number, quantity: number }>, total: number }) => void
}
```

**After**:
```tsx
import type { MenuItem, CartItem, OrderSummary } from '@/types'

interface MenuDisplayProps {
  onOrderComplete: (orderData: OrderSummary) => void
}

export default function MenuDisplay({ onOrderComplete }: MenuDisplayProps) {
  const [allMenuItems, setAllMenuItems] = useState<MenuItem[]>([])
  const [orderBasket, setOrderBasket] = useState<CartItem[]>([])
  // ...
}
```

**File**: `components/owner/MenuManagement.tsx`

**Before**:
```tsx
interface MenuItem {
  id: number
  name: string
  price: number
  description?: string
  is_available: boolean
  category?: string
}

interface ToastState {
  show: boolean
  message: string
  type: 'success' | 'error' | 'info'
}
```

**After**:
```tsx
import type { MenuItem, Category } from '@/types'

// UI-specific types can stay in component or move to types/ui.ts
interface ToastState {
  show: boolean
  message: string
  type: 'success' | 'error' | 'info'
}

interface ConfirmState {
  show: boolean
  title: string
  message: string
  onConfirm: () => void
}

export default function MenuManagement() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  // ...
}
```

---

### 6. Create UI-Specific Types

**File**: `types/ui.ts`

```typescript
export type ToastType = 'success' | 'error' | 'info' | 'warning'

export interface ToastState {
  show: boolean
  message: string
  type: ToastType
}

export interface ConfirmModalState {
  show: boolean
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  onConfirm: () => void
}

export interface LoadingState {
  isLoading: boolean
  message?: string
}

export interface ErrorState {
  hasError: boolean
  message?: string
  code?: string
}

export interface PaginationState {
  page: number
  pageSize: number
  total: number
}

export interface SortState {
  field: string
  direction: 'asc' | 'desc'
}

export interface FilterState {
  [key: string]: string | number | boolean | undefined
}

// Component prop types
export interface BaseComponentProps {
  className?: string
  children?: React.ReactNode
}

export interface ThemedComponentProps extends BaseComponentProps {
  isDark?: boolean
}
```

---

### 7. Update tsconfig.json for Better Type Checking

**File**: `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "es5",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "react-jsx",
    "incremental": true,
    
    // ✅ Enhanced type checking
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,
    
    "plugins": [
      {
        "name": "next"
      }
    ],
    "baseUrl": ".",
    "paths": {
      "@/*": ["./*"],
      "@/types": ["./types"],
      "@/types/*": ["./types/*"]
    }
  },
  "include": [
    "next-env.d.ts",
    "**/*.ts",
    "**/*.tsx",
    ".next/types/**/*.ts",
    ".next/dev/types/**/*.ts"
  ],
  "exclude": ["node_modules"]
}
```

---

### 8. Create Type Definition Documentation

**File**: `types/README.md`

```markdown
# Type Definitions Guide

## Overview

All TypeScript types for the REVOXZECHAI project are centralized in the `/types` directory.

## File Structure

```
types/
├── index.ts       # Core data models, API types
├── ui.ts          # UI component types
└── README.md      # This file
```

## Naming Conventions

### Interfaces
- Use PascalCase: `MenuItem`, `OrderStatus`
- Prefix with `I` only if there's a naming conflict

### Types
- Use PascalCase for type aliases: `OrderStatus`, `UserRole`
- Use SCREAMING_SNAKE_CASE for constants: `ORDER_STATUSES`

### Response Types
- Suffix with `Response`: `GetMenuItemsResponse`
- Use generic `ApiResponse<T>` wrapper

### Form Data
- Suffix with `FormData`: `MenuItemFormData`

### Derived Types
- Prefix with `New` for create operations: `NewMenuItem`
- Prefix with `Partial` for updates: `PartialMenuItem`
- Suffix with `Preview` for minimal data: `MenuItemPreview`

## Usage Examples

### Importing Types
```typescript
// Import specific types
import type { MenuItem, Order, OrderStatus } from '@/types'

// Import UI types
import type { ToastState, LoadingState } from '@/types/ui'
```

### Using Types in Components
```typescript
import type { MenuItem } from '@/types'

export default function MenuList() {
  const [items, setItems] = useState<MenuItem[]>([])
  // ...
}
```

### Type Guards
```typescript
import { isMenuItem, isValidOrderStatus } from '@/types'

function processData(data: unknown) {
  if (isMenuItem(data)) {
    console.log(data.name) // TypeScript knows this is safe
  }
}
```

## Best Practices

1. **Always import types with `type` keyword** for better tree-shaking
2. **Use strict types** - avoid `any` and `unknown` unless necessary
3. **Create type guards** for runtime validation
4. **Document complex types** with JSDoc comments
5. **Keep types DRY** - use utility types like `Pick`, `Omit`, `Partial`

## Migration Checklist

- [ ] Remove duplicate type definitions from components
- [ ] Update imports to use centralized types
- [ ] Replace `any` with proper types
- [ ] Add type guards where needed
- [ ] Update API responses to use typed wrappers
```

---

## Migration Guide

### Phase 1: Create Type Definitions (No Breaking Changes)
1. Create `types/index.ts` with all core types
2. Create `types/ui.ts` with UI types
3. Create `types/README.md` documentation
4. Create `lib/api/client.ts` and service files

### Phase 2: Update Core Files
1. Update `lib/auth-context.tsx` to remove `any`
2. Update `tsconfig.json` with stricter settings
3. Run `npm run build` to check for type errors

### Phase 3: Refactor Components (Gradual)
**For each component**:
1. Remove inline type definitions
2. Import from `@/types`
3. Update component props
4. Test component

**Priority Order**:
1. MenuDisplay.tsx
2. MenuManagement.tsx
3. OrdersManagement.tsx
4. OrderProgressTracker.tsx
5. All other components

### Phase 4: Remove Legacy Types
1. Update `lib/constants.ts` to remove old `MenuItem` interface
2. Search for remaining inline types
3. Final type check with `npm run build`

---

## Benefits

✅ **Single Source of Truth**: All types in one place
✅ **Better IntelliSense**: Improved autocomplete and type hints
✅ **Catch Errors Early**: Type errors caught at compile time
✅ **Self-Documenting**: Types serve as documentation
✅ **Easier Refactoring**: Change type once, see all usages
✅ **API Contract**: Clear contract between frontend and backend

---

## Breaking Changes

**Risk Level**: LOW

**Potential Issues**:
- Components importing inline types will need updates
- Some `any` usage may surface previously hidden type errors
- Property name mismatches (e.g., `item_name` vs `name`)

**Mitigation**:
- Gradual migration, one component at a time
- Keep old types temporarily with `@deprecated` comments
- Use type guards for runtime safety
- Comprehensive testing after each component update

---

## Implementation Checklist

- [ ] Create `types/index.ts`
- [ ] Create `types/ui.ts`
- [ ] Create `types/README.md`
- [ ] Create `lib/api/client.ts`
- [ ] Create `lib/api/menu.service.ts`
- [ ] Create `lib/api/order.service.ts`
- [ ] Update `tsconfig.json`
- [ ] Update `lib/auth-context.tsx`
- [ ] Refactor MenuDisplay component
- [ ] Refactor MenuManagement component
- [ ] Refactor OrdersManagement component
- [ ] Remove duplicate types from all components
- [ ] Run `npm run build` and fix type errors
- [ ] Update documentation

**Estimated Effort**: 2-3 days
**Risk**: LOW (mostly additive changes, gradual migration)
