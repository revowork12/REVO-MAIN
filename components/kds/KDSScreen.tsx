'use client'

import { useState, useEffect, useRef, useCallback } from 'react'

interface KDSOrderItem {
  id: string
  name: string
  quantity: number
}

interface KDSOrder {
  id: string
  orderNumber: number
  orderType: 'DINE IN' | 'TAKE AWAY'
  items: KDSOrderItem[]
  status: 'PENDING' | 'PREPARING' | 'READY'
  createdAt: Date
}

interface KDSScreenProps {
  stationName: string
  stationSubtitle: string
  restaurantName: string
  stationSlug: string
}

function formatElapsed(createdAt: Date): string {
  const diff = Date.now() - new Date(createdAt).getTime()
  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (seconds < 60) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (hours < 24) {
    const remainingMinutes = minutes % 60
    return `${hours}h ${remainingMinutes}m ago`
  }
  return `${days}d ago`
}

function parseOrder(raw: any): KDSOrder {
  return {
    id: raw.id,
    orderNumber: raw.orderNumber,
    orderType: raw.orderType,
    items: raw.items,
    status: raw.status,
    createdAt: new Date(raw.createdAt),
  }
}

export default function KDSScreen({ stationName, stationSubtitle, restaurantName, stationSlug }: KDSScreenProps) {
  const [orders, setOrders] = useState<KDSOrder[]>([])
  const [toast, setToast] = useState<string | null>(null)
  const [newOrderAlert, setNewOrderAlert] = useState<KDSOrder | null>(null)
  const lastTapRef = useRef<{ orderId: string; time: number; timer: ReturnType<typeof setTimeout> } | null>(null)
  const prevOrderIdsRef = useRef<string>('')
  const [now, setNow] = useState(Date.now())

  function playNotificationSound() {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
      const gain = ctx.createGain()
      gain.connect(ctx.destination)
      gain.gain.setValueAtTime(0.3, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4)

      const osc1 = ctx.createOscillator()
      osc1.type = 'sine'
      osc1.frequency.setValueAtTime(880, ctx.currentTime)
      osc1.frequency.setValueAtTime(1320, ctx.currentTime + 0.1)
      osc1.connect(gain)
      osc1.start(ctx.currentTime)
      osc1.stop(ctx.currentTime + 0.4)

      const osc2 = ctx.createOscillator()
      osc2.type = 'sine'
      osc2.frequency.setValueAtTime(1320, ctx.currentTime + 0.15)
      osc2.connect(gain)
      osc2.start(ctx.currentTime + 0.15)
      osc2.stop(ctx.currentTime + 0.4)
    } catch {
      // Audio not supported
    }
  }

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const currentIds = orders.map((o) => o.id).sort().join(',')
    if (prevOrderIdsRef.current && prevOrderIdsRef.current !== currentIds) {
      const prevIds = new Set(prevOrderIdsRef.current.split(','))
      const newOrder = orders.find((o) => !prevIds.has(o.id))
      if (newOrder) {
        playNotificationSound()
        setNewOrderAlert(newOrder)
      }
    }
    prevOrderIdsRef.current = currentIds
  }, [orders])

  useEffect(() => {
    if (newOrderAlert) {
      const timer = setTimeout(() => setNewOrderAlert(null), 4000)
      return () => clearTimeout(timer)
    }
  }, [newOrderAlert])

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 2000)
      return () => clearTimeout(timer)
    }
  }, [toast])

  useEffect(() => {
    let mounted = true
    let pollTimer: ReturnType<typeof setTimeout>

    async function fetchOrders() {
      try {
        const res = await fetch(`/api/kds/${stationSlug}`)
        if (!res.ok) return
        const data = await res.json()
        if (!mounted) return
        setOrders((prev) => {
          const incoming = (data.orders || []).map(parseOrder)
          const prevIds = new Set(prev.map((o) => o.id))
          const merged = [...prev]
          for (const order of incoming) {
            const idx = merged.findIndex((o) => o.id === order.id)
            if (idx >= 0) {
              merged[idx] = order
            } else {
              merged.push(order)
            }
          }
          return merged
        })
      } catch {
        // silently fail
      }
    }

    fetchOrders()
    pollTimer = setInterval(fetchOrders, 15000)

    return () => {
      mounted = false
      clearInterval(pollTimer)
    }
  }, [stationSlug])

  const activeCount = orders.filter((o) => o.status === 'PENDING' || o.status === 'PREPARING').length

  const nextStatus: Record<string, KDSOrder['status']> = {
    PENDING: 'PREPARING',
    PREPARING: 'READY',
  }

  const statusLabels: Record<string, string> = {
    PENDING: 'Start Preparing',
    PREPARING: 'Mark as Ready',
    READY: 'Order Complete ✓',
  }

  const handleAction = useCallback((orderId: string) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o
        const next = nextStatus[o.status]
        return next ? { ...o, status: next } : o
      })
    )
  }, [])

  const handleCardTap = useCallback(
    (orderId: string, orderNumber: number) => {
      const now = Date.now()
      const last = lastTapRef.current
      if (last && last.orderId === orderId && now - last.time < 300) {
        clearTimeout(last.timer)
        setOrders((prev) =>
          prev.map((o) => {
            if (o.id !== orderId) return o
            if (o.status === 'READY') {
              setToast(`Order #${orderNumber} status undone`)
              return { ...o, status: 'PREPARING' }
            }
            if (o.status === 'PREPARING') {
              setToast(`Order #${orderNumber} status undone`)
              return { ...o, status: 'PENDING' }
            }
            return o
          })
        )
        lastTapRef.current = null
      } else {
        const timer = setTimeout(() => {
          if (lastTapRef.current?.orderId === orderId) {
            handleAction(orderId)
          }
          lastTapRef.current = null
        }, 300)
        lastTapRef.current = { orderId, time: now, timer }
      }
    },
    [handleAction]
  )

  const sortedOrders = [...orders].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

  const initials = restaurantName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="min-h-screen bg-[#F5F5F5] flex flex-col">
      <header className="bg-white h-[72px] flex items-center justify-between px-4 border-b border-[#E5E7EB] shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg bg-[#1A5C38] flex items-center justify-center shrink-0">
            <span className="text-white text-lg font-bold">{initials}</span>
          </div>
          <div>
            <h1 className="text-[22px] font-bold text-[#111111] leading-tight">{stationName}</h1>
            <p className="text-[13px] text-[#888888]">{stationSubtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-right">
            <div className="text-[32px] font-bold text-[#1A5C38] leading-none">{activeCount}</div>
            <div className="text-[11px] font-medium text-[#888888] tracking-wide uppercase">ACTIVE</div>
          </div>
          <div className="w-[10px] h-[10px] rounded-full bg-[#22C55E] animate-pulse-dot shrink-0" />
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4" style={{ height: 'calc(100vh - 136px)' }}>
        <div className="grid grid-cols-1 landscape:grid-cols-3 gap-4">
          {sortedOrders.map((order) => {
            const status = order.status
            const isReady = status === 'READY'
            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.08)]"
                onClick={() => handleCardTap(order.id, order.orderNumber)}
              >
                <div className="bg-[#1A6B43] px-4 py-[14px]" style={{ minHeight: '72px' }}>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-[28px] font-extrabold text-white leading-none">#{order.orderNumber}</div>
                      <div className="text-[13px] text-white/75 mt-0.5">{formatElapsed(order.createdAt)}</div>
                    </div>
                    <div>
                      {order.orderType === 'DINE IN' ? (
                        <span className="inline-block text-[11px] font-semibold px-[10px] py-[4px] rounded-full border border-white/40 text-white bg-white/20 tracking-wide uppercase">
                          DINE IN
                        </span>
                      ) : (
                        <span className="inline-block text-[11px] font-semibold px-[10px] py-[4px] rounded-full text-white bg-black/35 tracking-wide uppercase">
                          TAKE AWAY
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="px-4 py-[14px] flex flex-col gap-3">
                  <div>
                    <div className="text-[11px] font-medium text-[#999999] uppercase tracking-wide mb-[6px]">ITEMS</div>
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center gap-[10px]">
                        <span className="text-[13px] font-bold text-[#1A6B43] bg-[#E8F5EE] px-[8px] py-[3px] rounded-md min-w-[32px] text-center">
                          {item.quantity}x
                        </span>
                        <span className="text-[15px] font-semibold text-[#111111]">{item.name}</span>
                      </div>
                    ))}
                  </div>

                  <div className="h-px bg-[#F0F0F0]" />

                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#999999] uppercase tracking-wide">STATUS</span>
                    {status === 'PENDING' && (
                      <span className="text-[12px] font-semibold px-3 py-[4px] rounded-full border-2 border-[#CCCCCC] text-[#666666] bg-white">
                        PENDING
                      </span>
                    )}
                    {status === 'PREPARING' && (
                      <span className="text-[12px] font-semibold px-3 py-[4px] rounded-full border-2 border-[#FFA726] text-[#E65100] bg-[#FFF3E0]">
                        PREPARING
                      </span>
                    )}
                    {status === 'READY' && (
                      <span className="text-[12px] font-semibold px-3 py-[4px] rounded-full border-2 border-[#4CAF50] text-[#1A5C38] bg-[#E8F5EE]">
                        READY
                      </span>
                    )}
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      if (!isReady) handleAction(order.id)
                    }}
                    disabled={isReady}
                    className={`w-full h-[52px] rounded-xl text-[16px] font-bold text-white border-none transition-all duration-150 ${
                      isReady
                        ? 'bg-[#9E9E9E] opacity-70 cursor-not-allowed'
                        : status === 'PENDING'
                        ? 'bg-[#F97316] active:brightness-90'
                        : 'bg-[#1A6B43] active:brightness-90'
                    }`}
                  >
                    {statusLabels[status]}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </main>



      {newOrderAlert && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50">
          <div className="bg-[#1A6B43] text-white text-sm font-semibold rounded-xl px-5 py-3 shadow-lg whitespace-nowrap animate-bounce-in flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse-dot" />
            New order #{newOrderAlert.orderNumber} received!
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50">
          <div className="bg-black text-white text-xs rounded-lg px-4 py-2 shadow-lg whitespace-nowrap animate-scale-in">
            {toast}
          </div>
        </div>
      )}
    </div>
  )
}
