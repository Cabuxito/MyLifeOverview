// Local stand-in for the `mail` Edge Function: same actions and response shapes, with made-up Gmail and Hotmail
// inboxes kept in memory (read / archived state resets when the server restarts). "Connecting" stores the
// account straight away instead of going through Google or Microsoft.

const APP = 'http://localhost:5173'
const HOUR = 60 * 60 * 1000

const SAMPLES = {
  google: [
    ['Norlys', 'kundeservice@norlys.dk', 'Din regning for oktober', 'Beløb 323,60 kr trækkes den 1. december.', true, true],
    ['Netflix', 'info@mailer.netflix.com', 'Novedades de esta semana', 'Nuevas series y películas que te pueden gustar.', true, false],
    ['Mikkel Hansen', 'mikkel.h@gmail.com', '¿Fútbol el sábado?', 'Hola Brian, ¿te apuntas el sábado a las 10 en Fælledparken?', true, true],
    ['GitHub', 'noreply@github.com', '[Cabuxito/MyLifeOverview] PR #12 merged', 'Your pull request was merged into main.', false, false],
    ['SAS', 'no-reply@flysas.com', 'Tu viaje a Madrid: check-in abierto', 'Ya puedes hacer el check-in del vuelo SK1567.', false, true],
    ['Amazon', 'pedidos@amazon.es', 'Tu pedido ha sido enviado', 'Llega el jueves. Sigue tu paquete en la app.', false, false],
  ],
  microsoft: [
    ['Fitness World', 'info@fitnessworld.com', 'Nueva clase de spinning', 'Reserva tu plaza para los martes a las 18:00.', true, false],
    ['Mamá', 'mama.digangi@hotmail.com', 'Fotos de la cena', 'Te mando las fotos del domingo, ¡salimos todos genial!', true, true],
    ['Microsoft', 'account-security-noreply@accountprotection.microsoft.com', 'Nuevo inicio de sesión', 'Se ha iniciado sesión en tu cuenta desde un iPhone.', false, true],
    ['Skat', 'noreply@skat.dk', 'Din årsopgørelse er klar', 'Log ind på skat.dk for at se din årsopgørelse.', false, false],
  ],
}

// accountId → messages (built once per account, newest first)
const boxes = new Map()

function boxOf(account) {
  if (!boxes.has(account.id)) {
    const now = Date.now()
    boxes.set(
      account.id,
      SAMPLES[account.provider].map(([name, email, subject, snippet, unread, important], i) => ({
        id: `fake${account.provider.slice(0, 1)}${i}x${account.id.slice(0, 8)}`,
        account_id: account.id,
        provider: account.provider,
        from_name: name,
        from_email: email,
        subject,
        snippet,
        received_at: new Date(now - (i * 7 + 1) * HOUR).toISOString(),
        unread,
        important,
        web_url: account.provider === 'google' ? 'https://mail.google.com/mail/' : 'https://outlook.live.com/mail/',
        archived: false,
        text: `${snippet}\n\nUn saludo,\n${name}\n\n(Correo de prueba del servidor local.)`,
      })),
    )
  }
  return boxes.get(account.id)
}

const strip = ({ archived: _a, text: _t, ...item }) => item

/** Handles POST /functions/v1/mail for the signed-in user. */
export async function handleFakeMail(db, userId, body) {
  const { rows: accounts } = await db.query(
    'select id, provider, email, status from public.mail_accounts where user_id = $1 order by connected_at',
    [userId],
  )
  const find = (id) => accounts.find((a) => a.id === id)
  const message = (account, id) => account && boxOf(account).find((m) => m.id === id && !m.archived)

  switch (body.action) {
    case 'connect': {
      if (body.provider !== 'google' && body.provider !== 'microsoft') return [400, { error: 'invalid_provider' }]
      const email = body.provider === 'google' ? 'demo.mylife@gmail.com' : 'demo.mylife@hotmail.com'
      const { rows } = await db.query(
        `insert into public.mail_accounts (user_id, provider, email) values ($1, $2, $3)
         on conflict (user_id, provider, email) do update set status = 'active', last_error = null returning id`,
        [userId, body.provider, email],
      )
      await db.query(
        `insert into private.mail_tokens (account_id, refresh_token) values ($1, 'local-fake')
         on conflict (account_id) do nothing`,
        [rows[0].id],
      )
      return [200, { url: `${APP}/correo-conectado.html?ok=1&provider=${body.provider}` }]
    }
    case 'inbox': {
      const status = accounts.map((a) => ({
        account_id: a.id,
        unread: a.status === 'active' ? boxOf(a).filter((m) => m.unread && !m.archived).length : null,
        error: a.status === 'active' ? null : 'account_expired',
      }))
      const messages = accounts
        .filter((a) => a.status === 'active')
        .flatMap((a) => boxOf(a).filter((m) => !m.archived).map(strip))
        .sort((x, y) => y.received_at.localeCompare(x.received_at))
      return [200, { accounts: status, messages, fetched_at: new Date().toISOString() }]
    }
    case 'message': {
      const m = message(find(body.account_id), body.message_id)
      return m ? [200, { ...strip(m), text: m.text }] : [404, { error: 'message_not_found' }]
    }
    case 'mark_read':
    case 'archive': {
      const m = message(find(body.account_id), body.message_id)
      if (!m) return [404, { error: 'message_not_found' }]
      if (body.action === 'archive') m.archived = true
      else m.unread = body.read === false
      return [200, { ok: true }]
    }
    case 'disconnect': {
      const account = find(body.account_id)
      if (!account) return [404, { error: 'account_not_found' }]
      await db.query('delete from public.mail_accounts where id = $1', [account.id])
      boxes.delete(account.id)
      return [200, { ok: true }]
    }
    default:
      return [400, { error: 'unknown_action' }]
  }
}
