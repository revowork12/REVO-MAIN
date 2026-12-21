import AppBackground from '@/components/ui/AppBackground'

export default function WaiterLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <AppBackground surface="admin">{children}</AppBackground>
}
