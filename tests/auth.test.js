import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseMock, loadPage } from './helpers/harness.js';

const USER = {
  id: 'user-1',
  email: 'avel@example.com',
  user_metadata: {
    username: 'avelstudent',
    avatar_url: 'https://example.com/metadata-avatar.png',
  },
};

test('auth guard redirects signed-out visitors to the login page', async () => {
  const supabase = createSupabaseMock({ session: null });

  const { window } = await loadPage('Public/Homepage/homepage.html', {
    supabase,
    url: 'https://avelhub.test/Public/Homepage/homepage.html',
  });

  assert.ok(window.__navigations.length > 0, 'expected a redirect');
  assert.deepEqual(
    [...new Set(window.__navigations)],
    ['/Public/Login/login.html'],
  );
});

test('auth guard renders the profile username and avatar for signed-in users', async () => {
  const supabase = createSupabaseMock({
    user: USER,
    tables: {
      profiles: [
        {
          id: USER.id,
          username: 'avelstudent',
          avatar_url: 'https://example.com/profile-avatar.png',
        },
      ],
    },
  });

  const { window, document } = await loadPage(
    'Public/Homepage/homepage.html',
    {
      supabase,
      url: 'https://avelhub.test/Public/Homepage/homepage.html',
    },
  );

  assert.equal(window.__navigations.length, 0);
  assert.equal(document.getElementById('user-display').textContent, 'avelstudent');
  assert.equal(
    document.getElementById('avatar-img').src,
    'https://example.com/profile-avatar.png',
  );
});

test('auth guard falls back to auth metadata when no profile row exists', async () => {
  const supabase = createSupabaseMock({ user: USER, tables: { profiles: [] } });

  const { document } = await loadPage('Public/Homepage/homepage.html', {
    supabase,
    url: 'https://avelhub.test/Public/Homepage/homepage.html',
  });

  assert.equal(document.getElementById('user-display').textContent, 'avelstudent');
  assert.equal(
    document.getElementById('avatar-img').src,
    USER.user_metadata.avatar_url,
  );
});
