'use client'
import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'

interface StationInfo {
  id: string
  name: string
  pending: number
  preparing: number
  ready: number
  bottleneck: boolean
}

export default function StationStatus({ isDarkTheme }: { isDarkTheme: boolean }) {
  const [stations, setStations] = useState<StationInfo[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const bgColor = isDarkTheme ? 'bg-gray-900' : 'bg-gray-50'
  const textPrimary = isDarkTheme ? 'text-white' : 'text-gray-900'
  const textSecondary = isDarkTheme ? 'text-gray-400' : 'text-gray-600'
  const cardBg = isDarkTheme ? 'bg-gray-800' : 'bg-white'
  const cardBorder = isDarkTheme ? 'border-gray-700' : 'border-gray-200'

  const loadStationData = useCallback(async () => {
    try {
      const res = await fetch('/api/stations')
      const data = await res.json()
      setStations(data.stations || [])
    } catch (err) {
      console.error('Failed to load station data:', err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadStationData()

    const channel = (supabase as any)
      .channel('station-status-dashboard')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_items' },
        () => loadStationData()
      )
      .subscribe()

    return () => { channel.unsubscribe() }
  }, [loadStationData])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className={`animate-spin rounded-full h-12 w-12 border-b-2 ${isDarkTheme ? 'border-yellow-400' : 'border-secondary'} mx-auto mb-4`}></div>
          <p className={textSecondary}>Loading station status...</p>
        </div>
      </div>
    )
  }

  const totalPending = stations.reduce((s, st) => s + st.pending, 0)
  const totalPreparing = stations.reduce((s, st) => s + st.preparing, 0)
  const totalReady = stations.reduce((s, st) => s + st.ready, 0)
  const bottleneckCount = stations.filter(s => s.bottleneck).length

  return (
    <div className="space-y-6">
      {/* Summary Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className={`${cardBg} rounded-lg border ${cardBorder} p-4`}>
          <p className={`text-sm ${textSecondary}`}>Total Active Items</p>
          <p className={`text-2xl font-bold ${textPrimary}`}>{totalPending + totalPreparing + totalReady}</p>
        </div>
        <div className={`${cardBg} rounded-lg border ${cardBorder} p-4`}>
          <p className={`text-sm ${textSecondary}`}>Pending</p>
          <p className="text-2xl font-bold text-yellow-500">{totalPending}</p>
        </div>
        <div className={`${cardBg} rounded-lg border ${cardBorder} p-4`}>
          <p className={`text-sm ${textSecondary}`}>Preparing</p>
          <p className="text-2xl font-bold text-blue-500">{totalPreparing}</p>
        </div>
        <div className={`${cardBg} rounded-lg border ${cardBorder} p-4`}>
          <p className={`text-sm ${textSecondary}`}>Ready</p>
          <p className="text-2xl font-bold text-green-500">{totalReady}</p>
        </div>
      </div>

      {/* Bottleneck Alert */}
      {bottleneckCount > 0 && (
        <div className="bg-red-900/20 border border-red-500/40 rounded-lg p-4 flex items-center gap-3">
          <span className="text-2xl">⚠️</span>
          <div>
            <p className="font-bold text-red-400">{bottleneckCount} station{bottleneckCount > 1 ? 's' : ''} experiencing bottleneck</p>
            <p className={`text-sm ${isDarkTheme ? 'text-gray-400' : 'text-gray-600'}`}>
              High pending order volume detected. Consider reallocating staff.
            </p>
          </div>
        </div>
      )}

      {/* Station List */}
      <div>
        <h3 className={`font-bold ${textPrimary} mb-3`}>All Stations</h3>
        {stations.length === 0 ? (
          <p className={textSecondary}>No stations configured yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {stations.map((station) => {
              const total = station.preparing + station.ready
              return (
                <div
                  key={station.id}
                  className={`${cardBg} rounded-lg border ${cardBorder} p-4 flex items-center justify-between`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black ${
                      isDarkTheme ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'
                    }`}>
                      {station.name.charAt(0)}
                    </div>
                    <div>
                      <p className={`font-semibold text-sm ${textPrimary}`}>{station.name}</p>
                      {total > 0 && (
                        <p className={`text-xs ${textSecondary}`}>
                          {total} active item{total !== 1 ? 's' : ''}
                        </p>
                      )}
                      {total === 0 && (
                        <p className="text-xs text-green-500">Idle</p>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-3 text-xs font-semibold">
                    <span className="text-blue-400">
                      Prep: {station.preparing}
                    </span>
                    <span className="text-green-400">
                      Ready: {station.ready}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

const cardShadow = ''