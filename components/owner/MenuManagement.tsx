'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth-context'
import Toast from '../ui/Toast'
import ConfirmModal from '../ui/ConfirmModal'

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

interface ConfirmState {
  show: boolean
  title: string
  message: string
  onConfirm: () => void
}

export default function MenuManagement({ isDarkTheme = true }: { isDarkTheme?: boolean }) {
  const { session: authSession } = useAuth()
  // Theme colors
  const bgColor = isDarkTheme ? 'bg-gray-900' : 'bg-gray-50'
  const textPrimary = isDarkTheme ? 'text-white' : 'text-gray-900'
  const textSecondary = isDarkTheme ? 'text-gray-400' : 'text-gray-600'
  const cardBg = isDarkTheme ? 'bg-gray-800' : 'bg-white'
  const cardBorder = isDarkTheme ? 'border-gray-700' : 'border-gray-200'
  const cardShadow = isDarkTheme ? '' : 'shadow-md'
  // Load menu items from database
  const [menuItems, setMenuItems] = useState<MenuItem[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [activeCategory, setActiveCategory] = useState<string>('')

  const [editingItem, setEditingItem] = useState<number | null>(null)
  const [editingName, setEditingName] = useState('')
  const [editingPrice, setEditingPrice] = useState('')
  const [editingDescription, setEditingDescription] = useState('')
  
  // Add new item states
  const [showAddForm, setShowAddForm] = useState(false)
  const [newItemName, setNewItemName] = useState('')
  const [newItemPrice, setNewItemPrice] = useState('')
  const [newItemDescription, setNewItemDescription] = useState('')
  const [newItemCategory, setNewItemCategory] = useState('')

  // Toast and modal states
  const [toast, setToast] = useState<ToastState>({ show: false, message: '', type: 'info' })
  const [confirmModal, setConfirmModal] = useState<ConfirmState>({ show: false, title: '', message: '', onConfirm: () => {} })

  // Helper to show toast
  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ show: true, message, type })
  }

  // Helper to show confirm modal
  const showConfirm = (title: string, message: string, onConfirm: () => void) => {
    setConfirmModal({ show: true, title, message, onConfirm })
  }

  // Load menu items and categories from database
  useEffect(() => {
    loadCategories()
    loadMenuItems()
  }, [])

  const loadCategories = async () => {
    try {
      const response = await fetch('/api/categories?active_only=true')
      const result = await response.json()
      
      if (response.ok && result.categories) {
        const categoryNames = result.categories.map((cat: any) => cat.name)
        setCategories(categoryNames)
        if (categoryNames.length > 0 && !activeCategory) {
          setActiveCategory(categoryNames[0].toLowerCase())
        }
      } else {
        console.error('Error loading categories:', result.error)
      }
    } catch (error) {
      console.error('Error loading categories:', error)
    }
  }

  const loadMenuItems = async () => {
    try {
      const session = authSession

      if (!session?.access_token) {
        showToast('Session expired. Please login again.', 'error')
        return
      }

      const response = await fetch('/api/menu', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        }
      })
      const result = await response.json()
      
      if (response.ok && result.menuItems) {
        setMenuItems(result.menuItems)
      } else {
        console.error('Error loading menu:', result.error)
      }
    } catch (error) {
      console.error('Error loading menu:', error)
    } finally {
      setIsLoading(false)
    }
  }

  // Start editing an item
  const startEditing = (item: MenuItem) => {
    setEditingItem(item.id)
    setEditingName(item.name)
    setEditingPrice(item.price.toString())
    setEditingDescription(item.description || '')
  }

  // Save item changes
  const saveChanges = async () => {
    if (!editingItem) return

    const price = parseFloat(editingPrice)
    if (isNaN(price) || price <= 0) {
      showToast('Please enter a valid price', 'error')
      return
    }

    try {
      const session = authSession

      if (!session?.access_token) {
        showToast('Session expired. Please login again.', 'error')
        return
      }

      const response = await fetch('/api/menu', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          id: editingItem,
          name: editingName,
          price: price,
          description: editingDescription
        })
      })

      // Check if response has content before parsing JSON
      const text = await response.text()
      const result = text ? JSON.parse(text) : {}
      
      console.log('Update response status:', response.status)
      console.log('Update response result:', result)
      
      if (response.ok) {
        // Reload from database to get fresh data
        await loadMenuItems()
        setEditingItem(null)
        setEditingName('')
        setEditingPrice('')
        setEditingDescription('')
        
        showToast('Menu item updated successfully!', 'success')
      } else {
        console.error('Error updating item:', result.error || result.message || 'Unknown error')
        console.error('Full response:', result)
        showToast(`Failed to update menu item: ${result.error || result.message || 'Unknown error'}`, 'error')
      }
    } catch (error) {
      console.error('Error updating item:', error)
      showToast('Failed to update menu item', 'error')
    }
  }

  // Toggle visibility of menu item
  const toggleVisibility = async (itemId: number, currentVisibility: boolean) => {
    try {
      const session = authSession

      if (!session?.access_token) {
        showToast('Session expired. Please login again.', 'error')
        return
      }

      console.log(`🔄 [Frontend] Toggling visibility for item ${itemId} to ${!currentVisibility}`)
      
      const response = await fetch('/api/menu', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          id: itemId,
          is_visible: !currentVisibility
        })
      })

      console.log(`📡 [Frontend] Response status: ${response.status}`)
      
      const result = await response.json()
      console.log('📡 [Frontend] Response data:', result)
      
      if (response.ok) {
        // Update local state
        setMenuItems(prev => prev.map(item => 
          item.id === itemId 
            ? { ...item, is_available: !currentVisibility }
            : item
        ))
        
        // Real-time updates handled by Supabase subscription
        
        showToast(`Menu item ${!currentVisibility ? 'shown' : 'hidden'} successfully!`, 'success')
        console.log('✅ [Frontend] Menu item visibility updated successfully')
      } else {
        console.error('❌ [Frontend] Error updating visibility:', result.error)
        console.error('❌ [Frontend] Full response:', result)
        showToast(`Failed to update menu item visibility: ${result.error || 'Unknown error'}`, 'error')
      }
    } catch (error: any) {
      console.error('❌ [Frontend] Exception updating visibility:', error)
      console.error('❌ [Frontend] Error details:', error.message, error.stack)
      showToast('Failed to update menu item visibility', 'error')
    }
  }

  // Cancel editing
  const cancelEditing = () => {
    setEditingItem(null)
    setEditingName('')
    setEditingPrice('')
    setEditingDescription('')
  }

  // Add new item
  const addNewItem = async () => {
    const price = parseFloat(newItemPrice)
    if (!newItemName.trim() || isNaN(price) || price <= 0) {
      showToast('Please provide valid name and price', 'error')
      return
    }

    try {
      const session = authSession

      if (!session?.access_token) {
        showToast('Session expired. Please login again.', 'error')
        return
      }

      const response = await fetch('/api/menu', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          name: newItemName.trim(),
          price: price,
          description: newItemDescription.trim(),
          category: activeCategory
        })
      })

      const result = await response.json()
      
      if (response.ok) {
        // Reset form
        setNewItemName('')
        setNewItemPrice('')
        setNewItemDescription('')
        setShowAddForm(false)
        
        // Reload menu items from database to get accurate count
        await loadMenuItems()
        
        showToast('New menu item added successfully!', 'success')
      } else {
        console.error('Error adding item:', result.error)
        showToast('Failed to add menu item', 'error')
      }
    } catch (error) {
      console.error('Error adding item:', error)
      showToast('Failed to add menu item', 'error')
    }
  }

  // Cancel add form
  const cancelAdd = () => {
    setNewItemName('')
    setNewItemPrice('')
    setNewItemDescription('')
    setShowAddForm(false)
  }

  // Delete item
  const deleteItem = async (itemId: number, itemName: string) => {
    showConfirm(
      'Delete Menu Item',
      `Are you sure you want to delete "${itemName}"? This action cannot be undone.`,
      async () => {
        setConfirmModal({ ...confirmModal, show: false })
        
        try {
          const session = authSession

          if (!session?.access_token) {
            showToast('Session expired. Please login again.', 'error')
            return
          }

          console.log(`🗑️ [Frontend] Deleting menu item ${itemId} (${itemName})`)
          
          const response = await fetch('/api/menu', {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${session.access_token}`
            },
            body: JSON.stringify({ id: itemId })
          })

          console.log(`📡 [Frontend] Delete response status: ${response.status}`)
          
          const result = await response.json()
          console.log('📡 [Frontend] Delete response data:', result)
          
          if (response.ok) {
            // Reload menu items from database
            await loadMenuItems()
            showToast('Menu item deleted successfully!', 'success')
            console.log('✅ [Frontend] Menu item deleted successfully')
          } else {
            console.error('❌ [Frontend] Error deleting item:', result.error)
            console.error('❌ [Frontend] Full response:', result)
            showToast(`Failed to delete menu item: ${result.error || 'Unknown error'}`, 'error')
          }
        } catch (error: any) {
          console.error('❌ [Frontend] Exception deleting item:', error)
          console.error('❌ [Frontend] Error details:', error.message, error.stack)
          showToast('Failed to delete menu item', 'error')
        }
      }
    )
  }

  // Filter items by active category
  const filteredItems = menuItems.filter(item => 
    item.category?.toLowerCase() === activeCategory.toLowerCase()
  )

  if (isLoading || categories.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className={`animate-spin rounded-full h-12 w-12 border-b-2 ${isDarkTheme ? 'border-yellow-400' : 'border-secondary'} mx-auto mb-4`}></div>
          <p className={textSecondary}>Loading menu and categories...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h2 className={`text-2xl ${textPrimary} mb-1`}>
            <span className="font-bold">CAFFENIO</span> <span className="font-normal">Menu Management</span>
          </h2>
          <p className="text-gray-600">Select a category to manage items</p>
        </div>
        <button
          onClick={() => setShowAddForm(true)}
          className="bg-green-500 text-white px-6 py-2 rounded text-sm hover:bg-green-600"
        >
          + Add Item to {categories.find(c => c.toLowerCase().replace(' ', ' ') === activeCategory) || 'Category'}
        </button>
      </div>

      {/* Glass Morphism Category Tabs - Same as Customer Menu */}
      <div className="relative mb-6">
        <div 
          className="flex gap-3 px-4 overflow-x-auto scrollbar-hide pb-2"
          style={{
            scrollBehavior: 'smooth',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          {categories.map((category) => {
            const isActive = activeCategory === category.toLowerCase().replace(' ', ' ')
            const categoryItems = menuItems.filter(item => 
              item.category?.toLowerCase() === category.toLowerCase().replace(' ', ' ')
            )
            return (
              <button
                key={category}
                onClick={(e) => {
                  setActiveCategory(category.toLowerCase().replace(' ', ' '))
                  // Scroll the clicked tab to center
                  e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
                }}
                className={`
                  relative px-6 py-3 rounded-[20px] font-black text-sm transition-all duration-500 ease-out
                  whitespace-nowrap flex-shrink-0 min-w-max overflow-visible group
                  ${isActive 
                    ? 'text-gray-900 scale-[1.02] z-10' 
                    : 'text-black drop-shadow-[0_0_2px_rgba(0,0,0,0.8)] hover:scale-[1.01] hover:text-gray-900'
                  }
                `}
                style={{
                  background: isActive 
                    ? 'linear-gradient(135deg, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0.25) 50%, rgba(255,255,255,0.3) 100%)'
                    : 'linear-gradient(135deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.15) 100%)',
                  backdropFilter: isActive 
                    ? 'blur(40px) saturate(200%) contrast(120%)' 
                    : 'blur(30px) saturate(180%) contrast(110%)',
                  WebkitBackdropFilter: isActive 
                    ? 'blur(40px) saturate(200%) contrast(120%)' 
                    : 'blur(30px) saturate(180%) contrast(110%)',
                  border: '0.5px solid rgba(255,255,255,0.6)',
                  boxShadow: isActive
                    ? `
                      0 8px 32px -4px rgba(0,0,0,0.12),
                      0 2px 8px -2px rgba(0,0,0,0.08),
                      inset 0 2px 4px 0 rgba(255,255,255,0.8),
                      inset 0 -2px 4px 0 rgba(0,0,0,0.05),
                      inset -2px 0 4px 0 rgba(255,255,255,0.5),
                      inset 2px 0 4px 0 rgba(255,255,255,0.5)
                    `
                    : `
                      0 4px 16px -2px rgba(0,0,0,0.08),
                      0 2px 4px -1px rgba(0,0,0,0.04),
                      inset 0 1px 2px 0 rgba(255,255,255,0.6),
                      inset 0 -1px 2px 0 rgba(0,0,0,0.03)
                    `,
                  filter: isActive ? 'brightness(1.05)' : 'brightness(1)',
                  transform: isActive ? 'translateY(-1px)' : 'translateY(0)',
                }}
              >
                {/* Realistic edge refraction - top edge */}
                <div 
                  className="absolute top-0 left-4 right-4 h-[2px] opacity-80"
                  style={{
                    background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.9) 30%, rgba(255,255,255,0.95) 50%, rgba(255,255,255,0.9) 70%, transparent 100%)',
                    filter: 'blur(0.5px)',
                  }}
                />
                
                {/* Bottom edge subtle highlight */}
                <div 
                  className="absolute bottom-0 left-4 right-4 h-[1px] opacity-40"
                  style={{
                    background: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.15) 50%, transparent 100%)',
                  }}
                />
                
                {/* Corner glow - top left with thickness */}
                <div 
                  className="absolute top-0 left-0 w-12 h-12 rounded-tl-[20px] pointer-events-none"
                  style={{
                    background: 'radial-gradient(circle at top left, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.4) 30%, transparent 70%)',
                    filter: 'blur(1px)',
                  }}
                />
                
                {/* Corner glow - top right with edge catch */}
                <div 
                  className="absolute top-0 right-0 w-12 h-12 rounded-tr-[20px] pointer-events-none"
                  style={{
                    background: 'radial-gradient(circle at top right, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0.35) 30%, transparent 70%)',
                    filter: 'blur(1px)',
                  }}
                />
                
                {/* Corner glow - bottom left */}
                <div 
                  className="absolute bottom-0 left-0 w-10 h-10 rounded-bl-[20px] pointer-events-none opacity-60"
                  style={{
                    background: 'radial-gradient(circle at bottom left, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0.2) 40%, transparent 70%)',
                  }}
                />
                
                {/* Corner glow - bottom right */}
                <div 
                  className="absolute bottom-0 right-0 w-10 h-10 rounded-br-[20px] pointer-events-none opacity-60"
                  style={{
                    background: 'radial-gradient(circle at bottom right, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0.2) 40%, transparent 70%)',
                  }}
                />
                
                {/* Side edge reflections */}
                <div 
                  className="absolute top-4 bottom-4 left-0 w-[1px] opacity-70"
                  style={{
                    background: 'linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.6) 50%, transparent 100%)',
                  }}
                />
                <div 
                  className="absolute top-4 bottom-4 right-0 w-[1px] opacity-70"
                  style={{
                    background: 'linear-gradient(180deg, transparent 0%, rgba(255,255,255,0.6) 50%, transparent 100%)',
                  }}
                />
                
                {/* Frosted texture with subtle noise */}
                <div 
                  className="absolute inset-0 rounded-[20px] opacity-30 mix-blend-overlay pointer-events-none"
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 400 400' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
                    backgroundSize: '200px 200px',
                  }}
                />
                
                {/* Specular highlight - dynamic light reflection */}
                <div 
                  className={`absolute inset-0 rounded-[20px] pointer-events-none transition-opacity duration-500 ${isActive ? 'opacity-40' : 'opacity-20'}`}
                  style={{
                    background: 'linear-gradient(125deg, transparent 0%, rgba(255,255,255,0.4) 45%, rgba(255,255,255,0.6) 50%, rgba(255,255,255,0.4) 55%, transparent 100%)',
                    backgroundSize: '200% 100%',
                    animation: isActive ? 'shimmer 3s ease-in-out infinite' : 'none',
                  }}
                />
                
                {/* Active state - liquid glass thickening effect */}
                {isActive && (
                  <>
                    {/* Brighter, clearer glass overlay */}
                    <div 
                      className="absolute inset-0 rounded-[20px] animate-[pulse_2s_ease-in-out_infinite]"
                      style={{
                        background: 'radial-gradient(ellipse at center, rgba(255,255,255,0.25) 0%, rgba(255,255,255,0.15) 50%, transparent 100%)',
                      }}
                    />
                    
                    {/* Liquid ripple effect */}
                    <div 
                      className="absolute inset-0 rounded-[20px]"
                      style={{
                        background: 'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.3) 0%, transparent 60%)',
                        transform: 'scale(0.95)',
                        transition: 'all 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)',
                      }}
                    />
                  </>
                )}
                
                {/* Text with enhanced clarity through glass */}
                <span 
                  className="relative z-20 flex items-center gap-2"
                  style={{
                    textShadow: isActive 
                      ? '0 1px 3px rgba(255,255,255,0.8), 0 2px 8px rgba(0,0,0,0.15)' 
                      : '0 1px 2px rgba(255,255,255,0.6), 0 1px 4px rgba(0,0,0,0.1)',
                    fontWeight: isActive ? '600' : '500',
                    letterSpacing: '0.01em',
                  }}
                >
                  {category}
                  <span 
                    className={`text-xs px-2 py-0.5 rounded-full transition-all duration-300 ${
                      isActive 
                        ? 'bg-white/30 text-gray-900 shadow-sm' 
                        : 'bg-black/10 text-gray-700'
                    }`}
                    style={{
                      backdropFilter: 'blur(10px)',
                    }}
                  >
                    {categoryItems.length}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>
      
      {/* Add CSS for hiding scrollbar and glass animations */}
      <style jsx>{`
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }
        
        @keyframes shimmer {
          0% {
            background-position: -200% 0;
          }
          50% {
            background-position: 200% 0;
          }
          100% {
            background-position: -200% 0;
          }
        }
        
        @keyframes pulse {
          0%, 100% {
            opacity: 1;
          }
          50% {
            opacity: 0.7;
          }
        }
      `}</style>

      {/* Add New Item Form */}
      {showAddForm && (
        <div className={`${cardBg} border ${cardBorder} rounded-lg p-6 mb-6 ${cardShadow}`}>
          <h3 className={`text-lg font-semibold ${textPrimary} mb-4`}>Add New Menu Item</h3>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4">
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                className={`border rounded px-3 py-2 ${isDarkTheme ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'bg-white border-gray-300'}`}
                placeholder="Item name"
              />
              <input
                type="number"
                value={newItemPrice}
                onChange={(e) => setNewItemPrice(e.target.value)}
                className={`w-full sm:w-32 border rounded px-3 py-2 ${isDarkTheme ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'bg-white border-gray-300'}`}
                placeholder="Price"
              />
            </div>
            <textarea
              value={newItemDescription}
              onChange={(e) => setNewItemDescription(e.target.value)}
              className={`w-full border rounded px-3 py-2 h-20 ${isDarkTheme ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-400' : 'bg-white border-gray-300'}`}
              placeholder="Item description (optional)"
            />
            <div className="flex space-x-2">
              <button
                onClick={addNewItem}
                className="bg-green-500 text-white px-4 py-2 rounded text-sm hover:bg-green-600"
              >
                Add Item
              </button>
              <button
                onClick={cancelAdd}
                className="bg-gray-500 text-white px-4 py-2 rounded text-sm hover:bg-gray-600"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4">
        {filteredItems.length === 0 ? (
          <div className="text-center py-12 bg-gray-50 rounded-lg">
            <p className="text-gray-600 text-lg">No items in this category yet.</p>
            <p className="text-gray-500 text-sm mt-2">Click "+ Add Item" to create your first item!</p>
          </div>
        ) : (
          filteredItems.map((item) => (
          <div key={item.id} className={`${cardBg} rounded-lg ${cardShadow} border ${cardBorder} p-4`}>
            {editingItem === item.id ? (
              // Edit mode
              <div className="space-y-3">
                <div className="flex items-center space-x-4">
                  <input
                    type="text"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    className="flex-1 border rounded px-3 py-2"
                    placeholder="Item name"
                  />
                  <input
                    type="number"
                    value={editingPrice}
                    onChange={(e) => setEditingPrice(e.target.value)}
                    className="w-24 border rounded px-3 py-2"
                    placeholder="Price"
                  />
                </div>
                <textarea
                  value={editingDescription}
                  onChange={(e) => setEditingDescription(e.target.value)}
                  className="w-full border rounded px-3 py-2 h-20"
                  placeholder="Item description (optional)"
                />
                <div className="flex space-x-2">
                  <button
                    onClick={saveChanges}
                    className="bg-green-500 text-white px-4 py-2 rounded text-sm hover:bg-green-600"
                  >
                    Save
                  </button>
                  <button
                    onClick={cancelEditing}
                    className="bg-gray-500 text-white px-4 py-2 rounded text-sm hover:bg-gray-600"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              // Display mode - name, price and description
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h3 className={`text-lg font-semibold ${textPrimary} mb-1`}>{item.name}</h3>
                  {item.description && (
                    <p className="text-sm text-gray-600 mb-2">{item.description}</p>
                  )}
                  <p className="text-xl font-bold text-green-600 mb-2">₹{item.price}</p>
                </div>
                <div className="flex space-x-2">
                  <button
                    onClick={() => startEditing(item)}
                    className={`${isDarkTheme ? 'bg-gray-100 hover:bg-white text-gray-900' : 'bg-gray-900 hover:bg-black text-white'} px-4 py-2 rounded-lg text-sm font-medium transition-colors`}
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => toggleVisibility(item.id, item.is_available)}
                    className={`${isDarkTheme ? 'bg-gray-100 hover:bg-white text-gray-900' : 'bg-gray-900 hover:bg-black text-white'} px-4 py-2 rounded-lg text-sm font-medium transition-colors`}
                  >
                    {item.is_available ? 'Hide' : 'Show'}
                  </button>
                  <button
                    onClick={() => deleteItem(item.id, item.name)}
                    className={`${isDarkTheme ? 'bg-gray-100 hover:bg-white text-gray-900' : 'bg-gray-900 hover:bg-black text-white'} px-4 py-2 rounded-lg text-sm font-medium transition-colors`}
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}
            
            {/* Visibility indicator */}
            {!item.is_available && (
              <div className="mt-2 text-sm text-red-600 bg-red-50 px-3 py-1 rounded">
                ⚠️ This item is currently hidden from customers
              </div>
            )}
          </div>
          ))
        )}
      </div>

      {/* Toast Notification */}
      {toast.show && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ ...toast, show: false })}
        />
      )}

      {/* Confirm Modal */}
      {confirmModal.show && (
        <ConfirmModal
          title={confirmModal.title}
          message={confirmModal.message}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal({ ...confirmModal, show: false })}
          confirmText="Delete"
          cancelText="Cancel"
        />
      )}
    </div>
  )
}