'use client'
import { useEffect, useState, Suspense, useRef } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'

interface StationData {
  station_id: string
  station_name: string
  category_name: string
  category_id: string
  status: 'PENDING' | 'PREPARING' | 'READY'
  timestamp: string
  progress: number
  preparing_orders: number[]
  ready_orders: number[]
}

interface TrackResponse {
  order_id: number
  order_number: number
  verification_code: string
  restaurant_name: string
  restaurant_timing: string
  date: string
  time: string
  items: { name: string; qty: number; price: number; total: number }[]
  grand_total: number
  stations: StationData[]
  all_ready: boolean
  session_id: string
}

const STATUS_STYLES: Record<string, { border: string; badgeBg: string; progress: string; icon: string; label: string }> = {
  PENDING: { border: '#E5C100', badgeBg: '#F4D03F', progress: '#E5C100', icon: '\u23F3', label: 'PENDING' },
  PREPARING: { border: '#F39C12', badgeBg: '#F39C12', progress: '#F39C12', icon: '\uD83D\uDD25', label: 'PREPARING' },
  READY: { border: '#27AE60', badgeBg: '#27AE60', progress: '#27AE60', icon: '\u2713', label: 'READY' },
}

const COLORS = {
  primary: '#566B30',
  secondary: '#F8FCEE',
  accent: '#000000',
}

function TrackOrderContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [isParamsReady, setIsParamsReady] = useState(false)
  const [urlParams, setUrlParams] = useState<{ orderNumber: string | null; verificationNumber: string | null }>({
    orderNumber: null,
    verificationNumber: null,
  })
  const [trackingData, setTrackingData] = useState<TrackResponse | null>(null)
  const [stations, setStations] = useState<StationData[]>([])
  const [showContent, setShowContent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusKey, setStatusKey] = useState(0)
  const [collapsedStations, setCollapsedStations] = useState<Set<string> | null>(null)
  const toggleStation = (id: string) => setCollapsedStations(prev => {
    const next = prev ? new Set(prev) : new Set(stations.map(s => s.category_id))
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const audioContextRef = useRef<AudioContext | null>(null)

  useEffect(() => {
    localStorage.removeItem('orderBasket')
    sessionStorage.removeItem('orderItems')
    sessionStorage.removeItem('pendingOrder')
  }, [])

  useEffect(() => {
    if (typeof window !== 'undefined' && !('Notification' in window)) return
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission()
    }
  }, [])

  useEffect(() => {
    let mounted = true
    const searchStr = typeof window !== 'undefined' ? window.location.search : ''
    const readOnce = () => {
      if (!mounted) return
      const orderParam = searchParams.get('orderNumber')
      const verificationParam = searchParams.get('verificationNumber')
      if (orderParam && verificationParam) {
        setUrlParams({ orderNumber: orderParam, verificationNumber: verificationParam })
        setIsParamsReady(true)
      } else if (searchStr) {
        try {
          const usp = new URLSearchParams(searchStr)
          const fbOrder = usp.get('orderNumber')
          const fbVerify = usp.get('verificationNumber')
          if (fbOrder && fbVerify) {
            setUrlParams({ orderNumber: fbOrder, verificationNumber: fbVerify })
          }
        } catch {}
        setIsParamsReady(true)
      } else {
        setTimeout(readOnce, 50)
      }
    }
    readOnce()
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    if (!isParamsReady) return
    const orderNum = urlParams.orderNumber?.trim()
    const verCode = urlParams.verificationNumber?.trim()
    if (!orderNum || !verCode) {
      setShowContent(true)
      return
    }

    async function fetchData() {
      try {
        const res = await fetch(`/api/orders/track?order_number=${encodeURIComponent(orderNum!)}&verify=${encodeURIComponent(verCode!)}`)
        if (!res.ok) {
          setError('Order not found. Please check your order number and verification code.')
          return
        }
        const json: TrackResponse = await res.json()
        setTrackingData(json)
        setStations(json.stations || [])
      } catch {
        setError('Could not load order data')
      } finally {
        setShowContent(true)
      }
    }

    fetchData()
    setTimeout(() => setShowContent(true), 500)
  }, [isParamsReady, urlParams])

  useEffect(() => {
    if (stations.length > 0 && collapsedStations === null) {
      setCollapsedStations(new Set(stations.map(s => s.category_id)))
    }
  }, [stations, collapsedStations])

  useEffect(() => {
    if (!supabase || !trackingData?.order_id) return

    const orderId = trackingData.order_id
    const channel = supabase.channel(`track_order_${orderId}`)

    channel
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'order_items',
        filter: `order_id=eq.${orderId}`,
      }, (payload: any) => {
        const newStatus = payload.new?.status?.toUpperCase() as 'PENDING' | 'PREPARING' | 'READY' | undefined
        if (!newStatus) return
        setStatusKey(prev => prev + 1)
        setStations((prev) => {
          const updated = prev.map((s) => ({
            ...s,
            status: newStatus,
            progress: newStatus === 'READY' ? 100 : newStatus === 'PREPARING' ? 50 : 10,
            timestamp: new Date(payload.new?.updated_at || Date.now()).toLocaleTimeString('en-IN', {
              hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
            }),
          }))
          return updated
        })
      })
      .subscribe()

    return () => { channel.unsubscribe() }
  }, [trackingData?.order_id])

  if (!trackingData) {
    if (error) {
      return (
        <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full text-center">
            <div className="text-5xl mb-4">{'\u{1F615}'}</div>
            <h2 className="text-xl font-bold text-[#111] mb-2">Order Not Found</h2>
            <p className="text-[#888] text-sm mb-6">{error}</p>
            <Link href="/customer/home" className="inline-block px-6 py-3 bg-[#566B30] text-white font-semibold rounded-xl hover:brightness-90">
              Back to Home
            </Link>
          </div>
        </div>
      )
    }
    return (
      <div className="min-h-screen flex items-center justify-center relative overflow-hidden" style={{ backgroundColor: COLORS.primary }}>
        <div className="absolute inset-0 pointer-events-none" style={{
          backgroundImage: 'linear-gradient(to right, rgba(248,252,238,0.5) 3px, transparent 3px), linear-gradient(to bottom, rgba(248,252,238,0.5) 3px, transparent 3px)',
          backgroundSize: '65px 65px',
          opacity: 0.4,
        }} />
        <div className="text-center relative z-10">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-[#F8FCEE] mx-auto mb-6" />
          <p className="text-[#F8FCEE] font-semibold text-lg tracking-wide">Loading order tracking...</p>
        </div>
      </div>
    )
  }

  const data = trackingData!
  const displayStations = stations

  return (
    <div>
      <style jsx>{`
        .dynamic-bg-primary {
          background-color: ${COLORS.primary};
        }
        .dynamic-text-secondary {
          color: ${COLORS.secondary};
        }
        .dynamic-text-secondary-80 {
          color: ${COLORS.secondary}CC;
        }
        .dynamic-text-secondary-70 {
          color: ${COLORS.secondary}B3;
        }
        .dynamic-border-secondary {
          border-color: ${COLORS.secondary}4D;
        }
        .dynamic-bg-secondary-10 {
          background-color: ${COLORS.secondary}1A;
        }
        .dynamic-bg-secondary-30 {
          background-color: ${COLORS.secondary}4D;
        }
        .dynamic-bg-secondary-50 {
          background-color: ${COLORS.secondary}80;
        }
        .dynamic-bg-secondary-70 {
          background-color: ${COLORS.secondary}B3;
        }
        .dynamic-text-accent {
          color: ${COLORS.accent};
        }
        .dynamic-text-primary {
          color: ${COLORS.primary};
        }

        .wrinkly-receipt {
          position: relative;
          clip-path: polygon(
            0% 3%, 2% 0%, 4% 2%, 6% 0%, 8% 1%, 10% 3%, 12% 0%, 14% 2%, 16% 0%, 18% 3%,
            20% 1%, 22% 0%, 24% 2%, 26% 0%, 28% 3%, 30% 1%, 32% 0%, 34% 2%, 36% 0%,
            38% 3%, 40% 1%, 42% 0%, 44% 2%, 46% 0%, 48% 3%, 50% 1%, 52% 0%, 54% 2%,
            56% 0%, 58% 3%, 60% 1%, 62% 0%, 64% 2%, 66% 0%, 68% 3%, 70% 1%, 72% 0%,
            74% 2%, 76% 0%, 78% 3%, 80% 1%, 82% 0%, 84% 2%, 86% 0%, 88% 3%, 90% 1%,
            92% 0%, 94% 2%, 96% 0%, 98% 3%, 100% 1%,
            100% 97%, 98% 100%, 96% 98%, 94% 100%, 92% 99%, 90% 97%, 88% 100%, 86% 98%,
            84% 100%, 82% 97%, 80% 99%, 78% 100%, 76% 98%, 74% 100%, 72% 97%, 70% 99%,
            68% 100%, 66% 98%, 64% 100%, 62% 97%, 60% 99%, 58% 100%, 56% 98%, 54% 100%,
            52% 97%, 50% 99%, 48% 100%, 46% 98%, 44% 100%, 42% 97%, 40% 99%, 38% 100%,
            36% 98%, 34% 100%, 32% 97%, 30% 99%, 28% 100%, 26% 98%, 24% 100%, 22% 97%,
            20% 99%, 18% 100%, 16% 98%, 14% 100%, 12% 97%, 10% 99%, 8% 100%, 6% 98%,
            4% 100%, 2% 97%, 0% 99%
          );
          border-radius: 0;
          transform: rotate(0deg) translateZ(0);
          will-change: auto;
          contain: layout style paint;
        }
        .wrinkly-receipt::before {
          content: '';
          position: absolute;
          top: -10px;
          left: -10px;
          right: -10px;
          bottom: -14px;
          background: linear-gradient(135deg, #f4f4f4, #ffffff, #f8f8f8);
          clip-path: inherit;
          z-index: -1;
          will-change: auto;
          contain: layout style paint;
          filter: drop-shadow(0 12px 24px rgba(0,0,0,0.4)) drop-shadow(0 24px 48px rgba(0,0,0,0.2));
        }
        .wrinkly-receipt::after {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background:
            radial-gradient(circle at 20% 30%, rgba(0,0,0,0.02) 1px, transparent 2px),
            radial-gradient(circle at 60% 70%, rgba(0,0,0,0.01) 1px, transparent 2px),
            radial-gradient(circle at 80% 20%, rgba(0,0,0,0.015) 1px, transparent 2px);
          pointer-events: none;
        }
        .animate-fade-in {
          animation: fadeIn 0.5s ease-in-out;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-breathing {
          animation: breathing 2s ease-in-out infinite;
        }
        @keyframes breathing {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.7; transform: scale(1.05); }
        }
      `}</style>

        <div className="container mx-auto px-4 py-8">
          <div className="max-w-2xl mx-auto">
            {/* Header Section */}
            <div className="text-center mb-12">
              <div className="relative inline-block">
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 flex space-x-2">
                  <div className="w-2 h-2 rounded-full dynamic-bg-secondary-30" />
                  <div className="w-2 h-2 rounded-full dynamic-bg-secondary-50" />
                  <div className="w-2 h-2 rounded-full dynamic-bg-secondary-70" />
                </div>
                <h1 className="text-4xl md:text-5xl font-black mb-4 tracking-[0.25em] uppercase transition-all duration-300 dynamic-text-secondary drop-shadow-lg">
                  TRACK ORDER
                </h1>
                <p className="text-lg font-medium dynamic-text-secondary-80 tracking-wide">
                  Track your delicious order
                </p>
                <div className="w-24 h-1 dynamic-bg-secondary-50 mx-auto mt-4 rounded-full" />
              </div>
            </div>

            {/* Order Information Card */}
            <div className={`bg-white/95 rounded-2xl p-8 shadow-xl dynamic-border-secondary mb-12 transition-all duration-1000 backdrop-blur-sm ${
              showContent ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
            }`} style={{ borderWidth: '1px' }}>
              {/* Order Numbers */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                <div className="rounded-xl p-5 text-center" style={{ backgroundColor: `${COLORS.secondary}33`, borderWidth: '2px', borderColor: `${COLORS.primary}4D` }}>
                  <div className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-2">Order</div>
                  <div className="text-3xl font-black text-black">#{data.order_number}</div>
                </div>
                <div className="rounded-xl p-5 text-center" style={{ backgroundColor: `${COLORS.secondary}33`, borderWidth: '2px', borderColor: `${COLORS.primary}4D` }}>
                  <div className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-2">Verify</div>
                  <div className="text-3xl font-black text-black">{data.verification_code}</div>
                </div>
                <div className="rounded-xl p-5 text-center" style={{ backgroundColor: `${COLORS.secondary}33`, borderWidth: '2px', borderColor: `${COLORS.primary}4D` }}>
                  <div className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-2">Total</div>
                  <div className="text-3xl font-black" style={{ color: COLORS.primary }}>₹{data.grand_total}</div>
                </div>
              </div>

              {/* All Ready Banner */}
              {data.all_ready && (
                <div className="bg-[#27AE60] text-white rounded-2xl p-5 mb-8 text-center shadow-lg animate-fade-in">
                  <div className="text-3xl mb-1">{'\uD83C\uDF89'}</div>
                  <h2 className="text-lg font-bold">All Items Ready!</h2>
                  <p className="text-sm text-white/80 mt-1">Your order is complete and ready for pickup.</p>
                </div>
              )}

              {/* Bill Section */}
              <div className="mt-8 mb-8">
                <div className="p-6 shadow-xl dynamic-border-secondary backdrop-blur-sm wrinkly-receipt" style={{ borderWidth: '1px', backgroundColor: '#F5F5F5' }}>
                  <h2 className="text-2xl font-black text-center mb-6" style={{ color: COLORS.primary }}>
                    RESTAURANT
                  </h2>

                  <div className="flex justify-between items-start mb-6">
                    <div className="text-left">
                      <p className="text-sm font-bold text-black">Order #<span className="font-black text-black">{data.order_number}</span></p>
                      <p className="text-sm font-bold text-black">Verify: <span className="font-black text-black">{data.verification_code}</span></p>
                    </div>
                    <div className="text-right text-sm text-gray-500">
                      <div className="font-semibold">{data.date}</div>
                      <div className="text-xs">{data.time}</div>
                    </div>
                  </div>

                  <div className="border-t border-gray-300 mb-4" />

                  <div className="flex justify-between pb-2 mb-2 border-b border-gray-300">
                    <div className="flex-1"><p className="text-xs font-bold text-gray-600 uppercase">Item</p></div>
                    <div className="w-16 text-center"><p className="text-xs font-bold text-gray-600 uppercase">Qty</p></div>
                    <div className="w-16 text-right"><p className="text-xs font-bold text-gray-600 uppercase">Price</p></div>
                    <div className="w-20 text-right"><p className="text-xs font-bold text-gray-600 uppercase">Total</p></div>
                  </div>

                  {data.items.map((item, i) => (
                    <div key={i} className="flex justify-between py-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-gray-800 text-sm break-words">{item.name}</p>
                      </div>
                      <div className="w-16 text-center flex-shrink-0">
                        <p className="text-sm font-semibold text-gray-800">{item.qty}x</p>
                      </div>
                      <div className="w-16 text-right flex-shrink-0">
                        <p className="text-sm text-gray-800">₹{item.price}</p>
                      </div>
                      <div className="w-20 text-right flex-shrink-0">
                        <p className="font-semibold text-sm text-gray-800">₹{item.total}</p>
                      </div>
                    </div>
                  ))}

                  <div className="border-t border-gray-300 mt-4 mb-4" />

                  <div className="flex justify-between items-center">
                    <span className="text-xl font-black text-black">TOTAL:</span>
                    <span className="text-2xl font-black" style={{ color: COLORS.primary }}>₹{data.grand_total}</span>
                  </div>

                  <div className="text-center mt-6 text-sm text-gray-500">
                    <p>Thank you for choosing {data.restaurant_name}!</p>
                    <p>{data.restaurant_timing}</p>
                  </div>
                </div>
              </div>

              {/* Counter Status Heading */}
              <div className="mt-8 mb-4">
                <h3 className="text-lg font-bold text-center underline tracking-wide" style={{ color: '#4A2C1A' }}>
                  Counter Status
                </h3>
              </div>

              {/* Station Cards */}
              <div className="flex flex-col gap-4 mb-8">
                {displayStations.length === 0 && (
                  <div className="bg-white rounded-2xl p-6 text-center shadow-[0_2px_8px_rgba(0,0,0,0.08)]">
                    <p className="text-[#888] text-sm">No station updates available</p>
                  </div>
                )}
                {displayStations.map((station) => {
                  const s = STATUS_STYLES[station.status] || STATUS_STYLES.PENDING
                  const isCollapsed = collapsedStations === null || collapsedStations.has(station.category_id)
                  return (
                    <div
                      key={station.category_id}
                      className="bg-[#F5F5F5] rounded-2xl overflow-hidden transition-all duration-300 cursor-pointer"
                      style={{ borderLeft: `5px solid ${s.border}` }}
                      onClick={() => toggleStation(station.category_id)}
                    >
                      <div className="p-4">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <span className="text-2xl">{s.icon}</span>
                            <div>
                              <div className="font-bold" style={{ color: COLORS.primary }}>{station.category_name}</div>
                              <div className="text-xs text-gray-500">{station.timestamp}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="text-xs font-bold px-3 py-1.5 rounded-full text-white uppercase tracking-wide" style={{ backgroundColor: s.badgeBg }}>
                              {s.label}
                            </div>
                            <span className={`text-gray-400 transition-transform duration-300 text-lg ${isCollapsed ? 'rotate-180' : ''}`}>
                              ▼
                            </span>
                          </div>
                        </div>

                        <div className={`overflow-hidden transition-all duration-300 ${isCollapsed ? 'max-h-0 opacity-0' : 'max-h-96 opacity-100'}`}>
                          <div className="w-full h-2 bg-[#E8E8E8] rounded-full overflow-hidden mb-4">
                            <div className="h-full rounded-full transition-all duration-500 ease-in-out" style={{ width: `${station.progress}%`, backgroundColor: s.progress }} />
                          </div>

                          <div className="space-y-2">
                            <div>
                              <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#F39C12' }}>Preparing:</span>
                              <div className="flex flex-wrap gap-1.5 mt-1">
                                {station.preparing_orders.length > 0 ? (
                                  station.preparing_orders.map((num) => (
                                    <span key={num} className="text-xs font-semibold px-2.5 py-1 rounded-full border border-[#27AE60]" style={{ color: COLORS.primary, backgroundColor: '#FFF' }}>
                                      #{num}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-xs text-gray-500 italic">No orders preparing</span>
                                )}
                              </div>
                            </div>
                            <div>
                              <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#27AE60' }}>Ready:</span>
                              <div className="flex flex-wrap gap-1.5 mt-1">
                                {station.ready_orders.length > 0 ? (
                                  station.ready_orders.map((num) => (
                                    <span key={num} className="text-xs font-semibold px-2.5 py-1 rounded-full border border-[#27AE60]" style={{ color: COLORS.primary, backgroundColor: '#FFF' }}>
                                      #{num}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-xs text-gray-500 italic">No orders ready</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

              {/* Back Link */}
              <div className="text-center">
                <Link
                  href={`/customer/order-number?orderNumber=${data.order_number}&verificationNumber=${data.verification_code}`}
                  className="inline-block font-semibold hover:underline transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-navy-500/50 rounded px-2 py-1"
                  style={{ color: '#214194' }}
                >
                  &larr; Back to Order Confirmation
                </Link>
              </div>
            </div>
          </div>
    </div>
  )
}

export default function TrackOrder() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center relative overflow-hidden" style={{ backgroundColor: COLORS.primary }}>
        <div className="absolute inset-0 pointer-events-none" style={{
          backgroundImage: 'linear-gradient(to right, rgba(248,252,238,0.5) 3px, transparent 3px), linear-gradient(to bottom, rgba(248,252,238,0.5) 3px, transparent 3px)',
          backgroundSize: '65px 65px',
          opacity: 0.4,
        }} />
        <div className="text-center relative z-10">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-[#F8FCEE] mx-auto mb-6" />
          <p className="text-[#F8FCEE] font-semibold text-lg tracking-wide">Loading order tracking...</p>
        </div>
      </div>
    }>
      <TrackOrderContent />
    </Suspense>
  )
}
