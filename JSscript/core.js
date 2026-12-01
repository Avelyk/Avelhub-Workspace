// ==========================================
// SHARED SUPABASE SETUP & PAGE CHROME
// Loaded on every authenticated page, before any page-specific script.
// ==========================================

const SUPABASE_URL = 'https://upuyhwvoytrdpbqsmtpd.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVwdXlod3ZveXRyZHBicXNtdHBkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkxNzE3NDQsImV4cCI6MjEwNDc0Nzc0NH0.tULVpljmFAeMW6yBPaOXXd7KckVrv2BQvUqlTrI7cqE';

// Default Image Fallback URL
const DEFAULT_AVATAR_URL = 'https://upuyhwvoytrdpbqsmtpd.supabase.co/storage/v1/object/public/avelhub-storage/68dced58fca04d5b4b757db3cf9fc873.jpg';

if (!window.supabaseClient && typeof supabase !== 'undefined') {
  window.supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

// Named differently from dashboard.js's `supabaseClient` because classic
// scripts share one global lexical scope: a duplicate `const` would throw.
const coreSupabaseClient = window.supabaseClient;

async function requireAuth() {
    if (!coreSupabaseClient) return null;

    const { data: { session } } = await coreSupabaseClient.auth.getSession();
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
    if (!coreSupabaseClient || !user) return;

    const userDisplay = document.getElementById('user-display');
    const avatarImgs = document.querySelectorAll('.avatar img'); // Targets desktop & mobile avatars

    const { data: profile } = await coreSupabaseClient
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
    if (!coreSupabaseClient || !file || !userId) return null;

    const fileExt = file.name.split('.').pop();
    const fileName = `${userId}/${folderType}/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;

    const { data, error } = await coreSupabaseClient.storage
        .from('avelhub-storage')
        .upload(fileName, file, { cacheControl: '3600', upsert: true });

    if (error) {
        console.error('Upload Error:', error.message);
        return null;
    }

    const { data: publicUrlData } = coreSupabaseClient.storage
        .from('avelhub-storage')
        .getPublicUrl(fileName);

    return publicUrlData.publicUrl;
}

// ==========================================
// SHARED UI CONTROLS (Theme, Logout)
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

  // Handle both Desktop & Mobile Logout buttons
  const logoutButtons = [document.getElementById('logoutBtn'), document.getElementById('mobileLogoutBtn')];
  logoutButtons.forEach(btn => {
    if (btn) {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        if (coreSupabaseClient) {
          await coreSupabaseClient.auth.signOut();
          window.location.href = '/Public/Login/login.html';
        }
      });
    }
  });
});
