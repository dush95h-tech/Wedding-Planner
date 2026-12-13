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

let state = { session: null, page: 'overview', user: null, wedding: null, profile: null, settingsSection: 'profile', loading: true };
const app = document.querySelector('#app');
let cloudGuests = [];
let guestDataStatus = '';
let weddingId = null;
let weddingWasCreated = false;
const guestSeeds = [
  { id: 'household-1', side: 'Bride', name: 'The Fernando family', category: "Family - Mother's side", phone: '+94 77 123 4567', priority: 'Must invite', invitation: 'Not sent', remarks: 'Confirm children’s meal preferences.', updated: Date.now(), members: [{ name: 'Nimal Fernando', type: 'Adult', relation: 'Uncle', rsvp: 'Confirmed', alcohol: 'Yes' }, { name: 'Shanthi Fernando', type: 'Adult', relation: 'Aunt', rsvp: 'Confirmed', alcohol: 'No' }, { name: 'Maya Fernando', type: 'Child', relation: 'Daughter', rsvp: 'Pending', alcohol: 'No' }] },
  { id: 'household-2', side: 'Groom', name: 'The Perera family', category: "Family - Father's side", phone: '+94 71 555 0198', priority: 'Must invite', invitation: 'Sent', remarks: '', updated: Date.now(), members: [{ name: 'Dinesh Perera', type: 'Adult', relation: 'Brother', rsvp: 'Confirmed', alcohol: 'Yes' }, { name: 'Anu Perera', type: 'Adult', relation: 'Sister-in-law', rsvp: 'Pending', alcohol: 'Unknown' }] },
  { id: 'household-3', side: 'Both', name: 'University friends', category: 'University friends', phone: '', priority: 'Should invite', invitation: 'Not sent', remarks: 'Group invitation.', updated: Date.now(), members: [{ name: 'Kavindu Silva', type: 'Adult', relation: 'Friend', rsvp: 'Confirmed', alcohol: 'Yes' }, { name: 'Sasha Wijesinghe', type: 'Adult', relation: 'Friend', rsvp: 'Pending', alcohol: 'Unknown' }] },
];

function getGuestData() { return cloudGuests; }

async function ensureWedding() {
  if (!supabase || !state.user?.id) return null;
  if (weddingId) return weddingId;
  const existing = await supabase.from('weddings').select('*').eq('owner_id', state.user.id).limit(1).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data?.id) { weddingWasCreated = false; state.wedding = existing.data; weddingId = existing.data.id; return weddingId; }
  const created = await supabase.from('weddings').insert({ owner_id: state.user.id, partner_one: 'Amelia', partner_two: 'James', wedding_date: '2025-10-18', budget: 12450 }).select('id').single();
  if (created.error) throw created.error;
  weddingWasCreated = true;
  state.wedding = created.data;
  weddingId = created.data.id;
  return weddingId;
}

async function loadWorkspaceData() {
  if (!supabase || !state.user?.id) return;
  try {
    await ensureWedding();
    const profile = await supabase.from('profiles').select('*').eq('id', state.user.id).maybeSingle();
    if (profile.error) throw profile.error;
    state.profile = profile.data || { id: state.user.id, display_name: state.user.email?.split('@')[0] || '' };
  } catch (error) {
    console.error(error);
  }
}

function weddingDetails() {
  return state.wedding || { partner_one: 'Amelia', partner_two: 'James', wedding_date: '2025-10-18', budget: 12450 };
}

function formatWeddingDate(value) {
  if (!value) return 'Choose your date';
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(`${value}T00:00:00`));
}

async function saveWorkspaceProfile(displayName) {
  const result = await supabase.from('profiles').upsert({ id: state.user.id, display_name: displayName }, { onConflict: 'id' });
  if (result.error) throw result.error;
  state.profile = { ...(state.profile || {}), id: state.user.id, display_name: displayName };
}

async function saveWeddingDetails(details) {
  const result = await supabase.from('weddings').update(details).eq('id', weddingId).select('*').single();
  if (result.error) throw result.error;
  state.wedding = result.data;
}

async function loadGuestData() {
  if (!supabase || !state.user?.id) { cloudGuests = []; return; }
  try {
    const id = await ensureWedding();
    const result = await supabase.from('guest_households').select('*, members:guest_members(*)').eq('wedding_id', id).order('created_at', { ascending: true });
    if (result.error) throw result.error;
    cloudGuests = (result.data || []).map((guest) => ({ ...guest, members: (guest.members || []).sort((a, b) => new Date(a.created_at) - new Date(b.created_at)) }));
    if (!cloudGuests.length && weddingWasCreated) {
      for (const seed of guestSeeds) await persistGuestHousehold(seed, false);
      const seeded = await supabase.from('guest_households').select('*, members:guest_members(*)').eq('wedding_id', id).order('created_at', { ascending: true });
      if (seeded.error) throw seeded.error;
      cloudGuests = seeded.data || [];
    }
    guestDataStatus = 'Synced with Supabase';
  } catch (error) {
    console.error(error);
    cloudGuests = [];
    guestDataStatus = `Supabase sync error: ${error.message}`;
  }
}

async function persistGuestHousehold(guest, refresh = true) {
  const id = await ensureWedding();
  const household = { wedding_id: id, side: guest.side, name: guest.name, category: guest.category, phone: guest.phone, priority: guest.priority, invitation: guest.invitation, remarks: guest.remarks };
  let saved;
  if (guest.id && !String(guest.id).startsWith('household-')) saved = await supabase.from('guest_households').update(household).eq('id', guest.id).select('id').single();
  else saved = await supabase.from('guest_households').insert(household).select('id').single();
  if (saved.error) throw saved.error;
  await supabase.from('guest_members').delete().eq('household_id', saved.data.id);
  const members = (guest.members || []).map((member) => ({ household_id: saved.data.id, name: member.name, type: member.type, relation: member.relation, rsvp: member.rsvp, alcohol: member.type === 'Child' ? 'No' : member.alcohol }));
  if (members.length) {
    const inserted = await supabase.from('guest_members').insert(members);
    if (inserted.error) throw inserted.error;
  }
  if (refresh) await loadGuestData();
}

async function deleteGuestHousehold(id) {
  const result = await supabase.from('guest_households').delete().eq('id', id);
  if (result.error) throw result.error;
  await loadGuestData();
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function guestSummary(guests) {
  const members = guests.flatMap((guest) => guest.members);
  const adults = members.filter((member) => member.type === 'Adult');
  return { members, adults, children: members.length - adults.length, confirmed: members.filter((member) => member.rsvp === 'Confirmed').length, pending: members.filter((member) => member.rsvp === 'Pending').length, declined: members.filter((member) => member.rsvp === 'Declined').length, alcoholYes: adults.filter((member) => member.alcohol === 'Yes').length, alcoholNo: adults.filter((member) => member.alcohol === 'No').length, alcoholUnknown: adults.filter((member) => member.alcohol === 'Unknown').length };
}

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
  const firstName = state.profile?.display_name || state.user?.email?.split('@')[0] || 'there';
  const wedding = weddingDetails();
  const partnerOne = wedding.partner_one || 'Amelia';
  const partnerTwo = wedding.partner_two || 'James';
  const active = state.page;
  return `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand-lockup sidebar-brand">${icon('flower')}<span>everly</span></div>
        <div class="wedding-switcher"><div class="avatar avatar-small">${escapeHtml(`${partnerOne[0] || 'A'}${partnerTwo[0] || 'J'}`)}</div><div><strong>${escapeHtml(partnerOne)} &amp; ${escapeHtml(partnerTwo)}</strong><small>${escapeHtml(formatWeddingDate(wedding.wedding_date))}</small></div>${icon('chevron')}</div>
        <nav class="main-nav"><p class="nav-label">WORKSPACE</p>${navItems.map(([id, label, glyph]) => `<button class="nav-item ${active === id ? 'active' : ''}" data-page="${id}"><span class="nav-glyph">${glyph}</span>${label}</button>`).join('')}</nav>
        <div class="sidebar-bottom"><button class="nav-item ${active === 'settings' ? 'active' : ''}" data-page="settings"><span class="nav-glyph">⚙</span>Settings</button><button class="nav-item" id="sign-out"><span class="nav-glyph">↪</span>Sign out</button><div class="profile-chip"><div class="avatar">${firstName.slice(0, 2).toUpperCase()}</div><div><strong>${firstName}</strong><small>Administrator</small></div><span class="more">•••</span></div></div>
      </aside>
      <main class="main-content"><header class="topbar"><button class="mobile-menu" id="mobile-menu">☰</button><div class="breadcrumb">${active === 'overview' ? 'Workspace' : 'Workspace'} <span>/</span> <strong>${active[0].toUpperCase() + active.slice(1)}</strong></div><div class="top-actions"><button class="icon-button">?</button><button class="icon-button notification">♢<i></i></button><div class="top-avatar avatar">${firstName.slice(0, 2).toUpperCase()}</div></div></header>${pageTemplate(active, firstName)}</main>
    </div>`;
}

function pageTemplate(page, firstName) {
  if (page === 'settings') return settingsTemplate(firstName);
  if (page === 'guests') return guestsTemplate();
  if (page !== 'overview') return placeholderTemplate(page);
  const wedding = weddingDetails(); const progress = Math.round((demoData.complete / demoData.tasks) * 100); const partnerOne = wedding.partner_one || 'Amelia'; const partnerTwo = wedding.partner_two || 'James'; const weddingDate = formatWeddingDate(wedding.wedding_date);
  return `<div class="page-wrap"><section class="page-heading"><div><p class="eyebrow">${escapeHtml(weddingDate.toUpperCase())}</p><h1>Good morning, ${escapeHtml(firstName)} <span class="wave">✦</span></h1><p class="subheading">Here’s what’s happening with your wedding.</p></div><button class="primary-button compact" data-page="settings">Edit wedding details</button></section>
    <section class="hero-banner"><div><p class="eyebrow">YOUR BIG DAY</p><h2>${escapeHtml(partnerOne)} <span>&amp;</span> ${escapeHtml(partnerTwo)}</h2><p>${escapeHtml(weddingDate)} <span class="dot-separator">·</span> Your day, your way</p></div><div class="date-badge"><strong>${wedding.wedding_date ? new Date(`${wedding.wedding_date}T00:00:00`).getDate() : '—'}</strong><span>${wedding.wedding_date ? new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(new Date(`${wedding.wedding_date}T00:00:00`)).toUpperCase().replace(' ', '<br>') : 'DATE'}</span></div><div class="banner-sparkle">✧</div></section>
    <div class="section-row"><h3>At a glance</h3><button class="link-button">View report ${icon('arrow')}</button></div>
    <section class="stats-grid"><div class="stat-card"><div class="stat-icon blush">♧</div><div><p>Guest list</p><h3>${demoData.guests} <small>guests</small></h3><span class="positive">↑ 8 this week</span></div></div><div class="stat-card"><div class="stat-icon lavender">◈</div><div><p>Budget remaining</p><h3>${money(demoData.budget - demoData.spent)}</h3><span class="muted">of ${money(demoData.budget)}</span></div></div><div class="stat-card"><div class="stat-icon peach">✓</div><div><p>Planning progress</p><h3>${progress}<small>%</small></h3><div class="progress"><span style="width:${progress}%"></span></div></div></div></section>
    <div class="dashboard-columns"><section class="panel"><div class="panel-heading"><div><h3>Next up</h3><p>Your upcoming planning tasks</p></div><button class="more-button">•••</button></div><div class="task-list"><div class="task"><span class="task-check"></span><div><strong>Finalize floral arrangements</strong><small>Due tomorrow · Vendors</small></div><span class="priority high">High</span></div><div class="task"><span class="task-check done">✓</span><div><strong class="done-text">Send invitations to print</strong><small>Completed today · Guests</small></div></div><div class="task"><span class="task-check"></span><div><strong>Schedule venue walkthrough</strong><small>Due Jun 28 · Venue</small></div><span class="priority medium">Medium</span></div></div><button class="panel-link">View all tasks ${icon('arrow')}</button></section><section class="panel countdown-panel"><div class="panel-heading"><div><h3>Countdown</h3><p>Until you say “I do”</p></div><span class="heart">♡</span></div><div class="countdown"><div><strong>117</strong><span>days</span></div><div><strong>08</strong><span>hours</span></div><div><strong>42</strong><span>minutes</span></div></div><div class="mini-calendar"><span>JUN</span><strong>23</strong><p>Monday · A beautiful day to plan.</p></div></section></div></div>`;
}

function guestsTemplate() {
  const guests = getGuestData();
  const summary = guestSummary(guests);
  const householdCount = guests.length;
  const sideCount = ['Bride', 'Groom', 'Both'].map((side) => guests.filter((guest) => guest.side === side).reduce((total, guest) => total + guest.members.length, 0)).join(' / ');
  return `<div class="page-wrap guests-page"><section class="page-heading"><div><p class="eyebrow">GUESTS · VERSION 2</p><h1>Everyone who makes<br><em>the day feel like yours.</em></h1><p class="subheading">Track households, RSVPs, meal details, and alcohol preferences together.</p></div><button class="primary-button compact" id="guest-add">+ Add household</button></section>
    <div id="guest-status" class="guest-status" role="status"></div>
    <section class="guest-stats"><div class="guest-stat"><span class="guest-stat-icon blush">♧</span><div><small>Total guests</small><strong>${summary.members.length}</strong><span>${householdCount} households</span></div></div><div class="guest-stat"><span class="guest-stat-icon sage">✓</span><div><small>Confirmed</small><strong>${summary.confirmed}</strong><span>${summary.pending} pending · ${summary.declined} declined</span></div></div><div class="guest-stat"><span class="guest-stat-icon lavender">♡</span><div><small>Alcohol · yes / no / unknown</small><strong>${summary.alcoholYes} / ${summary.alcoholNo} / ${summary.alcoholUnknown}</strong><span>Adults only</span></div></div><div class="guest-stat"><span class="guest-stat-icon peach">◌</span><div><small>Bride / Groom / Both</small><strong>${sideCount}</strong><span>Guests by side</span></div></div></section>
    <section class="panel guest-panel"><div class="guest-toolbar"><div class="guest-search"><span>⌕</span><input id="guest-search" placeholder="Search names, phone, relationship…"></div><select id="guest-side-filter"><option value="All">All sides</option><option value="Bride">Bride</option><option value="Groom">Groom</option><option value="Both">Both</option></select><select id="guest-rsvp-filter"><option value="All">All RSVP</option><option value="Pending">Pending</option><option value="Confirmed">Confirmed</option><option value="Declined">Declined</option></select><button class="secondary-button" id="guest-export">Export CSV</button></div><div class="guest-list-heading"><div><h3>Households</h3><p id="guest-count">${householdCount} households · ${summary.members.length} people</p></div><span class="guest-sync">${escapeHtml(guestDataStatus || 'Syncing with Supabase…')}</span></div><div id="guest-list"></div></section><section id="guest-editor" class="panel guest-editor hidden"><div class="panel-heading"><div><p class="eyebrow">HOUSEHOLD DETAILS</p><h3 id="guest-form-title">New household</h3><p>Add one person per row. Children are automatically marked alcohol-free.</p></div><button class="icon-button" id="guest-close">×</button></div><form id="guest-form"><div class="guest-form-grid"><label>Side<select id="guest-side"><option>Bride</option><option>Groom</option><option>Both</option></select></label><label>Household / representative<input id="guest-name" maxlength="150" required></label><label>Category<select id="guest-category"><option>Family - Father's side</option><option>Family - Mother's side</option><option>School friends</option><option>University friends</option><option>Work colleagues</option><option>Neighbours</option><option>Family friends</option><option>Other</option></select></label><label>Phone<input id="guest-phone" type="tel"></label><label>Priority<select id="guest-priority"><option>Must invite</option><option>Should invite</option><option>Optional</option></select></label><label>Invitation<select id="guest-invitation"><option>Not sent</option><option>Sent</option></select></label></div><div class="member-heading"><div><h4>Family members</h4><p>RSVP and alcohol preference are tracked per person.</p></div><button type="button" class="secondary-button" id="guest-add-member">+ Add person</button></div><div id="guest-members"></div><label class="remarks-field">Remarks<textarea id="guest-remarks" placeholder="Notes, meal preferences, accessibility, or follow-ups…"></textarea></label><div class="guest-form-actions"><button class="secondary-button" type="button" id="guest-cancel">Cancel</button><button class="primary-button compact" type="submit">Save household</button></div></form></section></div>`;
}

function settingsTemplate(firstName) {
  const wedding = weddingDetails(); const profile = state.profile || {}; const isWedding = state.settingsSection === 'wedding';
  return `<div class="page-wrap"><section class="page-heading"><div><p class="eyebrow">WORKSPACE</p><h1>Settings</h1><p class="subheading">Make Everly feel like yours.</p></div></section><div class="settings-layout"><div class="settings-nav"><button class="${!isWedding ? 'selected' : ''}" data-settings-section="profile">Profile</button><button class="${isWedding ? 'selected' : ''}" data-settings-section="wedding">Wedding details</button><button>Notifications</button><button>Security</button></div><section class="panel settings-panel">${isWedding ? `<div class="panel-heading"><div><h3>Wedding details</h3><p>Update the names, date, and budget for your wedding workspace.</p></div></div><form id="wedding-details-form"><div class="settings-form"><label>Partner one<input id="wedding-partner-one" value="${escapeHtml(wedding.partner_one || '')}" required /></label><label>Partner two<input id="wedding-partner-two" value="${escapeHtml(wedding.partner_two || '')}" required /></label><label>Wedding date<input id="wedding-date" type="date" value="${escapeHtml(wedding.wedding_date || '')}" required /></label><label>Total budget<input id="wedding-budget" type="number" min="0" step="0.01" value="${Number(wedding.budget || 0)}" required /></label></div><div class="settings-actions"><span id="settings-message" class="form-message"></span><button class="primary-button compact" type="submit">Save wedding details</button></div></form>` : `<div class="panel-heading"><div><h3>Admin profile</h3><p>Manage the details for your workspace account.</p></div></div><div class="profile-preview"><div class="avatar large">${escapeHtml((profile.display_name || firstName).slice(0, 2).toUpperCase())}</div><div><strong>${escapeHtml(profile.display_name || firstName)}</strong><p>${escapeHtml(state.user?.email || 'admin@example.com')}</p></div></div><form id="profile-form"><div class="settings-form"><label>Display name<input id="profile-display-name" value="${escapeHtml(profile.display_name || firstName)}" required /></label><label>Email address<input value="${escapeHtml(state.user?.email || '')}" readonly /></label></div><div class="settings-actions"><span id="settings-message" class="form-message"></span><button class="primary-button compact" type="submit">Save profile</button></div></form>`}</section></div></div>`;
}

function placeholderTemplate(page) {
  const title = page[0].toUpperCase() + page.slice(1);
  const copy = { guests: 'Keep every RSVP, meal preference, and plus-one in one place.', budget: 'Stay close to your numbers while making room for what matters.', vendors: 'Collect your favorite people and keep every conversation organized.', checklist: 'A calm list of the little things that make the big day happen.', timeline: 'Build the rhythm of your day, from first look to last dance.' }[page];
  return `<div class="page-wrap empty-page"><div class="empty-icon">✦</div><p class="eyebrow">COMING TOGETHER</p><h1>${title}</h1><p class="subheading">${copy}</p><button class="primary-button compact">+ Add your first ${page === 'checklist' ? 'task' : page.slice(0, -1)}</button></div>`;
}

function memberRow(member = { name: '', type: 'Adult', relation: '', rsvp: 'Pending', alcohol: 'Unknown' }) {
  return `<div class="guest-member-row"><label>Name<input data-member="name" value="${escapeHtml(member.name)}" required placeholder="Full name"></label><label>Age group<select data-member="type"><option ${member.type === 'Adult' ? 'selected' : ''}>Adult</option><option ${member.type === 'Child' ? 'selected' : ''}>Child</option></select></label><label>Relationship<input data-member="relation" value="${escapeHtml(member.relation)}" placeholder="e.g. Aunt"></label><label>RSVP<select data-member="rsvp"><option ${member.rsvp === 'Pending' ? 'selected' : ''}>Pending</option><option ${member.rsvp === 'Confirmed' ? 'selected' : ''}>Confirmed</option><option ${member.rsvp === 'Declined' ? 'selected' : ''}>Declined</option></select></label><label>Alcohol<select data-member="alcohol" ${member.type === 'Child' ? 'disabled' : ''}><option ${member.alcohol === 'Unknown' ? 'selected' : ''}>Unknown</option><option ${member.alcohol === 'Yes' ? 'selected' : ''}>Yes</option><option ${member.alcohol === 'No' || member.type === 'Child' ? 'selected' : ''}>No</option></select></label><button type="button" class="remove-member" aria-label="Remove person">×</button></div>`;
}

function openGuestEditor(guest = null) {
  const editor = document.querySelector('#guest-editor');
  if (!editor) return;
  editor.dataset.editing = guest?.id || '';
  document.querySelector('#guest-form-title').textContent = guest ? 'Edit household' : 'New household';
  document.querySelector('#guest-side').value = guest?.side || 'Bride';
  document.querySelector('#guest-name').value = guest?.name || '';
  document.querySelector('#guest-category').value = guest?.category || "Family - Father's side";
  document.querySelector('#guest-phone').value = guest?.phone || '';
  document.querySelector('#guest-priority').value = guest?.priority || 'Must invite';
  document.querySelector('#guest-invitation').value = guest?.invitation || 'Not sent';
  document.querySelector('#guest-remarks').value = guest?.remarks || '';
  document.querySelector('#guest-members').innerHTML = (guest?.members?.length ? guest.members : [{ name: '', type: 'Adult', relation: '', rsvp: 'Pending', alcohol: 'Unknown' }]).map(memberRow).join('');
  editor.classList.remove('hidden');
  editor.scrollIntoView({ behavior: 'smooth', block: 'start' });
  bindMemberRows();
}

function bindMemberRows() {
  document.querySelectorAll('.guest-member-row').forEach((row) => {
    row.querySelector('.remove-member').onclick = () => { if (document.querySelectorAll('.guest-member-row').length > 1) row.remove(); };
    row.querySelector('[data-member="type"]').onchange = (event) => { const alcohol = row.querySelector('[data-member="alcohol"]'); alcohol.disabled = event.target.value === 'Child'; if (alcohol.disabled) alcohol.value = 'No'; };
  });
}

function readGuestForm() {
  return { id: document.querySelector('#guest-editor').dataset.editing || `household-${Date.now()}`, side: document.querySelector('#guest-side').value, name: document.querySelector('#guest-name').value.trim(), category: document.querySelector('#guest-category').value, phone: document.querySelector('#guest-phone').value.trim(), priority: document.querySelector('#guest-priority').value, invitation: document.querySelector('#guest-invitation').value, remarks: document.querySelector('#guest-remarks').value.trim(), updated: Date.now(), members: [...document.querySelectorAll('.guest-member-row')].map((row) => ({ name: row.querySelector('[data-member="name"]').value.trim(), type: row.querySelector('[data-member="type"]').value, relation: row.querySelector('[data-member="relation"]').value.trim(), rsvp: row.querySelector('[data-member="rsvp"]').value, alcohol: row.querySelector('[data-member="alcohol"]').value })) };
}

function renderGuestList() {
  const guests = getGuestData();
  const query = (document.querySelector('#guest-search')?.value || '').toLowerCase();
  const side = document.querySelector('#guest-side-filter')?.value || 'All';
  const rsvp = document.querySelector('#guest-rsvp-filter')?.value || 'All';
  const filtered = guests.filter((guest) => (side === 'All' || guest.side === side) && (rsvp === 'All' || guest.members.some((member) => member.rsvp === rsvp)) && [guest.name, guest.phone, guest.category, ...guest.members.map((member) => `${member.name} ${member.relation}`)].join(' ').toLowerCase().includes(query));
  const list = document.querySelector('#guest-list');
  if (!list) return;
  document.querySelector('#guest-count').textContent = `${filtered.length} households · ${filtered.reduce((total, guest) => total + guest.members.length, 0)} people`;
  list.innerHTML = filtered.length ? filtered.map((guest) => { const members = guest.members.map((member) => `<div class="guest-member-chip"><span class="member-avatar">${escapeHtml(member.name.slice(0, 2).toUpperCase())}</span><div><strong>${escapeHtml(member.name)}</strong><small>${escapeHtml(member.type)}${member.relation ? ` · ${escapeHtml(member.relation)}` : ''}</small></div><span class="member-pills"><i class="rsvp-${member.rsvp.toLowerCase()}">${escapeHtml(member.rsvp)}</i><i class="alcohol-${member.alcohol.toLowerCase()}">Alcohol: ${escapeHtml(member.alcohol)}</i></span></div>`).join(''); return `<article class="guest-household"><div class="household-main"><div class="household-icon">${guest.side === 'Bride' ? '♡' : guest.side === 'Groom' ? '♢' : '✦'}</div><div class="household-copy"><div class="household-title"><h3>${escapeHtml(guest.name)}</h3><span class="side-pill">${escapeHtml(guest.side)}</span><span class="invitation-pill ${guest.invitation === 'Sent' ? 'sent' : ''}">${escapeHtml(guest.invitation)}</span></div><p>${escapeHtml(guest.category)}${guest.phone ? ` · ${escapeHtml(guest.phone)}` : ''} · ${guest.members.length} guests</p></div><div class="household-actions"><button class="secondary-button guest-edit" data-id="${guest.id}">Edit</button><button class="icon-button guest-delete" data-id="${guest.id}" aria-label="Remove household">×</button></div></div><div class="guest-member-list">${members}</div>${guest.remarks ? `<p class="household-remarks">${escapeHtml(guest.remarks)}</p>` : ''}</article>`; }).join('') : '<div class="guest-empty"><span>♧</span><h3>No matching households</h3><p>Try a different search or add your first household.</p></div>';
  document.querySelectorAll('.guest-edit').forEach((button) => button.onclick = () => openGuestEditor(guests.find((guest) => guest.id === button.dataset.id)));
  document.querySelectorAll('.guest-delete').forEach((button) => button.onclick = async () => { const guest = guests.find((item) => item.id === button.dataset.id); if (guest && confirm(`Remove ${guest.name}?`)) { try { await deleteGuestHousehold(guest.id); render(); } catch (error) { guestDataStatus = `Supabase sync error: ${error.message}`; render(); } } });
}

function exportGuests() {
  const guests = getGuestData();
  const escapeCsv = (value) => `"${String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [['Household ID', 'Side', 'Household', 'Category', 'Phone', 'Priority', 'Invitation', 'Member', 'Type', 'Relationship', 'RSVP', 'Alcohol preference', 'Remarks'], ...guests.flatMap((guest) => guest.members.map((member) => [guest.id, guest.side, guest.name, guest.category, guest.phone, guest.priority, guest.invitation, member.name, member.type, member.relation, member.rsvp, member.alcohol, guest.remarks]))];
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); const link = document.createElement('a'); link.href = url; link.download = 'wedding-guests-v2.csv'; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bindEvents() {
  document.querySelectorAll('[data-page]').forEach((button) => button.addEventListener('click', () => { state.page = button.dataset.page; render(); }));
  document.querySelectorAll('[data-settings-section]').forEach((button) => button.addEventListener('click', () => { state.settingsSection = button.dataset.settingsSection; render(); }));
  document.querySelector('#profile-form')?.addEventListener('submit', async (event) => { event.preventDefault(); const button = event.currentTarget.querySelector('button[type="submit"]'); const message = document.querySelector('#settings-message'); button.disabled = true; button.textContent = 'Saving…'; try { await saveWorkspaceProfile(document.querySelector('#profile-display-name').value.trim()); message.textContent = 'Saved to Supabase'; button.disabled = false; button.textContent = 'Save profile'; } catch (error) { message.textContent = `Supabase error: ${error.message}`; button.disabled = false; button.textContent = 'Save profile'; } });
  document.querySelector('#wedding-details-form')?.addEventListener('submit', async (event) => { event.preventDefault(); const button = event.currentTarget.querySelector('button[type="submit"]'); const message = document.querySelector('#settings-message'); button.disabled = true; button.textContent = 'Saving…'; try { await saveWeddingDetails({ partner_one: document.querySelector('#wedding-partner-one').value.trim(), partner_two: document.querySelector('#wedding-partner-two').value.trim(), wedding_date: document.querySelector('#wedding-date').value, budget: Number(document.querySelector('#wedding-budget').value || 0) }); message.textContent = 'Saved to Supabase'; button.disabled = false; button.textContent = 'Save wedding details'; } catch (error) { message.textContent = `Supabase error: ${error.message}`; button.disabled = false; button.textContent = 'Save wedding details'; } });
  document.querySelector('#guest-add')?.addEventListener('click', () => openGuestEditor());
  document.querySelector('#guest-close')?.addEventListener('click', () => document.querySelector('#guest-editor').classList.add('hidden'));
  document.querySelector('#guest-cancel')?.addEventListener('click', () => document.querySelector('#guest-editor').classList.add('hidden'));
  document.querySelector('#guest-add-member')?.addEventListener('click', () => { document.querySelector('#guest-members').insertAdjacentHTML('beforeend', memberRow()); bindMemberRows(); });
  document.querySelector('#guest-search')?.addEventListener('input', renderGuestList);
  document.querySelector('#guest-side-filter')?.addEventListener('change', renderGuestList);
  document.querySelector('#guest-rsvp-filter')?.addEventListener('change', renderGuestList);
  document.querySelector('#guest-export')?.addEventListener('click', exportGuests);
  document.querySelector('#guest-form')?.addEventListener('submit', async (event) => { event.preventDefault(); const guest = readGuestForm(); const guests = getGuestData(); const duplicate = guests.find((item) => item.id !== guest.id && item.name.toLowerCase() === guest.name.toLowerCase()); if (duplicate && !confirm(`Possible duplicate household: ${duplicate.name}. Save anyway?`)) return; const formButton = event.currentTarget.querySelector('button[type="submit"]'); formButton.disabled = true; formButton.textContent = 'Saving…'; try { await persistGuestHousehold(guest); document.querySelector('#guest-editor').classList.add('hidden'); render(); } catch (error) { guestDataStatus = `Supabase sync error: ${error.message}`; render(); } });
  if (state.page === 'guests') renderGuestList();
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
  state.session = data.session; state.user = data.user; await loadGuestData(); render();
}

async function init() {
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    state.session = data.session; state.user = data.session?.user || null;
    supabase.auth.onAuthStateChange(async (_event, session) => { state.session = session; state.user = session?.user || null; state.wedding = null; state.profile = null; weddingId = null; weddingWasCreated = false; if (session) { await loadWorkspaceData(); await loadGuestData(); } state.loading = false; render(); });
  }
  if (state.session) { await loadWorkspaceData(); await loadGuestData(); }
  state.loading = false; render();
}

init();
