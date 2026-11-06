// Deep imports: only the EAN/UPC reader, not ZXing's QR, PDF417, Aztec and DataMatrix code (a third of the size).
import BarcodeFormat from '@zxing/library/esm/core/BarcodeFormat'
import BinaryBitmap from '@zxing/library/esm/core/BinaryBitmap'
import HybridBinarizer from '@zxing/library/esm/core/common/HybridBinarizer'
import DecodeHintType from '@zxing/library/esm/core/DecodeHintType'
import MultiFormatUPCEANReader from '@zxing/library/esm/core/oned/MultiFormatUPCEANReader'
import RGBLuminanceSource from '@zxing/library/esm/core/RGBLuminanceSource'

// Safari (and so every browser on iOS) has no BarcodeDetector, so frames are decoded in JavaScript with ZXing.
// Pure JS rather than WebAssembly keeps the CSP free of 'wasm-unsafe-eval'. Loaded only when the scanner opens.

const hints = new Map<DecodeHintType, unknown>([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]],
  [DecodeHintType.TRY_HARDER, true],
])
const reader = new MultiFormatUPCEANReader(hints)

/** Decodes a grayscale image (one byte per pixel). Returns the digits, or null when there is no readable code. */
export function decodeLuminance(luminance: Uint8ClampedArray, width: number, height: number): string | null {
  try {
    const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(luminance, width, height)))
    return reader.decode(bitmap, hints).getText()
  } catch {
    return null // NotFound / Checksum / Format: just no code in this frame
  }
}

/** RGBA pixels (canvas ImageData) → grayscale → decode. */
export function decodeRgba(rgba: Uint8ClampedArray, width: number, height: number): string | null {
  const luminance = new Uint8ClampedArray(width * height)
  for (let i = 0, p = 0; i < luminance.length; i++, p += 4) {
    luminance[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8
  }
  return decodeLuminance(luminance, width, height)
}
