import { NextRequest, NextResponse } from 'next/server'

// Security configuration
const SECURITY_CONFIG = {
  maxRequestsPerMinute: 200,
  allowedContentTypes: [
    'application/json',
    'text/plain',
    'application/x-www-form-urlencoded',
    'multipart/form-data'
  ]
}

const rateLimitStore = new Map<string, { count: number; resetTime: number }>()

// Public routes (no auth required)
const PUBLIC_PATHS = new Set([
  '/',
  '/login',
  '/sales/login',
])

// Public path prefixes (no auth required)
const PUBLIC_PREFIXES = [
  '/customer',
  '/_next',
  '/static',
  '/favicon',
]

// SECURITY: Public API endpoints (customer-facing only)
const PUBLIC_API_PATHS = new Set([
  '/api/menu',
  '/api/menu-simple',
  '/api/shop-status', // GET only (customers check if open)
  '/api/categories', // Customers view categories
  '/api/sales', // Public in dev (demo data via demo-sales-data.ts)
  '/api/stations', // Public in dev (demo data via demo-station-data.ts)
  '/api/tables', // Public in dev (demo data via demo-tables-data.ts)
  '/api/dev-auth', // Public — login page checks if dev auth is enabled
  '/api/waiter', // Public in dev (serves live dine-in orders)
])

// SECURITY: Public API prefixes for customer actions
const PUBLIC_API_PREFIXES = [
  '/api/orders', // POST only - customers place orders
  '/api/kds', // Public in dev (demo data via demo-kds-data.ts)
]

function isPublicApiPath(pathname: string, method: string, searchParams?: URLSearchParams): boolean {
  // Check exact matches
  if (PUBLIC_API_PATHS.has(pathname)) {
    // These endpoints are public ONLY for safe read/track operations.
    if (pathname === '/api/shop-status') return method === 'GET'
    if (pathname === '/api/menu') return method === 'GET'
    if (pathname === '/api/menu-simple') return method === 'GET'
    if (pathname === '/api/categories') return method === 'GET'
    return true
  }
  
  // Check prefixes
  if (PUBLIC_API_PREFIXES.some(prefix => pathname.startsWith(prefix))) {
    // CRITICAL FIX: Orders endpoint has two public use cases:
    // 1. POST - customers place orders (no auth needed)
    // 2. GET with orderNumber + verificationNumber - customers view their receipt (no auth needed)
    if (pathname === '/api/orders') {
      if (method === 'POST') return true
      if (method === 'GET' && searchParams) {
        const hasOrderNumber = searchParams.has('orderNumber')
        const hasVerificationNumber = searchParams.has('verificationNumber')
        // Allow GET if BOTH orderNumber and verificationNumber are provided
        if (hasOrderNumber && hasVerificationNumber) {
          console.log('✅ [middleware] Allowing public GET to /api/orders with verification')
          return true
        }
      }
      return false
    }
    return true
  }
  
  return false
}

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return true
  return PUBLIC_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(prefix + '/'))
}

// Validate next parameter to prevent open redirects
function getSafeRedirectPath(next: string | null, fallback: string): string {
  if (!next) return fallback
  // Only allow same-origin paths starting with /
  if (!next.startsWith('/') || next.startsWith('//')) return fallback
  // Whitelist expected protected paths
  const allowed = ['/dashboard', '/sales']
  if (allowed.some(path => next === path || next.startsWith(path + '/'))) {
    return next
  }
  return fallback
}

export async function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl
  const res = NextResponse.next()

  // SECURITY: Enhanced security headers
  res.headers.set('X-Content-Type-Options', 'nosniff')
  res.headers.set('X-Frame-Options', 'DENY')
  res.headers.set('X-XSS-Protection', '1; mode=block')
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.headers.set('X-RSC-Protected', 'true')
  res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  
  // SECURITY: Improved Content Security Policy
  // Note: unsafe-inline and unsafe-eval needed for Next.js and Supabase realtime
  // Consider tightening this in production with nonces
  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ].join('; ')
  
  res.headers.set('Content-Security-Policy', cspDirectives)

  // Skip auth checks for public paths
  if (isPublicPath(pathname)) {
    return res
  }

  // SECURITY: API route protection and rate limiting
  if (pathname.startsWith('/api/')) {
    // Rate limiting
    const forwardedFor = req.headers.get('x-forwarded-for')
    const realIp = req.headers.get('x-real-ip')
    const clientIP = realIp || (forwardedFor ? forwardedFor.split(',')[0].trim() : null) || 'unknown'
    const now = Date.now()
    const windowMs = 60 * 1000
    const clientData = rateLimitStore.get(clientIP)
    
    if (!clientData || now > clientData.resetTime) {
      rateLimitStore.set(clientIP, { count: 1, resetTime: now + windowMs })
    } else {
      clientData.count++
      if (clientData.count > SECURITY_CONFIG.maxRequestsPerMinute) {
        return new NextResponse(JSON.stringify({ error: 'Rate limit exceeded' }), { 
          status: 429,
          headers: { 'Content-Type': 'application/json' }
        })
      }
    }

    // Content-Type validation for POST requests
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      const contentType = req.headers.get('content-type')
      if (contentType && !SECURITY_CONFIG.allowedContentTypes.some(type => contentType.includes(type))) {
        return new NextResponse('Invalid Content-Type', { status: 400 })
      }
    }

    // SECURITY: Check if API path requires authentication
    if (!isPublicApiPath(pathname, req.method, searchParams)) {
      // Protected API endpoint - must have Authorization header
      const authHeader = req.headers.get('Authorization')
      
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        console.warn(`[middleware] Unauthorized API access attempt: ${req.method} ${pathname}`)
        return new NextResponse(
          JSON.stringify({ error: 'Unauthorized - Authentication required' }), 
          { 
            status: 401,
            headers: { 'Content-Type': 'application/json' }
          }
        )
      }
      
      // Add security headers for authenticated API requests
      res.headers.set('Cache-Control', 'no-store, private')
      res.headers.set('X-API-Protected', 'true')
    }
  }

  // SECURITY: Protected routes - /dashboard and /sales
  // TEMPORARILY DISABLED - Let client-side handle auth for now
  // TODO: Re-enable once cookie-based auth is properly configured
  const isDashboard = pathname.startsWith('/dashboard')
  const isSales = pathname.startsWith('/sales') && !pathname.startsWith('/sales/login')

  if (isDashboard || isSales) {
    // Set cache headers for protected routes
    res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate')
    res.headers.set('Pragma', 'no-cache')
    
    if (process.env.NODE_ENV === 'development') {
      console.log(`[middleware] Protected route ${pathname} - allowing through for client-side auth`)
    }
  }

  return res
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ]
}