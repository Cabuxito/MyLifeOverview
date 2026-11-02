import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Workout, WorkoutSet } from './api'
import { ExerciseBlock } from './ExerciseBlock'

const { saveSet, deleteSet } = vi.hoisted(() => ({ saveSet: vi.fn(), deleteSet: vi.fn() }))
vi.mock('./api', () => ({
  useSaveSet: () => ({ mutate: saveSet }),
  useDeleteSet: () => ({ mutate: deleteSet }),
}))

const workout = (id: string, day: number, ended: boolean): Workout => ({
  id,
  user_id: 'u',
  routine_id: null,
  name: 'Pecho',
  exercise_ids: ['bench'],
  started_at: `2026-10-${day}T18:00:00.000Z`,
  ended_at: ended ? `2026-10-${day}T19:00:00.000Z` : null,
  notes: null,
  created_at: `2026-10-${day}T18:00:00.000Z`,
})
const set = (workout_id: string, set_no: number, reps: number, weight_kg: number): WorkoutSet => ({
  id: `${workout_id}-${set_no}`,
  workout_id,
  exercise_id: 'bench',
  set_no,
  reps,
  weight_kg,
})

const previous = workout('prev', 10, true)
const current = workout('now', 20, false)
const byId = new Map([previous, current].map((w) => [w.id, w]))
const bench = { id: 'bench', name: 'Press banca', muscle_group: 'pecho' }

describe('ExerciseBlock', () => {
  beforeEach(() => {
    saveSet.mockReset()
    deleteSet.mockReset()
  })

  it('pre-fills the next set from the last session and shows it', () => {
    render(
      <ExerciseBlock
        workout={current}
        exercise={bench}
        allSets={[set('prev', 1, 8, 80), set('prev', 2, 6, 82.5)]}
        workoutsById={byId}
        onSetLogged={() => {}}
      />,
    )
    expect(screen.getByText(/Última vez 80×8 · 82,5×6 kg/)).toBeInTheDocument()
    expect(screen.getByLabelText('kg')).toHaveValue('80')
    expect(screen.getByLabelText('reps')).toHaveValue('8')
  })

  it('logs the next set number and reports a new record with the rest time', async () => {
    const onSetLogged = vi.fn()
    render(
      <ExerciseBlock
        workout={current}
        exercise={bench}
        target={{ exercise_id: 'bench', sets: 3, reps: 8, rest_seconds: 120 }}
        allSets={[set('prev', 1, 8, 80), set('now', 1, 8, 80)]}
        workoutsById={byId}
        onSetLogged={onSetLogged}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Más kg' }))
    await userEvent.click(screen.getByRole('button', { name: 'Registrar serie 2' }))

    expect(saveSet).toHaveBeenCalledWith(
      expect.objectContaining({ workout_id: 'now', exercise_id: 'bench', set_no: 2, reps: 8, weight_kg: 82.5 }),
    )
    expect(onSetLogged).toHaveBeenCalledWith(120, true)
  })

  it('pre-fills reps from the set just logged when there is no routine target', () => {
    render(
      <ExerciseBlock
        workout={current}
        exercise={bench}
        allSets={[set('prev', 1, 10, 70), set('prev', 2, 10, 70), set('now', 1, 8, 60)]}
        workoutsById={byId}
        onSetLogged={() => {}}
      />,
    )
    expect(screen.getByLabelText('kg')).toHaveValue('60')
    expect(screen.getByLabelText('reps')).toHaveValue('8')
  })

  it('does not call it a record on the first ever session', async () => {
    const onSetLogged = vi.fn()
    render(<ExerciseBlock workout={current} exercise={bench} allSets={[]} workoutsById={byId} onSetLogged={onSetLogged} />)
    expect(screen.getByText('Primera vez: marca tu referencia')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Registrar serie 1' }))
    expect(onSetLogged).toHaveBeenCalledWith(90, false)
  })
})
