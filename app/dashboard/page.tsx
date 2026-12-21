'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth-context'
import OrdersManagement from '@/components/owner/OrdersManagement'
import MenuManagement from '@/components/owner/MenuManagement'
import StationStatus from '@/components/owner/StationStatus'
import LogoutButton from '@/components/auth/LogoutButton'
import { Sun, Moon, Package, ShoppingBag, Settings, BarChart3 } from 'lucide-react'
import { getAdminTheme } from '@/lib/adminTheme'
import AdminCard from '@/components/admin/AdminCard'
import AdminPageShell from '@/components/admin/AdminPageShell'

export default function OwnerDashboard() {
  const { session: authSession } = useAuth()
  const [activeTab, setActiveTab] = useState<'orders' | 'menu' | 'stations'>('orders')
  const [shopStatus, setShopStatus] = useState<'open' | 'closed'>('closed')
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)
  const [isDarkTheme, setIsDarkTheme] = useState(true)
  const [userRole] = useState<string>('owner')
  const [isCheckingRole] = useState(false)

  // Function to handle tab change and scroll to center
  const handleTabChange = (tab: 'orders' | 'menu' | 'stations', event: React.MouseEvent<HTMLButtonElement>) => {
    setActiveTab(tab)
    // Scroll the clicked tab to center
    event.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }

  // Load shop status on mount
  useEffect(() => {
    loadShopStatus()
  }, [])

  const loadShopStatus = async () => {
    if (!supabase) {
      console.warn('⚠️ Supabase client not initialized')
      return
    }
    
    try {
      console.log('🔄 Loading shop status...')
      // Use the SQL function to get shop status
      const { data, error } = await supabase.rpc('get_shop_status')

      console.log('📊 RPC response - data:', data, 'type:', typeof data, 'error:', error)

      if (error) {
        console.error('❌ Error loading shop status:', error)
        setShopStatus('closed')
        return
      }

      // CRITICAL FIX: RPC returns boolean (true/false), not string ('open'/'closed')
      const isOpen = data === true
      const status = isOpen ? 'open' : 'closed'
      console.log('✅ Shop status loaded - boolean:', data, '→ status:', status)
      setShopStatus(status)
    } catch (error: any) {
      console.error('❌ Exception loading shop status:', error)
      console.error('Exception message:', error?.message)
      setShopStatus('closed')
    }
  }

  const updateShopStatus = async (newStatus: 'open' | 'closed') => {
    // Input validation
    if (!newStatus || (newStatus !== 'open' && newStatus !== 'closed')) {
      alert('❌ Invalid shop status provided')
      return
    }

    if (!supabase) {
      alert('❌ Database connection not available')
      return
    }
    
    // Simple confirmation without order reset mention
    const message = newStatus === 'open' 
      ? 'Open the shop for customers?'
      : 'Close the shop?'
    
    if (!confirm(message)) return
    
    setIsUpdatingStatus(true)
    
    try {
      console.log('🔄 [Frontend] Updating shop status to:', newStatus)
      
      // Get the session token (from auth context dev bypass or real session)
      const session = authSession
      
      if (!session?.access_token) {
        alert('❌ Authentication required. Please log in again.')
        setIsUpdatingStatus(false)
        return
      }
      
      // Call the API route which handles shop status AND order reset
      const response = await fetch('/api/shop-status', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ status: newStatus })
      })
      
      const result = await response.json()
      
      console.log('📊 [Frontend] API Response:', result)
      
      if (response.ok && result.success) {
        setShopStatus(newStatus)
        console.log('✅ [Frontend] Shop status updated to:', newStatus)
        
        let message = newStatus === 'closed' 
          ? '✅ Shop closed successfully!' 
          : '✅ Shop opened successfully! Ready to serve customers.'
        
        // Add reset message if provided
        if (result.resetMessage) {
          message += '\n\n' + result.resetMessage
          console.log('🔄 [Frontend] ' + result.resetMessage)
        }
        
        alert(message)
      } else {
        console.error('❌ [Frontend] API error:', result.error)
        alert(`❌ Failed to update shop status: ${result.error || 'Unknown error'}`)
      }
    } catch (error: any) {
      console.error('❌ [Frontend] Exception:', error)
      alert('❌ Failed to update shop status. Please try again.')
    }
    
    setIsUpdatingStatus(false)
  }

  const toggleTheme = () => {
    setIsDarkTheme(!isDarkTheme)
  }

  const t = getAdminTheme(isDarkTheme)

  return (
    <AdminPageShell isDarkTheme={isDarkTheme}>
      {/* Modern Header */}
      <div className={`${t.headerBg} border-b ${t.cardBorder} shadow-lg`}>
        <div className="container mx-auto px-4 sm:px-6 py-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            {/* Title */}
            <div className="flex items-center gap-4">
              {/* Logo */}
              <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 border-teal-700 shadow-lg shadow-teal-900/50">
                <img 
                  src="/brand-logo.png" 
                  alt="Logo" 
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h1 className={`text-2xl sm:text-3xl font-bold ${t.textPrimary}`}>
                 KOT Dashboard
               </h1>
               <p className={`text-sm ${t.textSecondary}`}>
                 Manage your orders and menu
               </p>
              </div>
            </div>
            
            {/* Actions */}
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
              {/* Theme Toggle */}
              <button
                onClick={toggleTheme}
                className={`flex items-center justify-center w-10 h-10 ${isDarkTheme ? 'bg-gray-700 hover:bg-gray-600 border-gray-600' : 'bg-white hover:bg-gray-100 border-gray-200'} rounded-lg transition-all shadow-lg hover:scale-105 border`}
                title={isDarkTheme ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {!isDarkTheme ? (
                  <Sun className="w-5 h-5 text-yellow-500" />
                ) : (
                  <Moon className="w-5 h-5 text-indigo-400" />
                )}
              </button>
              
              <LogoutButton />
            </div>
          </div>

          {/* Shop Status */}
          <AdminCard isDarkTheme={isDarkTheme} className={`rounded-xl p-4 mt-6 ${!isDarkTheme && 'shadow-md'}`}>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className={`text-lg font-bold ${t.textPrimary} mb-1`}>Shop Status</h2>
                <p className={`text-sm ${t.textSecondary}`}>
                  Current: <span className={`font-bold ${
                    shopStatus === 'open' ? 'text-green-500' : 
                    shopStatus === 'closed' ? 'text-red-500' : 
                    t.textSecondary
                  }`}>
                    {shopStatus === 'open' ? 'OPEN' : 'CLOSED'}
                  </span>
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => updateShopStatus('open')}
                  disabled={isUpdatingStatus || shopStatus === 'open'}
                  className={`px-4 py-2 rounded-lg font-bold transition-all ${
                    shopStatus === 'open'
                      ? 'bg-green-600 text-white'
                      : isDarkTheme 
                        ? 'bg-gray-700 text-gray-300 hover:bg-green-600'
                        : 'bg-gray-200 text-gray-700 hover:bg-green-100'
                  } disabled:opacity-50`}
                >
                  Open Shop
                </button>
                <button
                  onClick={() => updateShopStatus('closed')}
                  disabled={isUpdatingStatus || shopStatus === 'closed'}
                  className={`px-4 py-2 rounded-lg font-bold transition-all ${
                    shopStatus === 'closed'
                      ? 'bg-red-600 text-white'
                      : isDarkTheme
                        ? 'bg-gray-700 text-gray-300 hover:bg-red-600'
                        : 'bg-gray-200 text-gray-700 hover:bg-red-100'
                  } disabled:opacity-50`}
                >
                  Close Shop
                </button>
              </div>
            </div>
          </AdminCard>

          {/* Tab Navigation */}
          <div className={`flex gap-2 mt-6 border-b ${t.cardBorder} overflow-x-auto scrollbar-hide`}>
            <button
              onClick={(e) => handleTabChange('orders', e)}
              className={`px-6 py-3 font-bold text-sm uppercase tracking-wide transition-all rounded-t-lg relative flex-shrink-0 ${
                activeTab === 'orders'
                  ? `text-white bg-teal-700 shadow-2xl shadow-teal-500/80 border-t-4 border-teal-400`
                  : isDarkTheme 
                    ? 'text-gray-400 hover:text-gray-200'
                    : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Package className="w-4 h-4 inline-block mr-2" />
              Orders
            </button>
            <button
              onClick={(e) => handleTabChange('menu', e)}
              className={`px-6 py-3 font-bold text-sm uppercase tracking-wide transition-all rounded-t-lg relative flex-shrink-0 ${
                activeTab === 'menu'
                  ? `text-white bg-teal-700 shadow-2xl shadow-teal-500/80 border-t-4 border-teal-400`
                  : isDarkTheme
                    ? 'text-gray-400 hover:text-gray-200'
                    : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Settings className="w-4 h-4 inline-block mr-2" />
              Menu
            </button>
            <button
              onClick={(e) => handleTabChange('stations', e)}
              className={`px-6 py-3 font-bold text-sm uppercase tracking-wide transition-all rounded-t-lg relative flex-shrink-0 ${
                activeTab === 'stations'
                  ? `text-white bg-teal-700 shadow-2xl shadow-teal-500/80 border-t-4 border-teal-400`
                  : isDarkTheme
                    ? 'text-gray-400 hover:text-gray-200'
                    : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <BarChart3 className="w-4 h-4 inline-block mr-2" />
              Stations
            </button>
          </div>
        </div>
      </div>

      {/* Tab Content */}
      <div className="container mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === 'orders' && <OrdersManagement isDarkTheme={isDarkTheme} />}
        {activeTab === 'menu' && <MenuManagement isDarkTheme={isDarkTheme} />}
        {activeTab === 'stations' && <StationStatus isDarkTheme={isDarkTheme} />}
      </div>
    </AdminPageShell>
  )
}