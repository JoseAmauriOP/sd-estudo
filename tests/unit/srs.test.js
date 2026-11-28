import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDays, daysUntilExam, nextReview, today, toISO, EXAM_DATE, LAST_REVIEW_DATE } from '../../src/lib/srs'

// Datas sempre construídas no horário local, ao meio-dia, para não depender do fuso
const at = (y, m, d) => vi.setSystemTime(new Date(y, m - 1, d, 12, 0, 0))

describe('srs (repetição espaçada)', () => {
  afterEach(() => vi.useRealTimers())

  it('toISO formata com zeros à esquerda e usa o dia local', () => {
    expect(toISO(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('addDays atravessa fim de mês e de ano', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('intervalos: errei → 1 dia, parcial → 2, acertei → 4', () => {
    vi.useFakeTimers(); at(2026, 11, 28)
    expect(nextReview('errei')).toEqual({ box: 1, due_date: '2026-11-29' })
    expect(nextReview('parcial')).toEqual({ box: 2, due_date: '2026-11-30' })
    expect(nextReview('acertei')).toEqual({ box: 3, due_date: '2026-12-02' })
  })

  it('nunca agenda depois da véspera da prova', () => {
    vi.useFakeTimers(); at(2026, 12, 4)
    expect(nextReview('acertei').due_date).toBe(LAST_REVIEW_DATE) // 08/12 viraria 06/12
    expect(nextReview('parcial').due_date).toBe(LAST_REVIEW_DATE) // 06/12 exato
    expect(nextReview('errei').due_date).toBe('2026-12-05')
  })

  it('na véspera ou depois, as revisões continuam no dia seguinte (sem travar)', () => {
    vi.useFakeTimers(); at(2026, 12, 6)
    expect(nextReview('acertei').due_date).toBe('2026-12-10')
    expect(nextReview('errei').due_date).toBe('2026-12-07')
  })

  it('daysUntilExam conta dias inteiros até a P2', () => {
    vi.useFakeTimers()
    at(2026, 11, 28); expect(daysUntilExam()).toBe(9)
    at(2026, 12, 6); expect(daysUntilExam()).toBe(1)
    at(2026, 12, 7); expect(daysUntilExam()).toBe(0)
    at(2026, 12, 8); expect(daysUntilExam()).toBe(-1)
  })

  it('constantes coerentes: véspera é um dia antes da prova', () => {
    expect(addDays(EXAM_DATE, -1)).toBe(LAST_REVIEW_DATE)
  })

  it('today() acompanha o relógio', () => {
    vi.useFakeTimers(); at(2026, 12, 1)
    expect(today()).toBe('2026-12-01')
  })
})
