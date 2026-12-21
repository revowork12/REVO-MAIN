/** @type {import('next').NextConfig} */
const nextConfig = {
  // Security headers for production deployment
  async headers() {
    return [
      {
        // Apply security headers to all routes
        source: '/(.*)',
        headers: [
          // RSC Security - Mitigate CVE-2025-55184 and CVE-2025-55183
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin'
          },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co"
          }
          // SECURITY FIX: Removed duplicate X-Frame-Options header (was conflicting DENY vs SAMEORIGIN)
        ]
      }
    ]
  },
  
  // Production optimizations
  compress: true,

  // Image optimization
  images: {
    formats: ['image/webp', 'image/avif'],
    dangerouslyAllowSVG: false,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },

  // Remove console logs in production
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'], // Keep error and warn logs
    } : false,
  },

  // Experimental features for better security
  experimental: {
    // Optimize bundles
    optimizeCss: true,
  },

  // Disable x-powered-by header
  poweredByHeader: false,

  // Enable HTTPS redirect in production (update 'your-domain.com' with your actual domain)
  async redirects() {
    return process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_DOMAIN ? [
      {
        source: '/:path*',
        has: [{ type: 'header', key: 'x-forwarded-proto', value: 'http' }],
        destination: `https://${process.env.NEXT_PUBLIC_DOMAIN}/:path*`,
        permanent: true,
      }
    ] : []
  }
}

module.exports = nextConfig