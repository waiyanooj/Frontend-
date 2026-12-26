import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

test('staff access requires the backend email and password form', async t => {
  const server = await createServer({
    configFile: false,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'silent',
  });
  t.after(() => server.close());
  const { default: RequireAuth } = await server.ssrLoadModule('/src/features/auth/guards/RequireAuth.jsx');
  const { AuthContext } = await server.ssrLoadModule('/src/features/auth/context/authContext.js');
  const render = auth => renderToStaticMarkup(
    React.createElement(AuthContext.Provider, { value: auth },
      React.createElement(RequireAuth, null, 'Workspace content')),
  );

  await t.test('development uses the staff sign-in form even without a configured API origin', async () => {
    const { default: AuthProvider } = await server.ssrLoadModule('/src/features/auth/context/AuthProvider.jsx');
    const html = renderToStaticMarkup(React.createElement(AuthProvider, null,
      React.createElement(RequireAuth, null, 'Workspace content')));
    assert.match(html, /type="email"/);
    assert.match(html, /type="password"/);
    assert.doesNotMatch(html, /type="radio"|Demo workspace|Workspace content/);
  });

  await t.test('staff access uses email and password without a role picker', () => {
    const html = render({});
    assert.match(html, /type="email"/);
    assert.match(html, /type="password"/);
    assert.match(html, /autoComplete="current-password"/i);
    assert.match(html, /aria-label="Show password"/);
    assert.match(html, /Visit member site/);
    assert.doesNotMatch(html, /type="radio"/);
  });

  await t.test('restoring and recoverable sessions have accessible feedback', () => {
    const loading = render({ status: 'initializing' });
    assert.match(loading, /role="status"/);
    assert.doesNotMatch(loading, /<form|Workspace content/);
    const failed = render({ recoverable: true, error: new Error('private detail') });
    assert.match(failed, /role="alert"/);
    assert.doesNotMatch(failed, /private detail/);
    assert.equal(render({ user: { role: 'Admin' } }), 'Workspace content');
    assert.equal(render({ memberPreview: true }), 'Workspace content');
  });
});
