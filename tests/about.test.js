import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseMock, loadPage } from './helpers/harness.js';

const USER = {
  id: 'user-1',
  email: 'avel@example.com',
  user_metadata: { username: 'avelstudent' },
};

test('about page loads for a signed-in user and shows their profile', async () => {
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
      classes: [],
    },
  });

  const { window, document, errors } = await loadPage('Public/Homepage/About/about.html', {
    supabase,
    url: 'https://avelhub.test/Public/Homepage/About/about.html',
  });

  assert.equal(errors.length, 0);
  assert.equal(window.__navigations.length, 0);
  assert.equal(document.getElementById('user-display').textContent, 'avelstudent');
  assert.equal(
    document.getElementById('avatar-img').src,
    'https://example.com/profile-avatar.png',
  );
});
