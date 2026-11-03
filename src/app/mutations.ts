import { registerHabitMutations } from '../features/habits/api'
import { registerTaskMutations } from '../features/tasks/api'
import { queryClient } from '../lib/queryClient'

// Must run before the persisted cache is restored so paused offline mutations know how to resume.
registerHabitMutations(queryClient)
registerTaskMutations(queryClient)
