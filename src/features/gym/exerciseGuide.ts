// Static exercise guide: the most effective exercises per muscle group, ranked, with how to do them.
// Names match the built-in catalog (supabase/migrations/*_gym.sql) where the exercise exists, so the
// workout screen can show the same instructions next to a logged exercise.

export type GuideLevel = 'Principiante' | 'Intermedio' | 'Avanzado'

export interface GuideExercise {
  name: string
  equipment: string
  level: GuideLevel
  /** Recommended series × reps for hypertrophy/strength. */
  scheme: string
  why: string
  steps: string[]
  tips: string[]
}

export interface GuideGroup {
  key: string
  label: string
  intro: string
  exercises: GuideExercise[]
}

export const EXERCISE_GUIDE: GuideGroup[] = [
  {
    key: 'pecho',
    label: 'Pecho',
    intro: 'Combina un press pesado (horizontal o inclinado) con un ejercicio de aperturas para estirar el pectoral bajo carga.',
    exercises: [
      {
        name: 'Press banca',
        equipment: 'Barra y banco plano',
        level: 'Intermedio',
        scheme: '4 × 5–8',
        why: 'El ejercicio de pecho donde más peso puedes mover; trabaja pectoral, tríceps y hombro anterior.',
        steps: [
          'Túmbate con los ojos bajo la barra, pies firmes en el suelo y escápulas juntas y hacia abajo.',
          'Agarra la barra algo más ancho que los hombros y sácala con los brazos estirados sobre el pecho.',
          'Baja controlando hasta tocar la parte baja del pecho, con los codos a unos 45–70° del torso.',
          'Empuja hacia arriba y ligeramente hacia la cara hasta bloquear los codos.',
        ],
        tips: [
          'No rebotes la barra en el pecho ni despegues los glúteos del banco.',
          'Usa un compañero o los topes de seguridad cuando vayas pesado.',
        ],
      },
      {
        name: 'Press inclinado con mancuernas',
        equipment: 'Mancuernas y banco a 30°',
        level: 'Principiante',
        scheme: '3 × 8–12',
        why: 'Enfatiza la parte alta del pecho y las mancuernas permiten más recorrido que la barra.',
        steps: [
          'Inclina el banco a 30° (más inclinación pasa el trabajo al hombro).',
          'Siéntate con las mancuernas en los muslos y llévalas a los hombros al tumbarte.',
          'Empuja hacia arriba juntándolas ligeramente sin que choquen.',
          'Baja despacio hasta notar el estiramiento en el pecho, codos algo por debajo del banco.',
        ],
        tips: ['Mantén las escápulas retraídas todo el tiempo.', 'No abras los codos a 90°: cuida el hombro.'],
      },
      {
        name: 'Fondos en paralelas',
        equipment: 'Paralelas',
        level: 'Intermedio',
        scheme: '3 × 6–12',
        why: 'Gran estímulo para el pecho inferior y el tríceps con tu propio peso; se puede lastrar.',
        steps: [
          'Sujétate en las paralelas con los brazos estirados.',
          'Inclina el torso hacia delante (unos 30°) y dobla un poco las rodillas.',
          'Baja hasta que los hombros queden a la altura de los codos o un poco por debajo.',
          'Empuja hasta estirar los brazos sin perder la inclinación.',
        ],
        tips: ['Si te molesta el hombro, reduce el recorrido.', 'Torso recto = más tríceps; inclinado = más pecho.'],
      },
      {
        name: 'Cruce de poleas',
        equipment: 'Poleas altas',
        level: 'Principiante',
        scheme: '3 × 12–15',
        why: 'Tensión constante en todo el recorrido; ideal para terminar la sesión de pecho.',
        steps: [
          'Coloca las poleas a la altura de los hombros o más altas y da un paso al frente.',
          'Con los codos ligeramente flexionados, abre los brazos hasta sentir el estiramiento.',
          'Junta las manos delante del pecho en un arco, como si abrazaras un árbol.',
          'Aprieta un segundo y vuelve despacio.',
        ],
        tips: ['Los codos no se doblan ni se estiran durante el movimiento.', 'No uses el impulso del cuerpo.'],
      },
      {
        name: 'Flexiones',
        equipment: 'Ninguno',
        level: 'Principiante',
        scheme: '3 × al fallo técnico',
        why: 'Se pueden hacer en cualquier sitio y trabajan pecho, tríceps y core a la vez.',
        steps: [
          'Manos algo más anchas que los hombros, cuerpo recto de la cabeza a los talones.',
          'Baja el pecho hasta casi tocar el suelo con los codos a unos 45°.',
          'Empuja el suelo hasta estirar los brazos sin hundir la cadera.',
        ],
        tips: ['Si cuestan, apoya las manos en un banco.', 'Para hacerlas más duras, pon los pies en alto o usa lastre.'],
      },
    ],
  },
  {
    key: 'espalda',
    label: 'Espalda',
    intro: 'Incluye un tirón vertical (dominadas o jalón) y uno horizontal (remo) para trabajar anchura y grosor.',
    exercises: [
      {
        name: 'Dominadas',
        equipment: 'Barra fija',
        level: 'Intermedio',
        scheme: '4 × 5–10',
        why: 'El mejor tirón vertical: dorsal, bíceps y agarre; se puede lastrar para progresar.',
        steps: [
          'Cuélgate con agarre prono algo más ancho que los hombros.',
          'Lleva las escápulas hacia abajo antes de doblar los codos.',
          'Tira hasta que la barbilla pase la barra, pensando en llevar los codos a los bolsillos.',
          'Baja controlando hasta estirar casi del todo los brazos.',
        ],
        tips: [
          'Si aún no sacas ninguna, usa banda elástica o haz solo la bajada lenta.',
          'Evita balancearte o dar patadas.',
        ],
      },
      {
        name: 'Remo con barra',
        equipment: 'Barra',
        level: 'Intermedio',
        scheme: '4 × 6–10',
        why: 'Da grosor a toda la espalda media (dorsal, romboides, trapecio) y permite mucha carga.',
        steps: [
          'Con la barra en las manos, inclina el torso a unos 45° doblando cadera y algo las rodillas.',
          'Espalda neutra y abdomen apretado, barra colgando bajo los hombros.',
          'Tira de la barra hacia el ombligo juntando las escápulas.',
          'Baja controlando sin cambiar la inclinación del torso.',
        ],
        tips: ['No redondees la zona lumbar.', 'Si tienes que levantar el torso para subir la barra, baja el peso.'],
      },
      {
        name: 'Jalón al pecho',
        equipment: 'Máquina de polea alta',
        level: 'Principiante',
        scheme: '3 × 8–12',
        why: 'Alternativa a las dominadas que permite ajustar el peso exacto.',
        steps: [
          'Siéntate con los muslos bajo los rodillos y agarra la barra más ancho que los hombros.',
          'Echa el torso un poco hacia atrás y saca pecho.',
          'Tira de la barra hasta la parte alta del pecho llevando los codos hacia abajo.',
          'Sube despacio hasta estirar los brazos.',
        ],
        tips: ['No tires la barra detrás de la nuca.', 'No te balancees hacia atrás para mover más peso.'],
      },
      {
        name: 'Remo con mancuerna',
        equipment: 'Mancuerna y banco',
        level: 'Principiante',
        scheme: '3 × 8–12 por lado',
        why: 'Trabaja cada lado por separado y protege la zona lumbar al apoyarte en el banco.',
        steps: [
          'Apoya rodilla y mano del mismo lado en el banco, espalda paralela al suelo.',
          'Con la otra mano coge la mancuerna con el brazo estirado.',
          'Tira llevando el codo hacia la cadera, cerca del cuerpo.',
          'Baja hasta estirar el brazo y notar el dorsal.',
        ],
        tips: ['No gires el torso para subir el peso.', 'Piensa en tirar con el codo, no con la mano.'],
      },
      {
        name: 'Peso muerto',
        equipment: 'Barra',
        level: 'Avanzado',
        scheme: '3 × 3–6',
        why: 'Fortalece toda la cadena posterior: espalda, glúteos, femorales y agarre.',
        steps: [
          'Pies a la anchura de la cadera, barra sobre la mitad del pie.',
          'Agarra la barra justo por fuera de las piernas y baja la cadera hasta que las tibias toquen la barra.',
          'Saca pecho, espalda neutra y tensa los dorsales.',
          'Empuja el suelo con las piernas y extiende la cadera manteniendo la barra pegada al cuerpo.',
          'Baja invirtiendo el movimiento: primero la cadera atrás, luego las rodillas.',
        ],
        tips: [
          'Nunca redondees la espalda; si pasa, baja el peso.',
          'Aprende la técnica con poco peso antes de cargar.',
        ],
      },
    ],
  },
  {
    key: 'piernas',
    label: 'Piernas',
    intro: 'Una sentadilla o prensa para cuádriceps, un ejercicio de bisagra o curl para femorales y gemelos al final.',
    exercises: [
      {
        name: 'Sentadilla',
        equipment: 'Barra y jaula',
        level: 'Intermedio',
        scheme: '4 × 5–8',
        why: 'El ejercicio base de piernas: cuádriceps, glúteos y core con mucha carga.',
        steps: [
          'Coloca la barra sobre los trapecios, sal de la jaula y pon los pies a la anchura de los hombros, puntas algo hacia fuera.',
          'Coge aire, aprieta el abdomen y empieza bajando la cadera atrás y abajo a la vez que doblas las rodillas.',
          'Baja hasta que la cadera quede a la altura de las rodillas o más abajo, rodillas en línea con las puntas.',
          'Sube empujando el suelo con todo el pie, pecho arriba.',
        ],
        tips: [
          'No dejes que las rodillas se vayan hacia dentro.',
          'Pon los topes de seguridad de la jaula a la altura correcta.',
        ],
      },
      {
        name: 'Prensa de piernas',
        equipment: 'Máquina de prensa',
        level: 'Principiante',
        scheme: '3 × 10–15',
        why: 'Mucho volumen para cuádriceps con poco riesgo para la espalda.',
        steps: [
          'Siéntate con la espalda y la cadera bien apoyadas y los pies en el centro de la plataforma.',
          'Quita los seguros y baja la plataforma doblando las rodillas hacia el pecho.',
          'Baja hasta que la cadera vaya a despegarse del respaldo.',
          'Empuja hasta casi estirar las piernas, sin bloquear las rodillas.',
        ],
        tips: ['Pies más bajos = más cuádriceps; más altos = más glúteo y femoral.', 'Nunca despegues la zona lumbar.'],
      },
      {
        name: 'Sentadilla búlgara',
        equipment: 'Mancuernas y banco',
        level: 'Intermedio',
        scheme: '3 × 8–12 por pierna',
        why: 'Trabaja cada pierna por separado, mejora el equilibrio y corrige descompensaciones.',
        steps: [
          'De espaldas a un banco, apoya el empeine de un pie en él y adelanta el otro pie.',
          'Con una mancuerna en cada mano, baja doblando la rodilla delantera.',
          'Baja hasta que la rodilla trasera casi toque el suelo.',
          'Sube empujando con el talón de la pierna delantera.',
        ],
        tips: ['Pie delantero más lejos = más glúteo.', 'Mantén el torso estable, sin irte hacia los lados.'],
      },
      {
        name: 'Peso muerto rumano',
        equipment: 'Barra o mancuernas',
        level: 'Intermedio',
        scheme: '3 × 8–10',
        why: 'El mejor ejercicio para femorales y glúteos en estiramiento.',
        steps: [
          'De pie con la barra en las manos, rodillas un poco flexionadas.',
          'Lleva la cadera hacia atrás bajando la barra pegada a las piernas, espalda neutra.',
          'Baja hasta notar un fuerte estiramiento en los femorales (normalmente a media tibia).',
          'Sube empujando la cadera hacia delante y apretando glúteos.',
        ],
        tips: ['Las rodillas casi no se mueven: es una bisagra de cadera.', 'No redondees la espalda para bajar más.'],
      },
      {
        name: 'Curl femoral',
        equipment: 'Máquina tumbado o sentado',
        level: 'Principiante',
        scheme: '3 × 10–15',
        why: 'Aísla los femorales en su función de doblar la rodilla, que las sentadillas no cubren.',
        steps: [
          'Ajusta la máquina para que la rodilla quede alineada con el eje.',
          'Coloca el rodillo justo encima de los talones.',
          'Dobla las rodillas llevando los talones hacia los glúteos.',
          'Vuelve despacio hasta casi estirar las piernas.',
        ],
        tips: ['La versión sentado suele dar más estiramiento.', 'No levantes la cadera de la máquina.'],
      },
      {
        name: 'Elevación de gemelos',
        equipment: 'Máquina, escalón o mancuernas',
        level: 'Principiante',
        scheme: '4 × 10–15',
        why: 'Los gemelos necesitan trabajo directo y mucho recorrido para crecer.',
        steps: [
          'Pon la parte delantera de los pies en un escalón, talones en el aire.',
          'Baja los talones todo lo posible y aguanta un segundo abajo.',
          'Sube hasta ponerte de puntillas y aprieta un segundo arriba.',
        ],
        tips: ['Evita rebotar: las pausas son la clave.', 'Con las rodillas dobladas (sentado) trabajas más el sóleo.'],
      },
    ],
  },
  {
    key: 'gluteos',
    label: 'Glúteos',
    intro: 'El hip thrust es la base; complétalo con un ejercicio unilateral y otro para el glúteo medio.',
    exercises: [
      {
        name: 'Hip thrust',
        equipment: 'Barra y banco',
        level: 'Principiante',
        scheme: '4 × 8–12',
        why: 'La máxima activación del glúteo mayor con mucha carga y sin cargar la espalda.',
        steps: [
          'Apoya la parte alta de la espalda en un banco y pon la barra (con almohadilla) sobre la cadera.',
          'Pies apoyados a la anchura de la cadera, de modo que arriba las tibias queden verticales.',
          'Empuja con los talones y sube la cadera hasta que el torso quede paralelo al suelo.',
          'Aprieta los glúteos un segundo arriba y baja controlando.',
        ],
        tips: ['Mete la barbilla y mira al frente, no al techo.', 'No arquees la zona lumbar arriba: el movimiento es de cadera.'],
      },
      {
        name: 'Zancadas',
        equipment: 'Mancuernas',
        level: 'Principiante',
        scheme: '3 × 10–12 por pierna',
        why: 'Trabajan glúteo y cuádriceps de forma unilateral; con pasos largos el glúteo trabaja más.',
        steps: [
          'De pie con una mancuerna en cada mano, da un paso largo hacia delante.',
          'Baja hasta que ambas rodillas formen unos 90°, la trasera casi tocando el suelo.',
          'Empuja con el talón delantero para volver o avanzar al siguiente paso.',
        ],
        tips: ['Inclinar un poco el torso hacia delante enfatiza el glúteo.', 'La rodilla delantera sigue la línea del pie.'],
      },
      {
        name: 'Abducción de cadera',
        equipment: 'Máquina de abductores o banda',
        level: 'Principiante',
        scheme: '3 × 15–20',
        why: 'Aísla el glúteo medio, que da forma a la cadera y estabiliza la rodilla.',
        steps: [
          'Siéntate en la máquina con la espalda apoyada y las almohadillas por fuera de las rodillas.',
          'Abre las piernas todo lo que puedas de forma controlada.',
          'Aguanta un segundo y cierra despacio sin dejar caer el peso.',
        ],
        tips: ['Inclinarte un poco hacia delante implica más el glúteo.', 'Busca la contracción, no el peso máximo.'],
      },
      {
        name: 'Patada de glúteo en polea',
        equipment: 'Polea baja con tobillera',
        level: 'Principiante',
        scheme: '3 × 12–15 por pierna',
        why: 'Buen ejercicio de aislamiento para terminar la sesión.',
        steps: [
          'Pon la tobillera, sujétate a la máquina e inclina un poco el torso hacia delante.',
          'Lleva la pierna hacia atrás extendiendo la cadera, rodilla casi estirada.',
          'Aprieta el glúteo arriba sin arquear la espalda y vuelve despacio.',
        ],
        tips: ['El movimiento sale de la cadera, no de la zona lumbar.', 'Mantén el abdomen apretado.'],
      },
    ],
  },
  {
    key: 'hombros',
    label: 'Hombros',
    intro: 'Un press para el deltoides anterior y mucho trabajo de laterales y posteriores, que suelen quedarse atrás.',
    exercises: [
      {
        name: 'Press militar',
        equipment: 'Barra',
        level: 'Intermedio',
        scheme: '4 × 5–8',
        why: 'El press vertical que más carga permite; fortalece hombro, tríceps y core.',
        steps: [
          'De pie, barra a la altura de las clavículas, agarre algo más ancho que los hombros.',
          'Aprieta glúteos y abdomen para no arquear la espalda.',
          'Empuja la barra hacia arriba apartando la cabeza un poco atrás y métela debajo de la barra al pasar.',
          'Bloquea arriba con la barra sobre la mitad del pie y baja controlando.',
        ],
        tips: ['No arquees la zona lumbar para empujar más.', 'Codos ligeramente por delante de la barra al empezar.'],
      },
      {
        name: 'Elevaciones laterales',
        equipment: 'Mancuernas o polea',
        level: 'Principiante',
        scheme: '4 × 12–20',
        why: 'El ejercicio clave para el deltoides lateral, el que da anchura a los hombros.',
        steps: [
          'De pie con una mancuerna en cada mano a los lados, codos un poco doblados.',
          'Sube los brazos hacia los lados hasta la altura de los hombros.',
          'Piensa en llevar las mancuernas lejos, no arriba.',
          'Baja despacio sin dejarlas caer.',
        ],
        tips: ['Usa poco peso y nada de impulso.', 'En polea la tensión es más constante abajo.'],
      },
      {
        name: 'Press de hombros con mancuernas',
        equipment: 'Mancuernas y banco con respaldo',
        level: 'Principiante',
        scheme: '3 × 8–12',
        why: 'Más recorrido y libertad articular que la barra; cada brazo trabaja por igual.',
        steps: [
          'Siéntate con el respaldo casi vertical y las mancuernas a la altura de los hombros.',
          'Codos un poco por delante del cuerpo, no totalmente abiertos.',
          'Empuja hacia arriba hasta casi juntar las mancuernas.',
          'Baja hasta que las mancuernas queden a la altura de las orejas o algo más abajo.',
        ],
        tips: ['No despegues la espalda del respaldo.', 'Controla la bajada.'],
      },
      {
        name: 'Face pull',
        equipment: 'Polea con cuerda',
        level: 'Principiante',
        scheme: '3 × 12–20',
        why: 'Trabaja el deltoides posterior y los rotadores; muy bueno para la salud del hombro y la postura.',
        steps: [
          'Pon la polea a la altura de la cara y agarra la cuerda con las palmas hacia abajo.',
          'Da un paso atrás con los brazos estirados.',
          'Tira de la cuerda hacia la cara separando las manos, codos altos.',
          'Termina con las manos a los lados de la cabeza, como haciendo «doble bíceps», y vuelve despacio.',
        ],
        tips: ['No eches el cuerpo atrás para tirar.', 'Peso moderado: busca la contracción detrás del hombro.'],
      },
      {
        name: 'Pájaros',
        equipment: 'Mancuernas o máquina contractora inversa',
        level: 'Principiante',
        scheme: '3 × 12–20',
        why: 'Aísla el deltoides posterior, que casi nunca se trabaja lo suficiente.',
        steps: [
          'Inclina el torso casi paralelo al suelo con una mancuerna en cada mano.',
          'Con los codos un poco doblados, abre los brazos hacia los lados.',
          'Sube hasta la altura de los hombros y baja despacio.',
        ],
        tips: ['No juntes las escápulas del todo: queremos hombro, no espalda.', 'Mantén el cuello relajado.'],
      },
    ],
  },
  {
    key: 'biceps',
    label: 'Bíceps',
    intro: 'Un curl pesado, uno con el brazo estirado por detrás del cuerpo y uno de martillo para el braquial.',
    exercises: [
      {
        name: 'Curl con barra',
        equipment: 'Barra recta o Z',
        level: 'Principiante',
        scheme: '3 × 8–12',
        why: 'El curl en el que más peso puedes manejar; base para ganar fuerza en el bíceps.',
        steps: [
          'De pie con la barra cogida con las palmas hacia arriba a la anchura de los hombros.',
          'Codos pegados al cuerpo.',
          'Sube la barra doblando los codos hasta que los antebrazos queden casi verticales.',
          'Baja despacio hasta estirar los brazos.',
        ],
        tips: ['No balancees el torso.', 'La barra Z es más cómoda para las muñecas.'],
      },
      {
        name: 'Curl con mancuernas',
        equipment: 'Mancuernas (mejor en banco inclinado)',
        level: 'Principiante',
        scheme: '3 × 10–12',
        why: 'Sentado en banco inclinado, el brazo queda por detrás del cuerpo y el bíceps trabaja estirado.',
        steps: [
          'Siéntate en un banco a 45–60° con los brazos colgando y las palmas al frente.',
          'Sube las mancuernas sin mover los codos hacia delante.',
          'Aprieta arriba y baja despacio hasta estirar del todo.',
        ],
        tips: ['Empieza con menos peso que de pie.', 'Gira la palma hacia arriba al subir para más contracción.'],
      },
      {
        name: 'Curl martillo',
        equipment: 'Mancuernas',
        level: 'Principiante',
        scheme: '3 × 10–12',
        why: 'Trabaja el braquial y el braquiorradial, que dan grosor al brazo y al antebrazo.',
        steps: [
          'De pie con las mancuernas a los lados y las palmas mirándose entre sí.',
          'Sube las mancuernas manteniendo ese agarre neutro.',
          'Baja controlando sin que los codos se separen del cuerpo.',
        ],
        tips: ['Puedes alternar brazos o subir los dos a la vez.', 'Evita el impulso con la espalda.'],
      },
      {
        name: 'Curl en polea',
        equipment: 'Polea baja',
        level: 'Principiante',
        scheme: '3 × 12–15',
        why: 'Tensión constante en todo el recorrido; ideal para cerrar la sesión.',
        steps: [
          'Agarra la barra o el agarre de la polea baja con las palmas hacia arriba.',
          'Da un paso atrás para que el cable ya tire al empezar.',
          'Sube doblando los codos y aprieta arriba.',
          'Baja despacio hasta estirar.',
        ],
        tips: ['Prueba también de espaldas a la polea para trabajar el bíceps estirado.', 'Codos fijos.'],
      },
    ],
  },
  {
    key: 'triceps',
    label: 'Tríceps',
    intro: 'El tríceps es dos tercios del brazo: combina un press pesado con extensiones, una de ellas por encima de la cabeza.',
    exercises: [
      {
        name: 'Press cerrado',
        equipment: 'Barra y banco plano',
        level: 'Intermedio',
        scheme: '4 × 6–10',
        why: 'Permite mucha carga para el tríceps y además ayuda al press banca.',
        steps: [
          'Túmbate como en el press banca y agarra la barra a la anchura de los hombros.',
          'Baja la barra a la parte baja del pecho con los codos pegados al cuerpo.',
          'Empuja hasta estirar los brazos.',
        ],
        tips: ['No hace falta un agarre muy estrecho: daña las muñecas.', 'Codos cerca del torso todo el recorrido.'],
      },
      {
        name: 'Press francés',
        equipment: 'Barra Z y banco',
        level: 'Intermedio',
        scheme: '3 × 8–12',
        why: 'Trabaja la cabeza larga del tríceps en estiramiento, clave para que crezca.',
        steps: [
          'Túmbate con la barra sobre el pecho y los brazos estirados.',
          'Inclina un poco los brazos hacia la cabeza.',
          'Dobla solo los codos bajando la barra hacia la frente o detrás de la cabeza.',
          'Estira los brazos volviendo a la posición inicial.',
        ],
        tips: ['Los codos apuntan al techo, no se abren.', 'Si te molestan los codos, usa mancuernas o polea.'],
      },
      {
        name: 'Extensión de tríceps en polea',
        equipment: 'Polea alta con cuerda o barra',
        level: 'Principiante',
        scheme: '3 × 10–15',
        why: 'Fácil de aprender y con tensión constante; bueno para acumular volumen.',
        steps: [
          'De pie frente a la polea alta, agarra la cuerda con los codos pegados al cuerpo.',
          'Estira los brazos hacia abajo separando los extremos de la cuerda al final.',
          'Vuelve hasta que los antebrazos queden paralelos al suelo, sin mover los codos.',
        ],
        tips: ['No inclines el cuerpo encima para empujar.', 'Solo se mueve el antebrazo.'],
      },
      {
        name: 'Fondos en paralelas',
        equipment: 'Paralelas o banco',
        level: 'Intermedio',
        scheme: '3 × 8–12',
        why: 'Con el torso recto se convierten en uno de los mejores ejercicios de tríceps con tu peso.',
        steps: [
          'Sujétate en las paralelas con el torso vertical.',
          'Baja doblando los codos hacia atrás, pegados al cuerpo.',
          'Baja hasta unos 90° de codo y empuja hasta estirar.',
        ],
        tips: ['Si aún no puedes, hazlos con los pies apoyados en un banco.', 'No dejes que los hombros se adelanten.'],
      },
    ],
  },
  {
    key: 'core',
    label: 'Core',
    intro: 'Combina un ejercicio de anti-extensión (plancha, rueda) con uno de flexión de cadera o de tronco.',
    exercises: [
      {
        name: 'Rueda abdominal',
        equipment: 'Rueda abdominal',
        level: 'Intermedio',
        scheme: '3 × 8–12',
        why: 'Uno de los ejercicios que más activa el recto abdominal al impedir que la espalda se arquee.',
        steps: [
          'De rodillas, agarra la rueda bajo los hombros.',
          'Aprieta abdomen y glúteos y rueda hacia delante estirando el cuerpo.',
          'Avanza hasta donde puedas sin que se hunda la zona lumbar.',
          'Vuelve tirando con el abdomen, no con la cadera.',
        ],
        tips: ['Empieza con poco recorrido o contra una pared.', 'Si notas la lumbar, has ido demasiado lejos.'],
      },
      {
        name: 'Elevación de piernas colgado',
        equipment: 'Barra fija',
        level: 'Avanzado',
        scheme: '3 × 8–15',
        why: 'Trabaja el abdomen inferior y los flexores de cadera; además mejora el agarre.',
        steps: [
          'Cuélgate de la barra con los brazos estirados y sin balancearte.',
          'Sube las piernas (rectas o con las rodillas dobladas) hasta la altura de la cadera o más.',
          'Al final, enrolla la pelvis hacia arriba para implicar el abdomen.',
          'Baja despacio sin balanceo.',
        ],
        tips: ['Empieza con las rodillas dobladas.', 'Si te balanceas, para un segundo abajo en cada repetición.'],
      },
      {
        name: 'Plancha',
        equipment: 'Ninguno',
        level: 'Principiante',
        scheme: '3 × 30–60 s',
        why: 'Enseña a mantener el tronco rígido, la base para levantar peso con seguridad.',
        steps: [
          'Apoya antebrazos y puntas de los pies, codos bajo los hombros.',
          'Cuerpo recto de la cabeza a los talones.',
          'Aprieta abdomen y glúteos como si te fueran a dar un golpe en la tripa.',
          'Mantén la posición respirando con normalidad.',
        ],
        tips: ['Mejor 30 s bien hechos que 2 min con la cadera hundida.', 'Cuando sea fácil, añade peso o levanta un brazo.'],
      },
      {
        name: 'Crunch',
        equipment: 'Suelo o polea alta (crunch en polea)',
        level: 'Principiante',
        scheme: '3 × 12–20',
        why: 'Flexión de tronco directa; en polea se puede añadir carga y progresar.',
        steps: [
          'Tumbado con las rodillas dobladas y las manos junto a la cabeza (o de rodillas frente a la polea con la cuerda).',
          'Enrolla el tronco acercando las costillas a la pelvis.',
          'Aprieta un segundo y vuelve despacio.',
        ],
        tips: ['No tires del cuello con las manos.', 'Es un movimiento corto: no hace falta sentarse del todo.'],
      },
    ],
  },
]

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()

const byName = new Map<string, GuideExercise>()
for (const group of EXERCISE_GUIDE) {
  for (const ex of group.exercises) if (!byName.has(normalize(ex.name))) byName.set(normalize(ex.name), ex)
}

/** The guide entry for a catalog exercise name (accent/case-insensitive), if there is one. */
export function findGuide(name: string): GuideExercise | undefined {
  return byName.get(normalize(name))
}
