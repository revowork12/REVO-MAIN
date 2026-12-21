'use client'

import { useEffect } from 'react'

interface ToastProps {
  message: string
  type: 'success' | 'error' | 'info'
  onClose: () => void
  duration?: number
}

export default function Toast({ message, type, onClose, duration = 3000 }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose()
    }, duration)

    return () => clearTimeout(timer)
  }, [duration, onClose])

  const bgColor = type === 'success' 
    ? 'bg-green-500' 
    : type === 'error' 
    ? 'bg-red-500' 
    : 'bg-blue-500'

  const icon = type === 'success' 
    ? '✅' 
    : type === 'error' 
    ? '❌' 
    : 'ℹ️'

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 pointer-events-none">
      <div className={`${bgColor} text-white px-8 py-4 rounded-lg shadow-2xl pointer-events-auto animate-bounce-in flex items-center gap-3 max-w-md`}>
        <span className="text-2xl">{icon}</span>
        <p className="text-lg font-medium">{message}</p>
      </div>
    </div>
  )
}
