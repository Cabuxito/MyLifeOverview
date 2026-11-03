// Supabase lets the project choose an email OTP length of 6–10 digits (newer projects default to 8),
// so the app accepts the whole range instead of assuming one.
export const OTP_MIN_LENGTH = 6
export const OTP_MAX_LENGTH = 10

export function authErrorMessage(error: { message?: string; status?: number; code?: string }): string {
  const text = `${error.code ?? ''} ${error.message ?? ''}`.toLowerCase()
  if (error.status === 429 || text.includes('rate limit') || text.includes('over_email_send_rate_limit')) {
    return 'Has pedido demasiados códigos. Espera un minuto y vuelve a intentarlo.'
  }
  if (text.includes('expired') || text.includes('invalid') || text.includes('otp')) {
    return 'Código incorrecto o caducado. Revisa el email o pide uno nuevo.'
  }
  if (text.includes('fetch') || text.includes('network')) {
    return 'Sin conexión. Comprueba tu internet e inténtalo de nuevo.'
  }
  return 'Algo ha fallado. Inténtalo de nuevo.'
}
