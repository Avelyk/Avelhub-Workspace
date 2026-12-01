const SUPABASE_URL = 'https://upuyhwvoytrdpbqsmtpd.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVwdXlod3ZveXRyZHBicXNtdHBkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkxNzE3NDQsImV4cCI6MjEwNDc0Nzc0NH0.tULVpljmFAeMW6yBPaOXXd7KckVrv2BQvUqlTrI7cqE';

// Default Image Fallback URLs
const DEFAULT_AVATAR_URL = 'https://upuyhwvoytrdpbqsmtpd.supabase.co/storage/v1/object/public/avelhub-storage/68dced58fca04d5b4b757db3cf9fc873.jpg';
const DEFAULT_CLASS_IMG_URL = 'https://upuyhwvoytrdpbqsmtpd.supabase.co/storage/v1/object/public/avelhub-storage/7791120123c7fda92c3c9271f7f8d75d.jpg';
const DEFAULT_SCHEDULE_URL = 'https://upuyhwvoytrdpbqsmtpd.supabase.co/storage/v1/object/public/avelhub-storage/6fef60b7154764ce7aed6122938d6723.jpg';

if (!window.supabaseClient && typeof supabase !== 'undefined') {
  window.supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

const supabaseClient = window.supabaseClient;

async function requireAuth() {
    if (!supabaseClient) return null;

    const { data: { session } } = await supabaseClient.auth.getSession();
    const currentPath = window.location.pathname.toLowerCase();
    
    const isLoginPage = 
        currentPath === '/' || 
        currentPath === '' || 
        currentPath === '/login' ||
        currentPath === '/signup' ||
        currentPath.endsWith('/login.html') || 
        currentPath.endsWith('/signup.html');

    if (!session && !isLoginPage) {
        window.location.href = '/Public/Login/login.html';
        return null;
    }
    
    if (session && isLoginPage) {
        window.location.href = '/Public/Homepage/homepage.html';
        return session.user;
    }

    if (session && session.user) {
        updateUserDisplay(session.user);
    }
    
    return session ? session.user : null;
}

async function updateUserDisplay(user) {
    if (!supabaseClient || !user) return;

    const userDisplay = document.getElementById('user-display');
    const avatarImgs = document.querySelectorAll('.avatar img'); // Targets desktop & mobile avatars

    const { data: profile } = await supabaseClient
        .from('profiles')
        .select('username, avatar_url')
        .eq('id', user.id)
        .maybeSingle();

    if (userDisplay) {
        const username = 
            profile?.username || 
            user.user_metadata?.username || 
            localStorage.getItem('avelhub_user') || 
            'User';

        userDisplay.textContent = username;
    }

    const avatarUrl = profile?.avatar_url || user.user_metadata?.avatar_url || DEFAULT_AVATAR_URL;
    avatarImgs.forEach(img => {
        img.src = avatarUrl;
    });
}

// Helper: Upload file to Supabase Storage
async function uploadFileToStorage(file, userId, folderType = 'avatars') {
    if (!supabaseClient || !file || !userId) return null;

    const fileExt = file.name.split('.').pop();
    const fileName = `${userId}/${folderType}/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;

    const { data, error } = await supabaseClient.storage
        .from('avelhub-storage')
        .upload(fileName, file, { cacheControl: '3600', upsert: true });

    if (error) {
        console.error('Upload Error:', error.message);
        return null;
    }

    const { data: publicUrlData } = supabaseClient.storage
        .from('avelhub-storage')
        .getPublicUrl(fileName);

    return publicUrlData.publicUrl;
}

// ==========================================
// 2. SHARED UI CONTROLS (Theme, Navigation, Logout)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
  const themeToggleBtn = document.getElementById('themeToggle');
  if (localStorage.getItem('dashboard-theme') === 'light') {
    document.body.classList.add('light-mode');
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      document.body.classList.toggle('light-mode');
      const isLight = document.body.classList.contains('light-mode');
      localStorage.setItem('dashboard-theme', isLight ? 'light' : 'dark');
    });
  }

  const toggleClassesBtn = document.getElementById('toggleClassesBtn');
  const classesGrid = document.getElementById('classesGrid');

  if (toggleClassesBtn && classesGrid) {
    toggleClassesBtn.addEventListener('click', (e) => {
      e.preventDefault();
      classesGrid.classList.toggle('expanded');
      toggleClassesBtn.classList.toggle('expanded');
    });
  }

  // Handle both Desktop & Mobile Logout buttons
  const logoutButtons = [document.getElementById('logoutBtn'), document.getElementById('mobileLogoutBtn')];
  logoutButtons.forEach(btn => {
    if (btn) {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        if (supabaseClient) {
          await supabaseClient.auth.signOut();
          window.location.href = '/Public/Login/login.html';
        }
      });
    }
  });
});

// ==========================================
// 3. HOMEPAGE & DASHBOARD FEATURES
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
  const user = await requireAuth();
  if (!user || !supabaseClient) return;

  // Dynamic Classes Section
  await fetchAndRenderClasses(user);

  // Profile Picture Upload Handler
  const avatarContainers = document.querySelectorAll('.avatar');
  const pfpInput = document.getElementById('pfp-input');

  if (avatarContainers.length > 0 && pfpInput) {
    avatarContainers.forEach(container => {
      container.addEventListener('click', () => pfpInput.click());
    });

    pfpInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const publicUrl = await uploadFileToStorage(file, user.id, 'avatars');
      if (publicUrl) {
        await supabaseClient.from('profiles').upsert({ id: user.id, avatar_url: publicUrl });
        
        document.querySelectorAll('.avatar img').forEach(img => {
          img.src = publicUrl;
        });
      }
    });
  }

  // Tasks Section
  const addTaskBtn = document.getElementById('addTaskBtn');
  if (addTaskBtn) {
    addTaskBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      const textInput = document.getElementById('taskInput');
      const dateInput = document.getElementById('taskDateInput');
      const text = textInput ? textInput.value.trim() : '';
      const date = dateInput ? dateInput.value : '';

      if (!text) return;

      const { error } = await supabaseClient
        .from('tasks')
        .insert([{ user_id: user.id, text, date, completed: false }]);

      if (!error) {
        if (textInput) textInput.value = '';
        if (dateInput) dateInput.value = '';
        await fetchAndRenderTasks(user);
      }
    });
  }
  await fetchAndRenderTasks(user);

  // Image Widget
  setupImageWidget(user);

  // Schedule Image Upload & Select
  setupScheduleSection(user);

  // Dynamic Exam Checklist Matrix Setup (Isolated)
  setupExamChecklist(user);
});

// ==========================================
// FEATURE: DYNAMIC HOMEPAGE CLASSES
// ==========================================
async function fetchAndRenderClasses(user) {
  const classesGrid = document.getElementById("classesGrid");
  const classSemSelect = document.getElementById("classSemSelect");
  const toggleClassesBtn = document.getElementById("toggleClassesBtn");

  if (!classesGrid || !classSemSelect) return;

  const semesterMap = {
    "1st_1st": "1st Year, 1st Semester",
    "1st_2nd": "1st Year, 2nd Semester",
    "1st_sum": "1st Year, Summer",
    "2nd_1st": "2nd Year, 1st Semester",
    "2nd_2nd": "2nd Year, 2nd Semester",
    "2nd_sum": "2nd Year, Summer",
    "3rd_1st": "3rd Year, 1st Semester",
    "3rd_2nd": "3rd Year, 2nd Semester",
    "3rd_sum": "3rd Year, Summer",
    "4th_1st": "4th Year, 1st Semester",
    "4th_2nd": "4th Year, 2nd Semester"
  };

  async function loadClasses() {
    const selectedSemKey = classSemSelect.value;
    const targetSemester = semesterMap[selectedSemKey] || selectedSemKey;

    const { data: userClasses, error } = await supabaseClient
      .from('classes')
      .select('*')
      .eq('user_id', user.id)
      .eq('school_year', targetSemester)
      .order('created_at', { ascending: true });

    if (error || !userClasses || userClasses.length === 0) {
      classesGrid.innerHTML = `
        <div style="color: var(--text-muted); padding: 20px; text-align: center; width: 100%; grid-column: 1 / -1;">
          No classes added for this semester yet.
        </div>`;
      if (toggleClassesBtn) toggleClassesBtn.style.display = 'none';
      return;
    }

    classesGrid.classList.remove('expanded');
    if (toggleClassesBtn) {
      toggleClassesBtn.classList.remove('expanded');
      
      const isMobile = window.innerWidth <= 768;
      const minThreshold = isMobile ? 2 : 3;

      toggleClassesBtn.style.display = userClasses.length > minThreshold ? 'flex' : 'none';
    }

    const universalFallback = DEFAULT_CLASS_IMG_URL;

    classesGrid.innerHTML = userClasses.map(item => {
      let imgSrc = item.image_url;

      if (!imgSrc || imgSrc === 'null' || imgSrc.trim() === '' || imgSrc.startsWith('..')) {
        imgSrc = universalFallback;
      }

      return `
        <a href="/Public/Homepage/FilesPage/2Y1S/class.html?id=${item.id}" class="class-card-link">
          <div class="class-card">
            <div class="class-img-wrapper">
              <img 
                src="${imgSrc}" 
                alt="${item.title}" 
                onerror="this.onerror=null; this.src='${universalFallback}';"
              />
            </div>
            <div class="class-card-body">
              <h3>${item.title} | ${item.full_title || ''}</h3>
            </div>
          </div>
        </a>
      `;
    }).join('');
  }

  classSemSelect.addEventListener("change", loadClasses);
  window.addEventListener("resize", loadClasses);
  await loadClasses();
}

// ==========================================
// FEATURE 1: IMAGE WIDGET
// ==========================================
async function setupImageWidget(user) {
  const container = document.getElementById('widget-image-container');
  const input = document.getElementById('widget-img-input');
  const preview = document.getElementById('widget-preview-img');
  const placeholder = document.getElementById('widget-placeholder');
  const deleteBtn = document.getElementById('widget-delete-btn');

  if (!container || !input || !preview) return;

  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('widget_img_url')
    .eq('id', user.id)
    .maybeSingle();

  if (profile?.widget_img_url) {
    preview.src = profile.widget_img_url;
    preview.style.display = 'block';
    if (placeholder) placeholder.style.display = 'none';
    if (deleteBtn) deleteBtn.style.display = 'block';
  }

  container.addEventListener('click', (e) => {
    if (e.target !== deleteBtn) input.click();
  });

  input.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const publicUrl = await uploadFileToStorage(file, user.id, 'widgets');
    if (publicUrl) {
      await supabaseClient.from('profiles').upsert({ id: user.id, widget_img_url: publicUrl });
      preview.src = publicUrl;
      preview.style.display = 'block';
      if (placeholder) placeholder.style.display = 'none';
      if (deleteBtn) deleteBtn.style.display = 'block';
    }
  });

  if (deleteBtn) {
    deleteBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await supabaseClient.from('profiles').upsert({ id: user.id, widget_img_url: null });
      preview.src = '';
      preview.style.display = 'none';
      if (placeholder) placeholder.style.display = 'flex';
      deleteBtn.style.display = 'none';
    });
  }
}

// ==========================================
// FEATURE 2: CLASS SCHEDULE
// ==========================================
async function setupScheduleSection(user) {
  const select = document.getElementById('scheduleSemSelect');
  const uploadBtn = document.getElementById('uploadScheduleBtn');
  const fileInput = document.getElementById('scheduleInput');
  const schedImg = document.getElementById('scheduleImage');

  if (!select || !uploadBtn || !fileInput || !schedImg) return;

  schedImg.onerror = () => {
    schedImg.onerror = null;
    schedImg.src = DEFAULT_SCHEDULE_URL;
  };

  const loadSchedule = async () => {
    const semKey = select.value;
    const { data } = await supabaseClient
      .from('user_schedules')
      .select('image_url')
      .eq('user_id', user.id)
      .eq('semester_key', semKey)
      .maybeSingle();

    if (data?.image_url) {
      schedImg.src = data.image_url;
    } else {
      schedImg.src = DEFAULT_SCHEDULE_URL;
    }
  };

  select.addEventListener('change', loadSchedule);
  uploadBtn.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const semKey = select.value;
    const publicUrl = await uploadFileToStorage(file, user.id, 'schedules');

    if (publicUrl) {
      await supabaseClient.from('user_schedules').upsert(
        { user_id: user.id, semester_key: semKey, image_url: publicUrl },
        { onConflict: 'user_id,semester_key' }
      );
      schedImg.src = publicUrl;
    }
  });

  await loadSchedule();
}

// ==========================================
// FEATURE 3: ISOLATED EXAM CHECKLIST MATRIX
// ==========================================
async function setupExamChecklist(user) {
  const tbody = document.getElementById('examChecklistBody');
  const classSemSelect = document.getElementById('classSemSelect');
  const classNameInput = document.getElementById('classNameInput');
  const addClassBtn = document.getElementById('addClassBtn');
  const addClassForm = document.getElementById('addClassForm');

  if (!tbody) return;

  const semesterMap = {
    "1st_1st": "1st Year, 1st Semester",
    "1st_2nd": "1st Year, 2nd Semester",
    "1st_sum": "1st Year, Summer",
    "2nd_1st": "2nd Year, 1st Semester",
    "2nd_2nd": "2nd Year, 2nd Semester",
    "2nd_sum": "2nd Year, Summer",
    "3rd_1st": "3rd Year, 1st Semester",
    "3rd_2nd": "3rd Year, 2nd Semester",
    "3rd_sum": "3rd Year, Summer",
    "4th_1st": "4th Year, 1st Semester",
    "4th_2nd": "4th Year, 2nd Semester"
  };

  async function renderChecklist() {
    let selectedSemKey = classSemSelect ? classSemSelect.value : "2nd_1st";
    let targetSemester = semesterMap[selectedSemKey] || selectedSemKey;

    // Fetch ONLY checklist items for current semester (Doesn't touch `classes` table)
    const { data: checklistRows, error } = await supabaseClient
      .from('exam_checklist')
      .select('*')
      .eq('user_id', user.id)
      .eq('school_year', targetSemester)
      .order('created_at', { ascending: true });

    if (error || !checklistRows || checklistRows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" style="text-align: center; color: var(--text-muted, #888); padding: 18px;">
            Checklist empty. Enter a subject above to add it to your exam matrix!
          </td>
        </tr>`;
      return;
    }

    const periods = ['prelims', 'midterms', 'semifinals', 'finals'];

    tbody.innerHTML = checklistRows.map(row => {
      const rowCells = periods.map(period => {
        const isChecked = row[period] ? 'checked' : '';

        return `
          <td>
            <label class="custom-check-label" style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
              <input 
                type="checkbox" 
                class="my-checker" 
                data-row-id="${row.id}" 
                data-period="${period}"
                ${isChecked}
              >
              <span class="my-text">${row.subject_title}</span>
            </label>
          </td>
        `;
      }).join('');

      const deleteCell = `
        <td style="text-align: center; vertical-align: middle;">
          <button 
            type="button"
            class="delete-checklist-btn" 
            data-row-id="${row.id}" 
            title="Delete Subject from Checklist"
            style="background: none; border: none; color: #ff5555; font-size: 16px; cursor: pointer; padding: 4px 8px; border-radius: 4px;"
          >
            ✕
          </button>
        </td>
      `;

      return `<tr>${rowCells}${deleteCell}</tr>`;
    }).join('');

    // Checkbox Listeners
    tbody.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', async (e) => {
        const rowId = e.target.dataset.rowId;
        const period = e.target.dataset.period;
        const isChecked = e.target.checked;

        await supabaseClient
          .from('exam_checklist')
          .update({ [period]: isChecked })
          .eq('id', rowId)
          .eq('user_id', user.id);
      });
    });

    // Delete Listeners
    tbody.querySelectorAll('.delete-checklist-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        const rowId = e.currentTarget.dataset.rowId;

        const { error: delErr } = await supabaseClient
          .from('exam_checklist')
          .delete()
          .eq('id', rowId)
          .eq('user_id', user.id);

        if (!delErr) {
          await renderChecklist();
        }
      });
    });
  }

async function handleAddChecklistSubject() {
  if (!classNameInput) return;
  const title = classNameInput.value.trim();
  if (!title) return;

  let selectedSemKey = classSemSelect ? classSemSelect.value : "2nd_1st";
  let targetSemester = semesterMap[selectedSemKey] || selectedSemKey;

  // Insert subject into exam_checklist table
  const { data, error } = await supabaseClient
    .from('exam_checklist')
    .insert([{
      user_id: user.id,
      subject_title: title,
      school_year: targetSemester,
      prelims: false,
      midterms: false,
      semifinals: false,
      finals: false
    }])
    .select();

  if (error) {
    console.error('Error adding to exam checklist:', error);
    if (error.code === '23505') { // Unique constraint violation code
      alert(`"${title}" is already in your checklist for ${targetSemester}.`);
    } else {
      alert(`Failed to add class: ${error.message}`);
    }
  } else {
    classNameInput.value = '';
    await renderChecklist(); // Immediately refresh table UI
  }
}

  // Ensure button and form events trigger the checklist adder directly
  if (addClassBtn) {
    addClassBtn.onclick = (e) => {
      e.preventDefault();
      handleAddChecklistSubject();
    };
  }

  if (addClassForm) {
    addClassForm.onsubmit = (e) => {
      e.preventDefault();
      handleAddChecklistSubject();
    };
  }

  if (classSemSelect) {
    classSemSelect.addEventListener('change', renderChecklist);
  }

  await renderChecklist();

  // Supabase Realtime Sync Channel
  supabaseClient
    .channel(`exam_checklist_${user.id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_checklist', filter: `user_id=eq.${user.id}` }, () => {
      renderChecklist();
    })
    .subscribe();
}

// ==========================================
// 4. TASK HELPERS
// ==========================================
async function fetchAndRenderTasks(user) {
  const taskContainer = document.getElementById('taskListContainer');
  if (!taskContainer) return;

  const { data: tasks, error } = await supabaseClient
    .from('tasks')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });

  if (error || !tasks) return;

  taskContainer.innerHTML = '';

  if (tasks.length === 0) {
    taskContainer.innerHTML = `<div style="color: var(--text-muted); padding: 16px; font-size: 13px;">No tasks available.</div>`;
    return;
  }

  const grouped = {};
  tasks.forEach(task => {
    const key = (task.date && task.date.trim() !== '') ? task.date : 'No Date';
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(task);
  });

  Object.keys(grouped).forEach(dateKey => {
    const card = document.createElement('div');
    card.className = 'date-card';

    let title = 'No Date';
    let sub = 'Unscheduled Tasks';

    if (dateKey !== 'No Date') {
      const parts = dateKey.split('-');
      if (parts.length === 3) {
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        title = d.toLocaleDateString('en-US', { weekday: 'long' });
        sub = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }
    }

    card.innerHTML = `
      <div class="date-card-header">
        <span class="day-name">${title}</span>
        <span class="sub-date">${sub}</span>
      </div>
      <div class="date-card-tasks"></div>
    `;

    const taskBox = card.querySelector('.date-card-tasks');

    grouped[dateKey].forEach(item => {
      const itemEl = document.createElement('div');
      itemEl.className = 'todo-item';
      itemEl.innerHTML = `
        <span style="word-break: break-word;">${item.text}</span>
        <button data-id="${item.id}">✕</button>
      `;
      taskBox.appendChild(itemEl);
    });

    taskContainer.appendChild(card);
  });

  taskContainer.querySelectorAll('button[data-id]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const taskId = e.currentTarget.getAttribute('data-id');

      const { error: deleteErr } = await supabaseClient
        .from('tasks')
        .delete()
        .eq('id', taskId);

      if (!deleteErr) {
        fetchAndRenderTasks(user);
      }
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  let currentDate = new Date();

  const monthYearLabel = document.getElementById("calendarMonthYear");
  const daysGrid = document.getElementById("calendarDays");
  const prevBtn = document.getElementById("prevMonthBtn");
  const nextBtn = document.getElementById("nextMonthBtn");

  if (!monthYearLabel || !daysGrid || !prevBtn || !nextBtn) return;

  function renderCalendar() {
    daysGrid.innerHTML = "";
    
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    // Display Month and Year
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    monthYearLabel.textContent = `${monthNames[month]} ${year}`;

    // Index of the first day of the month (0 = Sun, 1 = Mon, etc.)
    const firstDayIndex = new Date(year, month, 1).getDay();
    // Total days in current month
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
    // Total days in previous month
    const prevMonthDays = new Date(year, month, 0).getDate();

    // Render trailing days from previous month
    for (let x = firstDayIndex; x > 0; x--) {
      const dayDiv = document.createElement("div");
      dayDiv.classList.add("day-cell", "other-month");
      dayDiv.textContent = prevMonthDays - x + 1;
      daysGrid.appendChild(dayDiv);
    }

    // Render current month days
    const today = new Date();
    for (let i = 1; i <= totalDaysInMonth; i++) {
      const dayDiv = document.createElement("div");
      dayDiv.classList.add("day-cell");
      dayDiv.textContent = i;

      // Highlight today
      if (
        i === today.getDate() &&
        month === today.getMonth() &&
        year === today.getFullYear()
      ) {
        dayDiv.classList.add("today");
      }

      daysGrid.appendChild(dayDiv);
    }

    // Fill remaining grid spaces for leading days of next month
    const totalCellsRendered = firstDayIndex + totalDaysInMonth;
    const nextDays = (7 - (totalCellsRendered % 7)) % 7;
    for (let j = 1; j <= nextDays; j++) {
      const dayDiv = document.createElement("div");
      dayDiv.classList.add("day-cell", "other-month");
      dayDiv.textContent = j;
      daysGrid.appendChild(dayDiv);
    }
  }

  // Navigation handlers
  prevBtn.addEventListener("click", () => {
    currentDate.setMonth(currentDate.getMonth() - 1);
    renderCalendar();
  });

  nextBtn.addEventListener("click", () => {
    currentDate.setMonth(currentDate.getMonth() + 1);
    renderCalendar();
  });

  // Initial render
  renderCalendar();
});