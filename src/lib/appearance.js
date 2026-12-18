// Owner-chosen look of the widget panel, from the public widget settings
// (settings.widget_appearance). Every value is optional: an empty value means
// "keep the default". Everything is validated here because it comes from
// stored settings and is shown on third-party websites.
const HEX = /^#[0-9a-f]{6}$/i;
const HTTPS_URL = /^https:\/\/[^\s"'<>]+$/i;

const text = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const color = value => (typeof value === 'string' && HEX.test(value.trim()) ? value.trim().toLowerCase() : '');
const url = value => (typeof value === 'string' && HTTPS_URL.test(value.trim()) && value.trim().length <= 500 ? value.trim() : '');

export const DEFAULT_APPEARANCE = Object.freeze({
  headerLogo: '', headerTitle: '', primaryColor: '', accentColor: '',
  welcomeTitle: '', welcomeText: '', welcomeImage: '',
  badgeText: '', showBadge: true,
  serviceLabel: '', continueLabel: '',
  partnerLogos: [],
});

/** Darkens a #rrggbb color by mixing it with black (amount 0..1). */
export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const mix = channel => Math.round(channel * (1 - amount));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => mix(c).toString(16).padStart(2, '0')).join('');
}

export function readAppearance(settings) {
  const raw = settings?.widget_appearance;
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_APPEARANCE };
  const logos = Array.isArray(raw.partner_logos) ? raw.partner_logos : [];
  return {
    headerLogo: url(raw.header_logo_url),
    headerTitle: text(raw.header_title, 60),
    primaryColor: color(raw.primary_color),
    accentColor: color(raw.accent_color),
    welcomeTitle: text(raw.welcome_title, 80),
    welcomeText: text(raw.welcome_text, 160),
    welcomeImage: url(raw.welcome_image_url),
    badgeText: text(raw.badge_text, 40),
    showBadge: raw.show_badge !== false,
    serviceLabel: text(raw.service_label, 40),
    continueLabel: text(raw.continue_label, 24),
    partnerLogos: logos
      .slice(0, 3)
      .map(logo => ({
        imageUrl: url(logo?.image_url),
        altText: text(logo?.alt_text, 80) || 'Partner logo',
        linkUrl: url(logo?.link_url),
      }))
      .filter(logo => logo.imageUrl),
  };
}
