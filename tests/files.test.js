import test from 'node:test';
import assert from 'node:assert/strict';
import {
  click,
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

const PAGE_URL = 'https://avelhub.test/Public/Homepage/FilesPage/filesPage.html';

function filesPage(tables = {}) {
  const supabase = createSupabaseMock({ user: USER, tables });
  return {
    supabase,
    page: loadPage('Public/Homepage/FilesPage/filesPage.html', {
      supabase,
      url: PAGE_URL,
    }),
  };
}

test('files page groups classes by semester in academic order and links to detail pages', async () => {
  const { page } = filesPage({
    classes: [
      {
        id: 'class-2',
        user_id: USER.id,
        school_year: '2nd Year, 1st Semester',
        title: 'CS 201',
        full_title: 'Data Structures',
        course_type: 'Major',
        teacher: 'Prof. Cruz',
        image_url: null,
        created_at: '2026-02-01T00:00:00.000Z',
      },
      {
        id: 'class-1',
        user_id: USER.id,
        school_year: '1st Year, 1st Semester',
        title: 'CS 101',
        full_title: 'Introduction to Computing',
        course_type: 'Major',
        teacher: 'Prof. Reyes',
        image_url: null,
        created_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'class-3',
        user_id: USER.id,
        school_year: '2nd Year, 1st Semester',
        title: 'CS 202',
        full_title: 'Discrete Math',
        course_type: 'Minor',
        teacher: 'Prof. Santos',
        image_url: null,
        created_at: '2026-03-01T00:00:00.000Z',
      },
    ],
  });
  const { document } = await page;

  const sectionTitles = [...document.querySelectorAll('.semester-title')].map(
    (element) => element.textContent,
  );
  assert.deepEqual(sectionTitles, [
    '1st Year, 1st Semester',
    '2nd Year, 1st Semester',
  ]);

  const counts = [...document.querySelectorAll('.course-count')].map(
    (element) => element.textContent,
  );
  assert.deepEqual(counts, ['1 Course', '2 Courses']);

  const links = [...document.querySelectorAll('a.card-link')].map((anchor) =>
    anchor.getAttribute('href'),
  );
  assert.deepEqual(links, [
    './ClassDetail/class.html?id=class-1',
    './ClassDetail/class.html?id=class-2',
    './ClassDetail/class.html?id=class-3',
  ]);
});

test('files page creates a class and shows it in the matching semester', async () => {
  const { supabase, page } = filesPage({ classes: [] });
  const { window, document } = await page;

  click(window, document.getElementById('triggerAddClassCard'));
  assert.ok(document.getElementById('classModal').classList.contains('active'));

  document.getElementById('schoolYear').value = '2nd Year, 2nd Semester';
  document.getElementById('classTitle').value = 'CS 250';
  document.getElementById('fullTitle').value = 'Operating Systems';
  document.getElementById('courseType').value = 'Major';
  document.getElementById('teacher').value = 'Prof. Lim';
  const cover = new window.File(['fake-cover'], 'cover.png', {
    type: 'image/png',
  });
  Object.defineProperty(document.getElementById('classImg'), 'files', {
    value: [cover],
    configurable: true,
  });
  submit(window, document.getElementById('createClassForm'));
  await flush();

  const created = supabase.db.classes.find((row) => row.title === 'CS 250');
  assert.ok(created, 'expected the class to be inserted');
  assert.equal(created.user_id, USER.id);
  assert.equal(created.school_year, '2nd Year, 2nd Semester');
  assert.equal(created.full_title, 'Operating Systems');
  assert.equal(created.teacher, 'Prof. Lim');
  assert.match(created.image_url, /^https:\/\/mock\.supabase\.co\/storage\//);
  assert.match(
    supabase.calls.uploads[0].filePath,
    /^class_images\/user-1\/avatars\//,
  );

  assert.match(document.body.textContent, /2nd Year, 2nd Semester/);
  assert.match(document.body.textContent, /CS 250/);
  assert.ok(!document.getElementById('classModal').classList.contains('active'));
});

test('files page deletes a class and removes it from the grid', async () => {
  const { supabase, page } = filesPage({
    classes: [
      {
        id: 'class-1',
        user_id: USER.id,
        school_year: '1st Year, 1st Semester',
        title: 'CS 101',
        full_title: 'Introduction to Computing',
        course_type: 'Major',
        teacher: 'Prof. Reyes',
        image_url: null,
        created_at: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
  const { window, document } = await page;

  click(window, document.querySelector('.card-menu-btn[data-id="class-1"]'));
  click(window, document.querySelector('.delete-class-btn[data-id="class-1"]'));
  await flush();

  assert.ok(
    !supabase.db.classes.some((row) => row.id === 'class-1'),
    'expected the class to be deleted',
  );
  assert.doesNotMatch(document.body.textContent, /CS 101/);
});
