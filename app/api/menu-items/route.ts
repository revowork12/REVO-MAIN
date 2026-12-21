import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { validateOwnerAuth } from '@/lib/api-auth'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!supabaseServiceKey) {
  throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured')
}
const supabase = createClient(supabaseUrl, supabaseServiceKey)

// GET /api/menu-items - Get individual menu items (for admin management)
// SECURITY: Only owners can view menu items for management
export async function GET(request: NextRequest) {
  try {
    // SECURITY: Validate owner authentication
    const { user, error: authError } = await validateOwnerAuth(request)
    
    if (authError || !user) {
      console.warn('[/api/menu-items GET] Unauthorized access attempt')
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }
    
    if (!supabase) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 })
    }

    const { searchParams } = new URL(request.url)
    const base_name = searchParams.get('base_name')
    const size_code = searchParams.get('size_code')

    let query = supabase
      .from('menu_items')
      .select('*')
      .order('base_name', { ascending: true })
      .order('size_code', { ascending: true })
      .order('protein', { ascending: true })

    // Filter by base_name if provided
    if (base_name) {
      query = query.eq('base_name', base_name)
    }

    // Filter by size_code if provided
    if (size_code) {
      query = query.eq('size_code', size_code)
    }

    const { data: menuItems, error } = await query

    if (error) {
      // SECURITY FIX: Don't expose database error details to client
      console.error('Error fetching menu items:', error)
      return NextResponse.json({ error: 'Failed to fetch menu items' }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true,
      menuItems: menuItems || [],
      totalItems: menuItems?.length || 0
    })
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// POST /api/menu-items - Create individual menu item variant
// SECURITY: Only owners can create menu items
export async function POST(request: NextRequest) {
  try {
    // SECURITY: Validate owner authentication
    const { user, error: authError } = await validateOwnerAuth(request)
    
    if (authError || !user) {
      console.warn('[/api/menu-items POST] Unauthorized access attempt')
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }
    
    if (!supabase) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 })
    }

    const body = await request.json()
    const { name, price, description, is_available = true } = body

    // Validate required fields
    if (!name || !price) {
      return NextResponse.json({ 
        error: 'name and price are required' 
      }, { status: 400 })
    }

    // Insert new menu item
    const { data: menuItem, error } = await supabase
      .from('menu_items')
      .insert([{
        name,
        price: parseFloat(price),
        description: description || name,
        is_available
      }])
      .select()
      .single()

    if (error) {
      // SECURITY FIX: Don't expose database error details to client
      console.error('Error creating menu item:', error)
      return NextResponse.json({ error: 'Failed to create menu item' }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true,
      menuItem 
    })
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PUT /api/menu-items - Update individual menu item variant
// SECURITY: Only owners can update menu items
export async function PUT(request: NextRequest) {
  try {
    // SECURITY: Validate owner authentication
    const { user, error: authError } = await validateOwnerAuth(request)
    
    if (authError || !user) {
      console.warn('[/api/menu-items PUT] Unauthorized access attempt')
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }
    
    if (!supabase) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 })
    }

    const body = await request.json()
    const { id, price, is_available, description, stock_quantity } = body

    if (!id) {
      return NextResponse.json({ 
        error: 'Menu item id is required' 
      }, { status: 400 })
    }

    const updateData: any = {}
    
    if (price !== undefined) updateData.price = parseFloat(price)
    if (is_available !== undefined) updateData.is_available = is_available
    if (description !== undefined) updateData.description = description
    if (stock_quantity !== undefined) updateData.stock_quantity = parseInt(stock_quantity)

    const { data: menuItem, error } = await supabase
      .from('menu_items')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      // SECURITY FIX: Don't expose database error details to client
      console.error('Error updating menu item:', error)
      return NextResponse.json({ error: 'Failed to update menu item' }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true,
      menuItem 
    })
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// DELETE /api/menu-items - Delete individual menu item variant
// SECURITY: Only owners can delete menu items
export async function DELETE(request: NextRequest) {
  try {
    // SECURITY: Validate owner authentication
    const { user, error: authError } = await validateOwnerAuth(request)
    
    if (authError || !user) {
      console.warn('[/api/menu-items DELETE] Unauthorized access attempt')
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }
    
    if (!supabase) {
      return NextResponse.json({ error: 'Database connection failed' }, { status: 500 })
    }

    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json({ 
        error: 'Menu item id is required' 
      }, { status: 400 })
    }

    const { error } = await supabase
      .from('menu_items')
      .delete()
      .eq('id', parseInt(id))

    if (error) {
      // SECURITY FIX: Don't expose database error details to client
      console.error('Error deleting menu item:', error)
      return NextResponse.json({ error: 'Failed to delete menu item' }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true,
      message: 'Menu item deleted successfully'
    })
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}