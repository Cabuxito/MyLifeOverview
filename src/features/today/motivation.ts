import { differenceInCalendarDays, startOfYear } from 'date-fns'

const PHRASES = [
  'No tiene que ser perfecto, tiene que ser hoy.',
  'Un día más de racha vale más que un plan perfecto.',
  'Lo que haces cada día pesa más que lo que haces de vez en cuando.',
  'Empieza pequeño. Termina orgulloso.',
  'Tu yo de dentro de un año te está mirando. Dale motivos.',
  'La motivación arranca el motor; el hábito lo mantiene encendido.',
  'Cada serie cuenta, aunque nadie la vea.',
  'Hoy no hace falta ganar. Solo no rendirse.',
  'Duerme, entrena, repite. Lo demás llega solo.',
  'Pequeñas victorias, grandes cambios.',
  'Si cuesta, es que está funcionando.',
  'No rompas la cadena.',
  'Más fuerte que ayer: ese es el único rival.',
  'Haz hoy lo que tu yo de mañana te va a agradecer.',
  'El progreso no siempre se ve, pero siempre suma.',
  'Un vaso de agua, un paso más, una tarea menos.',
  'Constancia > intensidad.',
  'Las excusas no levantan peso.',
  'Tu energía es tu mejor inversión: cuídala.',
  'Primero lo importante. Después, lo urgente.',
  'Mañana agradecerás el esfuerzo de hoy.',
  'Disciplina es elegir lo que quieres de verdad sobre lo que quieres ahora.',
  'Cinco minutos también cuentan. Empieza.',
  'Tu racha es la prueba de que puedes.',
  'Descansar también es parte del plan.',
  'Hazlo por la versión de ti que ya lo consiguió.',
  'Cada check-in te conoce un poco mejor.',
  'Sube de nivel en la vida real, no solo en el juego.',
  'No esperes a tener ganas: las ganas llegan al empezar.',
  'Lo has hecho antes. Puedes hacerlo hoy.',
  'Cada hábito cumplido es un golpe al jefe de la semana.',
  'Los cazadores no nacen fuertes: suben de nivel.',
  'Ningún portal se cierra solo. Entra.',
  'El rango E también fue el primer paso de todo rango S.',
  'Tu equipo no te hace fuerte; tus días sí.',
] as const

/** Same phrase all day, a different one each day of the year. */
export function phraseOfTheDay(date: Date): string {
  const day = differenceInCalendarDays(date, startOfYear(date))
  return PHRASES[day % PHRASES.length]
}

export const PHRASE_COUNT = PHRASES.length
