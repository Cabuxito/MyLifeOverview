// Result page of the Gmail / Hotmail authorization (external file: the CSP forbids inline scripts).
const params = new URLSearchParams(location.search)
const name = params.get('provider') === 'microsoft' ? 'Hotmail' : params.get('provider') === 'google' ? 'Gmail' : 'El correo'
const messages = {
  denied: ['🙅', 'Conexión cancelada', 'No se ha dado permiso. Puedes intentarlo de nuevo desde «Correo».'],
  state: ['⏱️', 'El enlace ha caducado', 'Vuelve a MyLife y pulsa de nuevo «Conectar».'],
  server: ['⚠️', 'Algo ha fallado', 'No se pudo completar la conexión. Inténtalo otra vez en unos minutos.'],
}
const error = params.get('error')
const m = error && (messages[error] || messages.server)
if (m) {
  document.getElementById('icon').textContent = m[0]
  document.getElementById('title').textContent = m[1]
  document.getElementById('text').textContent = m[2]
} else {
  document.getElementById('title').textContent = name + ' conectado'
}
