'use client'

import { useState, useEffect } from 'react'
import { Plus, Edit2, Trash2, GripVertical, Eye, EyeOff } from 'lucide-react'
import Toast from '../ui/Toast'
import ConfirmModal from '../ui/ConfirmModal'

interface Category {
  id: number
  name: string
  display_order: number
  is_active: boolean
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

export default function CategoryManagement({ isDarkTheme = true }: { isDarkTheme?: boolean }) {
  const [categories, setCategories] = useState<Category[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingName, setEditingName] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [toast, setToast] = useState<ToastState>({ show: false, message: '', type: 'info' })
  const [confirmModal, setConfirmModal] = useState<ConfirmState>({ show: false, title: '', message: '', onConfirm: () => {} })

  // Theme colors
  const textPrimary = isDarkTheme ? 'text-white' : 'text-gray-900'
  const textSecondary = isDarkTheme ? 'text-gray-400' : 'text-gray-600'
  const cardBg = isDarkTheme ? 'bg-gray-800' : 'bg-white'
  const cardBorder = isDarkTheme ? 'border-gray-700' : 'border-gray-200'

  useEffect(() => {
    loadCategories()
  }, [])

  const loadCategories = async () => {
    try {
      const response = await fetch('/api/categories')
      const result = await response.json()
      
      if (response.ok && result.categories) {
        setCategories(result.categories)
      } else {
        console.error('Error loading categories:', result.error)
        showToast('Failed to load categories', 'error')
      }
    } catch (error) {
      console.error('Error loading categories:', error)
      showToast('Failed to load categories', 'error')
    } finally {
      setIsLoading(false)
    }
  }

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ show: true, message, type })
  }

  const showConfirm = (title: string, message: string, onConfirm: () => void) => {
    setConfirmModal({ show: true, title, message, onConfirm })
  }

  const addCategory = async () => {
    if (!newCategoryName.trim()) {
      showToast('Please enter a category name', 'error')
      return
    }

    try {
      const response = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCategoryName.trim(),
          display_order: categories.length + 1
        })
      })

      const result = await response.json()
      
      if (response.ok) {
        setNewCategoryName('')
        setShowAddForm(false)
        await loadCategories()
        showToast('Category added successfully!', 'success')
      } else {
        showToast(result.error || 'Failed to add category', 'error')
      }
    } catch (error) {
      console.error('Error adding category:', error)
      showToast('Failed to add category', 'error')
    }
  }

  const updateCategory = async (id: number, updates: Partial<Category>) => {
    try {
      const response = await fetch('/api/categories', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...updates })
      })

      const result = await response.json()
      
      if (response.ok) {
        await loadCategories()
        showToast('Category updated successfully!', 'success')
      } else {
        showToast(result.error || 'Failed to update category', 'error')
      }
    } catch (error) {
      console.error('Error updating category:', error)
      showToast('Failed to update category', 'error')
    }
  }

  const saveEdit = async () => {
    if (!editingId || !editingName.trim()) return
    await updateCategory(editingId, { name: editingName.trim() })
    setEditingId(null)
    setEditingName('')
  }

  const toggleActive = async (id: number, currentActive: boolean) => {
    await updateCategory(id, { is_active: !currentActive })
  }

  const deleteCategory = async (id: number, name: string) => {
    showConfirm(
      'Delete Category',
      `Are you sure you want to delete "${name}"? All menu items in this category will need to be reassigned.`,
      async () => {
        setConfirmModal({ ...confirmModal, show: false })
        
        try {
          const response = await fetch('/api/categories', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id })
          })

          const result = await response.json()
          
          if (response.ok) {
            await loadCategories()
            showToast('Category deleted successfully!', 'success')
          } else {
            showToast(result.error || 'Failed to delete category', 'error')
          }
        } catch (error) {
          console.error('Error deleting category:', error)
          showToast('Failed to delete category', 'error')
        }
      }
    )
  }

  const moveCategory = async (id: number, direction: 'up' | 'down') => {
    const index = categories.findIndex(c => c.id === id)
    if (index === -1) return
    if (direction === 'up' && index === 0) return
    if (direction === 'down' && index === categories.length - 1) return

    const newIndex = direction === 'up' ? index - 1 : index + 1
    const newCategories = [...categories]
    const [moved] = newCategories.splice(index, 1)
    newCategories.splice(newIndex, 0, moved)

    // Update display_order for all categories
    try {
      await Promise.all(
        newCategories.map((cat, idx) =>
          fetch('/api/categories', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: cat.id, display_order: idx + 1 })
          })
        )
      )
      await loadCategories()
      showToast('Category order updated!', 'success')
    } catch (error) {
      console.error('Error updating order:', error)
      showToast('Failed to update category order', 'error')
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className={`animate-spin rounded-full h-12 w-12 border-b-2 ${isDarkTheme ? 'border-yellow-400' : 'border-secondary'} mx-auto mb-4`}></div>
          <p className={textSecondary}>Loading categories...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className={`text-2xl font-semibold ${textPrimary} mb-1`}>Category Management</h2>
          <p className={textSecondary}>Organize your menu categories and their display order</p>
        </div>
        <button
          onClick={() => setShowAddForm(true)}
          className="bg-green-500 text-white px-6 py-2 rounded-lg text-sm hover:bg-green-600 flex items-center gap-2"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </div>

      {/* Add Category Form */}
      {showAddForm && (
        <div className={`${cardBg} border ${cardBorder} rounded-lg p-6`}>
          <h3 className={`text-lg font-semibold ${textPrimary} mb-4`}>Add New Category</h3>
          <div className="flex gap-3">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && addCategory()}
              className="flex-1 border rounded-lg px-4 py-2"
              placeholder="Category name (e.g., Rolls, Shakes)"
              autoFocus
            />
            <button
              onClick={addCategory}
              className="bg-green-500 text-white px-6 py-2 rounded-lg hover:bg-green-600"
            >
              Add
            </button>
            <button
              onClick={() => {
                setShowAddForm(false)
                setNewCategoryName('')
              }}
              className="bg-gray-500 text-white px-6 py-2 rounded-lg hover:bg-gray-600"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Categories List */}
      <div className="space-y-3">
        {categories.length === 0 ? (
          <div className={`${cardBg} border ${cardBorder} rounded-lg p-12 text-center`}>
            <p className={textSecondary}>No categories yet. Add your first category to get started!</p>
          </div>
        ) : (
          categories.map((category, index) => (
            <div
              key={category.id}
              className={`${cardBg} border ${cardBorder} rounded-lg p-4 flex items-center gap-4`}
            >
              {/* Drag Handle & Order Controls */}
              <div className="flex flex-col gap-1">
                <button
                  onClick={() => moveCategory(category.id, 'up')}
                  disabled={index === 0}
                  className={`p-1 hover:bg-gray-200 rounded ${index === 0 ? 'opacity-30 cursor-not-allowed' : ''}`}
                >
                  ▲
                </button>
                <GripVertical className="w-5 h-5 text-gray-400" />
                <button
                  onClick={() => moveCategory(category.id, 'down')}
                  disabled={index === categories.length - 1}
                  className={`p-1 hover:bg-gray-200 rounded ${index === categories.length - 1 ? 'opacity-30 cursor-not-allowed' : ''}`}
                >
                  ▼
                </button>
              </div>

              {/* Order Number */}
              <div className="w-12 text-center">
                <span className={`text-sm font-bold ${textSecondary}`}>#{index + 1}</span>
              </div>

              {/* Category Name */}
              <div className="flex-1">
                {editingId === category.id ? (
                  <input
                    type="text"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && saveEdit()}
                    className="w-full border rounded px-3 py-2"
                    autoFocus
                  />
                ) : (
                  <span className={`text-lg font-semibold ${textPrimary}`}>{category.name}</span>
                )}
                {!category.is_active && (
                  <span className="ml-2 text-xs text-red-500 bg-red-50 px-2 py-1 rounded">Hidden</span>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2">
                {editingId === category.id ? (
                  <>
                    <button
                      onClick={saveEdit}
                      className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600 text-sm"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => {
                        setEditingId(null)
                        setEditingName('')
                      }}
                      className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600 text-sm"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        setEditingId(category.id)
                        setEditingName(category.name)
                      }}
                      className={`p-2 ${isDarkTheme ? 'hover:bg-gray-700' : 'hover:bg-gray-100'} rounded`}
                      title="Edit"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => toggleActive(category.id, category.is_active)}
                      className={`p-2 ${isDarkTheme ? 'hover:bg-gray-700' : 'hover:bg-gray-100'} rounded`}
                      title={category.is_active ? 'Hide' : 'Show'}
                    >
                      {category.is_active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => deleteCategory(category.id, category.name)}
                      className={`p-2 ${isDarkTheme ? 'hover:bg-gray-700' : 'hover:bg-gray-100'} rounded text-red-500`}
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Info Box */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-sm text-blue-800">
          <strong>💡 Tip:</strong> Categories will appear in menu tabs in the order shown above. 
          Use the arrows to reorder them. Hidden categories won't show in the customer menu.
        </p>
      </div>

      {/* Toast */}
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
