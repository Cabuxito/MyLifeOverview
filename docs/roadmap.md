# MyLife — hoja de ruta (fase 4: toda la vida digital en un sitio)

Una función por PR, en este orden. Cada PR lleva tests (Vitest + test SQL si hay migración) y se prueba
en el navegador con el stack local antes de abrirlo. Las migraciones se aplican a Supabase solo cuando Brian
lo aprueba, y el merge solo con "Mergealo".

## A · Sin dependencias externas (las puedo hacer de principio a fin)

| # | Función | Qué incluye | Toca la BD |
|---|---------|-------------|------------|
| 1 | **Resumen semanal** | Pantalla `/resumen` (semana lunes–domingo, con flechas para semanas anteriores y comparación con la anterior): hábitos cumplidos, tareas hechas, entrenos y volumen, sueño/ánimo/peso/pasos, gasto e ingresos, XP. Notificación del domingo con el resumen en el texto (un recordatorio que abre `/resumen`). | Sí: `weekly_summary()` |
| 2 | **Captura rápida (Siri / Atajos)** | Mismo patrón que los pasos: token personal + Atajo de iOS. "Oye Siri, apunta en MyLife …" crea una tarea; también "agua", "peso 81,5", "nota …". | Sí: `quick_capture()` |
| 3 | **Metas de ahorro** | Metas con importe y fecha, progreso con el saldo real de Nordea o aportes manuales, XP al cumplirlas, tarjeta en Dinero. | Sí: `savings_goals` |
| 4 | **Personas y cumpleaños** | Contactos importantes, cumpleaños (aviso el día antes y el día), "hace X semanas que no hablas con …", tarjeta en Hoy. | Sí: `people` |
| 5 | **Documentos y vencimientos** | Pasaporte, carné, seguros, garantías, contratos: fecha de caducidad, aviso 30 días antes, archivo adjunto en un bucket privado de Supabase Storage. | Sí: `documents` + Storage |
| 6 | **Búsqueda global** | Una caja que busca en tareas, hábitos, movimientos, suscripciones, correos, entrenos y documentos. | No (o un RPC de solo lectura) |
| 7 | **Correlaciones** | "Duermes 40 min más los días que entrenas", "los viernes gastas el doble"… calculadas con tus datos de las últimas semanas, en el resumen semanal y en Perfil. | No |
| 8 | **El tiempo (DMI) en Hoy** | Previsión de hoy y mañana con los datos abiertos de DMI. Hay que abrir la CSP a su API. | No |
| 9 | **Bloqueo con Face ID** | Passkey (WebAuthn) que se pide al abrir la app instalada; opción en Perfil. | No: la clave pública se queda en el dispositivo |
| 10 | **Más Apple Health por Atajos** | Ampliar el Atajo de pasos: sueño, pulso en reposo, HRV, calorías activas, peso y entrenos del Watch. | Sí: columnas en `health_logs` |
| 11 | **Proteína y comidas** | Registro sencillo de comidas y proteína, escáner de código de barras con Open Food Facts. Requiere permitir la cámara en `Permissions-Policy`. | Sí: `meals` |

## B · Necesitan algo de Brian antes de empezar

| # | Función | Qué hace falta |
|---|---------|----------------|
| 12 | **Próximas salidas (Rejseplanen)** | Pedir una clave de la API de Rejseplanen (Brian la solicita y la guarda como secreto). |
| 13 | **Calendario Google + Outlook en Hoy** | El mismo cliente OAuth de Google y la app de Microsoft que el correo (todavía pendientes), con el permiso de calendario añadido. |
| 14 | **Paquetes en camino (desde el correo)** | El correo conectado (Gmail/Hotmail). |
| 15 | **Facturas ↔ movimientos del banco** | El correo conectado. |
| 16 | **"Pregúntale a tu vida" (chat IA)** | Decidir el coste y la privacidad (los datos pasan por la API de Claude) y guardar una clave de la API como secreto. |

## Estado

- [x] 1 Resumen semanal — PR #18 (en producción)
- [x] 2 Captura rápida (Siri / Atajos) — PR #19 (en producción)
- [x] 3 Metas de ahorro — PR #20 (en producción)
- [x] 4 Personas y cumpleaños — PR #21 (en producción)
- [x] 5 Documentos y vencimientos — PR #22 (en producción)
- [x] 6 Búsqueda global — PR #23 (en producción)
- [x] 7 Correlaciones — PR #24 (en producción)
- [x] 8 El tiempo (DMI) en Hoy — PR #25 (en producción)
- [x] 9 Bloqueo con Face ID — PR #26 (en producción; sin migración, la passkey y su clave pública se guardan solo en el dispositivo)
- [ ] 10 Más Apple Health por Atajos — `feat/apple-watch-health`: el mismo Atajo envía sueño, pulso en reposo, VFC y calorías activas (`ingest_health`); el sueño del reloj rellena el check-in salvo que lo escribas tú; tarjeta «Cómo estás hoy» en Hoy. Falta probarlo con el reloj real (llega en diciembre de 2026)
- [x] 11 Proteína y comidas — PR #27 (en producción)
- [ ] 16 «Pregúntale a tu vida» — Opus 5.5 con dos herramientas de solo lectura (tareas, hábitos, gym, salud, comidas, dinero, personas y documentos sin archivos), con el JWT del usuario (RLS), conversación solo en pantalla. Falta guardar `ANTHROPIC_API_KEY` como secreto de las Edge Functions y desplegar `ask`

## Calma (noviembre de 2026)

Brian se sentía abrumado y veía el juego mal metido en el día a día. Decisión: el juego queda aparte y opcional.
- [x] Juego aparte — PR #40 (en producción): nombres normales (Hoy, Gym, Hábitos, Salud, Dinero), sin tarjeta del Cazador en Hoy ni botón Portal, sin avisos «+XP», «⚔️ −N» ni ventana de nivel, sin frase del día; el Cazador, el nivel y los logros viven en Menú → Juego; el aviso del cofre lleno pasa a ser opcional (apagado por defecto) y el resumen del domingo deja de hablar de XP. No se borra nada de la base de datos.
