import { NextRequest, NextResponse } from 'next/server'

export async function GET() {
  let enabled = false
  try {
    await import('@/lib/dev-auth')
    enabled = true
  } catch {}
  return NextResponse.json({ enabled })
}

export async function POST(req: NextRequest) {
  try {
    try {
      await import('@/lib/dev-auth')
    } catch {
      return NextResponse.json({ error: 'Dev auth not available' }, { status: 404 })
    }

    const text = await req.text()
    let body
    try {
      body = JSON.parse(text)
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
    }

    const { email, password } = body

    if (email !== 'admin@restaurant.com' || password !== 'admin123') {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 })
    }

    return NextResponse.json({
      user: { id: 'dev-user', email: 'admin@restaurant.com' },
      session: { access_token: 'dev-token', refresh_token: 'dev-refresh' },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}
