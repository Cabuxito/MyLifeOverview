import { describe, expect, it } from 'vitest'
import { formatDue, groupTasks, todaysTasks, type TaskLike } from './taskLogic'

const TODAY = '2026-11-02'

const task = (id: string, extra: Partial<TaskLike> = {}): TaskLike => ({
  id,
  due_date: null,
  priority: 2,
  done_at: null,
  created_at: '2026-10-01T10:00:00Z',
  ...extra,
})

describe('groupTasks', () => {
  it('splits tasks by due date and completion', () => {
    const g = groupTasks(
      [
        task('late', { due_date: '2026-10-30' }),
        task('today', { due_date: TODAY }),
        task('soon', { due_date: '2026-11-05' }),
        task('whenever'),
        task('finished', { due_date: TODAY, done_at: '2026-11-02T09:00:00Z' }),
      ],
      TODAY,
    )
    expect(g.overdue.map((t) => t.id)).toEqual(['late'])
    expect(g.today.map((t) => t.id)).toEqual(['today'])
    expect(g.upcoming.map((t) => t.id)).toEqual(['soon'])
    expect(g.someday.map((t) => t.id)).toEqual(['whenever'])
    expect(g.done.map((t) => t.id)).toEqual(['finished'])
  })

  it('orders by date, then higher priority, then creation', () => {
    const g = groupTasks(
      [
        task('low', { due_date: TODAY, priority: 1 }),
        task('high', { due_date: TODAY, priority: 3 }),
        task('high-older', { due_date: TODAY, priority: 3, created_at: '2026-09-01T00:00:00Z' }),
      ],
      TODAY,
    )
    expect(g.today.map((t) => t.id)).toEqual(['high-older', 'high', 'low'])
  })

  it('lists the most recently completed first', () => {
    const g = groupTasks(
      [task('a', { done_at: '2026-11-01T10:00:00Z' }), task('b', { done_at: '2026-11-02T10:00:00Z' })],
      TODAY,
    )
    expect(g.done.map((t) => t.id)).toEqual(['b', 'a'])
  })
})

describe('todaysTasks', () => {
  it('includes overdue and today, and tasks finished today', () => {
    const { open, doneToday } = todaysTasks(
      [
        task('late', { due_date: '2026-10-30' }),
        task('today', { due_date: TODAY }),
        task('soon', { due_date: '2026-11-05' }),
        task('done-now', { done_at: new Date(2026, 10, 2, 12).toISOString() }),
        task('done-before', { done_at: new Date(2026, 9, 30, 12).toISOString() }),
      ],
      TODAY,
    )
    expect(open.map((t) => t.id)).toEqual(['late', 'today'])
    expect(doneToday.map((t) => t.id)).toEqual(['done-now'])
  })
})

describe('formatDue', () => {
  it('uses relative words near today', () => {
    expect(formatDue(TODAY, TODAY)).toBe('Hoy')
    expect(formatDue('2026-11-03', TODAY)).toBe('Mañana')
    expect(formatDue('2026-11-01', TODAY)).toBe('Ayer')
  })

  it('falls back to a short Spanish date', () => {
    expect(formatDue('2026-11-06', TODAY)).toBe('vie 6 nov')
    expect(formatDue('2027-01-15', TODAY)).toBe('15 ene 2027')
  })
})
