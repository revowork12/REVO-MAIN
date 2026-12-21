# 🏗️ REVOXCAFFENIO - Complete Tech Stack Documentation

## 📋 Table of Contents
1. [Frontend Framework](#frontend-framework)
2. [UI Library](#ui-library)
3. [Styling](#styling)
4. [Backend & Database](#backend--database)
5. [Programming Language](#programming-language)
6. [UI Components & Icons](#ui-components--icons)
7. [PDF Generation](#pdf-generation)
8. [State Management](#state-management)
9. [Real-time Features](#real-time-features)
10. [Routing & Navigation](#routing--navigation)
11. [API Architecture](#api-architecture)
12. [Security & Authentication](#security--authentication)
13. [Deployment & Build Tools](#deployment--build-tools)
14. [Development Tools](#development-tools)
15. [Database Schema](#database-schema)
16. [Key Features](#key-features)

---

## 🎯 Frontend Framework

### **Next.js 16.0.7**
- **Type:** React-based full-stack framework
- **Key Features:**
  - Server-Side Rendering (SSR)
  - Static Site Generation (SSG)
  - API Routes (serverless functions)
  - File-based routing
  - App Router (latest Next.js architecture)
  - Middleware support for authentication
  - Automatic code splitting
  - Built-in optimization (images, fonts, scripts)
  - Turbopack (faster dev server than Webpack)
  - SWC compiler (Rust-based, super fast)

**Why Next.js?**
- Best performance with React
- SEO-friendly with SSR
- Serverless API routes
- Zero-config deployment on Vercel
- Production-ready out of the box

---

## ⚛️ UI Library

### **React 19.2.1**
- **Type:** Component-based UI library
- **Features:**
  - Virtual DOM for optimal performance
  - Declarative UI components
  - Hooks-based state management
  - Context API for global state
  - Server Components support (Next.js)

### **React DOM 19.2.1**
- React renderer for web browsers
- Manages DOM updates efficiently
- Hydration support for SSR

---

## 🎨 Styling

### **Tailwind CSS 3.3.0**
- **Type:** Utility-first CSS framework
- **Features:**
  - JIT (Just-In-Time) compiler
  - Responsive design utilities
  - Custom theming
  - Tree-shakeable (unused styles removed)
  - PostCSS integration
  - Autoprefixer for browser compatibility

### **Custom Theme Configuration:**
```javascript
colors: {
  primary: '#F1EAB1' (Cream),
  secondary: '#E34727' (Red),
  accent: '#000000' (Black)
}
fontFamily: {
  sans: ['Montserrat', 'sans-serif']
}
```

**Design Philosophy:**
- Mobile-first responsive design
- Consistent spacing with Tailwind's scale
- Custom color palette matching brand identity
- Google Fonts integration (Montserrat)

---

## 🗄️ Backend & Database

### **Supabase (PostgreSQL)**
- **Type:** Open-source Firebase alternative
- **Database:** PostgreSQL 15
- **Features:**
  - Built-in authentication (JWT-based)
  - Row-Level Security (RLS)
  - Real-time subscriptions (WebSockets)
  - Auto-generated RESTful API
  - Storage for files/images
  - Database functions & triggers

### **Supabase Packages:**
- `@supabase/supabase-js` (2.87.1) - Main client library
- `@supabase/ssr` (0.8.0) - Server-side rendering support
- `@supabase/auth-helpers-nextjs` (0.15.0) - Next.js integration
- `@supabase/auth-helpers-react` (0.15.0) - React hooks

**Why Supabase?**
- PostgreSQL (most advanced open-source database)
- Real-time out of the box
- Built-in authentication
- Row-level security for data isolation
- No backend code needed
- Generous free tier

---

## 📘 Programming Language

### **TypeScript 5.x**
- **Type:** Statically typed JavaScript superset
- **Benefits:**
  - Type safety and compile-time error checking
  - IntelliSense and autocomplete
  - Interface definitions for APIs
  - Better code maintainability
  - Refactoring confidence
  - Documentation through types

**TypeScript Configuration:**
- Strict mode enabled
- Path aliases (@/* for imports)
- React JSX support
- ES5 target for browser compatibility

---

## 🎨 UI Components & Icons

### **Lucide React 0.562.0**
- **Type:** Modern icon library
- **Features:**
  - 1000+ beautiful icons
  - Tree-shakeable (only imports used icons)
  - Fully customizable (size, color, stroke)
  - React components
  - Consistent design language

**Used For:**
- Navigation icons
- Button icons
- Status indicators
- Menu item icons

---

## 📄 PDF Generation

### **jsPDF 4.0.0**
- **Type:** Client-side PDF generation library
- **Features:**
  - Generate PDFs in browser (no server needed)
  - Custom fonts and styling
  - Text, images, shapes support
  - Automatic download

**Use Case:**
- Order receipt generation
- Auto-download after order placement
- Download tracking (prevents duplicate downloads)

---

## 🔄 State Management

### **React Context API**
- Global state management without Redux
- `AuthContext` for user authentication state
- Eliminates prop drilling
- Server Component compatible

### **React Hooks**
- `useState` - Local component state
- `useEffect` - Side effects (API calls, subscriptions)
- `useContext` - Access global context
- `useRouter` - Next.js navigation
- **Custom Hooks:**
  - `useAuth()` - Authentication state and methods

---

## ⚡ Real-time Features

### **Supabase Realtime**
- **Technology:** WebSocket-based subscriptions
- **Features:**
  - PostgreSQL CDC (Change Data Capture)
  - Broadcast messages
  - Presence tracking
  - Low latency updates

**Real-time Implementations:**
- Live order updates on dashboard
- Instant status changes across all clients
- Menu availability updates
- New order notifications

---

## 🛣️ Routing & Navigation

### **Next.js App Router**
- File-system based routing
- Server Components by default
- Layouts for shared UI
- Loading states
- Error boundaries
- Nested routes

### **Route Structure:**
```
/customer/home          → Customer menu browsing
/customer/menu          → Full menu view
/customer/order-completed → Receipt & tracking
/dashboard              → Owner order management
/sales                  → Sales analytics
/sales/login            → Sales authentication
/login                  → Owner authentication
/api/*                  → Backend API routes
```

---

## 🔌 API Architecture

### **Next.js API Routes (Serverless)**
- RESTful design pattern
- JWT authentication on protected routes
- Automatic scaling
- Edge runtime support

### **API Endpoints:**
```
POST   /api/orders           → Create new order
GET    /api/orders           → Get all orders
PATCH  /api/orders/[id]      → Update order status
GET    /api/menu             → Get menu items
POST   /api/menu             → Add menu item
DELETE /api/menu/[id]        → Delete menu item
GET    /api/categories       → Get categories
POST   /api/categories       → Add category
GET    /api/shop-status      → Get shop status
PATCH  /api/shop-status      → Update shop status
GET    /api/sales            → Get sales analytics
```

---

## 🔒 Security & Authentication

### **1. Authentication Layer**
- Supabase Auth with JWT tokens
- Email/password authentication
- Secure session management
- Auto-refresh tokens
- HTTP-only cookies

### **2. Authorization Layer (RBAC)**
- **Roles:**
  - `owner` - Full access (dashboard, sales, menu management)
  - `sales` - Read-only access (analytics, reports)
  - `customer` - Public access (menu browsing, ordering)
- Middleware authentication checks
- Route protection
- API endpoint authorization

### **3. Database Security**
- Row-Level Security (RLS) policies
- User-specific data isolation
- SQL injection prevention
- Prepared statements

### **4. HTTP Security Headers**
```javascript
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 1; mode=block
Content-Security-Policy: configured
Referrer-Policy: origin-when-cross-origin
```

### **5. Production Security**
- Console logs auto-removed
- HTTPS redirect enforced
- Environment variables protected
- X-Powered-By header disabled
- CSRF protection

---

## 🚀 Deployment & Build Tools

### **Build Tools**
- **npm** - Package management
- **Turbopack** - Next.js dev server (faster than Webpack)
- **SWC** - Rust-based compiler (super fast)
- **Tree-shaking** - Removes unused code
- **Code minification** - Production optimization
- **Image optimization** - WebP/AVIF formats

### **Deployment Options**

#### **1. Vercel (Recommended)**
- Zero-config deployment
- Automatic SSL certificates
- CDN edge network
- Automatic preview deployments
- Built-in analytics

#### **2. Netlify**
- JAMstack hosting
- Continuous deployment
- Edge functions
- Form handling

#### **3. Docker**
- Containerized deployment
- Portable across environments
- Kubernetes-ready

#### **4. VPS/Cloud Server**
- Full control
- Manual deployment
- PM2 for process management

---

## 🛠️ Development Tools

### **ESLint 9.39.1**
- Code linting
- Next.js recommended rules
- TypeScript support

### **PostCSS 8.x**
- CSS processing
- Tailwind CSS integration
- CSS optimizations

### **Autoprefixer**
- Automatic vendor prefixes
- Browser compatibility

### **TypeScript 5.x**
- Type checking
- IntelliSense
- Compile-time error detection

---

## 🗄️ Database Schema

### **1. orders**
```sql
id                BIGINT (PK)
order_number      INTEGER (UNIQUE)
verification_code TEXT (UNIQUE, 6-digit)
status            TEXT (pending/preparing/ready/completed)
total_price       NUMERIC
created_at        TIMESTAMP
```
- **Real-time:** Enabled
- **RLS:** Enabled

### **2. order_items**
```sql
id            BIGINT (PK)
order_id      BIGINT (FK → orders)
menu_item_id  BIGINT (FK → menu_items)
quantity      INTEGER
price         NUMERIC
item_name     TEXT
```

### **3. menu_items**
```sql
id           BIGINT (PK)
name         TEXT
price        NUMERIC
category     TEXT
description  TEXT
is_available BOOLEAN
created_at   TIMESTAMP
```

### **4. categories**
```sql
id            BIGINT (PK)
name          TEXT (UNIQUE)
display_order INTEGER
created_at    TIMESTAMP
```

### **5. shop_status**
```sql
id              BIGINT (PK)
is_open         BOOLEAN
last_opened_at  TIMESTAMP
last_closed_at  TIMESTAMP
```

### **6. user_roles**
```sql
id         BIGINT (PK)
user_id    UUID (FK → auth.users)
role       TEXT (owner/sales/customer)
created_at TIMESTAMP
```

---

## 🎯 Key Features & Functionality

### **👤 Customer Features**
- ✅ Browse menu by categories
- ✅ View item descriptions and prices
- ✅ Add items to cart with quantity
- ✅ Place orders with verification code
- ✅ Auto-download PDF receipt (once per order)
- ✅ Track order status in real-time
- ✅ Responsive mobile/desktop UI
- ✅ Red themed background with grid pattern
- ✅ Orientation-based flash colors (red flash on rotation)

### **👔 Owner/Dashboard Features**
- ✅ View all orders in real-time
- ✅ Update order status (pending → preparing → ready)
- ✅ Sound notifications for new orders
- ✅ Manage menu items (add/edit/delete)
- ✅ Manage categories (add/edit/delete)
- ✅ Mark items as available/unavailable
- ✅ Open/close shop control
- ✅ Dark/Light theme toggle
- ✅ Status badge in top-right corner (mobile optimized)
- ✅ Order number and verification code display
- ✅ Auto-redirect to login when unauthorized

### **📊 Sales Features**
- ✅ Today's sales analytics dashboard
- ✅ Total revenue tracking
- ✅ Order count statistics
- ✅ Average order value
- ✅ Peak time analysis (hourly breakdown)
- ✅ Order history with filters
- ✅ Export reports (quick & custom date range)
- ✅ Real-time updates
- ✅ Dark/Light theme toggle
- ✅ Auto-redirect to login when unauthorized

### **🔐 Authentication Features**
- ✅ Secure login system
- ✅ Role-based access control
- ✅ Session persistence
- ✅ Auto-redirect when unauthorized
- ✅ Logout with immediate redirect
- ✅ Protected API routes
- ✅ Middleware authentication

---

## 📊 Performance Optimizations

### **Applied Optimizations:**
- ✅ Console logs removed in production
- ✅ Code splitting (automatic with Next.js)
- ✅ Image optimization (WebP/AVIF)
- ✅ CSS optimization (PurgeCSS via Tailwind)
- ✅ Compression enabled (gzip)
- ✅ Tree-shaking (unused code removed)
- ✅ Lazy loading for components
- ✅ Font optimization (Google Fonts)

### **Bundle Size:**
- Optimized with Next.js compiler
- Tree-shaking enabled
- Dynamic imports for heavy components
- Route-based code splitting

---

## 🌐 Browser Support

- ✅ Chrome (latest)
- ✅ Firefox (latest)
- ✅ Safari (latest)
- ✅ Edge (latest)
- ✅ Mobile browsers (iOS Safari, Chrome Mobile)

---

## 📦 Package Versions Summary

| Package | Version | Purpose |
|---------|---------|---------|
| Next.js | 16.0.7 | Framework |
| React | 19.2.1 | UI Library |
| TypeScript | 5.x | Type Safety |
| Tailwind CSS | 3.3.0 | Styling |
| Supabase JS | 2.87.1 | Database Client |
| Lucide React | 0.562.0 | Icons |
| jsPDF | 4.0.0 | PDF Generation |
| ESLint | 9.39.1 | Linting |

---

## 🎉 Summary

**REVOXCAFFENIO** is built with a modern, production-ready tech stack that prioritizes:
- **Performance:** Server-side rendering, edge caching, optimized builds
- **Security:** Multi-layer security, RBAC, RLS policies
- **Developer Experience:** TypeScript, ESLint, hot reload
- **User Experience:** Real-time updates, responsive design, fast loading
- **Scalability:** Serverless architecture, PostgreSQL, edge deployment

**Tech Philosophy:**
- Use the right tool for each job
- Prioritize developer experience
- Built for scale from day one
- Security by default
- Performance first

---

**Generated:** January 2026  
**Status:** Production Ready ✅  
**Maintained By:** REVOXCAFFENIO Team
