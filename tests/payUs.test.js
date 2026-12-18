import test from 'node:test';
import assert from 'node:assert/strict';
import { PAY_US_ORIGIN, buildPayUsUrl, readDevPayUsWidget, readPayUsMessage, readPayUsWidget } from '../src/lib/payUs.js';

const ID = '7831218f-800b-4b8b-98d2-af94f9d796f1';

test('no widget when settings have none or an invalid id', () => {
  assert.equal(readPayUsWidget({}), null);
  assert.equal(readPayUsWidget(undefined), null);
  assert.equal(readPayUsWidget({ pay_us_widget_id: '../../etc' }), null);
  assert.equal(readPayUsWidget({ pay_us_widget_id: 'a b' }), null);
  assert.equal(readPayUsWidget({ pay_us_widget_id: 'x' }), null);
});

test('reads the widget id from the public settings', () => {
  assert.deepEqual(readPayUsWidget({ pay_us_widget_id: ID }), { id: ID });
  assert.deepEqual(readPayUsWidget({ payment_widget_id: ` ${ID} ` }), { id: ID });
});

test('builds the compact embedded checkout address', () => {
  assert.equal(buildPayUsUrl({ id: ID }), `${PAY_US_ORIGIN}/?slug=${ID}&embed=1`);
  assert.equal(buildPayUsUrl(null), '');
  assert.equal(buildPayUsUrl({ id: '../x' }), '');
});

test('dev preview works only on localhost with dev=true', () => {
  assert.deepEqual(readDevPayUsWidget(`?dev=true&payWidget=${ID}`, 'localhost'), { id: ID });
  assert.equal(readDevPayUsWidget(`?dev=true&payWidget=${ID}`, 'example.com'), null);
  assert.equal(readDevPayUsWidget(`?payWidget=${ID}`, 'localhost'), null);
});

test('accepts messages only from the checkout frame and origin', () => {
  const frame = {};
  const good = { origin: PAY_US_ORIGIN, source: frame };
  assert.deepEqual(readPayUsMessage({ ...good, data: { type: 'payment_succeeded' } }, frame), { type: 'payment_succeeded' });
  assert.equal(readPayUsMessage({ origin: 'https://evil.example', source: frame, data: { type: 'payment_succeeded' } }, frame), null);
  assert.equal(readPayUsMessage({ origin: PAY_US_ORIGIN, source: {}, data: { type: 'payment_succeeded' } }, frame), null);
  assert.equal(readPayUsMessage({ ...good, data: { type: 'other' } }, frame), null);
  assert.equal(readPayUsMessage({ ...good, data: 'payment_succeeded' }, frame), null);
  assert.equal(readPayUsMessage({ ...good, data: { type: 'payment_succeeded' } }, null), null);
});

test('keeps the reported height within sensible bounds', () => {
  const frame = {};
  const at = height => readPayUsMessage({ origin: PAY_US_ORIGIN, source: frame, data: { type: 'resize', height } }, frame);
  assert.deepEqual(at(900), { type: 'resize', height: 900 });
  assert.equal(at(10).height, 320);
  assert.equal(at(999999).height, 2400);
  assert.equal(at('abc'), null);
});
