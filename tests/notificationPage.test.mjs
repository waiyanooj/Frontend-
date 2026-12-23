import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

test('announcement controls render only for Admin and the bell shows the session unread count', async () => {
  const server = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'silent' });
  try {
    const [{ default: Page }, { default: Bell }, { AuthContext }, { DataContext }] = await Promise.all([
      server.ssrLoadModule('/src/features/notifications/pages/NotificationListPage.jsx'),
      server.ssrLoadModule('/src/components/navigation/NotificationBell.jsx'),
      server.ssrLoadModule('/src/features/auth/context/authContext.js'),
      server.ssrLoadModule('/src/lib/dataContext.js'),
    ]);
    const render = (role, session) => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      client.setQueryData(['notifications', session, 'unread-count'], 3);
      const auth = { user: { id: 1, role }, sessionVersion: session, withAccessToken: () => {} };
      return renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
        React.createElement(DataContext.Provider, { value: { data: { notification_recipients: [] } } },
          React.createElement(AuthContext.Provider, { value: auth }, React.createElement(React.Fragment, null, React.createElement(Bell), React.createElement(Page))))));
    };
    const admin = render('Admin', 'a');
    assert.match(admin, /Create announcement/);
    assert.match(admin, /Announcement history/);
    assert.match(admin, /Notifications, 3 unread/);
    const trainer = render('Trainer', 'b');
    assert.doesNotMatch(trainer, /Create announcement|Announcement history/);
  } finally { await server.close(); }
});
