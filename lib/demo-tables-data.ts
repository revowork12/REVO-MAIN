// Delete this file to revert to live table occupancy from active dine-in orders
export function getDemoTables() {
  return Array.from({ length: 10 }, (_, i) => {
    const num = i + 1
    const demoOccupied: Record<number, string> = { 1: '104', 3: '107', 5: '102', 8: '110' }
    const orderNum = demoOccupied[num]
    return {
      num,
      occupied: !!orderNum,
      order: orderNum ? { order_number: orderNum } : null,
    }
  })
}
