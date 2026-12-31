'use client'

import { SignInButton, SignOutButton, useUser } from '@clerk/nextjs'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { GLYPHS_PASSED_HEADER_EVENT } from '@/components/atoms'
import { BRAND_NAME, LOGO_PATH } from '@/constants'

export type NavItem = { label: string; href: string; shortLabel?: string }

type SiteHeaderProps = {
  menuItems: NavItem[]
  isDashboard?: boolean
  isNavPending?: boolean
}

export const SiteHeader = ({
  menuItems,
  isDashboard = false,
  isNavPending = false,
}: SiteHeaderProps) => {
  const [scrollY, setScrollY] = useState(0)
  const [hasGlyphsPassed, setHasGlyphsPassed] = useState(false)
  const [activeItem, setActiveItem] = useState<string>('home')
  const setScrollYRef = useRef(setScrollY)
  const setActiveItemRef = useRef(setActiveItem)
  const pathname = usePathname()
  const { user, isLoaded } = useUser()

  // Determine if header should fade based on route
  const shouldFade = pathname === '/'

  useEffect(() => {
    // Check initial scroll position on mount
    const initialScrollY = window.scrollY
    setScrollYRef.current(initialScrollY)

    const handleScroll = () => {
      setScrollYRef.current(window.scrollY)
    }

    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    const handleGlyphsPassed = (): void => setHasGlyphsPassed(true)

    window.addEventListener(GLYPHS_PASSED_HEADER_EVENT, handleGlyphsPassed)
    return () =>
      window.removeEventListener(GLYPHS_PASSED_HEADER_EVENT, handleGlyphsPassed)
  }, [])

  // Handle route-based highlighting
  useEffect(() => {
    // Find the current item based on pathname
    const currentItem = menuItems.find((item) => {
      // For dashboard routes, use more specific matching
      if (isDashboard) {
        const matchingItems = menuItems.filter((menuItem) =>
          pathname.startsWith(menuItem.href)
        )
        if (matchingItems.length > 0) {
          const mostSpecific = matchingItems.reduce((a, b) =>
            a.href.length > b.href.length ? a : b
          )
          return item.href === mostSpecific.href
        }
      }

      // For public routes, check exact match first
      if (pathname === item.href) return true

      // For public routes, be more specific about matching
      if (pathname !== '/' && item.href === '/') {
        return false
      }

      // Only match if the pathname starts with the item href
      return pathname.startsWith(item.href)
    })

    if (currentItem) {
      setActiveItemRef.current(currentItem.label.toLowerCase())
    }
  }, [pathname, menuItems, isDashboard])

  // Scroll-based highlighting for sections
  useEffect(() => {
    const onScroll = () => {
      // Only process scroll highlighting when on root route
      const isRootRoute =
        pathname === '/' || pathname.endsWith('/en') || pathname.endsWith('/fr')
      if (!isRootRoute) return

      // Check each section for scroll-based highlighting
      const sections = [
        { label: 'home', id: 'home' },
        { label: 'portfolio', id: 'portfolio' },
        { label: 'contact', id: 'contact' },
      ]

      for (const section of sections) {
        const element = document.getElementById(section.id)
        if (!element) continue

        const rect = element.getBoundingClientRect()
        // Check if section is in view (top of section is above viewport center, bottom is below)
        if (
          rect.top <= window.innerHeight / 2 &&
          rect.bottom >= window.innerHeight / 2
        ) {
          setActiveItemRef.current(section.label)
          break
        }
      }
    }

    // Add scroll listener
    window.addEventListener('scroll', onScroll, { passive: true })

    // Also check on mount
    onScroll()

    return () => window.removeEventListener('scroll', onScroll)
  }, [pathname])

  // Handle hash changes from navigation
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash
      if (hash) {
        // Map hash to label
        const hashToLabel: Record<string, string> = {
          '#portfolio': 'portfolio',
          '#contact': 'contact',
        }

        const label = hashToLabel[hash]
        if (label) {
          setActiveItemRef.current(label)
        }
      }
    }

    // Check initial hash
    handleHashChange()

    // Listen for hash changes
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  // Header animation on the landing page: drops in as the first glyphs fall past it, or follows
  // the scroll if the visitor gets there first. Signed-in users always see the header.
  const fadeStart = 50 // Start fading in at 50px scroll
  const fadeEnd = 225 // Fully visible at 150px scroll
  const fadeProgress = Math.max(
    0,
    Math.min(1, (scrollY - fadeStart) / (fadeEnd - fadeStart))
  )
  const isAlwaysVisible = !shouldFade || hasGlyphsPassed || (isLoaded && user)
  const visibility = isAlwaysVisible ? 1 : fadeProgress

  // Generate the actual navigation items with custom route logic
  const renderMenuItems = () => {
    return menuItems.map((item) => {
      let href = item.href
      const isActive = activeItem === item.label.toLowerCase()

      // Custom route logic for PORTFOLIO
      if (item.label === 'PORTFOLIO') {
        const isRootRoute =
          pathname === '/' ||
          pathname.endsWith('/en') ||
          pathname.endsWith('/fr')
        href = isRootRoute ? '/#portfolio' : '/projects'
      }

      return (
        <Link
          key={item.label}
          href={href}
          className={`header-nav-link font-mono whitespace-nowrap transition-colors hover:text-green-400 ${
            isActive ? 'text-green-400' : 'text-green-300 opacity-40'
          }`}
        >
          {item.shortLabel ? (
            <>
              <span aria-hidden='true' className='md:hidden'>
                {item.shortLabel}
              </span>
              <span className='sr-only md:not-sr-only'>{item.label}</span>
            </>
          ) : (
            item.label
          )}
        </Link>
      )
    })
  }

  // Render the right section based on context
  const renderRightSection = () => {
    if (isDashboard) {
      // Dashboard right section (ONLINE status with Sign Out)
      return (
        <div className='group relative'>
          <div className='flex cursor-pointer items-center space-x-2 transition-opacity hover:opacity-80'>
            <div className='size-2 animate-pulse rounded-full bg-green-400' />
            <span className='header-status font-mono text-green-400'>
              ONLINE
            </span>
          </div>

          {/* Dropdown menu */}
          <div className='pointer-events-none absolute top-full right-0 z-50 min-w-32 pt-2 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100'>
            <div className='rounded-lg border border-green-400/20 bg-black/90 py-2 shadow-lg backdrop-blur-sm'>
              <SignOutButton>
                <button
                  type='button'
                  className='block w-full px-4 py-2 text-right font-mono text-sm text-yellow-300 transition-colors hover:bg-yellow-300/20 hover:text-yellow-400'
                >
                  Sign Out
                </button>
              </SignOutButton>
            </div>
          </div>
        </div>
      )
    } else {
      // Public site right section (GUEST/ONLINE status with dropdown)
      return (
        <div className='group relative'>
          <div className='flex cursor-pointer items-center space-x-2 transition-opacity hover:opacity-80'>
            <div
              className={`size-2 rounded-full ${
                isLoaded && user
                  ? 'animate-pulse bg-green-400'
                  : 'bg-yellow-300'
              }`}
            />
            <span
              className={`header-status font-mono ${
                isLoaded && user ? 'text-green-400' : 'text-yellow-300'
              }`}
            >
              {isLoaded && user ? 'ONLINE' : 'GUEST'}
            </span>
          </div>

          {/* Dropdown menu */}
          <div className='pointer-events-none absolute top-full right-0 z-50 min-w-32 pt-2 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100'>
            <div className='rounded-lg border border-green-400/20 bg-black/90 py-2 shadow-lg backdrop-blur-sm'>
              {isLoaded && user ? (
                <>
                  <Link
                    href='/dashboard'
                    className='block px-4 py-2 text-right font-mono text-sm text-green-300 transition-colors hover:bg-green-400/10 hover:text-green-400'
                  >
                    Dashboard
                  </Link>
                  <SignOutButton>
                    <button
                      type='button'
                      className='block w-full px-4 py-2 text-right font-mono text-sm text-yellow-300 transition-colors hover:bg-yellow-300/20 hover:text-yellow-400'
                    >
                      Sign Out
                    </button>
                  </SignOutButton>
                </>
              ) : (
                <SignInButton mode='modal'>
                  <button
                    type='button'
                    className='block w-full px-4 py-2 text-right font-mono text-sm text-green-300 transition-colors hover:bg-green-400/10 hover:text-green-400'
                  >
                    Sign In
                  </button>
                </SignInButton>
              )}
            </div>
          </div>
        </div>
      )
    }
  }

  return (
    <header
      className='fixed inset-x-0 top-0 z-50 border-b border-green-400/20 bg-black/80 backdrop-blur-sm transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none'
      style={{
        opacity: visibility,
        transform: `translateY(${(visibility - 1) * 100}%)`,
      }}
    >
      <div className='container mx-auto flex items-center justify-between gap-3 p-4'>
        {/* Logo */}
        <div className='flex shrink-0 items-center'>
          <Link href='/'>
            <Image
              src={LOGO_PATH}
              alt={`${BRAND_NAME} Logo`}
              width={32}
              height={32}
              className='h-8 w-auto transition-opacity duration-300 hover:opacity-80 sm:h-10'
              priority
            />
          </Link>
        </div>

        {/* Navigation: flows between logo and status on mobile so it never overlaps them, centered on the page from md up */}
        <nav
          className={`flex min-w-0 flex-1 items-center justify-center gap-2.5 transition-opacity duration-200 sm:gap-4 md:absolute md:left-1/2 md:flex-none md:-translate-x-1/2 md:gap-8 ${
            isNavPending ? 'opacity-0' : 'opacity-100'
          }`}
          aria-busy={isNavPending}
        >
          {renderMenuItems()}
        </nav>

        {/* Right Section - Status indicator and auth */}
        <div className='flex shrink-0 items-center'>{renderRightSection()}</div>
      </div>
    </header>
  )
}
