import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

test('popover renders recent items and accessible controls', async () => {
  const server = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent' });
  try {
    const { NotificationPopover } = await server.ssrLoadModule('/src/components/navigation/NotificationBell.jsx');
    const items = Array.from({ length: 6 }, (_, index) => ({ id: String(index), title: `Item ${index}`, message: 'Update', category: 'booking', status: index ? 'read' : 'unread' }));
    const html = renderToStaticMarkup(React.createElement(NotificationPopover, { items, onMarkAll: () => {}, onSelect: () => {}, onViewAll: () => {} }));
    assert.match(html, /Mark all read/);
    assert.match(html, /View all notifications/);
    assert.match(html, /Item 0/);
    assert.doesNotMatch(html, /Item 5/);
    assert.match(html, /Unread/);
  } finally { await server.close(); }
});

test('category destinations respect existing permissions and unknown categories fall back', async () => {
  const { notificationDestination } = await import('../src/components/navigation/notificationPopover.js');
  assert.equal(notificationDestination({ category: 'booking' }, 'Admin'), '#/bookings');
  assert.equal(notificationDestination({ category: 'booking' }, 'Trainer'), '#/notifications');
  assert.equal(notificationDestination({ category: 'class_timetable' }, 'Trainer'), '#/notifications');
  assert.equal(notificationDestination({ category: 'payment' }, 'Accountant'), '#/payments');
  assert.equal(notificationDestination({ category: 'payment' }, 'Trainer'), '#/notifications');
  assert.equal(notificationDestination({ category: 'report' }, 'Admin'), '#/notifications');
  assert.equal(notificationDestination({ category: 'unknown' }, 'Admin'), '#/notifications');
});

test('selection marks unread before navigation and does not navigate on failure', async () => {
  const { openNotification } = await import('../src/components/navigation/notificationPopover.js');
  const events = [];
  await openNotification({ id: '7', status: 'unread', category: 'subscription' }, 'Admin', async id => events.push(`read:${id}`), path => events.push(path));
  assert.deepEqual(events, ['read:7', '#/subscriptions']);
  await openNotification({ id: '8', status: 'read', category: 'payment' }, 'Trainer', () => { throw Error('unexpected'); }, path => events.push(path));
  assert.equal(events.at(-1), '#/notifications');
  await assert.rejects(openNotification({ id: '9', status: 'unread' }, 'Admin', async () => { throw Error('network'); }, () => events.push('navigated')));
  assert.notEqual(events.at(-1), 'navigated');
});

test('outside pointer closes the popover; Escape closes and restores bell focus', async () => {
  const { registerPopoverDismissal } = await import('../src/components/navigation/notificationPopover.js');
  const handlers = {};
  const doc = { addEventListener: (name, fn) => { handlers[name] = fn; }, removeEventListener: name => { delete handlers[name]; } };
  const inside = {};
  let closes = 0;
  let focused = 0;
  const dispose = registerPopoverDismissal({ document: doc, root: { contains: target => target === inside }, bell: { focus: () => { focused++; } }, close: () => { closes++; } });
  handlers.pointerdown({ target: inside });
  assert.equal(closes, 0);
  handlers.pointerdown({ target: {} });
  assert.equal(closes, 1);
  let prevented = false;
  handlers.keydown({ key: 'Escape', preventDefault: () => { prevented = true; } });
  assert.equal(closes, 2);
  assert.equal(focused, 1);
  assert.equal(prevented, true);
  dispose();
  assert.deepEqual(handlers, {});
});
