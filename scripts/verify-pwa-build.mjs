// Checks that `dist/` is an installable iOS-friendly PWA. Run after `npm run build`.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dist = join(import.meta.dirname, '..', 'dist')
const failures = []
const check = (ok, message) => ok || failures.push(message)

function pngSize(file) {
  const buf = readFileSync(file)
  const isPng = buf.subarray(1, 4).toString('ascii') === 'PNG'
  return isPng ? { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) } : null
}

check(existsSync(dist), 'dist/ does not exist — run npm run build first')

if (failures.length === 0) {
  const html = readFileSync(join(dist, 'index.html'), 'utf8')
  for (const needle of [
    'rel="manifest"',
    'viewport-fit=cover',
    'name="apple-mobile-web-app-capable" content="yes"',
    'name="apple-mobile-web-app-status-bar-style" content="black-translucent"',
    'rel="apple-touch-icon" href="/apple-touch-icon-180x180.png"',
    '<html lang="es">',
  ]) {
    check(html.includes(needle), `index.html is missing ${needle}`)
  }

  const manifestPath = join(dist, 'manifest.webmanifest')
  check(existsSync(manifestPath), 'manifest.webmanifest missing')
  if (existsSync(manifestPath)) {
    const m = JSON.parse(readFileSync(manifestPath, 'utf8'))
    check(m.display === 'standalone', `manifest display is ${m.display}, expected standalone`)
    check(m.start_url === '/', 'manifest start_url must be /')
    check(Boolean(m.name && m.short_name), 'manifest needs name and short_name')
    for (const size of [192, 512]) {
      const icon = m.icons?.find((i) => i.sizes === `${size}x${size}` && !i.purpose)
      check(Boolean(icon), `manifest has no ${size}px icon`)
      if (icon) {
        const dims = existsSync(join(dist, icon.src)) ? pngSize(join(dist, icon.src)) : null
        check(dims?.width === size && dims?.height === size, `${icon.src} is not a ${size}x${size} PNG`)
      }
    }
    check(Boolean(m.icons?.some((i) => i.purpose === 'maskable')), 'manifest has no maskable icon')
  }

  const apple = join(dist, 'apple-touch-icon-180x180.png')
  const appleDims = existsSync(apple) ? pngSize(apple) : null
  check(appleDims?.width === 180 && appleDims?.height === 180, 'apple-touch-icon is not a 180x180 PNG')

  const swPath = join(dist, 'sw.js')
  check(existsSync(swPath), 'sw.js missing')
  if (existsSync(swPath)) {
    const sw = readFileSync(swPath, 'utf8')
    check(!sw.includes('self.__WB_MANIFEST'), 'precache manifest was not injected into sw.js')
    check(sw.includes('index.html'), 'sw.js does not precache index.html (offline start would fail)')
    const listens = (event) => new RegExp(`addEventListener\\(\\s*["'\`]${event}["'\`]`).test(sw)
    check(listens('push'), 'sw.js has no push handler')
    check(listens('notificationclick'), 'sw.js has no notificationclick handler')
  }
}

if (failures.length) {
  console.error(failures.map((f) => `FAIL ${f}`).join('\n'))
  process.exit(1)
}
console.log('PWA_BUILD_VERIFIED')
