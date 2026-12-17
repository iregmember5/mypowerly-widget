// Reads the owner's QR contact form from the public widget settings.
// Settings may list full forms ({ id, title, url }) or only ids (qr_form_ids).
// Only https links on mypowerly.com are accepted, because the form is shown in
// an iframe inside the widget.
const FORM_ORIGIN_OK = /^https:\/\/([a-z0-9-]+\.)*mypowerly\.com\//i;
const DEFAULT_TITLE = 'Share your contact details';

function toForm(entry) {
  if (!entry) return null;
  const id = typeof entry === 'string' ? entry : entry.id;
  const raw = typeof entry === 'string' ? '' : entry.url || entry.link || entry.qr_link || '';
  const url = raw || (id && /^[A-Za-z0-9-]+$/.test(String(id)) ? `https://mypowerly.com/forms/${id}` : '');
  if (!url || !FORM_ORIGIN_OK.test(url)) return null;
  const title = (typeof entry === 'string' ? '' : String(entry.title || '')).trim();
  return { id: String(id || url), title: title || DEFAULT_TITLE, url };
}

export function readContactForm(settings) {
  const list = settings?.qr_forms ?? settings?.qr_form_ids ?? (settings?.contact_form_id ? [settings.contact_form_id] : []);
  if (!Array.isArray(list)) return null;
  for (const entry of list) {
    const form = toForm(entry);
    if (form) return form;
  }
  return null;
}

// Local preview only: ?dev=true&qrForm=<form id> on localhost shows the QR panel
// without a backend setting. Ignored on any real website.
export function readDevContactForm(search, hostname) {
  if (!['localhost', '127.0.0.1'].includes(hostname)) return null;
  const params = new URLSearchParams(search);
  if (params.get('dev') !== 'true') return null;
  const id = params.get('qrForm');
  return id ? readContactForm({ qr_form_ids: [id] }) : null;
}

// Custom launcher images (parrot and egg) from the public widget settings.
// Only https links are used; an empty value means the default image.
export function readLauncherImages(settings) {
  const pick = value => (typeof value === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(value.trim()) ? value.trim() : '');
  return {
    parrot: pick(settings?.widget_image_url),
    egg: pick(settings?.widget_side_hero_image_url),
  };
}
