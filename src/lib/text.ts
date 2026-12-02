// Small text helpers shared by several screens.

/** Lower case, no accents, single spaces: "Mañana  Pasó" → "manana paso". For matching what people type. */
export function fold(text: string | null | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** A typed number with a decimal comma or point: "30,5" or "30.5" → 30.5; empty or not a number → null. */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  const n = Number(trimmed.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}
