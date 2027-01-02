// Fields that hold words a visitor reads, so even one lowercase word in them is content. `name` is
// left out, as form fields use it for their key. `children` stands for a `{'...'}` JSX child.
const CONTENT_NAME =
  /^(?:children|unit|period|suffix|prefix)$|(?:alt|answer|badge|body|caption|content|copy|description|eyebrow|heading|headline|label|message|placeholder|question|quote|subheading|subtitle|summary|tagline|text|title)$/i

const HTTP_METHOD = /^(?:DELETE|GET|HEAD|OPTIONS|PATCH|POST|PUT)$/
const MIME_TYPE =
  /^(?:application|audio|font|image|multipart|text|video)\/[\w.+-]+(?:;.*)?$/
// The `sizes` of an image, or any other media condition
const MEDIA_CONDITION = /^\((?:max|min)-(?:height|width):/
// Two or more CSS lengths, such as a rootMargin. One alone could be a figure, such as `100%`.
const CSS_LENGTHS =
  /^-?[\d.]+(?:%|px|r?em|v[hw])?(?:\s+-?[\d.]+(?:%|px|r?em|v[hw])?)+$/
const CSS_COLOR = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i
const CSS_FUNCTION =
  /^(?:blur|brightness|calc|clamp|cubic-bezier|drop-shadow|hsla?|(?:linear|radial|conic)-gradient|matrix|max|min|minmax|oklch|repeat|rgba?|rotate[XYZ]?|scale[XYZ]?|skew[XY]?|translate(?:3d|[XYZ])?|url|var)\(.*\)$/
// Fields that only exist in a style object, whatever they hold
const STYLE_NAME =
  /^(?:Webkit|Moz|ms)[A-Z]|^(?:border|margin|padding)(?:$|[A-Z])|^(?:boxShadow|textShadow|backdropFilter|fontFamily|fontSize|fontWeight|gridTemplate\w*|letterSpacing|lineHeight|rootMargin|transition|zIndex)$/
// One word in the style of a key, an option or an id: `modal`, `top-right`, `onBlur`
const KEYWORD = /^[a-z][\w-]*$/

const CODE_VALUES = [
  MIME_TYPE,
  MEDIA_CONDITION,
  CSS_LENGTHS,
  CSS_COLOR,
  CSS_FUNCTION,
  KEYWORD,
]

const CLASS_TOKEN = /^-?[a-z][\w\-:/.[\]#%(),]*$/
const UTILITY_CLASS =
  /^(?:[a-z-]+:)*-?(?:bg|border|col|duration|flex|font|gap|grid|[hwz]|inset|items|justify|leading|max-[hw]|min-[hw]|m[blrtxy]?|opacity|p[blrtxy]?|ring|rounded|row|shadow|size|space-[xy]|text|tracking|transition)-[\w[]/

const isClassList = (value: string): boolean => {
  const tokens = value.trim().split(/\s+/)
  return (
    tokens.every((token) => CLASS_TOKEN.test(token)) &&
    tokens.filter((token) => UTILITY_CLASS.test(token)).length * 2 >=
      tokens.length
  )
}

/**
 * Whether a quoted string is a setting rather than copy, judged by its value and by the property or
 * prop that holds it. Changing one of these could break the site while it still builds.
 */
export const isCodeString = (value: string, name?: string): boolean => {
  if (name !== undefined && CONTENT_NAME.test(name)) return false
  return (
    (name === 'method' && HTTP_METHOD.test(value)) ||
    (name !== undefined && STYLE_NAME.test(name)) ||
    CODE_VALUES.some((pattern) => pattern.test(value)) ||
    isClassList(value)
  )
}
