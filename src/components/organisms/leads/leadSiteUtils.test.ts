import { describe, expect, it } from 'vitest'

import { getBrandColorSwatches, isSafeCssColor, toHttpUrl } from './leadSiteUtils'

describe('isSafeCssColor', () => {
  it.each(['#fff', '#0044aa', '#0044aacc', 'rgb(0, 68, 170)', 'hsla(210 100% 33% / 0.5)', 'navy'])(
    'accepts %s',
    (value) => {
      expect(isSafeCssColor(value)).toBe(true)
    }
  )

  it.each(['url(https://x.example.com/a.png)', 'var(--brand)', 'red; background: url(x)', '#12', ''])(
    'rejects %s',
    (value) => {
      expect(isSafeCssColor(value)).toBe(false)
    }
  )
})

describe('toHttpUrl', () => {
  it('keeps http and https URLs', () => {
    expect(toHttpUrl('https://facebook.com/alpha')).toBe('https://facebook.com/alpha')
  })

  it.each(['javascript:alert(1)', 'data:image/svg+xml,<svg/>', 'not a url', null, undefined])(
    'drops %s',
    (value) => {
      expect(toHttpUrl(value)).toBeNull()
    }
  )
})

describe('getBrandColorSwatches', () => {
  it('lists the safe colors in a fixed order', () => {
    expect(
      getBrandColorSwatches({
        accent: '#ffcc00',
        primary: '#0044aa',
        text: 'url(x)',
        background: null,
      })
    ).toEqual([
      { name: 'primary', value: '#0044aa' },
      { name: 'accent', value: '#ffcc00' },
    ])
  })

  it('returns nothing without colors', () => {
    expect(getBrandColorSwatches(null)).toEqual([])
  })
})
