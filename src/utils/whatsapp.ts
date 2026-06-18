// WhatsApp click-to-chat helpers — used to deliver invite links without any
// outbound email infrastructure. The admin/manager clicks "Send" manually inside WhatsApp.

function normalizePhone(phone: string): string {
  let digits = (phone || '').replace(/\D/g, '')
  if (!digits) return ''
  // Saudi local format starting with 0 (e.g. 05XXXXXXXX) -> prefix country code 966
  if (digits.startsWith('0')) {
    digits = '966' + digits.slice(1)
  } else if (digits.startsWith('5') && digits.length === 9) {
    // Local number without leading 0 (e.g. 5XXXXXXXX)
    digits = '966' + digits
  }
  // Otherwise assume it already includes a country code (e.g. 966XXXXXXXXX or other country)
  return digits
}

export function buildWhatsAppInviteUrl(phone: string, message: string): string {
  const digits = normalizePhone(phone)
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

export function openWhatsAppInvite(phone: string, message: string): void {
  const url = buildWhatsAppInviteUrl(phone, message)
  window.open(url, '_blank')
}
