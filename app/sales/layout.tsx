import AppBackground from '@/components/ui/AppBackground'

// Sales layout with reusable admin background
export default function SalesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <AppBackground surface="admin">{children}</AppBackground>
}
