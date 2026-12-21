import AppBackground from '@/components/ui/AppBackground'

// Dashboard layout with reusable admin background
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <AppBackground surface="admin">{children}</AppBackground>
}
