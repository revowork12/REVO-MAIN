'use client'
import Link from 'next/link'
import Image from 'next/image'

export default function CustomerHome() {
  return (
    <div className="min-h-screen flex flex-col justify-center relative overflow-hidden">
      <div className="container mx-auto px-6 py-12 relative z-10">
        {/* Hero Section */}
        <div className="text-center mb-16">
          {/* Main Title - RESTAURANT */}
          <div className="mb-12">
            <h1
              className="text-5xl md:text-7xl lg:text-8xl tracking-wide text-white mb-4"
              style={{ fontFamily: "'DM Serif Display', serif" }}
            >
              RESTAURANT
            </h1>
            <h2 className="text-xl md:text-2xl lg:text-3xl font-bold tracking-[0.3em] mb-6 theme-text-accent uppercase">
              Not just a café, an experience.
            </h2>
            <div className="w-24 h-1 mx-auto rounded-full theme-bg-secondary shadow-md"></div>
          </div>
        </div>

        {/* Featured Image */}
        <div className="mb-12">
          <div className="max-w-3xl mx-auto">
            <div className="relative overflow-hidden rounded-3xl shadow-2xl hover:shadow-3xl transition-all duration-500">
              <div style={{ height: '450px' }}>
                <Image
                  src="/Screenshot 2026-01-25 175302.webp"
                  alt="RESTAURANT"
                  fill
                  className="object-cover hover:scale-105 transition-transform duration-700"
                  style={{ objectPosition: '50% 100%' }}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 80vw, 60vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent"></div>
              </div>
            </div>
          </div>
        </div>

        {/* CTA Button */}
        <div className="text-center">
          <Link
            href="/customer/menu"
            className="inline-block px-12 py-4 rounded-xl font-bold text-xl uppercase tracking-widest transition-all duration-300 hover:scale-105 transform shadow-lg theme-bg-secondary theme-text-primary theme-bg-secondary-hover"
          >
            Order Now
          </Link>
        </div>
      </div>
    </div>
  )
}