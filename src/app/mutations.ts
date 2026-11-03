import { registerHabitMutations } from '../features/habits/api'
import { registerGymMutations } from '../features/gym/api'
import { registerHealthMutations } from '../features/health/api'
import { registerTaskMutations } from '../features/tasks/api'
import { queryClient } from '../lib/queryClient'

// Must run before the persisted cache is restored so paused offline mutations know how to resume.
registerHabitMutations(queryClient)
registerTaskMutations(queryClient)
registerGymMutations(queryClient)
registerHealthMutations(queryClient)
