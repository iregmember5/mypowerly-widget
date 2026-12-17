import test from 'node:test';
import assert from 'node:assert/strict';
import { readContactForm, readDevContactForm } from '../src/lib/contactForms.js';

test('no contact form when settings have none', () => {
  assert.equal(readContactForm({}), null);
  assert.equal(readContactForm(undefined), null);
});

test('builds the public form link from an id', () => {
  const form = readContactForm({ qr_form_ids: ['63ce5d2b-e954-48e7-b3c8-53710f788d0f'] });
  assert.equal(form.url, 'https://mypowerly.com/forms/63ce5d2b-e954-48e7-b3c8-53710f788d0f');
  assert.equal(form.title, 'Share your contact details');
});

test('uses the title and link of a full form', () => {
  const form = readContactForm({ qr_forms: [{ id: 'a1', title: "Jennifer's Contact Form", url: 'https://mypowerly.com/forms/a1' }] });
  assert.equal(form.title, "Jennifer's Contact Form");
});

test('rejects links outside mypowerly.com and plain http', () => {
  assert.equal(readContactForm({ qr_forms: [{ id: 'x', url: 'https://evil.example.com/forms/x' }] }), null);
  assert.equal(readContactForm({ qr_forms: [{ id: 'x', url: 'http://mypowerly.com/forms/x' }] }), null);
  assert.equal(readContactForm({ qr_form_ids: ['../../etc'] }), null);
});

test('dev preview works only on localhost with dev=true', () => {
  const id = '63ce5d2b-e954-48e7-b3c8-53710f788d0f';
  assert.ok(readDevContactForm(`?dev=true&qrForm=${id}`, 'localhost'));
  assert.equal(readDevContactForm(`?dev=true&qrForm=${id}`, 'example.com'), null);
  assert.equal(readDevContactForm(`?qrForm=${id}`, 'localhost'), null);
});
