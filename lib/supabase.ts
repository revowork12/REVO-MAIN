// Supabase client configuration for BRUZI simple schema

import { createClient } from '@supabase/supabase-js'

// Types for database tables - Simple BRUZI Schema
export type Database = {
  public: {
    Tables: {
      menu_items: {
        Row: {
          id: number
          name: string
          price: number
          description: string | null
          is_available: boolean
          created_at: string
        }
        Insert: {
          id?: number
          name: string
          price: number
          description?: string | null
          is_available?: boolean
          created_at?: string
        }
        Update: {
          id?: number
          name?: string
          price?: number
          description?: string | null
          is_available?: boolean
        }
      }
      orders: {
        Row: {
          id: number
          order_number: string
          verification_code: string
          total_amount: number
          status: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
          created_at: string
        }
        Insert: {
          id?: number
          order_number: string
          verification_code: string
          total_amount: number
          status?: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
          created_at?: string
        }
        Update: {
          id?: number
          order_number?: string
          verification_code?: string
          total_amount?: number
          status?: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
        }
      }
      order_items: {
        Row: {
          id: number
          order_id: number
          order_number: string
          verification_code: string
          menu_item_name: string
          price_per_item: number
          quantity: number
          total_price: number
          status: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
          created_at: string
        }
        Insert: {
          id?: number
          order_id: number
          order_number: string
          verification_code: string
          menu_item_name: string
          price_per_item: number
          quantity: number
          total_price: number
          status?: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
          created_at?: string
        }
        Update: {
          id?: number
          order_id?: number
          order_number?: string
          verification_code?: string
          menu_item_name?: string
          price_per_item?: number
          quantity?: number
          total_price?: number
          status?: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
        }
      }
      shop_status: {
        Row: {
          id: number
          status: string
          updated_at: string
        }
        Insert: {
          id?: number
          status?: string
          updated_at?: string
        }
        Update: {
          id?: number
          status?: string
          updated_at?: string
        }
      }
    }
  }
}

// Environment variables
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

// Validate required env vars
if (!supabaseUrl || !supabaseAnonKey) {
  console.error('[supabase] Missing required environment variables!')
}

// Create Supabase client with cookie storage for SSR compatibility
// NOTE: The generated `Database` types in this repo are not in sync with the live schema.
// Using the generic here causes many tables to become `never` and breaks builds.
// Prefer an untyped client until types are regenerated from the actual schema.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: typeof window !== 'undefined' ? window.localStorage : undefined,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    storageKey: 'sb-xyblvhgohsaiktpvfect-auth-token',
  }
})

// Admin client getter - bypasses RLS
// ONLY use this in API routes after authentication
// Lazy initialization to avoid crashes on client side
let _supabaseAdmin: any = null

export function getSupabaseAdmin() {
  // Don't initialize on client side
  if (typeof window !== 'undefined') {
    return null
  }
  
  if (_supabaseAdmin) return _supabaseAdmin
  
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) {
    console.error('[supabase] Service role key not found!')
    return null
  }
  
  _supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  })
  
  return _supabaseAdmin
}

// Helper function to check if shop is open
export const isShopOpen = async (): Promise<boolean> => {
  try {
    const { data, error } = await (supabase as any)
      .from('shop_status')
      .select('is_open')
      .order('id', { ascending: false })
      .limit(1)
      .single()

    if (error) {
      console.error('Error fetching shop status:', error)
      return true // Default to open if there's an error
    }

    return (data as any)?.is_open ?? true
  } catch (error) {
    console.error('Error in isShopOpen:', error)
    return true // Default to open
  }
}

// Helper function to get menu items
export const getMenuItems = async () => {
  try {
    const { data, error } = await supabase
      .from('menu_items')
      .select('*')
      .eq('is_available', true)
      .order('id')

    if (error) {
      console.error('Error fetching menu items:', error)
      return []
    }

    return data || []
  } catch (error) {
    console.error('Error in getMenuItems:', error)
    return []
  }
}

// Helper function to create order
export const createOrder = async (orderData: {
  order_number: string
  verification_code: string
  customer_name?: string
  customer_phone?: string
  total_amount: number
  items: Array<{
    menu_item_name: string
    price_per_item: number
    quantity: number
    total_price: number
  }>
}) => {
  try {
    // Create order
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert([{
        order_number: orderData.order_number,
        verification_code: orderData.verification_code,
        customer_name: orderData.customer_name,
        customer_phone: orderData.customer_phone,
        total_amount: orderData.total_amount,
        status: 'pending'
      }])
      .select()
      .single()

    if (orderError || !order) {
      console.error('Error creating order:', orderError)
      throw new Error('Failed to create order')
    }

    // Create order items
    const orderItems = orderData.items.map(item => ({
      order_id: order.id,
      order_number: orderData.order_number,
      verification_code: orderData.verification_code,
      menu_item_name: item.menu_item_name,
      price_per_item: item.price_per_item,
      quantity: item.quantity,
      total_price: item.total_price,
      status: 'pending' as const
    }))

    const { data: items, error: itemsError } = await supabase
      .from('order_items')
      .insert(orderItems)
      .select()

    if (itemsError) {
      console.error('Error creating order items:', itemsError)
      throw new Error('Failed to create order items')
    }

    return { order, items }
  } catch (error) {
    console.error('Error in createOrder:', error)
    throw error
  }
}

export default supabase