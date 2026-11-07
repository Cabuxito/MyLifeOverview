import { describe, expect, it } from 'vitest'
import { decodeLuminance, decodeRgba } from './barcodeDecoder'

// EAN-13 drawn from its spec, independently of ZXing: start guard, 6 digits in L/G parity chosen by the first digit,
// centre guard, 6 digits in R code, end guard.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const R = L.map((code) => [...code].map((b) => (b === '0' ? '1' : '0')).join(''))
const G = R.map((code) => [...code].reverse().join(''))
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']

function ean13Modules(code: string): string {
  const d = [...code].map(Number)
  let bits = '101'
  for (let i = 1; i <= 6; i++) bits += (PARITY[d[0]][i - 1] === 'L' ? L : G)[d[i]]
  bits += '01010'
  for (let i = 7; i <= 12; i++) bits += R[d[i]]
  return bits + '101'
}

/** Grayscale picture of the code: `px` pixels per module, 10 modules of quiet zone, some grey noise. */
function render(code: string, px = 3, height = 60): { lum: Uint8ClampedArray; width: number; height: number } {
  const modules = '0'.repeat(10) + ean13Modules(code) + '0'.repeat(10)
  const width = modules.length * px
  const lum = new Uint8ClampedArray(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const bar = modules[Math.floor(x / px)] === '1'
      lum[y * width + x] = (bar ? 30 : 225) + ((x * 7 + y * 13) % 11) - 5
    }
  }
  return { lum, width, height }
}

describe('barcode decoder', () => {
  it('reads EAN-13 codes', () => {
    for (const code of ['5711953068881', '4016241030573', '8410188012092']) {
      const { lum, width, height } = render(code)
      expect(decodeLuminance(lum, width, height)).toBe(code)
    }
  })

  it('reads from canvas RGBA pixels', () => {
    const { lum, width, height } = render('5711953068881', 2)
    const rgba = new Uint8ClampedArray(width * height * 4)
    for (let i = 0; i < lum.length; i++) rgba.set([lum[i], lum[i], lum[i], 255], i * 4)
    expect(decodeRgba(rgba, width, height)).toBe('5711953068881')
  })

  it('returns null when there is no code', () => {
    const blank = new Uint8ClampedArray(300 * 60).fill(200)
    expect(decodeLuminance(blank, 300, 60)).toBeNull()
  })

  it('refuses a code whose check digit is wrong', () => {
    const { lum, width, height } = render('5711953068882')
    expect(decodeLuminance(lum, width, height)).toBeNull()
  })
})
