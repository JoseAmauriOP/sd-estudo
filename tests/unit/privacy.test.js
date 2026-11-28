import { describe, expect, it } from 'vitest'
import { MIN_PUBLICO, visibleScore } from '../../src/lib/privacy'

describe('privacidade do desempenho', () => {
  it('limite público é 60%', () => expect(MIN_PUBLICO).toBe(60))

  it.each([
    [null, false, null], [null, true, null],
    [0, false, null], [59, false, null], [60, false, 60], [100, false, 100],
    [0, true, 0], [59, true, 59],
  ])('real=%s, é meu=%s → mostra %s', (real, mine, expected) => {
    expect(visibleScore(real, mine)).toBe(expected)
  })
})
