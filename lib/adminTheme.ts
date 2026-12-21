export type AdminTheme = {
  isDark: boolean
  bgColor: string
  headerBg: string
  headerBorder: string
  textPrimary: string
  textSecondary: string
  cardBg: string
  cardBorder: string
  cardHover: string
  cardShadow: string
}

/**
 * Shared admin theme classes used across /dashboard and /sales.
 *
 * Goal: remove duplicated `isDarkTheme ? ... : ...` blocks while keeping UI identical.
 */
export function getAdminTheme(isDarkTheme: boolean): AdminTheme {
  return {
    isDark: isDarkTheme,
    bgColor: isDarkTheme ? 'bg-gray-900' : 'bg-gray-50',
    headerBg: isDarkTheme
      ? 'bg-gradient-to-r from-gray-800 via-gray-900 to-gray-800'
      : 'bg-gradient-to-r from-white via-gray-50 to-white',
    headerBorder: isDarkTheme ? 'border-secondary/20' : 'border-gray-200',
    textPrimary: isDarkTheme ? 'text-white' : 'text-gray-900',
    textSecondary: isDarkTheme ? 'text-gray-400' : 'text-gray-600',
    cardBg: isDarkTheme ? 'bg-gray-800' : 'bg-white',
    cardBorder: isDarkTheme ? 'border-gray-700' : 'border-gray-200',
    cardHover: isDarkTheme ? 'hover:bg-gray-750' : 'hover:bg-gray-50',
    cardShadow: isDarkTheme ? '' : 'shadow-md',
  }
}
