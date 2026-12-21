export type ThemeColors = {
  primary: string
  secondary: string
  accent: string
}

/**
 * Single source of truth for the brand theme colors.
 *
 * NOTE: Previously these were read from localStorage (themeColors). This caused:
 * - duplicated logic across pages
 * - hydration inconsistencies
 * - hard-to-audit UI changes
 *
 * If we want runtime theming later, prefer a server-driven setting (DB) or a
 * cookie-based preference with a provider.
 */
export const THEME_COLORS: ThemeColors = {
  // Customer primary surface color (RESTAURANT olive green)
  primary: '#566B30',
  // Accent/CTA background (RESTAURANT cream)
  secondary: '#F8FCEE',
  // Text/accent (black)
  accent: '#000000',
} as const
