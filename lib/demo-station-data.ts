export interface DemoStation {
  id: string
  name: string
  pending: number
  preparing: number
  ready: number
  bottleneck: boolean
}

export function getDemoStationData(): DemoStation[] {
  const stations: Omit<DemoStation, 'bottleneck'>[] = [
    { id: 'dosa-counter', name: 'Dosa Counter', pending: 2, preparing: 1, ready: 3 },
    { id: 'juice-station', name: 'Juice Station', pending: 0, preparing: 1, ready: 1 },
    { id: 'grill-station', name: 'Grill Station', pending: 0, preparing: 2, ready: 0 },
    { id: 'curry-counter', name: 'Curry Counter', pending: 1, preparing: 0, ready: 1 },
    { id: 'dessert-counter', name: 'Dessert Counter', pending: 0, preparing: 1, ready: 2 },
    { id: 'tiffin-counter', name: 'Tiffin Counter', pending: 0, preparing: 0, ready: 0 },
  ]
  return stations.map(s => ({
    ...s,
    bottleneck: s.pending >= 3,
  }))
}
