import KDSScreen from '@/components/kds/KDSScreen'

const stationConfig: Record<string, { name: string; subtitle: string }> = {
  'dosa-counter': {
    name: 'Dosa Counter',
    subtitle: 'Dosa Kitchen Display',
  },
  'juice-station': {
    name: 'Juice Station',
    subtitle: 'Beverages Kitchen Display',
  },
  'grill-station': {
    name: 'Grill Station',
    subtitle: 'Grill Kitchen Display',
  },
  'curry-counter': {
    name: 'Curry Counter',
    subtitle: 'Curry Kitchen Display',
  },
  'dessert-counter': {
    name: 'Dessert Counter',
    subtitle: 'Dessert Kitchen Display',
  },
  'tiffin-counter': {
    name: 'Tiffin Counter',
    subtitle: 'Tiffin Kitchen Display',
  },
}

export default async function KDSPage({ params }: { params: Promise<{ station: string }> }) {
  const { station } = await params
  const config = stationConfig[station] || {
    name: 'Kitchen Station',
    subtitle: 'Kitchen Display',
  }

  return (
    <KDSScreen
      stationName={config.name}
      stationSubtitle={config.subtitle}
      restaurantName="RESTAURANT"
      stationSlug={station}
    />
  )
}
