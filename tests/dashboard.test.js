import test from 'node:test';
import assert from 'node:assert/strict';
import {
  change,
  click,
  createSupabaseMock,
  flush,
  loadPage,
} from './helpers/harness.js';

const USER = {
  id: 'user-1',
  email: 'avel@example.com',
  user_metadata: { username: 'avelstudent' },
};

const PAGE_URL = 'https://avelhub.test/Public/Homepage/homepage.html';

function dashboard(tables = {}) {
  const supabase = createSupabaseMock({ user: USER, tables });
  return { supabase, page: loadPage('Public/Homepage/homepage.html', { supabase, url: PAGE_URL }) };
}

test('dashboard filters classes by the selected semester and links to the detail page', async () => {
  const { supabase, page } = dashboard({
    classes: [
      {
        id: 'class-1',
        user_id: USER.id,
        school_year: '2nd Year, 1st Semester',
        title: 'CS 101',
        full_title: 'Introduction to Computing',
        image_url: null,
        created_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'class-2',
        user_id: USER.id,
        school_year: '3rd Year, 1st Semester',
        title: 'CS 301',
        full_title: 'Advanced Computing',
        image_url: null,
        created_at: '2026-02-01T00:00:00.000Z',
      },
    ],
  });
  const { window, document } = await page;

  const cards = document.querySelectorAll('#classesGrid .class-card-link');
  assert.equal(cards.length, 1, 'only the default semester should render');
  assert.equal(
    cards[0].getAttribute('href'),
    '/Public/Homepage/FilesPage/ClassDetail/class.html?id=class-1',
  );
  assert.match(cards[0].textContent, /CS 101/);
  assert.match(cards[0].textContent, /Introduction to Computing/);

  const selector = document.getElementById('classSemSelect');
  selector.value = '3rd_1st';
  change(window, selector);
  await flush();

  const secondCards = document.querySelectorAll('#classesGrid .class-card-link');
  assert.equal(secondCards.length, 1);
  assert.equal(
    secondCards[0].getAttribute('href'),
    '/Public/Homepage/FilesPage/ClassDetail/class.html?id=class-2',
  );
  assert.match(secondCards[0].textContent, /CS 301/);

  selector.value = '4th_1st';
  change(window, selector);
  await flush();

  assert.match(
    document.getElementById('classesGrid').textContent,
    /No classes added for this semester yet\./,
  );
  assert.equal(document.getElementById('toggleClassesBtn').style.display, 'none');
  assert.ok(supabase.calls.queries.some((query) => query.table === 'classes'));
});

test('dashboard adds, groups, and deletes tasks', async () => {
  const { supabase, page } = dashboard({
    tasks: [
      {
        id: 'task-1',
        user_id: USER.id,
        text: 'Read chapter 1',
        date: '2026-12-05',
        completed: false,
        created_at: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'task-2',
        user_id: USER.id,
        text: 'Unscheduled task',
        date: '',
        completed: false,
        created_at: '2026-12-02T00:00:00.000Z',
      },
    ],
  });
  const { window, document } = await page;

  assert.equal(document.querySelectorAll('#taskListContainer .date-card').length, 2);
  assert.match(document.getElementById('taskListContainer').textContent, /Read chapter 1/);
  assert.match(document.getElementById('taskListContainer').textContent, /Unscheduled task/);

  document.getElementById('taskInput').value = 'Write the lab report';
  document.getElementById('taskDateInput').value = '2026-12-07';
  click(window, document.getElementById('addTaskBtn'));
  await flush();

  assert.ok(
    supabase.db.tasks.some((task) => task.text === 'Write the lab report'),
    'expected the task to be saved',
  );
  assert.match(
    document.getElementById('taskListContainer').textContent,
    /Write the lab report/,
  );

  const deleteButton = document.querySelector('#taskListContainer button[data-id="task-1"]');
  assert.ok(deleteButton, 'expected a delete button for task-1');
  click(window, deleteButton);
  await flush();

  assert.ok(
    !supabase.db.tasks.some((task) => task.id === 'task-1'),
    'expected task-1 to be removed',
  );
  assert.doesNotMatch(
    document.getElementById('taskListContainer').textContent,
    /Read chapter 1/,
  );
});

test('exam checklist renders rows, persists checkbox changes, and supports add/delete', async () => {
  const { supabase, page } = dashboard({
    exam_checklist: [
      {
        id: 'check-1',
        user_id: USER.id,
        subject_title: 'Discrete Math',
        school_year: '2nd Year, 1st Semester',
        prelims: false,
        midterms: false,
        semifinals: false,
        finals: false,
        created_at: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
  const { window, document } = await page;

  const body = document.getElementById('examChecklistBody');
  assert.match(body.textContent, /Discrete Math/);
  assert.equal(body.querySelectorAll('input[type="checkbox"]').length, 4);

  const prelims = body.querySelector('input[data-row-id="check-1"][data-period="prelims"]');
  prelims.checked = true;
  change(window, prelims);
  await flush();

  assert.equal(
    supabase.db.exam_checklist.find((row) => row.id === 'check-1').prelims,
    true,
  );

  document.getElementById('classNameInput').value = 'Physics 101';
  click(window, document.getElementById('addClassBtn'));
  await flush();

  const added = supabase.db.exam_checklist.find(
    (row) => row.subject_title === 'Physics 101',
  );
  assert.ok(added, 'expected the checklist row to be inserted');
  assert.equal(added.school_year, '2nd Year, 1st Semester');
  assert.equal(added.prelims, false);
  assert.match(body.textContent, /Physics 101/);

  const deleteButton = body.querySelector(
    '.delete-checklist-btn[data-row-id="check-1"]',
  );
  click(window, deleteButton);
  await flush();

  assert.ok(
    !supabase.db.exam_checklist.some((row) => row.id === 'check-1'),
    'expected the checklist row to be deleted',
  );
  assert.doesNotMatch(body.textContent, /Discrete Math/);
});

test('class schedule shows the saved image for a semester and falls back when missing', async () => {
  const { page } = dashboard({
    user_schedules: [
      {
        user_id: USER.id,
        semester_key: '2nd_1st',
        image_url: 'https://example.com/my-schedule.png',
      },
    ],
  });
  const { window, document } = await page;

  const image = document.getElementById('scheduleImage');
  assert.equal(image.src, 'https://example.com/my-schedule.png');

  const selector = document.getElementById('scheduleSemSelect');
  selector.value = '3rd_1st';
  change(window, selector);
  await flush();

  assert.match(
    image.src,
    /6fef60b7154764ce7aed6122938d6723\.jpg$/,
    'expected the default schedule image for a semester without an upload',
  );
});

test('dashboard uploads a profile picture to storage and saves it on the profile', async () => {
  const { supabase, page } = dashboard({ profiles: [] });
  const { window, document } = await page;

  const file = new window.File(['fake-image'], 'avatar.png', {
    type: 'image/png',
  });
  const input = document.getElementById('pfp-input');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  change(window, input);
  await flush();

  assert.equal(supabase.calls.uploads.length, 1);
  assert.equal(supabase.calls.uploads[0].bucket, 'avelhub-storage');
  assert.match(supabase.calls.uploads[0].filePath, /^user-1\/avatars\//);

  const profile = supabase.db.profiles.find((row) => row.id === USER.id);
  assert.ok(profile, 'expected the profile to be upserted');
  assert.match(profile.avatar_url, /^https:\/\/mock\.supabase\.co\/storage\//);
  assert.equal(document.getElementById('avatar-img').src, profile.avatar_url);
});

test('dashboard uploads a class schedule and stores it for the selected semester', async () => {
  const { supabase, page } = dashboard({ user_schedules: [] });
  const { window, document } = await page;

  const file = new window.File(['fake-schedule'], 'schedule.png', {
    type: 'image/png',
  });
  const input = document.getElementById('scheduleInput');
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  change(window, input);
  await flush();

  assert.equal(supabase.calls.uploads.length, 1);
  assert.match(supabase.calls.uploads[0].filePath, /^user-1\/schedules\//);

  const schedule = supabase.db.user_schedules.find(
    (row) => row.semester_key === '2nd_1st',
  );
  assert.ok(schedule, 'expected the schedule to be upserted');
  assert.equal(document.getElementById('scheduleImage').src, schedule.image_url);
});
