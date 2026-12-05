import { describe, it, expect } from 'vitest'
import { governorateName } from './governorates'

describe('governorateName', () => {
  it('names a governorate from its ISO code, with or without the EG- prefix', () => {
    expect(governorateName('EG-DT')).toBe('Damietta')
    expect(governorateName('DT', 'ar')).toBe('دمياط')
    expect(governorateName('EG-XX')).toBe('EG-XX')
    expect(governorateName(null)).toBe('—')
  })
})
