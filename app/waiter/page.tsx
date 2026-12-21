'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

interface TableData {
  id: number
  name: string
  status: 'available' | 'occupied' | 'preparing'
  items: { id: number; name: string; qty: number; status: string }[]
  elapsed: string
}

const STATUS_STYLES: Record<string, { label: string; dot: string; cardBorder: string }> = {
  available: { label: 'Available', dot: 'bg-green-500', cardBorder: 'border-green-700/30' },
  occupied: { label: 'Occupied', dot: 'bg-yellow-400', cardBorder: 'border-yellow-600/30' },
  preparing: { label: 'Preparing', dot: 'bg-orange-400', cardBorder: 'border-orange-600/30' },
}

export default function WaiterPage() {
  const router = useRouter()
  const [tables, setTables] = useState<TableData[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchTables() {
      try {
        const res = await fetch('/api/waiter')
        const json = await res.json()
        setTables(json.tables || [])
      } catch {
        setTables([])
      } finally {
        setLoading(false)
      }
    }

    fetchTables()
    const interval = setInterval(fetchTables, 15000)
    return () => clearInterval(interval)
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-900 p-4 md:p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-white">Waiter</h1>
            <p className="text-gray-400 text-sm mt-1">Table Overview</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold text-white">{tables.length}</div>
            <div className="text-[11px] font-medium text-gray-400 uppercase tracking-wide">Active</div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 md:gap-4">
          {tables.map((table) => {
            const s = STATUS_STYLES[table.status] || STATUS_STYLES.occupied
            return (
              <button
                key={table.id}
                onClick={() => router.push(`/waiter/table/${table.id}`)}
                className={`
                  bg-gray-800 rounded-xl p-4 md:p-5 text-left transition-all duration-150 border-2
                  cursor-pointer hover:bg-gray-750 active:scale-[0.97]
                  ${s.cardBorder}
                `}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-lg md:text-xl font-bold text-white">{table.name}</span>
                  <span className={`w-2.5 h-2.5 rounded-full ${s.dot} shrink-0`} />
                </div>
                <div className="space-y-1">
                  <span className={`
                    inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full tracking-wide uppercase
                    ${table.status === 'occupied' ? 'text-yellow-300 bg-yellow-900/30' : ''}
                    ${table.status === 'preparing' ? 'text-orange-300 bg-orange-900/30' : ''}
                  `}>
                    {s.label}
                  </span>
                  <p className="text-xs text-gray-500 mt-1">{table.elapsed}</p>
                </div>
              </button>
            )
          })}
        </div>

        {tables.length === 0 && (
          <div className="text-center py-20">
            <p className="text-gray-500 text-lg">No active dine-in tables</p>
          </div>
        )}
      </div>
    </div>
  )
}
