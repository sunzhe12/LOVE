// Pairing is never automatic. Both QR formats use the fragment so the invitation
// is not sent in the HTTP request for the document, nor in referrers.
export const trial = location.pathname.replace(/\/$/, '') === '/trial'
export function readEntry() {
  const fragment = new URLSearchParams(location.hash.slice(1))
  const create = fragment.get('try') || ''
  const invite = (fragment.get('join') || '').toUpperCase()
  if (fragment.has('join') || fragment.has('try'))
    history.replaceState(history.state, '', location.pathname + location.search)
  if (trial && /^[a-f0-9]{32}$/.test(create)) sessionStorage.setItem('trial-create', create)
  // A broken join link is different from a normal launch.
  if (!fragment.has('join')) return undefined
  return /^[A-HJ-NP-Z2-9]{16}$/.test(invite) ? invite : ''
}
export const startInvite = readEntry()
export const trialPermission = () => (trial ? sessionStorage.getItem('trial-create') || '' : '')
export function invitationLink(base: string, code: string) {
  if (!code || (base && base !== location.origin)) return ''
  if (
    !trial &&
    (['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname) || location.protocol !== 'https:')
  )
    return ''
  return location.origin + (trial ? '/trial' : '/') + '#join=' + code
}
