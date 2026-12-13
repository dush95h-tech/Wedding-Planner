import { createClient } from '@supabase/supabase-js';
import './style.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

const navItems = [
  ['overview', 'Overview', '⌂'],
  ['guests', 'Guests', '♧'],
  ['budget', 'Budget', '◈'],
  ['vendors', 'Vendors', '✦'],
  ['checklist', 'Checklist', '✓'],
  ['timeline', 'Timeline', '◷'],
];

const demoData = {
  guests: 86,
  budget: 12450,
  spent: 3860,
  tasks: 18,
  complete: 11,
};

let state = { session: null, page: 'overview', user: null, loading: true };
const app = document.querySelector('#app');

function icon(name) {
  const icons = {
    flower: '<span class="brand-mark">✦</span>',
    arrow: '<span class="arrow">→</span>',
    check: '<span class="check">✓</span>',
    chevron: '<span class="chevron">⌄</span>',
  };
  return icons[name] || '';
}

function money(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);
}

function render() {
  if (state.loading) {
    app.innerHTML = '<div class="loading-screen"><div class="brand-lockup">' + icon('flower') + '<span>everly</span></div><div class="spinner"></div></div>';
    return;
  }
  app.innerHTML = state.session ? dashboardTemplate() : loginTemplate();
  bindEvents();
}

function loginTemplate() {
  return `
    <main class="login-page">
      <section class="login-art">
        <div class="art-content">
          <div class="brand-lockup light">${icon('flower')}<span>everly</span></div>
          <div class="art-copy"><p class="eyebrow">YOUR DAY, BEAUTIFULLY PLANNED</p><h1>Every little detail,<br><em>perfectly yours.</em></h1><p>Bring your vision to life with one calm, beautiful place for every wedding detail.</p></div>
          <div class="quote"><span>“</span><p>The beginning of forever<br>starts with a plan.</p></div>
        </div>
        <div class="art-orb orb-one"></div><div class="art-orb orb-two"></div><div class="art-line"></div>
      </section>
      <section class="login-panel"><div class="login-card">
        <div class="mobile-brand brand-lockup">${icon('flower')}<span>everly</span></div>
        <div class="welcome"><p class="eyebrow">WELCOME BACK</p><h2>Let’s continue<br><em>your story.</em></h2><p>Sign in to your wedding workspace.</p></div>
        <form id="login-form" class="form-stack">
          <label>Email address<input id="email" type="email" placeholder="you@example.com" autocomplete="email" required /></label>
          <label>Password<div class="password-wrap"><input id="password" type="password" placeholder="Enter your password" autocomplete="current-password" required /><button type="button" class="text-button" id="toggle-password">Show</button></div></label>
          <div class="form-meta"><label class="remember"><input type="checkbox" checked /> <span>Remember me</span></label><button type="button" class="text-button" id="forgot">Forgot password?</button></div>
          <button class="primary-button" type="submit">Sign in ${icon('arrow')}</button>
          <p id="login-message" class="form-message"></p>
        </form>
        <p class="login-footer">Your private wedding workspace · <span>Secure & personal</span></p>
      </div></section>
    </main>`;
}

function dashboardTemplate() {
  const firstName = state.user?.email?.split('@')[0] || 'there';
  const active = state.page;
  return `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand-lockup sidebar-brand">${icon('flower')}<span>everly</span></div>
        <div class="wedding-switcher"><div class="avatar avatar-small">A&amp;J</div><div><strong>Amelia &amp; James</strong><small>October 18, 2025</small></div>${icon('chevron')}</div>
        <nav class="main-nav"><p class="nav-label">WORKSPACE</p>${navItems.map(([id, label, glyph]) => `<button class="nav-item ${active === id ? 'active' : ''}" data-page="${id}"><span class="nav-glyph">${glyph}</span>${label}</button>`).join('')}</nav>
        <div class="sidebar-bottom"><button class="nav-item ${active === 'settings' ? 'active' : ''}" data-page="settings"><span class="nav-glyph">⚙</span>Settings</button><button class="nav-item" id="sign-out"><span class="nav-glyph">↪</span>Sign out</button><div class="profile-chip"><div class="avatar">${firstName.slice(0, 2).toUpperCase()}</div><div><strong>${firstName}</strong><small>Administrator</small></div><span class="more">•••</span></div></div>
      </aside>
      <main class="main-content"><header class="topbar"><button class="mobile-menu" id="mobile-menu">☰</button><div class="breadcrumb">${active === 'overview' ? 'Workspace' : 'Workspace'} <span>/</span> <strong>${active[0].toUpperCase() + active.slice(1)}</strong></div><div class="top-actions"><button class="icon-button">?</button><button class="icon-button notification">♢<i></i></button><div class="top-avatar avatar">${firstName.slice(0, 2).toUpperCase()}</div></div></header>${pageTemplate(active, firstName)}</main>
    </div>`;
}

function pageTemplate(page, firstName) {
  if (page === 'settings') return settingsTemplate(firstName);
  if (page !== 'overview') return placeholderTemplate(page);
  const progress = Math.round((demoData.complete / demoData.tasks) * 100);
  return `<div class="page-wrap"><section class="page-heading"><div><p class="eyebrow">MONDAY, JUNE 23, 2025</p><h1>Good morning, ${firstName} <span class="wave">✦</span></h1><p class="subheading">Here’s what’s happening with your wedding.</p></div><button class="primary-button compact">+ Add a task</button></section>
    <section class="hero-banner"><div><p class="eyebrow">YOUR BIG DAY</p><h2>Amelia <span>&amp;</span> James</h2><p>Saturday, October 18, 2025 <span class="dot-separator">·</span> 117 days to go</p></div><div class="date-badge"><strong>18</strong><span>OCT<br>2025</span></div><div class="banner-sparkle">✧</div></section>
    <div class="section-row"><h3>At a glance</h3><button class="link-button">View report ${icon('arrow')}</button></div>
    <section class="stats-grid"><div class="stat-card"><div class="stat-icon blush">♧</div><div><p>Guest list</p><h3>${demoData.guests} <small>guests</small></h3><span class="positive">↑ 8 this week</span></div></div><div class="stat-card"><div class="stat-icon lavender">◈</div><div><p>Budget remaining</p><h3>${money(demoData.budget - demoData.spent)}</h3><span class="muted">of ${money(demoData.budget)}</span></div></div><div class="stat-card"><div class="stat-icon peach">✓</div><div><p>Planning progress</p><h3>${progress}<small>%</small></h3><div class="progress"><span style="width:${progress}%"></span></div></div></div></section>
    <div class="dashboard-columns"><section class="panel"><div class="panel-heading"><div><h3>Next up</h3><p>Your upcoming planning tasks</p></div><button class="more-button">•••</button></div><div class="task-list"><div class="task"><span class="task-check"></span><div><strong>Finalize floral arrangements</strong><small>Due tomorrow · Vendors</small></div><span class="priority high">High</span></div><div class="task"><span class="task-check done">✓</span><div><strong class="done-text">Send invitations to print</strong><small>Completed today · Guests</small></div></div><div class="task"><span class="task-check"></span><div><strong>Schedule venue walkthrough</strong><small>Due Jun 28 · Venue</small></div><span class="priority medium">Medium</span></div></div><button class="panel-link">View all tasks ${icon('arrow')}</button></section><section class="panel countdown-panel"><div class="panel-heading"><div><h3>Countdown</h3><p>Until you say “I do”</p></div><span class="heart">♡</span></div><div class="countdown"><div><strong>117</strong><span>days</span></div><div><strong>08</strong><span>hours</span></div><div><strong>42</strong><span>minutes</span></div></div><div class="mini-calendar"><span>JUN</span><strong>23</strong><p>Monday · A beautiful day to plan.</p></div></section></div></div>`;
}

function settingsTemplate(firstName) {
  return `<div class="page-wrap"><section class="page-heading"><div><p class="eyebrow">WORKSPACE</p><h1>Settings</h1><p class="subheading">Make Everly feel like yours.</p></div></section><div class="settings-layout"><div class="settings-nav"><button class="selected">Profile</button><button>Wedding details</button><button>Notifications</button><button>Security</button></div><section class="panel settings-panel"><div class="panel-heading"><div><h3>Admin profile</h3><p>Manage the details for your workspace account.</p></div></div><div class="profile-preview"><div class="avatar large">${firstName.slice(0, 2).toUpperCase()}</div><div><strong>${firstName}</strong><p>${state.user?.email || 'admin@example.com'}</p></div><button class="secondary-button">Change photo</button></div><div class="settings-form"><label>Display name<input value="${firstName}" /></label><label>Email address<input value="${state.user?.email || ''}" readonly /></label></div><div class="settings-actions"><button class="secondary-button">Cancel</button><button class="primary-button compact">Save changes</button></div></section></div></div>`;
}

function placeholderTemplate(page) {
  const title = page[0].toUpperCase() + page.slice(1);
  const copy = { guests: 'Keep every RSVP, meal preference, and plus-one in one place.', budget: 'Stay close to your numbers while making room for what matters.', vendors: 'Collect your favorite people and keep every conversation organized.', checklist: 'A calm list of the little things that make the big day happen.', timeline: 'Build the rhythm of your day, from first look to last dance.' }[page];
  return `<div class="page-wrap empty-page"><div class="empty-icon">✦</div><p class="eyebrow">COMING TOGETHER</p><h1>${title}</h1><p class="subheading">${copy}</p><button class="primary-button compact">+ Add your first ${page === 'checklist' ? 'task' : page.slice(0, -1)}</button></div>`;
}

function bindEvents() {
  document.querySelectorAll('[data-page]').forEach((button) => button.addEventListener('click', () => { state.page = button.dataset.page; render(); }));
  document.querySelector('#sign-out')?.addEventListener('click', async () => { if (supabase) await supabase.auth.signOut(); state.session = null; state.user = null; render(); });
  document.querySelector('#toggle-password')?.addEventListener('click', (e) => { const input = document.querySelector('#password'); input.type = input.type === 'password' ? 'text' : 'password'; e.currentTarget.textContent = input.type === 'password' ? 'Show' : 'Hide'; });
  document.querySelector('#forgot')?.addEventListener('click', () => { document.querySelector('#login-message').textContent = 'Enter your email and we’ll send a reset link when Supabase is connected.'; });
  document.querySelector('#login-form')?.addEventListener('submit', handleLogin);
  document.querySelector('#mobile-menu')?.addEventListener('click', () => document.querySelector('.sidebar').classList.toggle('open'));
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.querySelector('#email').value.trim();
  const password = document.querySelector('#password').value;
  const message = document.querySelector('#login-message');
  message.textContent = 'Signing you in…';
  if (!supabase) {
    state.session = { demo: true }; state.user = { email }; state.loading = false; render(); return;
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) { message.textContent = error.message; return; }
  state.session = data.session; state.user = data.user; render();
}

async function init() {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    state.session = data.session; state.user = data.session?.user || null;
    supabase.auth.onAuthStateChange((_event, session) => { state.session = session; state.user = session?.user || null; state.loading = false; render(); });
  }
  state.loading = false; render();
}

init();
