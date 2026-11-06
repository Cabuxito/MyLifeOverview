import { useEffect, useRef, useState, type FormEvent } from 'react'

interface BarcodeScannerProps {
  onDetected: (code: string) => void
}

type CameraState = 'starting' | 'scanning' | 'denied' | 'unavailable'

/** Frames are decoded a few times a second from the middle band of the picture, where the code is aimed. */
const SCAN_EVERY_MS = 180
const MAX_WIDTH = 720

/** Live camera barcode reader, with typing the digits as the way out when the camera can't help. */
export function BarcodeScanner({ onDetected }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [camera, setCamera] = useState<CameraState>('starting')
  const [typed, setTyped] = useState('')
  const detected = useRef(onDetected)
  useEffect(() => {
    detected.current = onDetected
  }, [onDetected])

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    const stop = () => {
      stopped = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !ctx) {
        setCamera('unavailable')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
      } catch (err) {
        if (!stopped) setCamera((err as Error)?.name === 'NotAllowedError' ? 'denied' : 'unavailable')
        return
      }
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const video = videoRef.current
      if (!video) return
      video.srcObject = stream
      await video.play().catch(() => {})
      setCamera('scanning')
      const { decodeRgba } = await import('./barcodeDecoder')

      const tick = () => {
        if (stopped) return
        if (video.readyState >= 2 && video.videoWidth > 0) {
          // middle 40 % of the height, full width: where the on-screen guide is
          const sw = video.videoWidth
          const sh = Math.round(video.videoHeight * 0.4)
          const sy = Math.round((video.videoHeight - sh) / 2)
          const scale = Math.min(1, MAX_WIDTH / sw)
          canvas.width = Math.round(sw * scale)
          canvas.height = Math.round(sh * scale)
          ctx.drawImage(video, 0, sy, sw, sh, 0, 0, canvas.width, canvas.height)
          const code = decodeRgba(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
          if (code) {
            stop()
            detected.current(code)
            return
          }
        }
        timer = setTimeout(tick, SCAN_EVERY_MS)
      }
      tick()
    }

    void start()
    return stop
  }, [])

  const submitTyped = (e: FormEvent) => {
    e.preventDefault()
    const digits = typed.replace(/\D/g, '')
    if (digits.length >= 8) detected.current(digits)
  }

  return (
    <div className="space-y-4">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black">
        <video ref={videoRef} playsInline muted autoPlay className="h-full w-full object-cover" aria-label="Cámara" />
        {camera === 'scanning' && (
          <div
            className="pointer-events-none absolute inset-x-6 top-[30%] bottom-[30%] rounded-xl border-2 border-lime shadow-glow-lime"
            aria-hidden="true"
          />
        )}
        {camera !== 'scanning' && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted">
            {camera === 'starting' && 'Abriendo la cámara…'}
            {camera === 'denied' &&
              'MyLife no tiene permiso para usar la cámara. Permítelo cuando iOS lo pregunte (cierra y vuelve a abrir el escáner) o escribe el código abajo.'}
            {camera === 'unavailable' && 'No hay cámara disponible. Escribe los números del código de barras.'}
          </div>
        )}
      </div>
      {camera === 'scanning' && <p className="text-center text-sm text-muted">Apunta al código de barras dentro del recuadro.</p>}

      <form onSubmit={submitTyped} className="flex gap-2">
        <input
          inputMode="numeric"
          pattern="[0-9]*"
          value={typed}
          onChange={(e) => setTyped(e.target.value.replace(/\D/g, '').slice(0, 14))}
          placeholder="5701234567890"
          aria-label="Números del código de barras"
          className="min-w-0 flex-1 rounded-2xl border border-line bg-bg px-4 py-3 font-mono tabular-nums focus:border-cyan focus:outline-none"
        />
        <button
          type="submit"
          disabled={typed.length < 8}
          className="rounded-2xl bg-surface-2 px-4 font-semibold text-lime disabled:opacity-40"
        >
          Buscar
        </button>
      </form>
    </div>
  )
}
