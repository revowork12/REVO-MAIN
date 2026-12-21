// Utility functions for consistent date/time formatting across the app

/**
 * Format date and time in Indian format
 * Format: DD/MM/YYYY, hh:mm:ss AM/PM
 * Timezone: IST (Asia/Kolkata)
 */
export function formatDateTimeIST(dateString: string | Date): string {
  const date = new Date(dateString)
  
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  })
}

/**
 * Format only date in Indian format
 * Format: DD/MM/YYYY
 */
export function formatDateIST(dateString: string | Date): string {
  const date = new Date(dateString)
  
  return date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })
}

/**
 * Format only time in 12hr format
 * Format: hh:mm:ss AM/PM
 */
export function formatTimeIST(dateString: string | Date): string {
  const date = new Date(dateString)
  
  return date.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  })
}

/**
 * Format date without seconds
 * Format: DD/MM/YYYY, hh:mm AM/PM
 */
export function formatDateTimeShortIST(dateString: string | Date): string {
  const date = new Date(dateString)
  
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  })
}
