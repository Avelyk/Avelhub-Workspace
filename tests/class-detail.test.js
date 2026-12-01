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

const CLASS = {
  id: 'class-1',
  user_id: USER.id,
  school_year: '2nd Year, 1st Semester',
  title: 'CS 201',
  full_title: 'Data Structures',
  course_type: 'Major',
  teacher: 'Prof. Cruz',
  image_url: null,
  created_at: '2026-01-01T00:00:00.000Z',
};

const PAGE_URL =
  'https://avelhub.test/Public/Homepage/FilesPage/ClassDetail/class.html?id=class-1';

function classPage(tables = {}) {
  const supabase = createSupabaseMock({ user: USER, tables });
  return {
    supabase,
    page: loadPage('Public/Homepage/FilesPage/ClassDetail/class.html', {
      supabase,
      url: PAGE_URL,
    }),
  };
}

test('class detail renders the class header and its resources newest-first', async () => {
  const { page } = classPage({
    classes: [CLASS],
    class_resources: [
      {
        id: 'resource-1',
        user_id: USER.id,
        class_id: CLASS.id,
        title: 'Syllabus',
        type: 'pdf',
        url: 'https://example.com/syllabus.pdf',
        description: 'Course syllabus',
        created_at: '2026-01-02T00:00:00.000Z',
      },
      {
        id: 'resource-2',
        user_id: USER.id,
        class_id: CLASS.id,
        title: 'Lecture 1',
        type: 'gdocs',
        url: 'https://docs.google.com/document/d/abc/edit',
        description: 'Intro slides',
        created_at: '2026-01-03T00:00:00.000Z',
      },
    ],
  });
  const { document, window } = await page;

  assert.equal(document.getElementById('displayClassTitle').textContent, 'CS 201');
  assert.equal(
    document.getElementById('displayClassSubtitle').textContent,
    'Data Structures • Prof. Cruz',
  );

  const titles = [...document.querySelectorAll('.resource-title')].map(
    (element) => element.textContent,
  );
  assert.deepEqual(titles, ['Lecture 1', 'Syllabus']);
  assert.equal(window.__navigations.length, 0);
});

test('class detail adds and deletes a resource', async () => {
  const { supabase, page } = classPage({
    classes: [CLASS],
    class_resources: [],
  });
  const { window, document } = await page;

  assert.equal(document.querySelectorAll('.resource-card').length, 0);
  assert.notEqual(document.getElementById('emptyState').style.display, 'none');

  document.getElementById('resTitle').value = 'Midterm Reviewer';
  document.getElementById('resType').value = 'pdf';
  document.getElementById('resUrl').value = 'https://example.com/reviewer.pdf';
  document.getElementById('resDesc').value = 'Chapters 1-4';
  submit(window, document.getElementById('addResourceForm'));
  await flush();

  const created = supabase.db.class_resources.find(
    (row) => row.title === 'Midterm Reviewer',
  );
  assert.ok(created, 'expected the resource to be inserted');
  assert.equal(created.class_id, CLASS.id);
  assert.equal(created.user_id, USER.id);
  assert.equal(document.querySelectorAll('.resource-card').length, 1);
  assert.match(document.body.textContent, /Midterm Reviewer/);

  click(window, document.querySelector('.delete-card-btn'));
  await flush();

  assert.ok(
    !supabase.db.class_resources.some((row) => row.id === created.id),
    'expected the resource to be deleted',
  );
  assert.equal(document.querySelectorAll('.resource-card').length, 0);
});
