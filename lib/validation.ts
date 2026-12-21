// Input validation and sanitization utilities
// Addresses CVE-2025-55183 by preventing malicious inputs to Server Actions

export interface ValidationResult {
  isValid: boolean
  error?: string
  sanitizedValue?: any
}

// Sanitize string inputs
export function sanitizeString(input: unknown): ValidationResult {
  if (typeof input !== 'string') {
    return { isValid: false, error: 'Input must be a string' }
  }
  
  // Remove potential XSS vectors
  const sanitized = input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim()
  
  // Length validation
  if (sanitized.length > 1000) {
    return { isValid: false, error: 'Input too long' }
  }
  
  return { isValid: true, sanitizedValue: sanitized }
}

// Validate shop status
export function validateShopStatus(status: unknown): ValidationResult {
  if (typeof status !== 'string') {
    return { isValid: false, error: 'Status must be a string' }
  }
  
  const validStatuses = ['open', 'closed']
  if (!validStatuses.includes(status)) {
    return { isValid: false, error: 'Invalid shop status' }
  }
  
  return { isValid: true, sanitizedValue: status }
}

// Validate order data
export function validateOrderData(data: unknown): ValidationResult {
  if (!data || typeof data !== 'object') {
    return { isValid: false, error: 'Invalid order data' }
  }
  
  const orderData = data as any
  
  // Validate required fields
  if (!orderData.items || !Array.isArray(orderData.items)) {
    return { isValid: false, error: 'Order must contain items array' }
  }
  
  // Validate items
  for (const item of orderData.items) {
    if (!item.id || typeof item.id !== 'number') {
      return { isValid: false, error: 'Each item must have a valid ID' }
    }
    
    if (!item.quantity || typeof item.quantity !== 'number' || item.quantity < 1) {
      return { isValid: false, error: 'Each item must have a valid quantity' }
    }
    
    if (item.quantity > 100) {
      return { isValid: false, error: 'Quantity too large' }
    }
  }
  
  return { isValid: true, sanitizedValue: orderData }
}

// Rate limiting helper
export function checkRateLimit(identifier: string, maxRequests: number = 10, windowMs: number = 60000): boolean {
  // This would typically use Redis in production
  // For now, we'll use the same pattern as middleware
  return true // Simplified for this example
}

// Validate environment variables at startup
export function validateEnvironment(): ValidationResult {
  const required = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY'
  ]
  
  for (const envVar of required) {
    if (!process.env[envVar]) {
      return { isValid: false, error: `Missing required environment variable: ${envVar}` }
    }
  }
  
  // Validate Supabase URL format
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (supabaseUrl && !supabaseUrl.match(/^https:\/\/[a-z0-9]+\.supabase\.co$/)) {
    return { isValid: false, error: 'Invalid Supabase URL format' }
  }
  
  return { isValid: true }
}

// Content Security Policy helper
export function getCSPHeader(): string {
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self'",
    "connect-src 'self' https://*.supabase.co",
    "frame-ancestors 'none'",
  ].join('; ')
}