// Result page of the bank authorization (external file: the CSP forbids inline scripts).
const messages = {
  denied: ['🙅', 'Conexión cancelada', 'No se ha dado permiso en el banco. Puedes intentarlo de nuevo desde «Dinero».'],
  state: ['⏱️', 'El enlace ha caducado', 'Vuelve a MyLife y pulsa de nuevo «Conectar Nordea».'],
  server: ['⚠️', 'Algo ha fallado', 'No se pudo completar la conexión. Inténtalo otra vez en unos minutos.'],
}
const error = new URLSearchParams(location.search).get('error')
const m = error && (messages[error] || messages.server)
if (m) {
  document.getElementById('icon').textContent = m[0]
  document.getElementById('title').textContent = m[1]
  document.getElementById('text').textContent = m[2]
}
