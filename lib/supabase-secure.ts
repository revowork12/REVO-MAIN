// Minimal secure Supabase adapter used by supabaseIntegration.ts
//
// NOTE: This project now primarily uses API routes + RLS for security.
// This module exists to satisfy legacy integration code paths and to keep builds working.

import { supabase } from './supabase'
import { SecurityManager } from './security'

// Legacy + current order-item shapes are both supported.
export type OrderItem = {
  // legacy fields
  id?: string | number
  name?: string
  price?: number
  emoji?: string

  // current fields
  menu_item_id?: string | number
  menu_item_name?: string
  quantity: number
  price_per_item?: number
  total_price?: number
  variant?: string
}

export function generateCustomerSession(): string {
  // A short, non-PII session identifier for throttling/association.
  return SecurityManager.generateSecureToken().slice(0, 32)
}

export class SecureSupabaseOrderManager {
  // Simple connectivity check used by HybridOrderSystem.
  static async getCurrentOrderPreparing(): Promise<number | null> {
    if (!supabase) throw new Error('Supabase not configured')
    // We don't maintain a dedicated "current order" table in the new schema.
    // This just verifies DB connectivity.
    await (supabase as any).from('orders').select('id').limit(1)
    return null
  }

  // Legacy signature expected by HybridOrderSystem.
  static async createOrder(
    orderNumber: number,
    verificationNumber: number,
    items: OrderItem[],
    totalAmount: number,
    customerSession?: string
  ): Promise<{ order_number: number; verification_no: number; created_at: string }> {
    if (!supabase) throw new Error('Supabase not configured')

    const order_number = String(orderNumber)
    const verification_code = String(verificationNumber)

    const { data: createdOrder, error: orderError } = await (supabase as any)
      .from('orders')
      .insert([
        {
          order_number,
          verification_code,
          customer_name: 'Customer',
          customer_phone: null,
          total_amount: totalAmount,
          status: 'pending',
        },
      ])
      .select('*')
      .single()

    if (orderError) throw orderError

    const orderItems = (items || []).map((i) => {
      const name = i.menu_item_name ?? i.name ?? 'Item'
      const qty = Number(i.quantity || 0)
      const price = Number(i.price_per_item ?? i.price ?? 0)
      const total = Number(i.total_price ?? price * qty)
      return {
        order_id: createdOrder.id,
        order_number,
        verification_code,
        menu_item_name: name,
        quantity: qty,
        price_per_item: price,
        total_price: total,
        status: 'pending',
      }
    })

    const { error: itemsError } = await (supabase as any)
      .from('order_items')
      .insert(orderItems)

    if (itemsError) throw itemsError

    return {
      order_number: orderNumber,
      verification_no: verificationNumber,
      created_at: createdOrder.created_at,
    }
  }

  // Current signature used by other potential callers.
  static async createOrderSecure(params: {
    items: OrderItem[]
    customer_name?: string
    customer_phone?: string | null
    total_amount: number
    order_number: string
    verification_code: string
  }) {
    if (!supabase) throw new Error('Supabase not configured')

    const { items, ...order } = params

    const { data: createdOrder, error: orderError } = await (supabase as any)
      .from('orders')
      .insert([
        {
          ...order,
          status: 'pending',
        },
      ])
      .select('*')
      .single()

    if (orderError) throw orderError

    const orderItems = (items || []).map((i) => ({
      order_id: createdOrder.id,
      order_number: order.order_number,
      verification_code: order.verification_code,
      menu_item_name: i.menu_item_name,
      quantity: i.quantity,
      price_per_item: i.price_per_item,
      total_price: i.total_price,
      status: 'pending',
    }))

    const { error: itemsError } = await (supabase as any)
      .from('order_items')
      .insert(orderItems)

    if (itemsError) throw itemsError

    return createdOrder
  }

  static async updateOrderStatus(orderNumber: number, newStatus: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured')

    // IMPORTANT: order_number can repeat across days.
    // This legacy method accepts only an orderNumber, so we pick the most recent matching order
    // and update by its unique `id` to avoid corrupting older orders.
    const order_number = String(orderNumber)

    const { data: latestOrder, error: findError } = await (supabase as any)
      .from('orders')
      .select('id')
      .eq('order_number', order_number)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (findError || !latestOrder?.id) throw findError || new Error('Order not found')

    await (supabase as any).from('orders').update({ status: newStatus }).eq('id', latestOrder.id)
    await (supabase as any).from('order_items').update({ status: newStatus }).eq('order_id', latestOrder.id)
  }

  static subscribeToOrderStatus(
    orderNumber: number,
    verificationNumber: number,
    callback: (status: any) => void
  ): () => void {
    // Realtime subscriptions depend on Realtime + RLS configuration.
    // Provide a safe no-op fallback for legacy/demo code paths.
    void orderNumber
    void verificationNumber
    void callback
    return () => {}
  }

  static async setCurrentOrderPreparing(orderNumber: number | null): Promise<void> {
    // No dedicated "current order" table in the new schema.
    // Kept for compatibility.
    void orderNumber
  }

  static async getOrder(orderNumber: string | number, verificationNumber: string | number) {
    if (!supabase) throw new Error('Supabase not configured')

    const { data, error } = await (supabase as any)
      .from('orders')
      .select('*')
      .eq('order_number', String(orderNumber))
      .eq('verification_code', String(verificationNumber))
      .single()

    if (error) throw error
    return data
  }
}
