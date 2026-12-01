import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseMock, flush, loadPage, submit } from './helpers/harness.js';

const NEW_USER = {
  id: 'new-user-1',
  email: 'new@example.com',
  user_metadata: { username: 'newstudent' },
};

function fillSignup(window, document) {
  document.getElementById('name').value = 'newstudent';
  document.getElementById('email').value = 'new@example.com';
  document.getElementById('password').value = 'hunter2hunter2';
  submit(window, document.getElementById('signup-form'));
}

test('signup creates the auth user, profile row, and redirects to the dashboard', async () => {
  const supabase = createSupabaseMock({
    session: null,
    signUpResult: {
      data: { user: NEW_USER, session: { user: NEW_USER } },
      error: null,
    },
  });

  const { window, document } = await loadPage('Public/Login/signup.html', {
    supabase,
    url: 'https://avelhub.test/signup',
  });

  fillSignup(window, document);
  await flush();

  assert.equal(supabase.calls.signUp[0].email, 'new@example.com');
  assert.equal(supabase.calls.signUp[0].password, 'hunter2hunter2');
  assert.equal(supabase.calls.signUp[0].options.data.username, 'newstudent');

  const profile = supabase.db.profiles.find((row) => row.id === NEW_USER.id);
  assert.ok(profile, 'expected a profiles row to be created');
  assert.equal(profile.username, 'newstudent');

  assert.ok(window.__navigations.includes('/Public/Homepage/homepage.html'));
});

test('signup without a session asks the user to confirm their email', async () => {
  const supabase = createSupabaseMock({
    session: null,
    signUpResult: {
      data: { user: NEW_USER, session: null },
      error: null,
    },
  });

  const { window, document } = await loadPage('Public/Login/signup.html', {
    supabase,
    url: 'https://avelhub.test/signup',
  });

  fillSignup(window, document);
  await flush();

  assert.equal(window.__navigations.length, 0);
  assert.match(
    document.getElementById('error-message').textContent,
    /check your email/i,
  );
});
