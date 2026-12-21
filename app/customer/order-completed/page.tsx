'use client'
import Link from 'next/link'
import { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'

function OrderCompletedContent() {
  const searchParams = useSearchParams()
  const [showContent, setShowContent] = useState(false)
  const [orderNumber, setOrderNumber] = useState<string | null>(null)
  const [verificationNumber, setVerificationNumber] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    // Basic parameter validation
    console.log('Order completed page loaded with params:', Object.fromEntries(searchParams))

    const orderNumberParam = searchParams.get('orderNumber')
    const verificationNumberParam = searchParams.get('verificationNumber')

    if (!orderNumberParam || !verificationNumberParam) {
      // Redirect to menu if no order data
      console.error('❌ Missing order params, redirecting to menu')
      window.location.href = '/customer/menu'
      return
    }

    // Simple number parsing instead of security manager
    console.log('Parsing params:', { orderNumberParam, verificationNumberParam })

    if (!orderNumberParam || !verificationNumberParam) {
      console.warn('Invalid number format in parameters')
      window.location.href = '/customer/menu'
      return
    }

    // CRITICAL FIX: Clear any old order data from localStorage to prevent flashing
    localStorage.removeItem('lastOrderData')

    // Set order info immediately
    setOrderNumber(orderNumberParam)
    setVerificationNumber(verificationNumberParam)
    
    // Show content immediately - no delay
    setShowContent(true)
  }, [searchParams])

  // Auto-download PDF receipt
  useEffect(() => {
    // CRITICAL FIX: Read directly from searchParams to avoid race condition with state
    if (typeof window === 'undefined') return
    
    // CRITICAL FIX: Wait for searchParams to be populated (Next.js hydration)
    // Check if searchParams has any entries - if not, it's not ready yet
    const hasParams = Array.from(searchParams.keys()).length > 0
    if (!hasParams) {
      console.log('⏳ Waiting for searchParams to hydrate...')
      return
    }
    
    const orderNumParam = searchParams.get('orderNumber')
    const verificationNumParam = searchParams.get('verificationNumber')
    
    // CRITICAL FIX: Ensure we have valid order numbers before attempting download
    if (!orderNumParam || !verificationNumParam) {
      console.log('❌ Skipping receipt download - missing order data from URL', {
        orderNumParam,
        verificationNumParam,
        allParams: Object.fromEntries(searchParams)
      })
      return
    }

    // Check if receipt was already downloaded for this order
    const downloadKey = `receipt-downloaded-${orderNumParam}`
    const alreadyDownloaded = localStorage.getItem(downloadKey)
    
    if (alreadyDownloaded === 'true') {
      console.log('📄 Receipt already downloaded for this order, skipping auto-download')
      return
    }

    const timer = setTimeout(async () => {
      console.log('📄 Auto-generating PDF receipt...')
      
      try {
        // Fetch order data from API using orderNumber and verificationNumber
        console.log('📄 Fetching order data for receipt...')
        
        // CRITICAL DEBUG: Log raw params from searchParams
        console.log('🔍 DEBUG - Raw searchParams:', {
          orderNumParam,
          verificationNumParam,
          type_orderNum: typeof orderNumParam,
          type_verification: typeof verificationNumParam,
          isNull_orderNum: orderNumParam === null,
          isNull_verification: verificationNumParam === null
        })
        
        // CRITICAL FIX: Use params directly from URL, not from state to avoid race condition
        const orderNumStr = String(orderNumParam).trim()
        const verificationNumStr = String(verificationNumParam).trim()
        
        console.log('🔍 DEBUG - After String conversion:', {
          orderNumStr,
          verificationNumStr,
          length_orderNum: orderNumStr.length,
          length_verification: verificationNumStr.length
        })
        
        if (!orderNumStr || !verificationNumStr || orderNumStr === 'null' || verificationNumStr === 'null') {
          console.error('❌ Invalid orderNumber/verificationNumber values:', { orderNumStr, verificationNumStr })
          return
        }

        const apiUrl = `/api/orders?orderNumber=${encodeURIComponent(orderNumStr)}&verificationNumber=${encodeURIComponent(verificationNumStr)}`
        console.log('📄 Fetching with URL:', apiUrl)

        const response = await fetch(apiUrl)
        
        if (!response.ok) {
          const errorText = await response.text()
          console.error('Failed to fetch order data for receipt', errorText)
          return
        }
        
        const result = await response.json()
        
        if (!result.order) {
          console.error('No order data in API response')
          return
        }
        
        const orderData = result.order
        
        const jsPDF = (await import('jspdf')).default
        const doc = new jsPDF()
        
        // Header
        doc.setFontSize(20)
        doc.setFont('helvetica', 'bold')
        doc.text('RESTAURANT', 105, 20, { align: 'center' })
        
        doc.setFontSize(12)
        doc.setFont('helvetica', 'normal')
        doc.text('Order Receipt', 105, 28, { align: 'center' })
        
        // Order Details
        doc.setFontSize(14)
        doc.setFont('helvetica', 'bold')
        doc.text(`Order #${String(orderNumStr)}`, 20, 45)
        
        doc.setFontSize(11)
        doc.setFont('helvetica', 'normal')
        doc.text(`Verification Code: ${String(verificationNumStr)}`, 20, 52)
        doc.text(`Type: ${orderData.order_type === 'dine_in' ? 'DINE IN' : 'TAKE AWAY'}`, 20, 59)
        doc.text(`Status: COMPLETED`, 20, 66)
        doc.text(`Date: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`, 20, 73)
        
        // Line separator
        doc.line(20, 79, 190, 79)
        
        // Items header
        doc.setFontSize(12)
        doc.setFont('helvetica', 'bold')
        doc.text('Items', 20, 87)
        doc.text('Qty', 120, 87)
        doc.text('Price', 145, 87)
        doc.text('Total', 170, 87)
        
        doc.line(20, 89, 190, 89)
        
        // Items list
        let yPos = 97
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(10)
        
        if (orderData.items && orderData.items.length > 0) {
          orderData.items.forEach((item: any) => {
            const itemTotal = (item.price_per_item || item.price || 0) * (item.quantity || 0)
            const itemName = String(item.menu_item_name || item.name || 'Unknown Item')
            const itemQty = String(item.quantity || 0)
            const itemPrice = String(item.price_per_item || item.price || 0)
            const itemTotalStr = String(itemTotal.toFixed(2))
            
            doc.text(itemName, 20, yPos)
            doc.text(itemQty, 125, yPos, { align: 'center' })
            doc.text(`Rs.${itemPrice}`, 150, yPos, { align: 'center' })
            doc.text(`Rs.${itemTotalStr}`, 175, yPos, { align: 'center' })
            yPos += 7
          })
        }
        
        // Total line
        doc.line(20, yPos, 190, yPos)
        yPos += 8
        
        doc.setFontSize(14)
        doc.setFont('helvetica', 'bold')
        doc.text('TOTAL:', 120, yPos)
        doc.text(`Rs.${String(orderData.total_amount || 0)}`, 175, yPos, { align: 'center' })
        
        // Footer
        yPos += 15
        doc.setFontSize(10)
        doc.setFont('helvetica', 'normal')
        doc.text('Thank you for your order!', 105, yPos, { align: 'center' })
        
        // Save PDF
        doc.save(`Order-${orderNumStr}-Receipt.pdf`)
        console.log('✅ PDF downloaded successfully!')
        
        // Mark as downloaded in localStorage
        localStorage.setItem(downloadKey, 'true')
      } catch (error) {
        console.error('❌ Error generating PDF:', error)
      }
    }, 500) // 0.5 second delay
    
    return () => clearTimeout(timer)
  }, [searchParams])

  const handleOrderAgain = () => {
    // Simple fast navigation - no slow localStorage cleanup
    window.location.href = '/customer/menu'
  }

  if (!orderNumber || !verificationNumber) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 theme-border-secondary-30 mx-auto mb-6" aria-label="Loading"></div>
          <p className="theme-text-secondary font-semibold text-lg tracking-wide">Verifying order completion...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="max-w-2xl mx-auto px-4 py-8 text-center">
        {/* Success Content with Animation */}
        <div 
          className={`transition-all duration-1000 ${
            showContent 
              ? 'opacity-100 translate-y-0 scale-100' 
              : 'opacity-0 translate-y-8 scale-95'
          }`}
        >
          {/* Success Icon */}
          <div className="mb-8">
            <div className="flex items-center justify-center mb-6" role="img" aria-label="Order completed">
              <span className="text-8xl mx-auto" aria-hidden="true">🎯</span>
            </div>
          </div>

          {/* Title */}
          <h1 className="text-4xl md:text-5xl font-black theme-text-secondary mb-8 uppercase tracking-wider">
            ORDER COMPLETED
          </h1>

          {/* Success Message Card */}
          <div className="bg-white/95 rounded-2xl p-8 shadow-xl theme-border-secondary-30 mb-8 backdrop-blur-sm border">
            {/* Main Message */}
            <h2 className="text-2xl font-bold text-black mb-6 text-center">
              <span role="img" aria-label="celebration">🎉</span> Your order is completed
            </h2>

            {/* Sub-message */}
            <p className="text-lg text-[#964B00] leading-relaxed font-medium text-center">
              A heartfelt thank-you from
            </p>
            <p className="text-lg font-bold theme-text-primary text-center mt-2">
              Team RESTAURANT
            </p>

            {/* Visit Again Message */}
            <div className="mt-6">
              <p className="text-lg font-bold text-[#964B00]">
                Please Visit Again!!
              </p>
              <p className="text-md text-black font-semibold tracking-wide">
                <span className="font-black">WED</span> - <span className="font-black">MON</span>, <span className="font-black">5</span>pm Onwards
              </p>
            </div>

            {/* Order Reference */}
            <div className="mt-6 pt-6 theme-border-secondary-30 border-t">
              <p className="text-sm text-black font-medium">
                Order #{orderNumber} • Verification {verificationNumber}
              </p>
            </div>
          </div>

          {/* Order Again Button */}
          <div className="text-center">
            <button
              onClick={handleOrderAgain}
              className="inline-block theme-bg-accent text-white theme-bg-accent-hover theme-bg-accent-active px-10 py-4 rounded-xl font-bold text-xl hover:scale-105 active:scale-95 hover:shadow-xl transition-all duration-200 focus:outline-none focus:ring-2 uppercase tracking-wide shadow-lg"
              role="button"
              aria-label="Start a new order"
            >
              Order Again
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function OrderCompleted() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-pulse text-5xl mb-6">🎉</div>
          <p className="theme-text-secondary font-semibold text-lg tracking-wide">Almost there...</p>
        </div>
      </div>
    }>
      <div className="order-completed-page">
        <OrderCompletedContent />
      </div>
      
      {/* Epic CSS Animations for All 6 Options */}
      <style jsx>{`
        /* Option 1: Confetti Burst Animation */
        .confetti {
          position: absolute;
          width: 10px;
          height: 10px;
          background: #ff69b4;
          animation: confetti-fall 3s infinite ease-out;
        }
        .confetti-1 { left: -20px; top: -20px; background: #ff1744; animation-delay: 0.1s; }
        .confetti-2 { right: -20px; top: -15px; background: #ff9800; animation-delay: 0.2s; }
        .confetti-3 { left: -15px; bottom: -20px; background: #4caf50; animation-delay: 0.3s; }
        .confetti-4 { right: -25px; bottom: -15px; background: #2196f3; animation-delay: 0.4s; }
        .confetti-5 { left: 0; top: -25px; background: #9c27b0; animation-delay: 0.5s; }
        .confetti-6 { right: 0; bottom: -25px; background: #ffeb3b; animation-delay: 0.6s; }
        
        @keyframes confetti-fall {
          0% { transform: translateY(-20px) rotateZ(0deg); opacity: 1; }
          100% { transform: translateY(100px) rotateZ(360deg); opacity: 0; }
        }

        /* Option 2: Trophy Shine Effect */
        .trophy-shine {
          animation: trophy-glow 2s ease-in-out infinite;
        }
        @keyframes trophy-glow {
          0%, 100% { text-shadow: 0 0 5px #ffd700; }
          50% { text-shadow: 0 0 20px #ffd700, 0 0 30px #ff8c00; }
        }

        /* Option 3: Star Burst Animation */
        .animate-spin-slow { animation: spin-slow 3s linear infinite; }
        @keyframes spin-slow { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        
        .star {
          position: absolute;
          font-size: 16px;
          animation: twinkle 2s ease-in-out infinite;
        }
        .star-1 { top: -15px; left: -15px; animation-delay: 0.1s; }
        .star-2 { top: -15px; right: -15px; animation-delay: 0.3s; }
        .star-3 { bottom: -15px; left: -15px; animation-delay: 0.5s; }
        .star-4 { bottom: -15px; right: -15px; animation-delay: 0.7s; }
        
        @keyframes twinkle {
          0%, 100% { opacity: 0.3; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1.2); }
        }

        /* Option 4: Bullseye Expanding Rings */
        .bullseye-ring {
          position: absolute;
          border: 2px solid #ff4444;
          border-radius: 50%;
          animation: expand-ring 2s ease-out infinite;
        }
        .ring-1 {
          width: 100px;
          height: 100px;
          top: -40px;
          left: -40px;
          animation-delay: 0s;
        }
        .ring-2 {
          width: 120px;
          height: 120px;
          top: -50px;
          left: -50px;
          animation-delay: 0.5s;
        }
        
        @keyframes expand-ring {
          0% { transform: scale(0.8); opacity: 0.8; }
          100% { transform: scale(1.5); opacity: 0; }
        }

        /* Option 5: Flame Flicker */
        .flame-flicker {
          animation: flame-dance 1.5s ease-in-out infinite;
        }
        @keyframes flame-dance {
          0%, 100% { transform: scaleY(1) scaleX(1); }
          25% { transform: scaleY(1.1) scaleX(0.9); }
          50% { transform: scaleY(0.95) scaleX(1.05); }
          75% { transform: scaleY(1.05) scaleX(0.95); }
        }

        /* Option 6: Gem Sparkle */
        .gem-sparkle {
          animation: gem-shine 2s ease-in-out infinite;
        }
        @keyframes gem-shine {
          0%, 100% { 
            text-shadow: 0 0 5px #00ffff;
            filter: hue-rotate(0deg);
          }
          50% { 
            text-shadow: 0 0 20px #00ffff, 0 0 30px #ff00ff;
            filter: hue-rotate(180deg);
          }
        }
        
        .sparkle {
          position: absolute;
          font-size: 12px;
          animation: sparkle-float 3s ease-in-out infinite;
        }
        .sparkle-1 { top: -10px; left: -10px; animation-delay: 0.2s; }
        .sparkle-2 { top: -10px; right: -10px; animation-delay: 0.6s; }
        .sparkle-3 { bottom: -10px; left: 50%; animation-delay: 1s; }
        
        @keyframes sparkle-float {
          0%, 100% { 
            opacity: 0.4; 
            transform: translateY(0px) rotate(0deg); 
          }
          50% { 
            opacity: 1; 
            transform: translateY(-10px) rotate(180deg); 
          }
        }
      `}</style>
    </Suspense>
  )
}
