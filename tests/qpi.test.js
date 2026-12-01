import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSupabaseMock,
  flush,
  loadPage,
  submit,
} from './helpers/harness.js';

const USER = {
  id: 'user-1',
  email: 'avel@example.com',
  user_metadata: { username: 'avelstudent' },
};

test('QPI calculator computes the weighted average, honors, and saves history', async () => {
  const supabase = createSupabaseMock({
    user: USER,
    tables: { qpi_history: [] },
  });

  const { window, document } = await loadPage(
    'Public/Homepage/QPICompute/QPI.html',
    {
      supabase,
      url: 'https://avelhub.test/Public/Homepage/QPICompute/QPI.html',
    },
  );

  document.querySelector('.dropdown').value = '2';
  submit(window, document.querySelector('.form-container'));
  await flush();

  const units = [...document.querySelectorAll('.dropdown3')];
  const grades = [...document.querySelectorAll('.dropdown2')];
  assert.equal(units.length, 2);
  assert.equal(grades.length, 2);

  units[0].value = '3';
  grades[0].value = '4.0';
  units[1].value = '3';
  grades[1].value = '3.0';

  submit(window, document.getElementById('qpi-form-container'));
  await flush();

  assert.equal(document.getElementById('result2').textContent, 'QPI = 3.50');
  assert.match(document.querySelector('.tagYes').textContent, /Yes/);
  assert.match(document.querySelector('.honor2').textContent, /Second Honor/);

  assert.equal(supabase.db.qpi_history.length, 1);
  assert.equal(supabase.db.qpi_history[0].qpi, 3.5);
  assert.equal(supabase.db.qpi_history[0].total_units, 6);
  assert.equal(supabase.db.qpi_history[0].honor_status, 'Second Honor');
  assert.equal(supabase.db.qpi_history[0].user_id, USER.id);
});

test('QPI calculator reports no honor below the threshold', async () => {
  const supabase = createSupabaseMock({
    user: USER,
    tables: { qpi_history: [] },
  });

  const { window, document } = await loadPage(
    'Public/Homepage/QPICompute/QPI.html',
    {
      supabase,
      url: 'https://avelhub.test/Public/Homepage/QPICompute/QPI.html',
    },
  );

  document.querySelector('.dropdown').value = '1';
  submit(window, document.querySelector('.form-container'));
  await flush();

  document.querySelector('.dropdown3').value = '3';
  document.querySelector('.dropdown2').value = '2.0';
  submit(window, document.getElementById('qpi-form-container'));
  await flush();

  assert.equal(document.getElementById('result2').textContent, 'QPI = 2.00');
  assert.equal(supabase.db.qpi_history[0].honor_status, 'None');
  assert.match(document.querySelector('.tagNo').textContent, /No/);
});
