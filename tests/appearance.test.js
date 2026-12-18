import test from 'node:test';
import assert from 'node:assert/strict';
import { readAppearance, shade, DEFAULT_APPEARANCE } from '../src/lib/appearance.js';

test('no appearance means defaults', () => {
  assert.deepEqual(readAppearance({}), DEFAULT_APPEARANCE);
  assert.deepEqual(readAppearance({ widget_appearance: 'x' }), DEFAULT_APPEARANCE);
});

test('valid values are kept and trimmed', () => {
  const a = readAppearance({ widget_appearance: {
    header_logo_url: 'https://cdn.example.com/logo.png', welcome_title: '  Welcome   Jennifer ', header_title: '  Jennifer   Rene ',
    primary_color: '#0A3FA8', continue_label: 'Go', show_badge: false,
  } });
  assert.equal(a.headerLogo, 'https://cdn.example.com/logo.png');
  assert.equal(a.welcomeTitle, 'Welcome Jennifer');
  assert.equal(a.headerTitle, 'Jennifer Rene');
  assert.equal(a.primaryColor, '#0a3fa8');
  assert.equal(a.showBadge, false);
});

test('unsafe values are dropped', () => {
  const a = readAppearance({ widget_appearance: {
    header_logo_url: 'http://x.com/a.png', welcome_image_url: 'javascript:alert(1)',
    primary_color: 'red', accent_color: 'url(x)',
    partner_logos: [{ image_url: 'data:image/png;base64,AAAA' }, { image_url: 'https://x.com/ok.png', link_url: 'ftp://x' }],
  } });
  assert.equal(a.headerLogo, '');
  assert.equal(a.welcomeImage, '');
  assert.equal(a.primaryColor, '');
  assert.equal(a.accentColor, '');
  assert.equal(a.partnerLogos.length, 1);
  assert.equal(a.partnerLogos[0].linkUrl, '');
});

test('at most three partner logos', () => {
  const logos = Array.from({ length: 6 }, (_, i) => ({ image_url: `https://x.com/${i}.png` }));
  assert.equal(readAppearance({ widget_appearance: { partner_logos: logos } }).partnerLogos.length, 3);
});

test('shade darkens a color', () => {
  assert.equal(shade('#ffffff', 0.5), '#808080');
  assert.equal(shade('#000000', 0.5), '#000000');
});
