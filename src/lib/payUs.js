// Pay Us: the owner's Pay What You Want checkout, shown inside the widget panel.
// The checkout page itself is hosted by MyPowerly; the widget only frames it.
// The widget id comes from the public widget settings (pay_us_widget_id).

export const PAY_US_ORIGIN = 'https://pricingwidget.mypowerly.com';

const WIDGET_ID = /^[A-Za-z0-9-]{8,64}$/;

const clean = value => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

/** The Pay What You Want widget id from the public settings, or null when none is set. */
export function readPayUsWidget(settings) {
  const raw = clean(settings?.pay_us_widget_id ?? settings?.payment_widget_id);
  return WIDGET_ID.test(raw) ? { id: raw } : null;
}

// Local preview only: ?dev=true&payWidget=<widget id> on localhost shows the panel
// without a backend setting. Ignored on any real website.
export function readDevPayUsWidget(search, hostname) {
  if (!['localhost', '127.0.0.1'].includes(hostname)) return null;
  const params = new URLSearchParams(search);
  if (params.get('dev') !== 'true') return null;
  return readPayUsWidget({ pay_us_widget_id: params.get('payWidget') });
}

/** Address of the hosted checkout in its compact embedded layout. */
export function buildPayUsUrl(widget) {
  if (!widget || !WIDGET_ID.test(widget.id)) return '';
  return `${PAY_US_ORIGIN}/?slug=${encodeURIComponent(widget.id)}&embed=1`;
}

const KNOWN = new Set(['payment_processing', 'payment_ready', 'payment_succeeded', 'resize']);
const MIN_HEIGHT = 320;
const MAX_HEIGHT = 2400;

/**
 * Reads a message from the checkout frame. It is trusted only when it comes from
 * the MyPowerly checkout origin and from that exact frame window.
 */
export function readPayUsMessage(event, frameWindow) {
  if (!event || !frameWindow) return null;
  if (event.origin !== PAY_US_ORIGIN || event.source !== frameWindow) return null;
  const data = event.data;
  if (!data || typeof data !== 'object' || !KNOWN.has(data.type)) return null;
  if (data.type === 'resize') {
    const height = Number(data.height);
    if (!Number.isFinite(height)) return null;
    return { type: 'resize', height: Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(height))) };
  }
  return { type: data.type };
}
