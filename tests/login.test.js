import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseMock, flush, loadPage, submit } from './helpers/harness.js';

const USER = {
  id: 'user-1',
  email: 'avel@example.com',
  user_metadata: { username: 'avelstudent' },
};

test('login resolves a username through the RPC and stores the username', async () => {
  const supabase = createSupabaseMock({
    user: USER,
    session: null,
    rpc: {
      get_email_by_username: () => ({
        data: [{ email: 'avel@example.com' }],
        error: null,
      }),
    },
    signInResult: {
      data: { user: USER, session: { user: USER } },
      error: null,
    },
  });

  const { window, document } = await loadPage('Public/Login/login.html', {
    supabase,
    url: 'https://avelhub.test/login',
  });

  document.getElementById('username').value = 'avelstudent';
  document.getElementById('password').value = 'correct horse';
  submit(window, document.getElementById('login-form'));
  await flush();

  assert.equal(supabase.calls.rpc[0].name, 'get_email_by_username');
  assert.equal(supabase.calls.rpc[0].args.p_username, 'avelstudent');
  assert.equal(
    supabase.calls.signInWithPassword[0].email,
    'avel@example.com',
  );
  assert.equal(
    supabase.calls.signInWithPassword[0].password,
    'correct horse',
  );
  assert.equal(window.localStorage.getItem('avelhub_user'), 'avelstudent');
  assert.ok(
    window.__navigations.includes('/Public/Homepage/homepage.html'),
    'expected redirect to the dashboard',
  );
});

test('login accepts an email directly without calling the username RPC', async () => {
  const supabase = createSupabaseMock({
    user: USER,
    session: null,
    signInResult: {
      data: { user: USER, session: { user: USER } },
      error: null,
    },
  });

  const { window, document } = await loadPage('Public/Login/login.html', {
    supabase,
    url: 'https://avelhub.test/login',
  });

  document.getElementById('username').value = 'avel@example.com';
  document.getElementById('password').value = 'correct horse';
  submit(window, document.getElementById('login-form'));
  await flush();

  assert.equal(supabase.calls.rpc.length, 0);
  assert.equal(
    supabase.calls.signInWithPassword[0].email,
    'avel@example.com',
  );
  assert.ok(window.__navigations.includes('/Public/Homepage/homepage.html'));
});

test('visiting login while signed in redirects to the dashboard', async () => {
  const supabase = createSupabaseMock({ user: USER });

  const { window } = await loadPage('Public/Login/login.html', {
    supabase,
    url: 'https://avelhub.test/login',
  });

  assert.ok(window.__navigations.includes('/Public/Homepage/homepage.html'));
});

test('failed login shows an error and does not navigate', async () => {
  const supabase = createSupabaseMock({
    session: null,
    rpc: {
      get_email_by_username: () => ({
        data: [{ email: 'avel@example.com' }],
        error: null,
      }),
    },
    signInResult: {
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    },
  });

  const { window, document } = await loadPage('Public/Login/login.html', {
    supabase,
    url: 'https://avelhub.test/login',
  });

  document.getElementById('username').value = 'avelstudent';
  document.getElementById('password').value = 'wrong';
  submit(window, document.getElementById('login-form'));
  await flush();

  assert.equal(window.__navigations.length, 0);
  assert.match(
    document.getElementById('error-message').textContent,
    /Invalid login credentials/,
  );
});
