// Site content comes from the business's own pages, so every URL and color is untrusted

type BrandColors = {
  readonly primary: string
  readonly secondary?: string | null
  readonly accent?: string | null
  readonly background?: string | null
  readonly text?: string | null
}

type BrandColorSwatch = { name: string; value: string }

const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const FUNCTION_COLOR = /^(?:rgb|hsl)a?\([\d\s.,%/+-]+\)$/i
const NAMED_COLOR = /^[a-z]{3,20}$/i

// Only plain colors reach a style attribute: no url(), var() or anything else CSS evaluates
export const isSafeCssColor = (value: string): boolean => {
  const color = value.trim()
  return HEX_COLOR.test(color) || FUNCTION_COLOR.test(color) || NAMED_COLOR.test(color)
}

// http(s) only, so a javascript: or data: URL never becomes a link or image source
export const toHttpUrl = (value: string | null | undefined): string | null => {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

const COLOR_NAMES = ['primary', 'secondary', 'accent', 'background', 'text'] as const

export const getBrandColorSwatches = (
  colors: BrandColors | null | undefined
): BrandColorSwatch[] =>
  colors
    ? COLOR_NAMES.flatMap((name) => {
        const value = colors[name]?.trim()
        return value && isSafeCssColor(value) ? [{ name, value }] : []
      })
    : []
