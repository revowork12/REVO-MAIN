import { redirect } from 'next/navigation'

export default function HomePage() {
  // Server-side redirect for immediate redirection
  redirect('/customer/home')
}