export const queryKeys = {
  profile: ['profile'] as const,
  habits: ['habits'] as const,
  habitLogs: ['habit-logs'] as const,
  tasks: ['tasks'] as const,
}

export const mutationKeys = {
  setHabitCount: ['habit-logs', 'set-count'] as const,
  saveHabit: ['habits', 'save'] as const,
  addTask: ['tasks', 'add'] as const,
  updateTask: ['tasks', 'update'] as const,
  deleteTask: ['tasks', 'delete'] as const,
}
