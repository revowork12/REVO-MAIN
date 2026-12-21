'use client'

import { useState, useEffect, useMemo } from 'react'
import { getAdminTheme } from '@/lib/adminTheme'
import AdminPageShell from '@/components/admin/AdminPageShell'
import AdminCard from '@/components/admin/AdminCard'
import { createClient } from '@supabase/supabase-js'
import { 
  TrendingUp, 
  DollarSign, 
  ShoppingCart, 
  Clock, 
  Package, 
  BarChart3,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Sun,
  Moon,
  LogOut,
  Download,
  FileDown,
  Calendar
} from 'lucide-react'

// Initialize Supabase client
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

interface OrderItem {
  order_id: number
  menu_item_name: string
  quantity: number
  price_per_item: number
  total_price: number
}

interface CompletedOrder {
  order_number: number
  verification_number: number
  total_amount: number
  status: string
  created_at: string
  order_type?: 'dine_in' | 'take_away'
  items: OrderItem[]
}

interface SalesAnalytics {
  todayTotalRevenue: number
  todayOrderCount: number
  totalItemsSold: number
  peakTime: string
  mostSoldItem: string
  avgOrdersPerHour: string
  avgRevenuePerHour: string
  itemOrderCounts: { name: string, count: number }[]
  ordersByHour: { [hour: number]: number }
  allCompletedOrders: CompletedOrder[]
}

// CSV Generation Helper Functions
// SECURITY: Sanitize CSV data to prevent formula injection
const sanitizeCSV = (value: string): string => {
  if (!value) return ''
  const str = String(value)
  // Prevent CSV formula injection: = + - @ are dangerous in Excel/Sheets
  if (/^[=+\-@]/.test(str)) {
    return "'" + str // Prefix with single quote to treat as text
  }
  return str
}

const generateQuickCSV = (analytics: SalesAnalytics) => {
  const today = new Date().toLocaleDateString('en-IN')
  
  let csv = '=== SALES REPORT ===\n'
  csv += `Date,${today}\n`
  csv += `Total Revenue,₹${analytics.todayTotalRevenue}\n`
  csv += `Total Orders,${analytics.todayOrderCount}\n`
  csv += `Total Items Sold,${analytics.totalItemsSold || 0}\n`
  csv += `Peak Time,${sanitizeCSV(analytics.peakTime || 'N/A')}\n`
  csv += `Most Sold Item,${sanitizeCSV(analytics.mostSoldItem)}\n\n`
  
  csv += '=== TODAY\'S ORDERS ===\n'
  csv += 'Order #,Customer,Time,Items,Total Amount\n'
  
  analytics.allCompletedOrders?.forEach(order => {
    const time = new Date(order.created_at).toLocaleTimeString('en-IN', { 
      hour: '2-digit', 
      minute: '2-digit',
      hour12: true 
    })
    const itemsList = order.items?.map((item: any) => 
      `${item.quantity}x ${sanitizeCSV(item.menu_item_name)}`
    ).join(' + ') || 'N/A'
    
    csv += `#${order.order_number},"Customer",${time},"${itemsList}",₹${order.total_amount}\n`
  })
  
  return csv
}

const downloadCSV = (csvContent: string, filename: string) => {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  
  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'
  
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

// Pie Chart Component
function PieChart({ items, isDark = true }: { items: { name: string, count: number }[], isDark?: boolean }) {
  const [selectedSlice, setSelectedSlice] = useState<number | null>(null)
  
  // Calculate total and percentages
  const total = items.reduce((sum, item) => sum + item.count, 0)
  
  // Colors for pie slices
  const colors = [
    '#EF4444', // red
    '#F97316', // orange
    '#EAB308', // yellow
    '#10B981', // green
    '#3B82F6', // blue
  ]
  
  // Calculate angles for pie slices
  let currentAngle = -90 // Start from top
  const slices = items.map((item, index) => {
    const percentage = (item.count / total) * 100
    const angle = (item.count / total) * 360
    const startAngle = currentAngle
    const endAngle = currentAngle + angle
    currentAngle = endAngle
    
    return {
      ...item,
      percentage: percentage.toFixed(1),
      startAngle,
      endAngle,
      color: colors[index % colors.length]
    }
  })
  
  // Create SVG path for pie slice
  const createPieSlice = (startAngle: number, endAngle: number, radius: number = 100) => {
    const start = polarToCartesian(120, 120, radius, endAngle)
    const end = polarToCartesian(120, 120, radius, startAngle)
    const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1'
    
    return [
      'M', 120, 120,
      'L', start.x, start.y,
      'A', radius, radius, 0, largeArcFlag, 0, end.x, end.y,
      'Z'
    ].join(' ')
  }
  
  const polarToCartesian = (centerX: number, centerY: number, radius: number, angleInDegrees: number) => {
    const angleInRadians = (angleInDegrees * Math.PI) / 180.0
    return {
      x: centerX + (radius * Math.cos(angleInRadians)),
      y: centerY + (radius * Math.sin(angleInRadians))
    }
  }
  
  return (
    <div className="flex flex-col items-center">
      {/* SVG Pie Chart */}
      <div className="relative">
        <svg width="240" height="240" viewBox="0 0 240 240" className="transform hover:scale-105 transition-transform md:scale-110">
          {slices.map((slice, index) => (
            <g key={index}>
              <path
                d={createPieSlice(slice.startAngle, slice.endAngle)}
                fill={slice.color}
                stroke="#1F2937"
                strokeWidth="2"
                className="cursor-pointer transition-all hover:opacity-80"
                style={{
                  transform: selectedSlice === index ? 'scale(1.05)' : 'scale(1)',
                  transformOrigin: '120px 120px',
                  filter: selectedSlice === index ? 'drop-shadow(0 0 10px rgba(255,255,255,0.3))' : 'none'
                }}
                onClick={() => setSelectedSlice(selectedSlice === index ? null : index)}
                onTouchStart={() => setSelectedSlice(selectedSlice === index ? null : index)}
              />
            </g>
          ))}
          
          {/* Center circle for donut effect */}
          <circle cx="120" cy="120" r="50" fill={isDark ? "#1F2937" : "#F9FAFB"} />
          
          {/* Center text */}
          <text x="120" y="115" textAnchor="middle" className={`text-xl font-bold ${isDark ? 'fill-white' : 'fill-gray-900'}`}>
            {total}
          </text>
          <text x="120" y="135" textAnchor="middle" className={`text-xs ${isDark ? 'fill-gray-400' : 'fill-gray-600'}`}>
            Total Sold
          </text>
        </svg>
        
        {/* Selected slice info overlay */}
        {selectedSlice !== null && (
          <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 bg-gray-900/95 border-2 border-gray-600 rounded-lg p-3 text-center pointer-events-none shadow-xl">
            <p className="text-xs text-gray-400 mb-1">Selected</p>
            <p className="text-sm font-bold text-white mb-1">{slices[selectedSlice].name}</p>
            <p className="text-lg font-black text-secondary">{slices[selectedSlice].count} sold</p>
            <p className="text-xs text-gray-400">{slices[selectedSlice].percentage}%</p>
          </div>
        )}
      </div>
      
      {/* Legend */}
      <div className="mt-6 w-full space-y-2">
        {slices.map((slice, index) => (
          <div
            key={index}
            onClick={() => setSelectedSlice(selectedSlice === index ? null : index)}
            className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all ${
              selectedSlice === index 
                ? 'bg-gray-700 ring-2 ring-secondary' 
                : 'bg-gray-700/50 hover:bg-gray-700'
            }`}
          >
            <div className="flex items-center gap-3">
              <div 
                className="w-4 h-4 rounded-full"
                style={{ backgroundColor: slice.color }}
              />
              <span className="text-sm font-medium text-gray-200">{slice.name}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">{slice.count}</span>
              <span className="text-xs text-gray-400">({slice.percentage}%)</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function SalesPage() {
  const [isDarkTheme, setIsDarkTheme] = useState(true)
  const t = getAdminTheme(isDarkTheme)

  const [analytics, setAnalytics] = useState<SalesAnalytics | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date())
  const [activeTab, setActiveTab] = useState<'analytics' | 'history'>('analytics')
  const [expandedOrders, setExpandedOrders] = useState<Set<string>>(new Set()) // Changed to string for unique IDs
  const [currentTime, setCurrentTime] = useState<Date>(new Date())
  const [showPeakTimeModal, setShowPeakTimeModal] = useState(false)
  const [hoveredBar, setHoveredBar] = useState<{ hour: number, count: number, time: string } | null>(null)
  const [showExportModal, setShowExportModal] = useState(false)
  const [exportType, setExportType] = useState<'quick' | 'custom'>('quick')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [isExporting, setIsExporting] = useState(false)
  const [isAuthenticated, setIsAuthenticated] = useState(true)
  const [isCheckingAuth, setIsCheckingAuth] = useState(false)
  const [userRole] = useState<string>('owner')

  // Derive ALL analytics from order history (efficient - single DB query!)
  const derivedAnalytics = useMemo(() => {
    if (!analytics?.allCompletedOrders || analytics.allCompletedOrders.length === 0) {
      return {
        orderTypeCounts: { dineIn: 0, takeAway: 0, total: 0 },
        totalSales: 0,
        orderCount: 0,
        averageOrderValue: 0,
        peakTime: 'N/A',
        totalItemsSold: 0
      }
    }

    const orders = analytics.allCompletedOrders
    
    // Order type counts
    const dineIn = orders.filter(o => o.order_type === 'dine_in').length
    const takeAway = orders.filter(o => o.order_type === 'take_away').length
    
    // Total sales and order count
    const totalSales = orders.reduce((sum, o) => sum + (o.total_amount || 0), 0)
    const orderCount = orders.length
    const averageOrderValue = orderCount > 0 ? totalSales / orderCount : 0

    // Peak Time calculation (hour with most orders)
    const hourCounts: Record<number, number> = {}
    orders.forEach(order => {
      const hour = new Date(order.created_at).getHours()
      hourCounts[hour] = (hourCounts[hour] || 0) + 1
    })
    
    let peakHour = 0
    let maxOrders = 0
    Object.entries(hourCounts).forEach(([hour, count]) => {
      if (count > maxOrders) {
        maxOrders = count
        peakHour = parseInt(hour)
      }
    })
    
    const peakTime = maxOrders > 0 
      ? `${peakHour % 12 || 12}:00 ${peakHour >= 12 ? 'PM' : 'AM'}`
      : 'N/A'

    // Total Items Sold (sum of quantities from all order items)
    const totalItemsSold = orders.reduce((sum, order) => {
      if (order.items && Array.isArray(order.items)) {
        return sum + order.items.reduce((itemSum, item) => itemSum + (item.quantity || 0), 0)
      }
      return sum
    }, 0)

    return {
      orderTypeCounts: { dineIn, takeAway, total: orderCount },
      totalSales,
      orderCount,
      averageOrderValue,
      peakTime,
      totalItemsSold
    }
  }, [analytics?.allCompletedOrders])

  // Load sales data
  const loadSalesData = async () => {
    try {
      console.log('[sales-data] Fetching from /api/sales...')
      
      const response = await fetch('/api/sales', {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      })
      console.log('[sales-data] Response status:', response.status)
      
      const result = await response.json()
      console.log('[sales-data] API result:', result)
      
      if (response.ok && result.analytics) {
        console.log('[sales-data] Analytics data received:', result.analytics)
        setAnalytics(result.analytics)
        setLastUpdated(new Date())
      } else {
        console.error('[sales-data] Error loading sales data:', result.error)
        console.error('[sales-data] Full response:', result)
      }

      // Order type counts will be derived from order history (no separate API call needed)
    } catch (error) {
      console.error('[sales-data] Exception loading sales data:', error)
    } finally {
      console.log('[sales-data] Setting isLoading to false')
      setIsLoading(false)
    }
  }

  // Load sales data on mount
  useEffect(() => {
    loadSalesData()
  }, [])

  useEffect(() => {
    console.log('[sales-dashboard] Data loading useEffect triggered')
    console.log('[sales-dashboard] isAuthenticated:', isAuthenticated)
    
    if (!isAuthenticated) {
      console.log('[sales-dashboard] Not authenticated, skipping data load')
      return
    }
    
    console.log('[sales-dashboard] Loading sales data...')
    loadSalesData()

    // Realtime: refresh analytics only when an order is completed/collected
    const ordersChannel = supabase
      .channel('sales_orders_changes')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: 'status=eq.completed' },
        () => {
          // Minimal work: refetch aggregated analytics from API
          loadSalesData()
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders', filter: 'status=eq.collected' },
        () => {
          // Minimal work: refetch aggregated analytics from API
          loadSalesData()
        }
      )
      .subscribe()

    // Update clock every second
    const clockInterval = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)

    return () => {
      supabase.removeChannel(ordersChannel)
      clearInterval(clockInterval)
    }
  }, [isAuthenticated])

  const toggleTheme = () => {
    setIsDarkTheme(!isDarkTheme)
  }

  const handleLogout = () => {
    window.location.href = '/sales/login'
  }

  // Export handler functions
  const handleQuickExport = () => {
    if (!analytics) {
      alert('No data to export')
      return
    }
    
    const csvContent = generateQuickCSV(analytics)
    const today = new Date().toISOString().split('T')[0]
    const filename = `sales-quick-${today}.csv`
    downloadCSV(csvContent, filename)
    setShowExportModal(false)
  }

  const handleCustomExport = async () => {
    if (!startDate || !endDate) {
      alert('Please select both start and end dates')
      return
    }

    setIsExporting(true)
    try {
      const session = await supabase.auth.getSession()
      const response = await fetch('/api/sales/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.data.session?.access_token}`
        },
        body: JSON.stringify({ startDate, endDate })
      })

      if (!response.ok) {
        throw new Error('Export failed')
      }

      const csvContent = await response.text()
      const filename = `sales-full-${startDate}-to-${endDate}.csv`
      downloadCSV(csvContent, filename)
      setShowExportModal(false)
      setStartDate('')
      setEndDate('')
    } catch (error) {
      console.error('Export error:', error)
      alert('Failed to export data. Please try again.')
    } finally {
      setIsExporting(false)
    }
  }

  if (isLoading) {
    return (
      <AdminPageShell isDarkTheme={isDarkTheme} className="flex items-center justify-center">
        <div className="text-center">
          <div className={`animate-spin rounded-full h-16 w-16 border-b-4 ${isDarkTheme ? 'border-yellow-400' : 'border-secondary'} mx-auto mb-6`}></div>
          <p className={`${isDarkTheme ? 'text-gray-100' : 'text-gray-900'} text-xl font-semibold`}>Loading Analytics...</p>
        </div>
      </AdminPageShell>
    )
  }

  // Aliases to keep the existing JSX unchanged while centralizing the theme.
  const {
    cardBg,
    cardBorder,
    cardHover,
    cardShadow,
    textPrimary,
    textSecondary,
  } = t

  return (
    <AdminPageShell isDarkTheme={isDarkTheme}>
      {/* Header */}
      <div className={`${t.headerBg} border-b ${t.headerBorder} shadow-lg`}>
        <div className="container mx-auto px-6 py-8">
          {/* Top Section */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-4">
              {/* Logo */}
              <div className="relative w-14 h-14 sm:w-16 sm:h-16 md:w-20 md:h-20 lg:w-24 lg:h-24 rounded-xl overflow-hidden border-2 border-teal-700 shadow-lg shadow-teal-900/50 flex-shrink-0">
                <img 
                  src="/brand-logo.png" 
                  alt="Logo" 
                  className="w-full h-full object-contain"
                />
              </div>
              
              <div className="relative">
                <div className="absolute -left-2 top-0 w-1 h-full bg-teal-700 rounded-full"></div>
                <h1 className={`text-3xl sm:text-4xl font-black ${t.textPrimary} tracking-tight`}>
                  Sales Dashboard
                </h1>
                <div className="flex items-center gap-2 mt-2">
                  <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
                  <span className={`text-xs ${t.textSecondary} font-medium`}>Live Updates</span>
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
              {/* Live Clock */}
              <div className={`flex items-center gap-2 px-4 py-3 ${isDarkTheme ? 'bg-gray-700/50 border-gray-600' : 'bg-white border-gray-200'} backdrop-blur-sm rounded-xl border flex-1 sm:flex-initial shadow-lg`}>
                <Clock className="w-5 h-5 text-secondary animate-pulse" />
                <span className={`text-lg sm:text-xl font-bold ${t.textPrimary} tabular-nums`}>
                  {(() => {
                    const hours = currentTime.getHours()
                    const minutes = currentTime.getMinutes().toString().padStart(2, '0')
                    const seconds = currentTime.getSeconds().toString().padStart(2, '0')
                    const hour12 = hours % 12 || 12
                    const ampm = hours >= 12 ? 'PM' : 'AM'
                    return `${hour12}:${minutes}:${seconds} ${ampm}`
                  })()}
                </span>
              </div>
              
              {/* Export Button */}
              <button
                onClick={() => setShowExportModal(true)}
                className={`flex items-center justify-center gap-2 px-4 py-3 ${isDarkTheme ? 'bg-green-600 hover:bg-green-700' : 'bg-green-500 hover:bg-green-600'} text-white rounded-xl transition-all shadow-lg hover:scale-105 font-semibold`}
                title="Export Sales Data"
              >
                <Download className="w-5 h-5" />
                <span className="hidden sm:inline">Export</span>
              </button>
              
              {/* Theme Toggle */}
              <button
                onClick={toggleTheme}
                className={`flex items-center justify-center w-12 h-12 ${isDarkTheme ? 'bg-gray-700 hover:bg-gray-600 border-gray-600' : 'bg-white hover:bg-gray-100 border-gray-200'} rounded-xl transition-all shadow-lg hover:scale-105 border`}
                title={isDarkTheme ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {!isDarkTheme ? (
                  <Sun className="w-6 h-6 text-yellow-500" />
                ) : (
                  <Moon className="w-6 h-6 text-indigo-400" />
                )}
              </button>

              {/* Logout Button */}
              <button
                onClick={handleLogout}
                className={`flex items-center justify-center w-12 h-12 ${isDarkTheme ? 'bg-red-700 hover:bg-red-600 border-red-600' : 'bg-red-100 hover:bg-red-200 border-red-300'} rounded-xl transition-all shadow-lg hover:scale-105 border`}
                title="Logout"
              >
                <LogOut className={`w-5 h-5 ${isDarkTheme ? 'text-white' : 'text-red-700'}`} />
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-3">
            <button
              onClick={() => setActiveTab('analytics')}
              className={`px-6 py-3 font-bold text-sm uppercase tracking-wide transition-all rounded-lg relative overflow-hidden ${
                activeTab === 'analytics'
                  ? 'text-white bg-teal-700 shadow-lg shadow-teal-900/50 border-2 border-teal-600'
                  : isDarkTheme 
                    ? 'text-gray-300 bg-gray-700/50 hover:bg-gray-700'
                    : 'text-gray-600 bg-gray-100 hover:bg-gray-200'
              }`}
            >
              <BarChart3 className="w-4 h-4 inline-block mr-2" />
              Analytics
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-6 py-3 font-bold text-sm uppercase tracking-wide transition-all rounded-lg relative overflow-hidden ${
                activeTab === 'history'
                  ? 'text-white bg-teal-700 shadow-lg shadow-teal-900/50 border-2 border-teal-600'
                  : isDarkTheme 
                    ? 'text-gray-300 bg-gray-700/50 hover:bg-gray-700'
                    : 'text-gray-600 bg-gray-100 hover:bg-gray-200'
              }`}
            >
              <ShoppingCart className="w-4 h-4 inline-block mr-2" />
              Order History
            </button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-8">

        {/* Analytics Tab */}
        {activeTab === 'analytics' && (
          <>
            {/* Main Metrics Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              {/* Today's Revenue */}
              <div className={`${cardBg} rounded-lg border ${cardBorder} p-6 ${cardHover} ${cardShadow} transition-all`}>
                <div className="flex items-center justify-between mb-4">
                  <div className={`p-2 ${isDarkTheme ? 'bg-green-900/30' : 'bg-green-50'} rounded-lg`}>
                    <DollarSign className={`w-5 h-5 ${isDarkTheme ? 'text-green-400' : 'text-green-600'}`} />
                  </div>
                  <TrendingUp className={`w-4 h-4 ${isDarkTheme ? 'text-green-400' : 'text-green-600'}`} />
                </div>
                <h3 className={`text-sm font-medium ${textSecondary} mb-1`}>Today's Revenue</h3>
                <p className={`text-2xl font-bold ${textPrimary}`}>₹{derivedAnalytics.totalSales.toFixed(2)}</p>
                <p className={`text-xs ${textSecondary} mt-2`}>
                  {derivedAnalytics.orderCount} orders
                </p>
              </div>

              {/* Total Orders */}
              <div className={`${cardBg} rounded-lg border ${cardBorder} p-6 ${cardHover} ${cardShadow} transition-all`}>
                <div className="flex items-center justify-between mb-4">
                  <div className={`p-2 ${isDarkTheme ? 'bg-blue-900/30' : 'bg-blue-50'} rounded-lg`}>
                    <ShoppingCart className={`w-5 h-5 ${isDarkTheme ? 'text-blue-400' : 'text-blue-600'}`} />
                  </div>
                </div>
                <h3 className={`text-sm font-medium ${textSecondary} mb-1`}>Total Orders</h3>
                <p className={`text-2xl font-bold ${textPrimary}`}>{derivedAnalytics.orderCount}</p>
                <p className={`text-xs ${textSecondary} mt-2`}>
                  {derivedAnalytics.totalItemsSold} items sold
                </p>
              </div>

              {/* Peak Time */}
              <div 
                onClick={() => setShowPeakTimeModal(true)}
                className={`${cardBg} rounded-lg border ${cardBorder} p-6 ${cardHover} ${cardShadow} transition-all cursor-pointer group`}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className={`p-2 ${isDarkTheme ? 'bg-purple-900/30' : 'bg-purple-50'} rounded-lg`}>
                    <Clock className={`w-5 h-5 ${isDarkTheme ? 'text-purple-400' : 'text-purple-600'}`} />
                  </div>
                  <BarChart3 className={`w-4 h-4 ${isDarkTheme ? 'text-purple-400' : 'text-purple-600'} opacity-0 group-hover:opacity-100 transition-opacity`} />
                </div>
                <h3 className={`text-sm font-medium ${textSecondary} mb-1`}>Peak Time</h3>
                <p className={`text-2xl font-bold ${textPrimary}`}>{derivedAnalytics.peakTime}</p>
                <p className={`text-xs ${textSecondary} mt-2`}>Busiest hour • Click for chart</p>
              </div>

              {/* Dine In / Take Away Counts */}
              <div className={`${cardBg} rounded-lg border ${cardBorder} p-6 ${cardHover} ${cardShadow} transition-all`}>
                <div className="flex items-center justify-between mb-4">
                  <div className={`p-2 ${isDarkTheme ? 'bg-teal-900/30' : 'bg-teal-50'} rounded-lg`}>
                    <ShoppingCart className={`w-5 h-5 ${isDarkTheme ? 'text-teal-400' : 'text-teal-600'}`} />
                  </div>
                </div>
                <h3 className={`text-sm font-medium ${textSecondary} mb-3`}>Order Types (Today)</h3>
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className={`text-sm ${textSecondary}`}>Dine In</span>
                    <span className={`text-2xl font-bold ${textPrimary}`}>{derivedAnalytics.orderTypeCounts.dineIn}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className={`text-sm ${textSecondary}`}>Take Away</span>
                    <span className={`text-2xl font-bold ${textPrimary}`}>{derivedAnalytics.orderTypeCounts.takeAway}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Items Breakdown with Pie Chart */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Pie Chart */}
              <div className={`${cardBg} rounded-lg border ${cardBorder} p-6 ${cardShadow}`}>
                <div className="flex items-center gap-3 mb-6">
                  <BarChart3 className={`w-5 h-5 ${isDarkTheme ? 'text-gray-300' : 'text-gray-700'}`} />
                  <h2 className={`text-lg font-semibold ${textPrimary}`}>
                    Top 5 Items
                  </h2>
                </div>
                
                {analytics?.itemOrderCounts && analytics.itemOrderCounts.length > 0 ? (
                  <PieChart items={analytics.itemOrderCounts.slice(0, 5)} isDark={isDarkTheme} />
                ) : (
                  <div className="text-center py-12">
                    <Package className={`w-12 h-12 ${isDarkTheme ? 'text-gray-600' : 'text-gray-300'} mx-auto mb-3`} />
                    <p className={`text-sm ${textSecondary}`}>No data available</p>
                  </div>
                )}
              </div>

              {/* Items List */}
              <div className={`${cardBg} rounded-lg border ${cardBorder} p-6 ${cardShadow}`}>
                <div className="flex items-center gap-3 mb-6">
                  <Package className={`w-5 h-5 ${isDarkTheme ? 'text-gray-300' : 'text-gray-700'}`} />
                  <h2 className={`text-lg font-semibold ${textPrimary}`}>
                    All Items Sold
                  </h2>
                </div>
                
                {analytics?.itemOrderCounts && analytics.itemOrderCounts.length > 0 ? (
                  <div className="space-y-3 max-h-[400px] overflow-y-auto">
                    {analytics.itemOrderCounts.map((item, index) => (
                      <div 
                        key={index}
                        className="flex items-center justify-between p-4 bg-gray-700/50 rounded-lg hover:bg-gray-700 transition-colors"
                      >
                        <div className="flex items-center gap-4">
                          <div className="flex items-center justify-center w-8 h-8 bg-yellow-400/20 text-yellow-400 rounded-full text-sm font-bold">
                            {index + 1}
                          </div>
                          <span className="text-sm font-medium text-gray-200">{item.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">{item.count}</span>
                          <span className="text-xs text-gray-400">sold</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Package className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                    <p className="text-sm text-gray-400">No orders yet today</p>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Orders History Tab */}
        {activeTab === 'history' && (
          <div className={`${cardBg} rounded-lg border ${cardBorder} p-6 ${cardShadow}`}>
            <div className="flex items-center gap-3 mb-6">
              <ShoppingCart className={`w-5 h-5 ${isDarkTheme ? 'text-gray-300' : 'text-gray-700'}`} />
              <h2 className={`text-lg font-semibold ${textPrimary}`}>
                Order History
              </h2>
            </div>
            
            <div className="space-y-3 max-h-[700px] overflow-y-auto">
              {analytics?.allCompletedOrders && analytics.allCompletedOrders.length > 0 ? (
                analytics.allCompletedOrders.map((order) => {
                  const uniqueId = `${order.order_number}-${order.created_at}` // Unique ID for each order
                  const isExpanded = expandedOrders.has(uniqueId)
                  
                  return (
                    <div 
                      key={uniqueId}
                      className={`border ${cardBorder} rounded-lg overflow-hidden ${isDarkTheme ? 'hover:border-gray-600 bg-gray-750' : 'hover:border-gray-300 bg-white'} transition-all ${!isDarkTheme && 'shadow'}`}
                    >
                      {/* Order Header - Clickable */}
                      <div 
                        onClick={() => {
                          const newExpanded = new Set(expandedOrders)
                          if (isExpanded) {
                            newExpanded.delete(uniqueId)
                          } else {
                            newExpanded.add(uniqueId)
                          }
                          setExpandedOrders(newExpanded)
                        }}
                        className={`flex items-center justify-between p-4 cursor-pointer ${isDarkTheme ? 'hover:bg-gray-700/50' : 'hover:bg-gray-50'} transition-colors`}
                      >
                        <div className="flex items-center gap-4 flex-1">
                          <div className={`flex items-center justify-center w-10 h-10 ${isDarkTheme ? 'bg-yellow-400/10' : 'bg-yellow-50'} rounded-lg`}>
                            <ShoppingCart className={`w-5 h-5 ${isDarkTheme ? 'text-yellow-400' : 'text-yellow-600'}`} />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-3 flex-wrap">
                              <p className={`text-sm font-semibold ${textPrimary}`}>
                                Order #{order.order_number}
                              </p>
                              {/* Stacked badges: order_type on top, status below */}
                              <div className="flex flex-col gap-1">
                                {order.order_type && (
                                  <span className="px-2 py-0.5 bg-teal-700 text-white rounded text-xs font-medium whitespace-nowrap">
                                    {order.order_type === 'dine_in' ? 'DINE IN' : 'TAKE AWAY'}
                                  </span>
                                )}
                                <span className={`px-2 py-0.5 ${isDarkTheme ? 'bg-green-500/20 text-green-400' : 'bg-green-100 text-green-700'} rounded text-xs font-medium`}>
                                  {order.status}
                                </span>
                              </div>
                            </div>
                            {order.verification_number && (
                              <p className={`text-xs ${textSecondary} mt-1`}>
                                Code: {order.verification_number}
                              </p>
                            )}
                            <p className={`text-xs ${textSecondary} mt-1`}>
                              {new Date(order.created_at).toLocaleString('en-IN', {
                                timeZone: 'Asia/Kolkata',
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true
                              })}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <p className={`text-lg font-bold ${textPrimary}`}>
                            ₹{order.total_amount}
                          </p>
                          {isExpanded ? (
                            <ChevronUp className={`w-5 h-5 ${textSecondary}`} />
                          ) : (
                            <ChevronDown className={`w-5 h-5 ${textSecondary}`} />
                          )}
                        </div>
                      </div>

                      {/* Order Items - Collapsible */}
                      {isExpanded && (
                        <div className={`border-t ${cardBorder} ${isDarkTheme ? 'bg-gray-800' : 'bg-gray-50'} p-4`}>
                          <p className={`text-xs font-medium ${textSecondary} uppercase tracking-wide mb-3`}>Order Items</p>
                          {order.items && order.items.length > 0 ? (
                            <div className="space-y-2">
                              {order.items.map((item, idx) => (
                                <div 
                                  key={idx}
                                  className={`flex items-center justify-between ${isDarkTheme ? 'bg-gray-700/50 border-gray-600' : 'bg-white border-gray-200'} p-3 rounded-lg border`}
                                >
                                  <div className="flex items-center gap-3 flex-1">
                                    <div className={`flex items-center justify-center w-8 h-8 ${isDarkTheme ? 'bg-gray-600 text-white' : 'bg-gray-200 text-gray-900'} rounded text-xs font-bold`}>
                                      {item.quantity}x
                                    </div>
                                    <div className="flex-1">
                                      <p className={`text-sm font-medium ${textPrimary}`}>{item.menu_item_name}</p>
                                      <p className={`text-xs ${textSecondary}`}>₹{item.price_per_item} each</p>
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <p className={`text-sm font-semibold ${textPrimary}`}>
                                      ₹{item.total_price}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-center py-8">
                              <Package className={`w-8 h-8 ${isDarkTheme ? 'text-gray-600' : 'text-gray-300'} mx-auto mb-2`} />
                              <p className={`text-xs ${textSecondary}`}>No items found</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })
              ) : (
                <div className="text-center py-12">
                  <ShoppingCart className={`w-12 h-12 ${isDarkTheme ? 'text-gray-600' : 'text-gray-300'} mx-auto mb-3`} />
                  <p className={`text-sm ${textSecondary}`}>No completed orders yet</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Export Modal */}
      {showExportModal && (
        <div 
          className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4"
          onClick={() => setShowExportModal(false)}
        >
          <div 
            className={`${isDarkTheme ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-2xl p-6 sm:p-8 max-w-md w-full border shadow-2xl`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className={`text-2xl font-bold ${textPrimary}`}>Export Sales Report</h3>
              <button
                onClick={() => setShowExportModal(false)}
                className={`${textSecondary} hover:${textPrimary} text-3xl font-bold`}
              >
                ×
              </button>
            </div>

            {/* Export Options */}
            <div className="space-y-4">
              {/* Option 1: Quick Export */}
              <label className={`flex items-start gap-4 p-4 border-2 rounded-xl cursor-pointer transition-all ${
                exportType === 'quick' 
                  ? isDarkTheme ? 'border-green-500 bg-green-500/10' : 'border-green-500 bg-green-50'
                  : isDarkTheme ? 'border-gray-600 hover:border-gray-500' : 'border-gray-300 hover:border-gray-400'
              }`}>
                <input
                  type="radio"
                  name="exportType"
                  value="quick"
                  checked={exportType === 'quick'}
                  onChange={(e) => setExportType(e.target.value as 'quick' | 'custom')}
                  className="mt-1"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <FileDown className="w-5 h-5 text-green-500" />
                    <h4 className={`font-bold ${textPrimary}`}>Quick Export (Today Only)</h4>
                  </div>
                  <p className={`text-sm ${textSecondary}`}>
                    Instant download of today's sales summary and order list
                  </p>
                </div>
              </label>

              {/* Option 2: Custom Date Range */}
              <label className={`flex items-start gap-4 p-4 border-2 rounded-xl cursor-pointer transition-all ${
                exportType === 'custom' 
                  ? isDarkTheme ? 'border-blue-500 bg-blue-500/10' : 'border-blue-500 bg-blue-50'
                  : isDarkTheme ? 'border-gray-600 hover:border-gray-500' : 'border-gray-300 hover:border-gray-400'
              }`}>
                <input
                  type="radio"
                  name="exportType"
                  value="custom"
                  checked={exportType === 'custom'}
                  onChange={(e) => setExportType(e.target.value as 'quick' | 'custom')}
                  className="mt-1"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Calendar className="w-5 h-5 text-blue-500" />
                    <h4 className={`font-bold ${textPrimary}`}>Custom Date Range</h4>
                  </div>
                  <p className={`text-sm ${textSecondary} mb-3`}>
                    Export detailed data for a specific date range
                  </p>

                  {/* Date Pickers - Only show when custom is selected */}
                  {exportType === 'custom' && (
                    <div className="space-y-2">
                      <div>
                        <label className={`text-xs font-semibold ${textSecondary} block mb-1`}>From:</label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className={`w-full px-3 py-2 rounded-lg border ${isDarkTheme ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300'}`}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </div>
                      <div>
                        <label className={`text-xs font-semibold ${textSecondary} block mb-1`}>To:</label>
                        <input
                          type="date"
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                          className={`w-full px-3 py-2 rounded-lg border ${isDarkTheme ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-300'}`}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </label>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowExportModal(false)}
                className={`flex-1 px-4 py-3 rounded-xl font-semibold transition-all ${
                  isDarkTheme 
                    ? 'bg-gray-700 hover:bg-gray-600 text-white' 
                    : 'bg-gray-200 hover:bg-gray-300 text-gray-800'
                }`}
              >
                Cancel
              </button>
              <button
                onClick={exportType === 'quick' ? handleQuickExport : handleCustomExport}
                disabled={isExporting}
                className={`flex-1 px-4 py-3 rounded-xl font-semibold transition-all flex items-center justify-center gap-2 ${
                  exportType === 'quick'
                    ? 'bg-green-500 hover:bg-green-600 text-white'
                    : 'bg-blue-500 hover:bg-blue-600 text-white'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {isExporting ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    Exporting...
                  </>
                ) : (
                  <>
                    <Download className="w-5 h-5" />
                    Export
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Peak Time Graph Modal */}
      {showPeakTimeModal && analytics?.ordersByHour && (
        <div 
          className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4"
          onClick={() => setShowPeakTimeModal(false)}
        >
          <div 
            className={`${isDarkTheme ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} rounded-lg p-4 sm:p-8 max-w-5xl w-full border max-h-[95vh] overflow-y-auto`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4 sm:mb-6">
              <div>
                <h3 className={`text-xl sm:text-2xl font-bold ${textPrimary}`}>Orders by Hour (IST)</h3>
                <p className={`text-xs sm:text-sm ${textSecondary} mt-1`}>Peak time: {analytics.peakTime}</p>
              </div>
              <button
                onClick={() => setShowPeakTimeModal(false)}
                className={`${textSecondary} hover:${textPrimary} text-2xl sm:text-3xl font-bold`}
              >
                ×
              </button>
            </div>
            
            {/* Graph */}
            {(() => {
              // Format time range as "5-6PM", "11PM-12AM", etc.
              const formatTimeRange = (hour: number) => {
                const startHour = hour % 12 || 12  // Convert to 12-hour format
                const endHour = (hour + 1) % 12 || 12
                const startPeriod = hour >= 12 ? 'PM' : 'AM'
                const endPeriod = (hour + 1) >= 12 && (hour + 1) < 24 ? 'PM' : 'AM'
                
                // If both hours are in same period, show: "5-6PM"
                if (startPeriod === endPeriod) {
                  return `${startHour}-${endHour}${startPeriod}`
                }
                // If crossing noon or midnight, show: "11AM-12PM" or "11PM-12AM"
                return `${startHour}${startPeriod}-${endHour}${endPeriod}`
              }
              
              // Fill in missing hours with 0 orders
              const ordersByHourData = analytics.ordersByHour || {}
              const allHours: number[] = []
              
              // Get existing hours from data
              const existingHours = Object.keys(ordersByHourData).map(h => parseInt(h))
              
              if (existingHours.length > 0) {
                // Show a reasonable range: from 2 hours before first order to 2 hours after last order
                // Or minimum 12 hour window to avoid single bar taking full width
                const minHour = Math.min(...existingHours)
                const maxHour = Math.max(...existingHours)
                
                // Expand range by 2 hours on each side
                const startHour = Math.max(0, minHour - 2)
                const endHour = Math.min(23, maxHour + 2)
                
                // Ensure at least 12 hours are shown
                const hourRange = endHour - startHour
                const finalStartHour = hourRange < 12 ? Math.max(0, startHour - Math.floor((12 - hourRange) / 2)) : startHour
                const finalEndHour = hourRange < 12 ? Math.min(23, endHour + Math.ceil((12 - hourRange) / 2)) : endHour
                
                // Create array with all hours in expanded range
                for (let h = finalStartHour; h <= finalEndHour; h++) {
                  allHours.push(h)
                }
              } else {
                // No data - show business hours (5 PM to midnight = 17 to 23)
                for (let h = 17; h <= 23; h++) {
                  allHours.push(h)
                }
              }
              
              // Create data in the format: [{ time: "5-6", orders: 10 }]
              const chartData = allHours.map(hour => ({
                time: formatTimeRange(hour),
                hour: hour,
                orders: ordersByHourData[hour] || 0
              }))
              
              const maxOrderCount = chartData.length > 0 
                ? Math.max(...chartData.map(d => d.orders), 1) 
                : 1
              
              return chartData.length > 0 ? (
                <div className={`${isDarkTheme ? 'bg-gray-900' : 'bg-gray-50'} rounded-lg p-4 sm:p-6 overflow-x-auto`}>
                  {/* Y-axis label */}
                  <div className={`absolute left-2 top-1/2 -translate-y-1/2 -rotate-90 text-sm font-semibold ${textSecondary}`}>
                    No. Orders
                  </div>
                  
                  {/* Bar chart */}
                  <div className="flex gap-1 sm:gap-2 items-end ml-8 relative" style={{ height: '400px', minWidth: `${chartData.length * 50}px` }}>
                    {chartData.map((data, index) => {
                      const heightPercent = (data.orders / maxOrderCount) * 100
                      const isHovered = hoveredBar?.time === data.time
                      
                      return (
                        <div 
                          key={data.time} 
                          className="flex flex-col items-center justify-end h-full relative" 
                          style={{ flex: 1, minWidth: '40px' }}
                          onMouseEnter={() => setHoveredBar({ hour: data.hour, count: data.orders, time: data.time })}
                          onMouseLeave={() => setHoveredBar(null)}
                        >
                          {/* Tooltip at vertical center of graph, horizontally centered on this bar */}
                          {isHovered && (
                            <div className={`absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 ${isDarkTheme ? 'bg-gray-800 border-gray-600' : 'bg-white border-gray-300'} border-2 px-6 py-4 rounded-2xl font-bold z-40 shadow-2xl whitespace-nowrap pointer-events-none`}>
                              <div className="text-center">
                                <div className={`text-4xl font-black ${isDarkTheme ? 'text-purple-400' : 'text-purple-600'}`}>{data.orders}</div>
                                <div className={`text-sm mt-2 ${isDarkTheme ? 'text-gray-300' : 'text-gray-600'}`}>orders</div>
                                <div className={`text-lg mt-2 font-semibold ${textPrimary}`}>{data.time}</div>
                              </div>
                            </div>
                          )}
                          
                          {/* Bar */}
                          <div 
                            className={`w-full transition-all rounded-t relative cursor-pointer ${
                              data.orders > 0 ? 'bg-purple-500 hover:bg-purple-400' : 'bg-gray-700'
                            }`}
                            style={{ 
                              height: `${heightPercent}%`,
                              minHeight: data.orders > 0 ? '8px' : '4px'
                            }}
                          />
                          
                          {/* X-axis label (Time) */}
                          <div className={`text-gray-400 mt-2 font-medium text-center ${data.time.length > 7 ? 'text-[9px] sm:text-[10px]' : 'text-[10px] sm:text-xs'}`}>
                            {data.time}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  
                  {/* X-axis label */}
                  <div className={`text-center mt-4 text-sm font-semibold ${textSecondary}`}>
                    Time
                  </div>
                </div>
              ) : (
                <div className="text-center py-12">
                  <BarChart3 className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                  <p className="text-sm text-gray-400">No data available</p>
                </div>
              )
            })()}
          </div>
        </div>
      )}
    </AdminPageShell>
  )
}
