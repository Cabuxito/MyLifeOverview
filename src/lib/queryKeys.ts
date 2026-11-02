export const queryKeys = {
  profile: ['profile'] as const,
  habits: ['habits'] as const,
  habitLogs: ['habit-logs'] as const,
  tasks: ['tasks'] as const,
  exercises: ['exercises'] as const,
  routines: ['routines'] as const,
  workouts: ['workouts'] as const,
  workoutSets: ['workout-sets'] as const,
  healthLogs: ['health-logs'] as const,
  reminders: ['reminders'] as const,
}

export const mutationKeys = {
  setHabitCount: ['habit-logs', 'set-count'] as const,
  saveHabit: ['habits', 'save'] as const,
  addTask: ['tasks', 'add'] as const,
  updateTask: ['tasks', 'update'] as const,
  deleteTask: ['tasks', 'delete'] as const,
  addExercise: ['exercises', 'add'] as const,
  saveRoutine: ['routines', 'save'] as const,
  saveWorkout: ['workouts', 'save'] as const,
  deleteWorkout: ['workouts', 'delete'] as const,
  saveSet: ['workout-sets', 'save'] as const,
  deleteSet: ['workout-sets', 'delete'] as const,
  saveCheckIn: ['health-logs', 'save'] as const,
  saveReminder: ['reminders', 'save'] as const,
  deleteReminder: ['reminders', 'delete'] as const,
}
