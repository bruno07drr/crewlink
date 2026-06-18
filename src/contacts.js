// Pull a recruiter contact out of a vacancy posting so the Mini App can build
// a one-tap "send application" destination.
export function extractContacts(text) {
  const t = String(text || '');
  const email = ((t.match(/[\w.+-]+@[\w-]+\.[\w.-]{2,}/) || [])[0] || '').replace(/[.,;:]+$/, '') || null;
  // Telegram: a standalone @handle or t.me/ link only. Strip the email first
  // and require the @ not to follow a word char/dot, so an email like
  // crewing@lighthaus-marine.eu can never be read as the handle @lighthaus.
  const noEmail = email ? t.split(email).join(' ') : t;
  const tg = (noEmail.match(/(?:(?<![\w.@])@|t\.me\/)([A-Za-z][A-Za-z0-9_]{4,31})\b/) || [])[1] || null;
  const phoneRaw = (t.match(/\+?\d[\d\s()\-]{8,}\d/) || [])[0] || null;
  const phone = phoneRaw ? phoneRaw.replace(/[^\d+]/g, '') : null;
  return { email, telegram: tg, phone };
}

// Where the "Send" button should go, given contacts + the source url, with the
// application text prefilled where the channel supports it.
export function applyDestination(contacts, sourceUrl, message) {
  const text = encodeURIComponent(message || '');
  if (contacts?.telegram) {
    return { kind: 'telegram', url: `https://t.me/${contacts.telegram}?text=${text}` };
  }
  if (contacts?.email) {
    const subject = encodeURIComponent('Application — seafarer');
    return { kind: 'email', url: `mailto:${contacts.email}?subject=${subject}&body=${text}` };
  }
  return { kind: 'source', url: sourceUrl };
}
