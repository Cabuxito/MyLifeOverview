import { registerFinanceMutations } from '../features/finance/api'
import { registerHabitMutations } from '../features/habits/api'
import { registerGymMutations } from '../features/gym/api'
import { registerHealthMutations } from '../features/health/api'
import { registerMailMutations } from '../features/mail/api'
import { registerMealMutations } from '../features/meals/api'
import { registerReminderMutations } from '../features/reminders/api'
import { registerTaskMutations } from '../features/tasks/api'
import { queryClient } from '../lib/queryClient'

// Must run before the persisted cache is restored so paused offline mutations know how to resume.
registerHabitMutations(queryClient)
registerTaskMutations(queryClient)
registerGymMutations(queryClient)
registerHealthMutations(queryClient)
registerReminderMutations(queryClient)
registerFinanceMutations(queryClient)
registerMailMutations(queryClient)
registerMealMutations(queryClient)
