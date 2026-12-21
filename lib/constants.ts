// Shared constants for the café application

export interface MenuItem {
  id: number
  item_name: string
  price: number
  description: string
}

// Note: All menu items are now fetched from Supabase database.
// These arrays are kept empty for backwards compatibility if any legacy code references them.
export const NON_VEG_ITEMS: MenuItem[] = []
export const VEG_ITEMS: MenuItem[] = []
export const MENU_ITEMS: MenuItem[] = []

export type Quantities = Record<number, number>