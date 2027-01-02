import { describe, expect, it } from 'vitest'

import { isCodeString } from './codeStrings'
import { indexSourceFile } from './indexSourceFile'

describe('isCodeString', () => {
  it.each([
    ['POST', 'method'],
    ['application/json', 'Content-Type'],
    ['(max-width: 640px) 100vw, 33vw', 'sizes'],
    ['-30% 0px -60% 0px', 'rootMargin'],
    ['rgba(0, 0, 0, 0.7)', 'background'],
    ['#fff', 'color'],
    ['50%', 'borderRadius'],
    ['modal', 'mode'],
    ['top-right', 'position'],
    ['why-choose-us', undefined],
    ['bg-gray-100 text-gray-600', 'draft'],
    ['hover:bg-white/10 flex items-center', 'base'],
  ])('takes %j in %s for code', (value, name) => {
    expect(isCodeString(value, name)).toBe(true)
  })

  it.each([
    ['fast', 'title'],
    ['month', 'unit'],
    ['services', 'label'],
    ['hello', 'children'],
    ['Manager', 'position'],
    ['Brenda D.', 'name'],
    ['deck staining', 'name'],
    ['year-round yard care', undefined],
    ['100%', 'value'],
    ['757-555-0100', 'phone'],
    ['hello@example.com', 'email'],
    ['#1 in Hampton Roads', 'claim'],
  ])('takes %j in %s for copy', (value, name) => {
    expect(isCodeString(value, name)).toBe(false)
  })
})

describe('indexSourceFile', () => {
  it('offers copy but not the settings around it', () => {
    const content = `
      const SIZES = { sm: 'px-4 py-2 text-sm' }
      const TABS = ['services', 'contact']
      const save = () => fetch('/api', { method: 'PUT' })
      const PHOTO = { photoAlt: 'A lawn', photoStyle: { objectFit: 'cover' } }
      export const Page = () => (
        <Button size='lg' type='submit' title='Send it'>
          send {'now'}
        </Button>
      )
    `
    const { slots } = indexSourceFile({ path: 'src/app/page.tsx', content })

    expect(slots.map(({ value }) => value)).toEqual([
      'A lawn',
      'Send it',
      'send',
      'now',
    ])
  })
})
