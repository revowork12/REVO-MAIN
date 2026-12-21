import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Create admin client with service role key - bypasses RLS
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

// GET /api/menu - Fetch menu items (supports optional category filtering)
export async function GET(request: NextRequest) {
  try {
    if (!supabase) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 })
    }

    // Check if category filter is provided
    const { searchParams } = new URL(request.url)
    const category = searchParams.get('category')

    // Build query with optional category filter
    let query = supabase
      .from('menu_items')
      .select('*')
      .order('id')

    // If category is specified, filter by it (case-insensitive)
    if (category) {
      query = query.ilike('category', category)
    }

    const { data: menuItems, error } = await query

    if (error) {
      // SECURITY FIX: Don't expose database error details to client
      console.error('Error fetching menu items:', error)
      return NextResponse.json({ error: 'Failed to fetch menu items' }, { status: 500 })
    }

    // Return simple menu items with consistent naming
    const formattedItems = (menuItems as any[] | null | undefined)?.map((item: any) => ({
      id: item.id,
      name: item.name,
      base_name: item.name,
      price: item.price,
      description: item.description || '',
      is_available: item.is_available,
      category: item.category
    }))
    
    return NextResponse.json({ menuItems: formattedItems })
    
  } catch (error) {
    console.error('Menu API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/menu - Add a new menu item (owner only)
export async function POST(request: NextRequest) {
  try {
    const { validateOwnerAuth } = await import('@/lib/api-auth')
    const { user, error: authError } = await validateOwnerAuth(request)
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const { name, price, category, description } = await request.json()

    if (!name || !price) {
      return NextResponse.json({ error: 'Name and price are required' }, { status: 400 })
    }

    // SECURITY: Use service role for backend operations
    const { createClient } = await import('@supabase/supabase-js')
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    
    if (!supabaseServiceKey) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
    }
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const { data, error } = await supabase
      .from('menu_items')
      .insert({
        name: name.trim(),
        price: parseFloat(price),
        category: category || 'starters',
        description: description || '',
        is_available: true
      })
      .select()
      .single()

    if (error) {
      // SECURITY FIX: Don't expose database error details to client
      console.error('Error adding menu item:', error)
      return NextResponse.json({ error: 'Failed to add menu item' }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true, 
      message: 'Menu item added successfully',
      id: data.id,
      item: data
    })
  } catch (error) {
    console.error('Error adding menu item:', error)
    return NextResponse.json({ error: 'Failed to add menu item' }, { status: 500 })
  }
}

// PUT /api/menu - Update a menu item (owner only)
export async function PUT(request: NextRequest) {
  try {
    const { validateOwnerAuth } = await import('@/lib/api-auth')
    const { user, error: authError } = await validateOwnerAuth(request)
    if (authError || !user) {
      console.error('[API /menu PUT] Auth failed:', authError)
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    // SECURITY FIX: Reduced verbose logging in production
    if (process.env.NODE_ENV === 'development') {
      console.log('[API /menu PUT] Authenticated user:', user.email)
    }

    if (!supabase) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 })
    }

    const body = await request.json()
    console.log('[API /menu PUT] Request body:', body)
    
    const { id, name, price, is_visible, category, description } = body

    // Handle visibility toggle separately
    if (is_visible !== undefined && id) {
      console.log(`[API /menu PUT] Toggling visibility for item ${id} to ${is_visible}`)
      
      // First, check if the item exists
      const { data: checkData, error: checkError } = await (supabase as any)
        .from('menu_items')
        .select('id, name, is_available')
        .eq('id', id)
        .single()
      
      console.log('[API /menu PUT] Item before update:', checkData, 'Error:', checkError)
      
      // Now update
      const { data, error } = await (supabase as any)
        .from('menu_items')
        .update({ is_available: is_visible })
        .eq('id', id)
        .select()

      if (error) {
        // SECURITY FIX: Don't expose database error details to client
        console.error('[API /menu PUT] Error updating visibility:', error)
        return NextResponse.json({ error: 'Failed to update menu item visibility' }, { status: 500 })
      }

      console.log('[API /menu PUT] Update returned data:', data)
      
      // Verify the update actually happened
      const { data: verifyData, error: verifyError } = await (supabase as any)
        .from('menu_items')
        .select('id, name, is_available')
        .eq('id', id)
        .single()
      
      console.log('[API /menu PUT] Item after update:', verifyData, 'Error:', verifyError)
      
      if (verifyData && verifyData.is_available !== is_visible) {
        console.error('[API /menu PUT] ⚠️ WARNING: Database not updated! Expected:', is_visible, 'Got:', verifyData.is_available)
        return NextResponse.json({ error: 'Database update failed - value not changed' }, { status: 500 })
      }

      console.log('[API /menu PUT] ✅ Visibility updated successfully and verified!')
      return NextResponse.json({ success: true, message: 'Menu item visibility updated successfully', data: verifyData })
    }

    // Handle name/price/category updates
    if (!id || !name || price === undefined) {
      return NextResponse.json({ error: 'Missing required fields for name/price update' }, { status: 400 })
    }

    // Update the menu item directly by ID  
    const updateData: any = {
      name: name,
      price: price
    }
    
    // Only update category if provided
    if (category !== undefined) {
      updateData.category = category
    }

    // Only update description if provided
    if (description !== undefined) {
      updateData.description = description
    }

    const { error } = await (supabase as any)
      .from('menu_items')
      .update(updateData)
      .eq('id', id)

    if (error) {
      // SECURITY FIX: Don't expose database error details to client
      console.error('Error updating menu item:', error)
      return NextResponse.json({ error: 'Failed to update menu item' }, { status: 500 })
    }

    return NextResponse.json({ success: true, message: 'Menu item updated successfully' })
    
  } catch (error) {
    console.error('Menu update error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/menu - Delete a menu item (owner only)
export async function DELETE(request: NextRequest) {
  try {
    const { validateOwnerAuth } = await import('@/lib/api-auth')
    const { user, error: authError } = await validateOwnerAuth(request)
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }


    if (!supabase) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 })
    }

    const { id } = await request.json()

    if (!id) {
      return NextResponse.json({ error: 'Item ID is required' }, { status: 400 })
    }

    const { error } = await (supabase as any)
      .from('menu_items')
      .delete()
      .eq('id', id)

    if (error) {
      // SECURITY FIX: Don't expose database error details to client
      console.error('Error deleting menu item:', error)
      return NextResponse.json({ error: 'Failed to delete menu item' }, { status: 500 })
    }

    return NextResponse.json({ success: true, message: 'Menu item deleted successfully' })
    
  } catch (error) {
    console.error('Menu delete error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
