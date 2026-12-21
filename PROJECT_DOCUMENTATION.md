# REVOXCAFFENIO — Project Documentation

## Overview

REVOXCAFFENIO is a full-stack café ordering and kitchen display system (KDS) with customer self-ordering, admin dashboard, sales analytics, order tracking, and waiter views. Built with Next.js 16 (App Router) and Supabase.

**Branding:** RESTAURANT — Olive green `#566B30`, Cream `#F8FCEE`, Black `#000000`

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript + TSX |
| Styling | Tailwind CSS v3 + CSS keyframe animations |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth (with dev-mode bypass via deletable file) |
| Realtime | Supabase Realtime (`postgres_changes` subscriptions) |
| PDF | jsPDF v4 (client-side receipt generation) |
| Icons | lucide-react |
| Fonts | Montserrat (UI), DM Serif Display (hero headings) |
| CSS-in-JS | styled-jsx (bundled with Next.js) |

---

## Project Structure

```
REVOXCAFFENIO/
├── app/                          # Next.js App Router pages
│   ├── api/                      # API route handlers
│   │   ├── analytics/order-types/
│   │   ├── categories/
│   │   ├── dev-auth/
│   │   ├── fix-sequence/
│   │   ├── kds/[station]/
│   │   ├── menu/
│   │   ├── menu-items/
│   │   ├── menu-simple/
│   │   ├── order-tracking/
│   │   ├── orders/track/
│   │   ├── sales/export/
│   │   ├── shop-status/reset-orders/
│   │   ├── stations/
│   │   ├── tables/
│   │   ├── test/
│   │   ├── test-role/
│   │   └── user-role/
│   ├── customer/                 # Customer-facing pages
│   │   ├── home/
│   │   ├── menu/
│   │   ├── order-completed/
│   │   ├── order-number/
│   │   ├── order-summary/
│   │   ├── order-tracking/
│   │   └── track-order/
│   ├── dashboard/                # Admin dashboard
│   ├── kds/[station]/            # Kitchen Display System
│   ├── login/                    # Admin login
│   ├── sales/                    # Sales analytics dashboard
│   │   └── login/                # Separate sales login
│   ├── track/                    # Order tracking page
│   ├── waiter/                   # Waiter table view
│   │   └── table/[id]/
│   ├── globals.css               # Global styles + animations
│   ├── layout.tsx                # Root layout (AuthProvider)
│   └── page.tsx                  # Redirects to /customer/home
├── components/                   # React components
│   ├── admin/                    # Admin UI components
│   ├── auth/                     # Auth-related components
│   ├── customer/                 # Customer-facing components
│   │   ├── MenuDisplay.tsx
│   │   ├── OrderProgressTracker.tsx
│   │   ├── OrderTrackingClient.tsx
│   │   └── ShopClosedMessage.tsx
│   ├── kds/                      # KDS components
│   │   └── KDSScreen.tsx
│   ├── owner/                    # Owner dashboard components
│   │   ├── CategoryManagement.tsx
│   │   ├── MenuManagement.tsx
│   │   ├── OrdersManagement.tsx
│   │   └── StationStatus.tsx
│   └── ui/                       # Reusable UI primitives
│       ├── AppBackground.tsx
│       ├── ConfirmModal.tsx
│       └── Toast.tsx
├── lib/                          # Core application logic
│   ├── supabase.ts               # Supabase client + types + helpers
│   ├── auth-context.tsx          # Auth context (dev mode + real auth)
│   ├── api-auth.ts               # Server-side auth validation
│   ├── orderSystem.ts            # Order number / verification generation
│   ├── security.ts               # Security utilities (sanitization, rate limiting)
│   ├── validation.ts             # Input validation
│   ├── theme.ts                  # Brand color constants
│   ├── adminTheme.ts             # Admin dashboard theme (dark/light)
│   ├── constants.ts              # Legacy empty constants
│   ├── middleware-auth.ts        # Server auth helpers
│   ├── shopManagement.ts         # Shop open/close
│   ├── trackingSystem.ts         # Order tracking system
│   ├── trackingDemo.ts           # Demo tracking data
│   ├── supabaseIntegration.ts    # Integration layer
│   ├── supabase-secure.ts        # Legacy secure adapter (SecureSupabaseOrderManager)
│   ├── waiterMockData.ts         # Mock waiter table data
│   ├── dateUtils.ts              # Date utilities
│   ├── create-owner-account.ts   # Owner account creation script
│   ├── demo-sales-data.ts        # DELETE to revert sales to live data
│   ├── demo-kds-data.ts          # DELETE to revert KDS to live data
│   ├── demo-station-data.ts      # DELETE to revert stations to live
│   ├── demo-tables-data.ts       # DELETE to revert tables to live
│   ├── demo-tracking-data.ts     # DELETE to revert tracking to live
│   └── dev-auth.ts               # DELETE to revert to real Supabase auth
├── public/                       # Static assets
│   ├── brand-logo.png
│   ├── images/                   # User-added images
│   ├── *.webp                    # Various webp images
│   └── download (7).jpg          # Background image
├── middleware.ts                 # Security headers, rate limiting, route protection
├── next.config.js                # Next.js configuration
├── tailwind.config.js            # Tailwind configuration
├── tsconfig.json                 # TypeScript config
├── package.json                  # Dependencies & scripts
├── netlify.toml                  # Netlify deployment configuration
└── .env.local                    # Environment variables (Supabase keys)
```

---

## Database Schema (Supabase)

### Tables

**`menu_items`**
| Column | Type | Notes |
|---|---|---|
| `id` | integer (PK) | Auto-increment |
| `name` | text | Item name |
| `price` | numeric | Price in INR |
| `description` | text | Optional |
| `is_available` | boolean | Controls menu visibility |
| `category` | text | eg. starters, dosa, curry, beverages |
| `created_at` | timestamptz | |

**`orders`**
| Column | Type | Notes |
|---|---|---|
| `id` | integer (PK) | Auto-increment, unique |
| `order_number` | text | Sequential, resets when shop opens (NOT unique across days) |
| `verification_code` | text | Random 4-digit code |
| `customer_name` | text | |
| `customer_phone` | text | |
| `total_amount` | numeric | |
| `status` | text | pending → preparing → ready → completed / collected / cancelled |
| `order_type` | text | dine_in or take_away |
| `created_at` | timestamptz | Stored in IST directly |
| `updated_at` | timestamptz | |

**`order_items`**
| Column | Type | Notes |
|---|---|---|
| `id` | integer (PK) | Auto-increment |
| `order_id` | integer (FK → orders.id) | |
| `order_number` | text | |
| `verification_code` | text | |
| `menu_item_name` | text | Denormalized name at time of order |
| `price_per_item` | numeric | |
| `quantity` | integer | |
| `total_price` | numeric | |
| `status` | text | Individual item status |
| `created_at` | timestamptz | |

**`shop_status`**
| Column | Type | Notes |
|---|---|---|
| `id` | integer (PK) | |
| `status` | text | open / closed |
| `is_open` | boolean | Used by `get_shop_status()` RPC |
| `updated_at` | timestamptz | |

**`user_roles`**
| Column | Type | Notes |
|---|---|---|
| `user_id` | uuid (FK → auth.users) | |
| `role` | text | owner / sales / customer |

**`kds_stations`**, **`station_categories`** — KDS station-to-category mappings

### SQL Functions (RPCs)

- **`get_shop_status()`** → returns `boolean` (true = open, false = closed)
- **`update_shop_status(new_status text)`** → opens/closes shop + resets order counter
- **`get_next_order_number()`** → returns next sequential integer (counter resets when shop opens)

---

## Customer Flow (Public)

```
Home (/customer/home)
  │
  ▼
Menu (/customer/menu)
  │  └ Category tabs + basket management (localStorage)
  │
  ▼
Order Summary (/customer/order-summary)
  │  └ Review items, choose Dine In / Take Away
  │
  ▼
Order Number (/customer/order-number)
  │  └ POST /api/orders → places order
  │  └ Shows Order # + Verification Code
  │
  ▼
Order Tracking (/customer/order-tracking?orderNumber=X&verificationNumber=Y)
  │  └ Station-level live tracking with progress bars
  │  └ Audio alerts on status change
  │  └ Desktop notifications
  │
  ▼
Order Completed (/customer/order-completed)
     └ PDF receipt auto-download (jsPDF)
     └ "Order Again" button
```

**Key behaviors:**
- Basket stored in `localStorage` (key: `orderBasket`)
- Pending order stored in `sessionStorage` (key: `pendingOrder`)
- Receipt download tracked in `localStorage` (key: `receipt-downloaded-{orderNum}`)
- Shop status checked via `get_shop_status()` RPC + Realtime subscription
- Menu items loaded via `/api/menu?category=X`

---

## Admin Dashboard Flow

```
/login
  │  └ Dev mode: admin@restaurant.com / admin123 (when lib/dev-auth.ts exists)
  │  └ Production: real Supabase auth with user_roles table
  │
  ▼
/dashboard (3 tabs)
  ├── Orders Tab (OrdersManagement.tsx)
  │   ├── List all active (non-completed) orders
  │   ├── Status progression: pending → preparing → ready → collected
  │   ├── Dine-in table assignment overlay
  │   ├── Bell sound on new orders
  │   ├── Realtime updates via Supabase Realtime
  │   └── API: GET /api/orders, PATCH /api/orders
  │
  ├── Menu Tab (MenuManagement.tsx)
  │   ├── CRUD for menu items
  │   ├── Category management
  │   ├── Toggle availability
  │   └── API: GET/POST /api/menu
  │
  └── Stations Tab (StationStatus.tsx)
      ├── Station order counts (pending/preparing/ready)
      ├── Bottleneck detection (≥3 pending)
      └── API: GET /api/stations

/sales
  ├── Analytics tab
  │   ├── Today's revenue, order count, peak time
  │   ├── Top 5 items donut chart (SVG)
  │   ├── All items sold list
  │   ├── Orders by hour bar chart (clickable modal)
  │   └── Order type breakdown (dine-in vs take-away)
  ├── History tab
  │   ├── Completed orders with expand/collapse
  │   └── Per-order items with pricing
  └── CSV Export (quick today / custom date range)
```

---

## KDS (Kitchen Display System)

**Stations (Indian-style):**
1. `dosa-counter` — Dosa Kitchen Display
2. `juice-station` — Beverages Kitchen Display
3. `grill-station` — Grill Kitchen Display
4. `curry-counter` — Curry Kitchen Display
5. `dessert-counter` — Dessert Kitchen Display
6. `tiffin-counter` — Tiffin Kitchen Display

**Behavior:**
- Fetches orders via `GET /api/kds/{station}` every 15 seconds (polling)
- Orders display with elapsed time, order type (DINE IN / TAKE AWAY)
- Double-tap to advance status: PENDING → PREPARING → READY
- Audio alert (Web Audio API) when new orders arrive
- Vertical scrolling list, newest at bottom
- Status colors: PENDING = yellow `#E5C100`, PREPARING = orange `#F39C12`, READY = green `#27AE60`

**Live mode** (when demo file deleted): Queries `order_items` joined through `menu_items.category_id` → `station_categories.station_id` → `kds_stations`

---

## API Routes Reference

| Route | Method | Auth | Purpose | Payload |
|---|---|---|---|---|
| `/api/menu` | GET | Public | Fetch menu items | `?category=X` optional |
| `/api/menu` | POST | Owner | Add menu item | `{ name, price, category, description }` |
| `/api/menu` | PATCH | Owner | Update menu item | `{ id, name?, price?, ... }` |
| `/api/menu` | DELETE | Owner | Delete menu item | `{ id }` |
| `/api/categories` | GET | Public | Get categories | `?active_only=true` |
| `/api/orders` | GET | Public* / Admin | Fetch orders | `?orderNumber=X&verificationNumber=Y` for public |
| `/api/orders` | POST | Public | Place order | `{ items, customerInfo, totalAmount, orderType }` |
| `/api/orders` | PATCH | Admin | Update order status | `{ orderId, status }` |
| `/api/order-tracking` | POST | Public | Track order | `{ orderNumber, verificationNumber }` |
| `/api/sales` | GET | Admin | Sales analytics | — |
| `/api/sales/export` | POST | Admin | CSV export | `{ startDate, endDate }` |
| `/api/shop-status` | GET | Public | Get open/closed | — |
| `/api/shop-status` | POST | Owner | Toggle shop | `{ status: "open"|"closed" }` |
| `/api/stations` | GET | Public | Station data | — |
| `/api/tables` | GET | Public | Table occupancy | — |
| `/api/kds/[station]` | GET | Public | KDS orders per station | — |
| `/api/dev-auth` | GET | Public | Check dev auth enabled | — |
| `/api/dev-auth` | POST | Public | Dev login | `{ email, password }` |
| `/api/analytics/order-types` | GET | Public | Dine-in vs take-away | `?date=today\|week\|month` |

> \* Public GET requires both `orderNumber` + `verificationNumber` query params.

---

## Auth System

### Dual Mode

**Dev Mode** (when `lib/dev-auth.ts` exists):
- Credentials: `admin@restaurant.com` / `admin123`
- Login: POST `/api/dev-auth` → returns fake user + session
- API auth: `api-auth.ts` checks `fs.existsSync('lib/dev-auth.ts')` → bypasses JWT
- Client session: `auth-context.tsx` stores fake session with `access_token: 'dev-token'`
- All admin components use `useAuth()` context session (NOT `supabase.auth.getSession()`)
- **Delete `lib/dev-auth.ts` + restart server to revert**

**Production Mode** (after deleting `lib/dev-auth.ts`):
- Supabase Auth via `supabase.auth.signInWithPassword()`
- JWT validation in API routes via `validateApiAuth()`
- Role-based access via `user_roles` table (owner / sales / customer)
- Session persisted in localStorage via Supabase SSR client

### Middleware Protection
- Dashboard and Sales routes are **NOT protected at middleware level** (client-side auth only)
- Protected API routes require `Authorization: Bearer <token>` header
- Public API paths are whitelisted in `middleware.ts` `PUBLIC_API_PATHS` / `PUBLIC_API_PREFIXES`
- Rate limiting: 200 requests/minute/IP (in-memory Map)

---

## Security Architecture

| Concern | Implementation |
|---|---|
| **Auth bypass** | `fs.existsSync('lib/dev-auth.ts')` in `api-auth.ts` |
| **JWT validation** | `supabase.auth.getUser(token)` in `validateApiAuth()` |
| **RBAC** | `user_roles` table with owner/sales/customer roles |
| **Service role** | All DB mutations use `SUPABASE_SERVICE_ROLE_KEY` (bypasses RLS) |
| **Rate limiting** | In-memory Map in middleware (200 req/min/IP) |
| **Input validation** | `validation.ts` — shop status whitelist, order data schema validation |
| **XSS prevention** | CSP headers, sanitizeString() strips `<script>` and `on*` handlers |
| **CSV injection** | Prefix `=+-@` with `'` in sales export |
| **Security headers** | X-Frame-Options: DENY, X-Content-Type-Options: nosniff, CSP |
| **CSP** | `default-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co` |
| **Client-side rate limiting** | `SecurityManager.checkOrderCreationRateLimit()` — 5 orders/min |

---

## Demo Data System

Each feature has an independent demo data file. **Delete the file + restart server** to revert that feature to live Supabase data:

| File | Feature Controlled | Content |
|---|---|---|
| `lib/dev-auth.ts` | Auth bypass + dev login | Hardcoded email/password |
| `lib/demo-sales-data.ts` | Sales analytics API | Generated menu items + orders |
| `lib/demo-kds-data.ts` | KDS order display | 5+ orders per station |
| `lib/demo-station-data.ts` | Station status | Counts per station (NOTE: still uses old station names) |
| `lib/demo-tables-data.ts` | Table occupancy | 10 tables with mock occupancy |
| `lib/demo-tracking-data.ts` | Order tracking | Mock tracking with station progress |

---

## Critical Gotchas

### Next.js 16: `params` is a Promise
```ts
// ❌ Wrong
export default function Page({ params }: { params: { station: string } })

// ✅ Correct
export default async function Page({ params }: { params: Promise<{ station: string }> }) {
  const { station } = await params
}
```
Applies to both `page.tsx` and `route.ts` in dynamic `[param]` routes.

### `useSearchParams()` causes infinite re-renders
`searchParams` creates a new object reference every render. When used as a `useEffect` dependency, it triggers infinite loops.
```ts
// ❌ Wrong — infinite re-render
useEffect(() => { ... }, [searchParams])

// ✅ Correct
const searchParamsString = searchParams.toString()
useEffect(() => { ... }, [searchParamsString])
```

### Auth session: always use `useAuth()` context
```ts
// ❌ Wrong — checks real Supabase localStorage, fails in dev mode
const { data: { session } } = await supabase.auth.getSession()

// ✅ Correct — uses auth context (works in both dev and production)
const { session } = useAuth()
```

### Order numbers are NOT unique
`order_number` repeats across days (resets when shop opens). Always use:
- **`id`** (primary key) for internal operations (updates, joins)
- **`order_number` + `verification_code`** for customer-facing lookups

### IST timezone handling
- Orders store `created_at` in IST timestamps directly (+5.5h applied server-side in API)
- Sales analytics compute IST hours from stored timestamps

### Middleware Edge Runtime limitations
Middleware runs in Edge Runtime — no `fs`, `path`, or `process.cwd()`. Demo data file existence checks must be done in API routes (Node.js runtime), not middleware.

### `demo-station-data.ts` is outdated
Still references old station names: `coffee`, `smoothie`, `milkshake`, `tea`, `pastry`, `toasties`. Should be updated to match Indian stations (dosa-counter, juice-station, etc.).

---

## Environment Variables (`.env.local`)

```
NEXT_PUBLIC_SUPABASE_URL=https://aydtpgrxqokmydnwzlrz.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIs...
```

---

## Available Scripts (from `package.json`)

| Script | Command | Purpose |
|---|---|---|
| `dev` | `next dev` | Local development on port 3000 |
| `build` | `next build` | Production build |
| `start` | `next start` | Start production server |
| `lint` | `next lint` | Run ESLint |
| `deploy` | `bash deploy.sh` | Deploy via script |
| `deploy:vercel` | `vercel --prod` | Deploy to Vercel |
| `deploy:netlify` | `netlify deploy --prod` | Deploy to Netlify |
| `quick-deploy` | `node quick-deploy.js` | Quick deploy utility |

---

## Brand / Design Tokens

| Token | Value | Usage |
|---|---|---|
| Primary | `#566B30` (Olive Green) | Customer app background, accents |
| Secondary | `#F8FCEE` (Cream) | CTAs, cards on customer side |
| Accent | `#000000` | Text on customer side |
| Status Pending | `#E5C100` (Yellow) | KDS pending orders |
| Status Preparing | `#F39C12` (Orange) | KDS preparing |
| Status Ready | `#27AE60` (Green) | KDS ready orders |
| Admin Dark | `bg-gray-900` (Slate) | Dashboard dark theme |
| Admin Light | `bg-gray-50` | Dashboard light theme |

---

## Supabase MCP (Connected)

The project's Supabase instance is connected via the MCP protocol:
- **Project ref:** `aydtpgrxqokmydnwzlrz`
- **Mode:** Read-only via MCP
- **Config:** `~/.config/opencode/opencode.json`
- **Auth:** OAuth flow completed
