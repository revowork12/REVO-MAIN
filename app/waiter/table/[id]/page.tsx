'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'

interface ItemData {
  id: number
  name: string
  qty: number
  status: string
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'text-yellow-300 bg-yellow-900/30 border-yellow-600/40' },
  preparing: { label: 'Preparing', cls: 'text-orange-300 bg-orange-900/30 border-orange-600/40' },
  ready: { label: 'Ready', cls: 'text-green-400 bg-green-900/30 border-green-700/40' },
}

export default function WaiterTablePage() {
  const params = useParams()
  const router = useRouter()
  const tableId = Number(params.id)
  const [items, setItems] = useState<ItemData[]>([])
  const [tableName, setTableName] = useState('')
  const [elapsed, setElapsed] = useState('--')
  const [loading, setLoading] = useState(true)

  const fetchTableData = async () => {
    try {
      const res = await fetch(`/api/waiter?order=${tableId}`)
      const json = await res.json()
      if (json.table) {
        setTableName(json.table.name)
        setItems(json.items || [])
        setElapsed(json.elapsed || '--')
      } else {
        setTableName(`Table ${tableId}`)
        setItems([])
        setElapsed('--')
      }
    } catch {
      setTableName(`Table ${tableId}`)
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchTableData()
  }, [tableId])

  const handleMarkServed = async (itemId: number, index: number) => {
    try {
      const res = await fetch('/api/waiter', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId }),
      })
      if (!res.ok) throw new Error('Failed to update')
      setItems((prev) =>
        prev.map((item, i) => (i === index ? { ...item, status: 'ready' } : item))
      )
    } catch {
      alert('Failed to mark item as served')
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto" />
      </div>
    )
  }

  const allServed = items.length > 0 && items.every((i) => i.status === 'ready')

  const statusKey = items.some((i) => i.status === 'pending' || i.status === 'preparing')
    ? (items.some((i) => i.status === 'pending') ? 'preparing' : 'occupied')
    : 'occupied'

  return (
    <div className="min-h-screen bg-gray-900 p-4 md:p-6">
      <div className="max-w-3xl mx-auto">
        <button
          onClick={() => router.push('/waiter')}
          className="text-gray-400 hover:text-white transition-colors text-sm flex items-center gap-1.5 mb-4"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to tables
        </button>

        <div className="bg-gray-800 rounded-xl p-5 md:p-6 border border-gray-700 mb-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-white">{tableName}</h1>
              <p className="text-gray-400 text-sm mt-1">
                {items.length === 0 ? 'No active orders' : `${elapsed} since last order`}
              </p>
            </div>
            <span className={`
              text-xs font-bold px-3 py-1.5 rounded-full uppercase tracking-wide border
              ${statusKey === 'occupied' ? 'text-yellow-300 bg-yellow-900/30 border-yellow-600/40' : ''}
              ${statusKey === 'preparing' ? 'text-orange-300 bg-orange-900/30 border-orange-600/40' : ''}
            `}>
              {statusKey}
            </span>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-gray-500 text-lg">No orders for this table</p>
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((item, index) => {
              const badge = STATUS_BADGE[item.status] || STATUS_BADGE.pending
              return (
                <div
                  key={item.id}
                  className={`
                    bg-gray-800 rounded-xl p-4 flex items-center justify-between border border-gray-700
                    transition-opacity duration-200 ${item.status === 'ready' ? 'opacity-60' : ''}
                  `}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-sm font-bold text-gray-300 bg-gray-700 px-2 py-0.5 rounded min-w-[28px] text-center shrink-0">
                      {item.qty}x
                    </span>
                    <span className={`text-base font-semibold truncate ${item.status === 'ready' ? 'text-gray-500 line-through' : 'text-white'}`}>
                      {item.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${badge.cls}`}>
                      {badge.label}
                    </span>
                    {item.status !== 'ready' && (
                      <button
                        onClick={() => handleMarkServed(item.id, index)}
                        className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-green-700 text-white hover:bg-green-600 transition-colors active:scale-95"
                      >
                        Serve
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {allServed && (
          <div className="mt-6 p-4 bg-green-900/20 border border-green-700/30 rounded-xl text-center">
            <p className="text-green-400 font-semibold">All items served</p>
          </div>
        )}
      </div>
    </div>
  )
}
