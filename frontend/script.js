const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

let token = localStorage.getItem("campus360-token") || "";
let theme = localStorage.getItem("campus360-theme") || "light";
let loginRole = "Student";
let currentPage = "dashboard";
let selectedBuilding = "Main Block";
let selectedFloor = "Ground Floor";

let data = {
  user: { name: "Guest", email: "", role: "Student", department: "", id: "" },
  buildings: [],
  classrooms: [],
  labs: [],
  equipment: [],
  bookings: [],
  notifications: [],
  reports: []
};

const pageNames = {
  dashboard: "Dashboard",
  campus: "Buildings & Campus Navigation",
  classrooms: "Classrooms",
  labs: "Laboratories",
  equipment: "Equipment",
  bookings: "Bookings & Calendar",
  notifications: "Notifications",
  reports: "Report a Problem",
  profile: "Profile",
  settings: "Settings"
};

// --- API Helper ---
async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(options.body instanceof FormData)) headers["Content-Type"] = "application/json";

  const res = await fetch(url, { ...options, headers });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

async function syncData() {
  const state = await api("/api/bootstrap");
  data = state;
  if (data.buildings.length && !data.buildings.some(b => b.name === selectedBuilding)) {
    selectedBuilding = data.buildings[0].name;
    selectedFloor = data.buildings[0].floors[0] || "Ground Floor";
  }
  render();
}

// --- Helpers ---
function todayISO() { return new Date().toISOString().slice(0, 10); }
function initials(name) { return (name || "U").split(/\s+/).slice(0, 2).map(x => x[0]).join("").toUpperCase(); }
function esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function statusClass(s) { return String(s).toLowerCase().replace(/\s+/g, "-"); }
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2600); }
function openModal(html) { $("#modal").innerHTML = html; $("#modalBackdrop").classList.add("show"); wireModal(); }
function closeModal() { $("#modalBackdrop").classList.remove("show"); }
function wireModal() { $("#closeModal")?.addEventListener("click", closeModal); $("#closeModal2")?.addEventListener("click", closeModal); }

function updateUserBits() {
  $("#sideName").textContent = data.user.name;
  $("#sideRole").textContent = data.user.role;
  $("#sideAvatar").textContent = initials(data.user.name);
  $("#topAvatar").textContent = initials(data.user.name);
  $("#navCount").textContent = data.notifications.filter(n => !n.read).length;
}

function go(page) {
  currentPage = page;
  $("#pageTitle").textContent = pageNames[page];
  $$(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.page === page));
  $("#sidebar").classList.remove("open");
  render();
}

function render() {
  updateUserBits();
  const views = {
    dashboard: dashboardView,
    campus: campusView,
    classrooms: classroomsView,
    labs: labsView,
    equipment: equipmentView,
    bookings: bookingsView,
    notifications: notificationsView,
    reports: reportsView,
    profile: profileView,
    settings: settingsView
  };
  $("#pageContent").innerHTML = views[currentPage]();
  wirePage();
}

function stat(label, value, note, icon) {
  return `<div class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-note">${note}</div></div>`;
}

function featureChips(features) {
  return `<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:10px">${(features || []).map(f => `<span class="status" style="background:var(--panel2);color:var(--muted)">${esc(f)}</span>`).join("")}</div>`;
}

// --- Views ---
function dashboardView() {
  const available = [...data.classrooms, ...data.labs].filter(x => x.status === "Available").length;
  const scheduled = data.bookings.filter(x => x.status === "Approved").length;
  const damaged = data.equipment.filter(x => x.status === "Damaged").length;
  const next = data.bookings.filter(b => b.status === "Approved" && b.date >= todayISO()).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0];

  const nextPanel = data.user.role === "Student"
    ? `<div class="panel"><div class="panel-head"><div><h3>Next class</h3><p>Your next scheduled class or session</p></div></div>${next ? `<div class="activity-row"><div class="activity-icon">🎓</div><div><strong>${esc(next.resource)}</strong><small>${esc(next.date)} · ${esc(next.start)}–${esc(next.end)} · ${esc(next.purpose)}</small></div><span class="status approved">Confirmed</span></div>` : '<div class="empty">No upcoming class is scheduled.</div>'}</div>`
    : "";

  return `
    <div class="welcome">
      <div><h2>Welcome back, ${esc(data.user.name.split(" ")[0])} 👋</h2><p>Here's what's happening across your campus today.</p></div>
      ${data.user.role === "Professor" ? '<button class="btn" id="dashNewBooking">＋ Schedule class</button>' : ""}
    </div>
    <div class="stats-grid">
      ${stat("Total learning spaces", data.classrooms.length + data.labs.length, "Classrooms and laboratories", "▤")}
      ${stat("Available spaces", available, "Ready to use", "✓")}
      ${stat("Scheduled bookings", scheduled, "Automatically confirmed", "✓")}
      ${stat("Damaged equipment", damaged, "Needs attention", "⚠")}
    </div>
    ${nextPanel}
    <div class="dashboard-grid">
      <div>
        <div class="panel">
          <div class="panel-head"><div><h3>Quick access</h3><p>Jump to a campus resource</p></div></div>
          <div class="quick-grid">
            <button class="quick-action" data-page-jump="campus"><span>⌖</span>Campus map</button>
            <button class="quick-action" data-page-jump="classrooms"><span>▤</span>Classrooms</button>
            <button class="quick-action" data-page-jump="labs"><span>⚗</span>Laboratories</button>
            <button class="quick-action" data-page-jump="equipment"><span>🖥️</span>Equipment</button>
          </div>
        </div>
        <div class="panel">
          <div class="panel-head"><div><h3>Upcoming bookings</h3><p>Scheduled resource reservations</p></div><button class="text-link" data-page-jump="bookings">View all →</button></div>
          ${data.bookings.slice(0, 3).map(b => `<div class="activity-row"><div class="activity-icon">▦</div><div><strong>${esc(b.resource)}</strong><small>${esc(b.date)} · ${esc(b.start)}–${esc(b.end)}</small></div><span class="status ${statusClass(b.status)}">${esc(b.status)}</span></div>`).join("") || '<div class="empty">No bookings yet.</div>'}
        </div>
      </div>
      <div>
        <div class="panel">
          <div class="panel-head"><div><h3>Recent notifications</h3><p>Latest campus updates</p></div><button class="text-link" data-page-jump="notifications">See all →</button></div>
          ${data.notifications.slice(0, 4).map(n => `<div class="activity-row"><div class="activity-icon">♧</div><div><strong>${esc(n.title)}</strong><small>${esc(n.message)}</small></div></div>`).join("")}
        </div>
        <div class="panel">
          <div class="panel-head"><div><h3>Resource health</h3><p>Equipment condition overview</p></div></div>
          <div class="activity-row"><div class="activity-icon">✓</div><div><strong>Working equipment</strong><small>${data.equipment.filter(e => e.status === "Working").length} items</small></div><span class="status available">Good</span></div>
          <div class="activity-row"><div class="activity-icon">⚠</div><div><strong>Needs attention</strong><small>${damaged} damaged items</small></div><span class="status damaged">Review</span></div>
          <button class="btn secondary" style="width:100%;margin-top:12px" data-page-jump="reports">Report an issue</button>
        </div>
      </div>
    </div>`;
}

function campusView() {
  const b = data.buildings.find(x => x.name === selectedBuilding) || data.buildings[0] || { name: "", floors: [] };
  const places = [...data.classrooms, ...data.labs].filter(x => x.building === b.name && x.floor === selectedFloor);
  return `
    <div class="section-head">
      <div><h2>Buildings & Campus Navigation</h2><p>Choose a building, select a floor and get text-based directions.</p></div>
      ${data.user.role === "Professor" ? '<button class="btn small" id="addBuilding">＋ Add building</button>' : ""}
    </div>
    <div class="building-list">
      ${data.buildings.map(x => `<button class="building-card ${x.name === b.name ? "selected" : ""}" data-building="${esc(x.name)}"><span style="font-size:25px">🏢</span><strong>${esc(x.name)}</strong><small>${esc(x.desc)}</small></button>`).join("")}
    </div>
    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><div><h3>${esc(b.name)}</h3><p>Select a floor to explore rooms and facilities.</p></div></div>
      <div class="floor-list">${(b.floors || []).map(f => `<button class="floor-chip ${f === selectedFloor ? "active" : ""}" data-floor="${esc(f)}">${esc(f)}</button>`).join("")}</div>
      <div class="cards-grid">
        ${places.map(p => `<div class="resource-card"><div class="card-top"><div class="card-symbol">${p.id.startsWith("LAB") ? "⚗" : "🚪"}</div><span class="status ${statusClass(p.status)}">${esc(p.status)}</span></div><h3>${esc(p.name)}</h3><p>${esc(p.id)} · ${esc(p.floor)}</p><div class="card-meta"><div class="meta-item"><small>TYPE</small><strong>${p.id.startsWith("LAB") ? "Laboratory" : "Classroom"}</strong></div><div class="meta-item"><small>CAPACITY</small><strong>${p.capacity} people</strong></div></div><div class="card-actions"><button class="btn small" data-destination="${esc(p.name)}">Get directions</button></div></div>`).join("") || '<div class="empty" style="grid-column:1/-1">No registered rooms on this floor yet.</div>'}
      </div>
    </div>
    <div class="panel" id="directionsPanel">
      <div class="panel-head"><div><h3>Text navigation</h3><p>Directions will appear here after you select a destination.</p></div></div>
      <div class="direction-box" id="directions"><span style="color:var(--muted);font-size:12px">Select “Get directions” on a room or laboratory card.</span></div>
    </div>`;
}

function classroomsView() {
  const isProf = data.user.role === "Professor";
  return `
    <div class="section-head">
      <div><h2>Classrooms</h2><p>Browse classroom blocks and their facilities.</p></div>
      <div class="toolbar">
        ${isProf ? '<button class="btn" id="addClassroom">＋ Add classroom</button>' : ""}
        <input class="field" id="classSearch" placeholder="Search classrooms…">
      </div>
    </div>
    <div class="cards-grid" id="classCards">
      ${data.classrooms.map(c => `
        <article class="resource-card">
          <div class="card-top"><div class="card-symbol">🚪</div><span class="status ${statusClass(c.status)}">${esc(c.status)}</span></div>
          <h3>${esc(c.name)}</h3>
          <p>${esc(c.id)} · ${esc(c.building)} · ${esc(c.floor)}</p>
          <div class="card-meta"><div class="meta-item"><small>CAPACITY</small><strong>${c.capacity} seats</strong></div><div class="meta-item"><small>FACILITIES</small><strong>${c.features.length} features</strong></div></div>
          ${featureChips(c.features)}
          <div class="card-actions">
            ${isProf ? `<button class="btn secondary small" data-edit-classroom="${esc(c.id)}">Edit</button>` : ""}
            <button class="btn secondary small" data-details="classroom:${esc(c.id)}">Details</button>
            ${isProf ? `<button class="btn small" data-students="${esc(c.id)}">Students</button>` : ""}
          </div>
        </article>`).join("")}
    </div>`;
}

function labsView() {
  const isProf = data.user.role === "Professor";
  return `
    <div class="section-head">
      <div><h2>Laboratories</h2><p>Explore labs, capacities and available facilities.</p></div>
      <div class="toolbar">
        ${isProf ? '<button class="btn" id="addLab">＋ Add laboratory</button>' : ""}
        <input class="field" id="labSearch" placeholder="Search laboratories…">
      </div>
    </div>
    <div class="cards-grid" id="labCards">
      ${data.labs.map(l => `
        <article class="resource-card">
          <div class="card-top"><div class="card-symbol">⚗️</div><span class="status ${statusClass(l.status)}">${esc(l.status)}</span></div>
          <h3>${esc(l.name)}</h3>
          <p>${esc(l.id)} · ${esc(l.department)} · ${esc(l.building)}</p>
          <div class="card-meta"><div class="meta-item"><small>CAPACITY</small><strong>${l.capacity} students</strong></div><div class="meta-item"><small>FLOOR</small><strong>${esc(l.floor)}</strong></div></div>
          ${featureChips(l.features)}
          <div class="card-actions">
            ${isProf ? `<button class="btn secondary small" data-edit-lab="${esc(l.id)}">Edit</button>` : ""}
            <button class="btn secondary small" data-details="lab:${esc(l.id)}">Details</button>
          </div>
        </article>`).join("")}
    </div>`;
}

function equipmentView() {
  const isProf = data.user.role === "Professor";
  return `
    <div class="section-head">
      <div><h2>Equipment</h2><p>Equipment inventory with location and condition.</p></div>
      <div class="toolbar">
        <input class="field" id="equipmentSearch" placeholder="Search equipment…">
        ${isProf ? '<button class="btn" id="addEquipment">＋ Add equipment</button>' : ""}
      </div>
    </div>
    <div class="cards-grid" id="equipmentCards">
      ${data.equipment.map(e => `
        <article class="resource-card">
          <div class="equipment-image">${esc(e.icon || "🧰")}</div>
          <div class="card-top"><span class="status ${statusClass(e.status)}">${esc(e.status)}</span><small style="color:var(--muted)">${esc(e.id)}</small></div>
          <h3>${esc(e.name)}</h3>
          <p>${esc(e.category)}</p>
          <div class="card-meta"><div class="meta-item"><small>QUANTITY</small><strong>${e.quantity}</strong></div><div class="meta-item"><small>LOCATION</small><strong>${esc(e.location)}</strong></div></div>
          <div class="card-actions">
            ${isProf ? `<button class="btn secondary small" data-edit-eq="${esc(e.id)}">Edit</button>` : ""}
            <button class="btn small" data-report-equipment="${esc(e.id)}">Report issue</button>
          </div>
        </article>`).join("")}
    </div>`;
}

function bookingsView() {
  const isProf = data.user.role === "Professor";
  const date = new Date();
  const month = date.toLocaleString("en", { month: "long", year: "numeric" });
  const first = new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  let cells = "";
  for (let i = 0; i < first; i++) cells += '<div class="calendar-day"></div>';
  for (let d = 1; d <= days; d++) {
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const events = data.bookings.filter(b => b.date === iso && b.status === "Approved");
    cells += `<div class="calendar-day ${d === date.getDate() ? "today" : ""}"><b>${d}</b>${events.map(e => `<div class="calendar-event">${esc(e.resource)}</div>`).join("")}</div>`;
  }
  return `
    <div class="section-head">
      <div><h2>Bookings & Calendar</h2><p>View confirmed resource schedules and the monthly calendar.</p></div>
      ${isProf ? '<button class="btn" id="newBooking">＋ Schedule class</button>' : '<span class="status approved">Managed by professors</span>'}
    </div>
    <div class="panel">
      <div class="calendar-head"><strong>${month}</strong><span style="color:var(--muted);font-size:11px">Monthly overview</span></div>
      <div class="calendar-grid">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => `<div style="font-size:10px;color:var(--muted);padding:5px">${d}</div>`).join("")}${cells}</div>
    </div>
    <div class="section-head"><div><h2>Scheduled bookings</h2><p>Live schedules synced from CAMPUS360 database.</p></div></div>
    <div class="cards-grid">
      ${data.bookings.map(b => `
        <article class="resource-card">
          <div class="card-top"><div class="card-symbol">▦</div><span class="status ${statusClass(b.status)}">${esc(b.status)}</span></div>
          <h3>${esc(b.resource)}</h3>
          <p>${esc(b.id)} · ${esc(b.type)}</p>
          <div class="card-meta">
            <div class="meta-item"><small>DATE & TIME</small><strong>${esc(b.date)} · ${esc(b.start)}–${esc(b.end)}</strong></div>
            <div class="meta-item"><small>SCHEDULED BY</small><strong>${esc(b.requestedBy)}</strong></div>
            <div class="meta-item" style="grid-column:1/-1"><small>PURPOSE</small><strong>${esc(b.purpose)}</strong></div>
          </div>
          <div class="card-actions">
            <button class="btn secondary small" data-details="booking:${esc(b.id)}">View details</button>
            ${isProf && b.status !== "Rejected" ? `<button class="btn danger small" data-cancel="${esc(b.id)}">Cancel</button>` : ""}
          </div>
        </article>`).join("") || '<div class="empty">No bookings available.</div>'}
    </div>`;
}

function notificationsView() {
  return `
    <div class="section-head"><div><h2>Notifications</h2><p>Booking updates, reminders and equipment alerts.</p></div><button class="btn secondary" id="markRead">Mark all as read</button></div>
    <div class="panel">
      ${data.notifications.map(n => `<div class="activity-row"><div class="activity-icon">♧</div><div style="flex:1"><strong>${esc(n.title)} ${n.read ? "" : '<span class="status" style="margin-left:5px">New</span>'}</strong><small>${esc(n.message)}<br>${esc(n.time)}</small></div></div>`).join("") || '<div class="empty">No notifications yet.</div>'}
    </div>`;
}

function reportsView() {
  const isProf = data.user.role === "Professor";
  return `
    <div class="section-head"><div><h2>Report a Problem</h2><p>Report damaged equipment by uploading a photo and describing the issue.</p></div><button class="btn" id="newReport">＋ New report</button></div>
    <div class="cards-grid">
      ${data.reports.map(r => `
        <article class="resource-card">
          ${r.photo ? `<div class="equipment-image"><img src="${esc(r.photo)}" alt="Reported equipment"></div>` : `<div class="equipment-image">📷</div>`}
          <div class="card-top"><span class="status ${statusClass(r.status)}">${esc(r.status)}</span><small style="color:var(--muted)">${esc(r.id)}</small></div>
          <h3>${esc(r.equipment)}</h3>
          <p>${esc(r.description)}</p>
          <div class="card-meta"><div class="meta-item"><small>REPORTED BY</small><strong>${esc(r.by)}</strong></div><div class="meta-item"><small>DATE</small><strong>${esc(r.date)}</strong></div></div>
          ${isProf ? `<div class="card-actions"><button class="btn small" data-report-status="${esc(r.id)}|Under maintenance">Maintenance</button><button class="btn secondary small" data-report-status="${esc(r.id)}|Resolved">Resolve</button></div>` : ""}
        </article>`).join("") || '<div class="empty" style="grid-column:1/-1">No problem reports yet.</div>'}
    </div>`;
}

function profileView() {
  return `
    <div class="section-head"><div><h2>Profile</h2><p>Your account information.</p></div></div>
    <div class="profile-layout">
      <div class="panel profile-card"><div class="profile-big">${initials(data.user.name)}</div><h3>${esc(data.user.name)}</h3><p>${esc(data.user.role)} · ${esc(data.user.department)}</p></div>
      <div class="panel">
        <div class="panel-head"><div><h3>Personal information</h3><p>Authenticated via CAMPUS360 Backend.</p></div></div>
        ${[["Full name", data.user.name], ["Email address", data.user.email], ["Role", data.user.role], ["Department", data.user.department], ["USN / Faculty ID", data.user.id]].map(([k, v]) => `<div class="setting-row"><div><small>${k}</small><strong>${esc(v)}</strong></div></div>`).join("")}
      </div>
    </div>`;
}

function settingsView() {
  return `
    <div class="section-head"><div><h2>Settings</h2><p>Customize your CAMPUS360 experience.</p></div></div>
    <div class="panel">
      <div class="panel-head"><div><h3>Appearance</h3><p>Choose your preferred theme.</p></div></div>
      <div class="setting-row"><div><strong>Light theme</strong><small>Bright interface for daytime use.</small></div><button class="btn ${theme === "light" ? "" : "secondary"} small" data-theme="light">Use light</button></div>
      <div class="setting-row"><div><strong>Dark theme</strong><small>Dark interface for low-light environments.</small></div><button class="btn ${theme === "dark" ? "" : "secondary"} small" data-theme="dark">Use dark</button></div>
    </div>
    <div class="panel">
      <div class="setting-row"><div><strong>Logout</strong><small>Sign out of your session.</small></div><button class="btn danger small" id="logoutSettings">Logout</button></div>
    </div>`;
}

// --- Modals ---
function professorScheduleModal() {
  const resources = [...data.classrooms.map(x => ({ name: x.name, type: "Classroom" })), ...data.labs.map(x => ({ name: x.name, type: "Laboratory" }))];
  openModal(`
    <button class="modal-close" id="closeModal">×</button>
    <h3>Schedule class / resource</h3>
    <p class="muted">Server checks for double-booking conflicts automatically.</p>
    <form id="scheduleForm" class="form-grid">
      <div class="form-group full"><label>Resource</label><select class="select" name="resource">${resources.map(x => `<option>${esc(x.name)}</option>`).join("")}</select></div>
      <div class="form-group"><label>Class / section</label><input class="field" name="className" placeholder="e.g. CSE 3rd Sem C" required></div>
      <div class="form-group"><label>Date</label><input class="field" type="date" name="date" min="${todayISO()}" value="${todayISO()}" required></div>
      <div class="form-group"><label>Start</label><input class="field" type="time" name="start" value="10:00" required></div>
      <div class="form-group"><label>End</label><input class="field" type="time" name="end" value="11:00" required></div>
      <div class="form-group full"><label>Purpose / subject</label><input class="field" name="purpose" placeholder="e.g. Data Structures lecture" required></div>
      <div class="form-actions form-group full"><button type="button" class="btn secondary" id="closeModal2">Cancel</button><button class="btn">Confirm schedule</button></div>
    </form>`);
  $("#scheduleForm").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const resource = f.get("resource");
    const type = resources.find(x => x.name === resource)?.type || "Classroom";
    try {
      await api("/api/bookings", {
        method: "POST",
        body: JSON.stringify({ resource, type, className: f.get("className"), date: f.get("date"), start: f.get("start"), end: f.get("end"), purpose: f.get("purpose") })
      });
      closeModal();
      await syncData();
      toast("Schedule confirmed and saved to database.");
    } catch (err) { toast(err.message); }
  };
}

function reportModal(equipmentId = "") {
  openModal(`
    <button class="modal-close" id="closeModal">×</button>
    <h3>Report damaged equipment</h3>
    <p class="muted">Upload a photo and describe the problem.</p>
    <form id="reportForm" class="form-grid">
      <div class="form-group full"><label>Equipment</label><select class="select" name="equipmentId">${data.equipment.map(e => `<option value="${esc(e.id)}" ${e.id === equipmentId ? "selected" : ""}>${esc(e.name)} (${esc(e.id)})</option>`).join("")}</select></div>
      <div class="form-group full"><label>Problem description</label><textarea class="textarea" name="description" placeholder="Describe what is damaged…" required></textarea></div>
      <div class="form-group full"><label>Upload picture</label><input class="field" style="width:100%" type="file" name="photo" accept="image/*" id="reportPhoto"><img class="photo-preview" id="photoPreview" alt="Preview"></div>
      <div class="form-actions form-group full"><button type="button" class="btn secondary" id="closeModal2">Cancel</button><button class="btn">Submit report</button></div>
    </form>`);
  $("#reportPhoto").onchange = e => {
    const f = e.target.files[0];
    if (f) { $("#photoPreview").src = URL.createObjectURL(f); $("#photoPreview").style.display = "block"; }
  };
  $("#reportForm").onsubmit = async e => {
    e.preventDefault();
    try {
      await api("/api/reports", { method: "POST", body: new FormData(e.target) });
      closeModal();
      await syncData();
      toast("Problem report saved to server.");
    } catch (err) { toast(err.message); }
  };
}

function openResourceForm(kind, item = {}) {
  const isEdit = !!item.id || (kind === "Building" && !!item.name);
  const fields = kind === "Building"
    ? [["name", "Building name", item.name || ""], ["floors", "Floors (comma separated)", (item.floors || ["Ground Floor", "First Floor"]).join(",")], ["desc", "Description", item.desc || ""]]
    : kind === "Classroom"
    ? [["id", "Classroom ID", item.id || ""], ["name", "Classroom name", item.name || ""], ["building", "Building", item.building || "Main Block"], ["floor", "Floor", item.floor || "Ground Floor"], ["capacity", "Capacity", item.capacity || 60], ["features", "Features (comma separated)", (item.features || []).join(",")]]
    : kind === "Laboratory"
    ? [["id", "Lab ID", item.id || ""], ["name", "Lab name", item.name || ""], ["department", "Department", item.department || "CSE"], ["building", "Building", item.building || "Main Block"], ["floor", "Floor", item.floor || "Ground Floor"], ["capacity", "Capacity", item.capacity || 30], ["features", "Features (comma separated)", (item.features || []).join(",")]]
    : [["id", "Equipment ID", item.id || ""], ["name", "Equipment name", item.name || ""], ["category", "Category", item.category || ""], ["location", "Location", item.location || ""], ["quantity", "Quantity", item.quantity || 1], ["icon", "Icon (emoji)", item.icon || "🧰"]];

  openModal(`
    <button class="modal-close" id="closeModal">×</button>
    <h3>${isEdit ? "Edit" : "Add"} ${kind}</h3>
    <form id="resourceForm" class="form-grid">
      ${fields.map(([k, l, v]) => `<div class="form-group ${["features", "floors", "desc"].includes(k) ? "full" : ""}"><label>${l}</label><input class="field" name="${k}" value="${esc(v)}" ${k === "id" && isEdit ? "readonly" : ""} required></div>`).join("")}
      <div class="form-actions form-group full"><button type="button" class="btn secondary" id="closeModal2">Cancel</button><button class="btn">Save</button></div>
    </form>`);
  $("#resourceForm").onsubmit = async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target).entries());
    const endpoint = kind === "Building" ? "/api/buildings" : kind === "Classroom" ? "/api/classrooms" : kind === "Laboratory" ? "/api/labs" : "/api/equipment";
    if (v.floors) v.floors = v.floors.split(",").map(x => x.trim()).filter(Boolean);
    if (v.features) v.features = v.features.split(",").map(x => x.trim()).filter(Boolean);
    try {
      await api(endpoint, { method: "POST", body: JSON.stringify(v) });
      closeModal();
      await syncData();
      toast(`${kind} saved to database.`);
    } catch (err) { toast(err.message); }
  };
}

function studentManager(classroom) {
  let semester = 3, section = "C";
  async function loadList() {
    const students = await api(`/api/classrooms/${classroom.id}/students?semester=${semester}&section=${section}`);
    openModal(`
      <button class="modal-close" id="closeModal">×</button>
      <div class="student-manager">
        <h3>Students & Booking · ${esc(classroom.name)}</h3>
        <div class="student-filter-row">
          <div class="form-group"><label>Semester</label><select class="select" id="stSem">${[1,2,3,4,5,6,7,8].map(s => `<option value="${s}" ${s === semester ? "selected" : ""}>Sem ${s}</option>`).join("")}</select></div>
          <div class="form-group"><label>Section</label><select class="select" id="stSec">${["A","B","C","D","E"].map(s => `<option ${s === section ? "selected" : ""}>${s}</option>`).join("")}</select></div>
        </div>

        <form id="quickBookClassroomForm" style="background:var(--panel2);padding:12px;border-radius:10px;margin-bottom:14px;border:1px solid var(--border)">
          <div style="font-weight:600;font-size:13px;margin-bottom:8px">📅 Book ${esc(classroom.name)} for Sem ${semester} · Section ${section}</div>
          <div class="form-grid">
            <div class="form-group"><label>Date</label><input class="field" type="date" name="date" min="${todayISO()}" value="${todayISO()}" required></div>
            <div class="form-group"><label>Subject / Purpose</label><input class="field" name="purpose" placeholder="e.g. Data Structures" required></div>
            <div class="form-group"><label>Start</label><input class="field" type="time" name="start" value="10:00" required></div>
            <div class="form-group"><label>End</label><input class="field" type="time" name="end" value="11:00" required></div>
            <div class="form-actions form-group full" style="margin-top:4px"><button class="btn small" style="width:100%">Confirm Booking for Sem ${semester} Sec ${section}</button></div>
          </div>
        </form>

        <form id="addStudentForm" style="display:flex;gap:8px;margin-bottom:12px">
          <input class="field" name="name" placeholder="Student name" required style="flex:1;min-width:0">
          <input class="field" name="usn" placeholder="USN" required style="width:130px;min-width:0">
          <button class="btn secondary small">Add</button>
        </form>
        <div class="student-table-wrap"><table class="student-table"><thead><tr><th>#</th><th>Name</th><th>USN</th></tr></thead><tbody>
          ${students.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.name)}</td><td><code>${esc(s.usn)}</code></td></tr>`).join("") || '<tr><td colspan="3" style="text-align:center;color:var(--muted)">No students in this section yet.</td></tr>'}
        </tbody></table></div>
      </div>`);

    $("#stSem").onchange = e => { semester = Number(e.target.value); loadList(); };
    $("#stSec").onchange = e => { section = e.target.value; loadList(); };

    $("#quickBookClassroomForm").onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target);
      try {
        await api("/api/bookings", {
          method: "POST",
          body: JSON.stringify({
            resource: classroom.name,
            type: "Classroom",
            className: `Sem ${semester} Section ${section}`,
            date: f.get("date"),
            start: f.get("start"),
            end: f.get("end"),
            purpose: `${f.get("purpose")} (Sem ${semester} - Sec ${section})`
          })
        });
        closeModal();
        await syncData();
        toast(`Booked ${classroom.name} for Sem ${semester} Sec ${section}!`);
      } catch (err) {
        toast(err.message);
      }
    };

    $("#addStudentForm").onsubmit = async e => {
      e.preventDefault();
      const f = new FormData(e.target);
      try {
        await api(`/api/classrooms/${classroom.id}/students`, {
          method: "POST",
          body: JSON.stringify({ semester, section, name: f.get("name"), usn: f.get("usn") })
        });
        toast("Student added.");
        loadList();
      } catch (err) { toast(err.message); }
    };
  }
  loadList();
}

function showDetails(kind, id) {
  const list = kind === "classroom" ? data.classrooms : kind === "lab" ? data.labs : kind === "equipment" ? data.equipment : data.bookings;
  const item = list.find(x => x.id === id);
  if (!item) return;
  openModal(`<button class="modal-close" id="closeModal">×</button><h3>${esc(item.name || item.resource)}</h3><p class="muted">${esc(item.id)}</p><div class="direction-box">${Object.entries(item).filter(([k]) => k !== "id" && k !== "photo").map(([k, v]) => `<div class="setting-row"><div><small>${esc(k.toUpperCase())}</small><strong>${Array.isArray(v) ? esc(v.join(", ")) : esc(v)}</strong></div></div>`).join("")}</div>`);
}

// --- Wiring ---
function wirePage() {
  $$("[data-page-jump]").forEach(b => b.onclick = () => go(b.dataset.pageJump));
  $$("[data-details]").forEach(b => b.onclick = () => { const [k, id] = b.dataset.details.split(":"); showDetails(k, id); });
  $$("[data-building]").forEach(b => b.onclick = () => { selectedBuilding = b.dataset.building; selectedFloor = (data.buildings.find(x => x.name === selectedBuilding)?.floors || [])[0] || "Ground Floor"; render(); });
  $$("[data-floor]").forEach(b => b.onclick = () => { selectedFloor = b.dataset.floor; render(); });
  $$("[data-destination]").forEach(b => b.onclick = () => {
    $("#directions").innerHTML = `<div class="direction-step"><span class="step-no">1</span><span>Start at the <b>Main Entrance</b>.</span></div><div class="direction-step"><span class="step-no">2</span><span>Proceed to <b>${esc(selectedBuilding)}</b>.</span></div><div class="direction-step"><span class="step-no">3</span><span>Go to <b>${esc(selectedFloor)}</b>.</span></div><div class="direction-step"><span class="step-no">4</span><span>Follow signs to <b>${esc(b.dataset.destination)}</b>.</span></div>`;
    $("#directionsPanel").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  $("#dashNewBooking")?.addEventListener("click", professorScheduleModal);
  $("#newBooking")?.addEventListener("click", professorScheduleModal);
  $("#newReport")?.addEventListener("click", () => reportModal());
  $$("[data-report-equipment]").forEach(b => b.onclick = () => reportModal(b.dataset.reportEquipment));

  $("#addBuilding")?.addEventListener("click", () => openResourceForm("Building"));
  $("#addClassroom")?.addEventListener("click", () => openResourceForm("Classroom"));
  $("#addLab")?.addEventListener("click", () => openResourceForm("Laboratory"));
  $("#addEquipment")?.addEventListener("click", () => openResourceForm("Equipment"));

  $$("[data-edit-classroom]").forEach(b => b.onclick = () => openResourceForm("Classroom", data.classrooms.find(x => x.id === b.dataset.editClassroom)));
  $$("[data-edit-lab]").forEach(b => b.onclick = () => openResourceForm("Laboratory", data.labs.find(x => x.id === b.dataset.editLab)));
  $$("[data-edit-eq]").forEach(b => b.onclick = () => openResourceForm("Equipment", data.equipment.find(x => x.id === b.dataset.editEq)));
  $$("[data-students]").forEach(b => b.onclick = () => studentManager(data.classrooms.find(x => x.id === b.dataset.students)));

  $$("[data-cancel]").forEach(b => b.onclick = async () => { await api(`/api/bookings/${b.dataset.cancel}/cancel`, { method: "PATCH" }); await syncData(); toast("Booking cancelled."); });
  $$("[data-report-status]").forEach(b => b.onclick = async () => { const [id, status] = b.dataset.reportStatus.split("|"); await api(`/api/reports/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); await syncData(); toast("Report updated."); });
  $("#markRead")?.addEventListener("click", async () => { await api("/api/notifications/read-all", { method: "PATCH" }); await syncData(); });

  $$("[data-theme]").forEach(b => b.onclick = () => setTheme(b.dataset.theme));
  $("#logoutSettings")?.addEventListener("click", logout);

  $("#classSearch")?.addEventListener("input", e => filterCards("#classCards", e.target.value));
  $("#labSearch")?.addEventListener("input", e => filterCards("#labCards", e.target.value));
  $("#equipmentSearch")?.addEventListener("input", e => filterCards("#equipmentCards", e.target.value));
}

function filterCards(root, q) { $$(root + " .resource-card").forEach(c => c.style.display = c.textContent.toLowerCase().includes(q.toLowerCase()) ? "" : "none"); }
function setTheme(t) { theme = t; localStorage.setItem("campus360-theme", t); document.body.classList.toggle("dark", t === "dark"); render(); }

// --- Auth ---
function showLogin() { $("#loginScreen").classList.remove("hidden"); $("#appShell").style.display = "none"; }
function showApp() { $("#loginScreen").classList.add("hidden"); $("#appShell").style.display = "flex"; }
function logout() { if (confirm("Log out of CAMPUS360?")) { token = ""; localStorage.removeItem("campus360-token"); showLogin(); } }

$$(".login-tab").forEach(b => b.addEventListener("click", () => {
  loginRole = b.dataset.loginRole;
  $$(".login-tab").forEach(x => x.classList.toggle("active", x === b));
  $("#loginIdLabel").textContent = loginRole === "Student" ? "USN" : "Professor / Faculty ID";
  $("#loginSecretLabel").style.display = "block";
  $("#loginSecret").style.display = "block";
  $("#loginSecret").required = true;
  $("#loginId").placeholder = loginRole === "Student" ? "e.g. 1VE25CS142" : "e.g. FAC-101";
  $("#loginHelp").textContent = loginRole === "Student" ? "Student demo USN: 1VE25CS142" : "Professor demo: FAC-101 / admin123";
  $("#loginError").textContent = "";
}));

$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("#loginError").textContent = "";
  try {
    const res = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ role: loginRole, identifier: $("#loginId").value.trim(), secret: $("#loginSecret").value.trim() })
    });
    token = res.token;
    localStorage.setItem("campus360-token", token);
    showApp();
    await syncData();
  } catch (err) {
    $("#loginError").textContent = err.message;
  }
});

// --- Init ---
$$(".nav-item").forEach(b => b.onclick = () => go(b.dataset.page));
$$("[data-goto]").forEach(b => b.onclick = () => go(b.dataset.goto));
$("#mobileMenu").onclick = () => $("#sidebar").classList.toggle("open");
$("#themeQuick").onclick = () => setTheme(theme === "dark" ? "light" : "dark");
$("#logoutBtn").onclick = logout;
$("#modalBackdrop").addEventListener("click", e => { if (e.target.id === "modalBackdrop") closeModal(); });
document.body.classList.toggle("dark", theme === "dark");

$("#loginSecretLabel").style.display = "block";
$("#loginSecret").style.display = "block";
$("#loginSecret").required = true;

if (token) {
  showApp();
  syncData().catch(() => { token = ""; localStorage.removeItem("campus360-token"); showLogin(); });
} else {
  showLogin();
}

// --- Chatbot Widget ---
$("#chatFab")?.addEventListener("click", () => $("#chatBox").classList.toggle("open"));
$("#chatClose")?.addEventListener("click", () => $("#chatBox").classList.remove("open"));
$("#chatForm")?.addEventListener("submit", async e => {
  e.preventDefault();
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text) return;

  const msgs = $("#chatMsgs");
  msgs.innerHTML += `<div class="chat-msg user">${esc(text)}</div>`;
  input.value = "";
  msgs.scrollTop = msgs.scrollHeight;

  try {
    const res = await api("/api/chat", { method: "POST", body: JSON.stringify({ message: text }) });
    msgs.innerHTML += `<div class="chat-msg bot">${esc(res.reply)}</div>`;
  } catch {
    msgs.innerHTML += `<div class="chat-msg bot">Unable to reach server.</div>`;
  }
  msgs.scrollTop = msgs.scrollHeight;
});