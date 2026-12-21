export interface DemoKDSOrderItem {
  id: string
  name: string
  quantity: number
}

export interface DemoKDSOrder {
  id: string
  orderNumber: number
  orderType: 'DINE IN' | 'TAKE AWAY'
  items: DemoKDSOrderItem[]
  status: 'PENDING' | 'PREPARING' | 'READY'
  createdAt: string
}

const stationOrders: Record<string, DemoKDSOrder[]> = {
  'dosa-counter': [
    {
      id: 'kds-dosa-1',
      orderNumber: 101,
      orderType: 'DINE IN',
      items: [
        { id: 'di-1', name: 'Masala Dosa', quantity: 2 },
        { id: 'di-2', name: 'Plain Dosa', quantity: 1 },
      ],
      status: 'PENDING',
      createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    },
    {
      id: 'kds-dosa-2',
      orderNumber: 102,
      orderType: 'TAKE AWAY',
      items: [
        { id: 'di-3', name: 'Ghee Podi Masala Dosa', quantity: 1 },
        { id: 'di-4', name: 'Rava Dosa', quantity: 1 },
      ],
      status: 'PREPARING',
      createdAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
    },
    {
      id: 'kds-dosa-3',
      orderNumber: 103,
      orderType: 'DINE IN',
      items: [
        { id: 'di-5', name: 'Ghee Dosa', quantity: 3 },
      ],
      status: 'PENDING',
      createdAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    },
    {
      id: 'kds-dosa-4',
      orderNumber: 104,
      orderType: 'DINE IN',
      items: [
        { id: 'di-6', name: 'Paper Dosa', quantity: 1 },
        { id: 'di-7', name: 'Set Dosa', quantity: 2 },
      ],
      status: 'PENDING',
      createdAt: new Date(Date.now() - 1 * 60 * 1000).toISOString(),
    },
    {
      id: 'kds-dosa-5',
      orderNumber: 105,
      orderType: 'TAKE AWAY',
      items: [
        { id: 'di-8', name: 'Onion Dosa', quantity: 1 },
      ],
      status: 'READY',
      createdAt: new Date(Date.now() - 25 * 60 * 1000).toISOString(),
    },
  ],
  'juice-station': [
    {
      id: 'kds-juice-1',
      orderNumber: 106,
      orderType: 'DINE IN',
      items: [
        { id: 'ji-1', name: 'Fresh Lime Soda', quantity: 2 },
        { id: 'ji-2', name: 'Watermelon Juice', quantity: 1 },
      ],
      status: 'PREPARING',
      createdAt: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
    },
  ],
  'grill-station': [
    {
      id: 'kds-grill-1',
      orderNumber: 107,
      orderType: 'DINE IN',
      items: [
        { id: 'gi-1', name: 'Mushroom Pepper Fry', quantity: 1 },
        { id: 'gi-2', name: 'Paneer Tikka', quantity: 1 },
      ],
      status: 'PENDING',
      createdAt: new Date(Date.now() - 3 * 60 * 1000).toISOString(),
    },
  ],
  'curry-counter': [],
  'dessert-counter': [
    {
      id: 'kds-dessert-1',
      orderNumber: 108,
      orderType: 'DINE IN',
      items: [
        { id: 'de-1', name: 'Ice Cream', quantity: 2 },
      ],
      status: 'READY',
      createdAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    },
  ],
  'tiffin-counter': [],
}

export function getDemoKDSOrders(stationSlug: string): DemoKDSOrder[] {
  return stationOrders[stationSlug] || []
}
