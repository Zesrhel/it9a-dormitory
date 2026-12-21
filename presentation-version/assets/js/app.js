(function () {
  "use strict";
  const root = document.getElementById("app");
  const toastNode = document.getElementById("toast");
  const state = { filters: {}, toastTimer: 0 };
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
  const currentUser = () => DormAuth.current();
  const isAdmin = user => user && user.role === "admin";
  const isManager = user => user && user.role === "dorm_manager";
  const isStudent = user => user && user.role === "student";
  const roleName = role => String(role || "").replaceAll("_", " ");
  const date = value => value ? new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "—";
  const datetime = value => value ? new Date(value).toLocaleString() : "—";
  const initials = name => String(name || "").trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "?";
  const jsonValue = value => JSON.stringify(value == null ? "" : value).replace(/</g, "\\u003c");
  const badge = (value, type) => `<span class="badge ${type || (value === "active" || value === "approved" ? "success" : value === "pending" ? "warning" : "danger")}">${esc(value)}</span>`;
  const userName = id => DormDB.user(id)?.name || "Unknown";
  const roomName = id => DormDB.room(id)?.number || "Any Available";
  const studentInfo = user => user && user.student ? user.student : {};

  function showToast(message, isError) {
    toastNode.textContent = message;
    toastNode.classList.toggle("error", Boolean(isError));
    toastNode.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toastNode.classList.remove("show"), 3400);
  }

  function photo(user, large) {
    const cls = large ? "avatar lg" : "avatar";
    return user.profilePicture
      ? `<img class="${cls}" src="${esc(user.profilePicture)}" alt="${esc(user.name)}">`
      : `<div class="${cls}" aria-label="${esc(user.name)}">${esc(initials(user.name))}</div>`;
  }

  function allowedPage(user, page) {
    if (page === "users" || page === "archived" || page === "user-create") return isAdmin(user);
    if (page === "rooms" || page === "room-create" || page === "room-edit" || page === "room-show" || page === "allocations" || page === "allocation-create") return isAdmin(user) || isManager(user);
    if (page === "application-create") return isStudent(user);
    return true;
  }

  function getRoute() {
    const raw = location.hash.replace(/^#\/?/, "") || "dashboard";
    const [path, query] = raw.split("?");
    const parts = path.split("/").filter(Boolean);
    const map = {
      "": "dashboard", dashboard: "dashboard", login: "login", register: "register",
      forgot: "forgot", users: "users", archived: "archived",
      "user-create": "user-create", profile: "profile", applications: "applications",
      "application-create": "application-create", "application-view": "application-view",
      rooms: "rooms", "room-create": "room-create", "room-edit": "room-edit",
      "room-view": "room-show", allocations: "allocations", "allocation-create": "allocation-create"
    };
    return { page: map[parts[0]] || "dashboard", id: parts[1] || "", query: query || "" };
  }

  const navItems = user => {
    const items = [["dashboard", "⌂", "Dashboard"]];
    if (isAdmin(user)) items.push(["users", "♙", "User Management"]);
    items.push(["applications", "▤", isStudent(user) ? "My Applications" : "Application Monitoring"]);
    if (isAdmin(user) || isManager(user)) {
      items.push(["rooms", "▦", "Room Management"], ["allocations", "⇄", "Room Allocation"]);
    }
    items.push(["profile", "◉", "My Profile"]);
    return items;
  };

  function shell(user, page, content) {
    const nav = navItems(user).map(item =>
      `<a class="side-link ${item[0] === page || (item[0] === "users" && page === "archived") || (item[0] === "rooms" && page.startsWith("room")) || (item[0] === "applications" && page.startsWith("application")) ? "active" : ""}" href="#${item[0] === "profile" ? "profile/" + user.id : item[0]}"><span class="side-icon">${item[1]}</span>${item[2]}</a>`
    ).join("");
    return `<div class="app-shell">
      <div class="overlay" id="overlay" data-action="toggle-menu"></div>
      <aside class="sidebar" id="sidebar">
        <div class="side-brand"><h1>⌂ DormHub</h1><p>Allocation Management</p></div>
        <nav class="side-nav">${nav}</nav>
        <div class="side-bottom">
          <a class="user-chip" href="#profile/${user.id}">${photo(user)}<span class="user-chip-text"><strong>${esc(user.name)}</strong><span>${esc(roleName(user.role))}</span></span></a>
          <button class="side-link" style="width:100%;border:0;background:transparent;color:#f87171;cursor:pointer;text-align:left" data-action="logout"><span class="side-icon">↪</span>Sign Out</button>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="btn secondary menu-toggle" data-action="toggle-menu" aria-label="Toggle navigation">☰</button>
          <time>${esc(new Date().toLocaleDateString(undefined, { weekday:"long", year:"numeric", month:"long", day:"numeric" }))}</time>
          <div class="top-actions">${badge(roleName(user.role), "info")}</div>
        </header>
        <main class="content">
          ${content}
          <p class="footer-note">Presentation demo • Data is stored in this browser only • Not production authentication</p>
        </main>
      </div>
    </div>`;
  }

  function pageHeader(title, subtitle, action) {
    return `<div class="page-header"><div><h1 class="page-title">${esc(title)}</h1><p class="page-subtitle">${esc(subtitle)}</p></div>${action || ""}</div>`;
  }

  function panel(title, body) {
    return `<section class="panel"><h2 class="section-title">${esc(title)}</h2>${body}</section>`;
  }

  function renderAuth(page) {
    let title = "Sign in to your account";
    let form = "";
    if (page === "register") {
      title = "Create Student Account";
      form = `<form data-form="register">
        ${input("Full Name", "name", "text", "Your full name", true)}
        ${input("Email Address", "email", "email", "you@example.com", true)}
        <div class="form-grid"><div>${input("Password", "password", "password", "Minimum 8 characters", true, 'minlength="8"')}</div><div>${input("Confirm Password", "confirmPassword", "password", "Confirm password", true)}</div></div>
        ${input("Student Number", "studentNumber", "text", "STU-2026-001", true)}
        <div class="form-grid"><div>${input("Course", "course", "text", "BS Computer Science", true)}</div><div>${select("Year Level", "yearLevel", [["", "Select year"], ["1st Year","1st Year"],["2nd Year","2nd Year"],["3rd Year","3rd Year"],["4th Year","4th Year"]], true)}</div></div>
        ${input("Contact Number (Optional)", "contactNumber", "tel", "09171234567", false)}
        <button class="btn full" type="submit">Create Account</button>
      </form><p class="auth-links">Already have an account? <a class="link" href="#login">Sign in</a></p>`;
    } else if (page === "forgot") {
      title = "Reset your password";
      form = `<div class="notice" style="margin-bottom:18px">Demo reset only: no email is sent. Anyone with access to this browser can use this form to change a demo account password.</div>
        <form data-form="reset">${input("Account Email", "email", "email", "you@example.com", true)}
        ${input("New Password", "password", "password", "Minimum 8 characters", true, 'minlength="8"')}
        ${input("Confirm Password", "confirmPassword", "password", "Confirm password", true)}
        <button class="btn full" type="submit">Set New Password</button></form>
        <p class="auth-links"><a class="link" href="#login">Back to sign in</a></p>`;
    } else {
      form = `<form data-form="login">
        ${input("Email Address", "email", "email", "Enter your email", true)}
        ${input("Password", "password", "password", "Enter your password", true)}
        <label class="field" style="display:flex;align-items:center;gap:8px;color:var(--muted);font-size:12px"><input type="checkbox" name="remember" checked> Keep me signed in on this browser</label>
        <button class="btn full" type="submit">Sign In</button>
      </form>
      <p class="auth-links"><a class="link" href="#forgot">Forgot your password?</a></p>
      <p class="auth-links">Don't have an account? <a class="link" href="#register">Register as Student</a></p>
      <div class="demo-box"><strong>Sample presentation accounts</strong><div class="demo-grid">
        <span>Admin</span><code>admin@dorm.com</code><span>Dorm manager</span><code>manager@dorm.com</code>
        <span>Student</span><code>juan@student.com</code><span>Sample password</span><code>password</code>
      </div><p style="margin:8px 0 0">Demo passwords are hashed in browser storage, but this is not production authentication.</p></div>`;
      form += `<div class="demo-box"><strong>Can't sign in?</strong><p style="margin:6px 0 10px">Restore the built-in demo account passwords. This keeps your room, application, and allocation records.</p><button class="btn secondary full" type="button" data-action="restore-demo-logins">Restore demo logins</button></div>`;
    }
    return `<div class="auth-wrap"><section class="auth-card">
      <div class="brand"><h1>⌂ DormHub</h1><p>Dormitory Allocation System</p></div>
      <h2 class="auth-title">${esc(title)}</h2>${form}
    </section></div>`;
  }

  function input(label, name, type, placeholder, required, extra) {
    return `<div class="field"><label for="${esc(name)}">${esc(label)}</label><input class="control" id="${esc(name)}" name="${esc(name)}" type="${esc(type)}" placeholder="${esc(placeholder || "")}" ${required ? "required" : ""} ${extra || ""}></div>`;
  }

  function select(label, name, options, required, current) {
    return `<div class="field"><label for="${esc(name)}">${esc(label)}</label><select class="control" id="${esc(name)}" name="${esc(name)}" ${required ? "required" : ""}>${options.map(option => `<option value="${esc(option[0])}" ${String(current || "") === String(option[0]) ? "selected" : ""}>${esc(option[1])}</option>`).join("")}</select></div>`;
  }

  function dashboard(user) {
    const action = `<div class="actions"><a class="btn secondary" href="#profile/${user.id}">✎ Edit Profile</a>${isAdmin(user) ? `<button class="btn secondary" data-action="reset-demo-data">Reset Demo Data</button>` : ""}</div>`;
    let body = `<div class="page-header"><div style="display:flex;align-items:center;gap:14px">${photo(user, true)}<div><h1 class="page-title">Welcome back, ${esc(user.name)}!</h1><p class="page-subtitle">Here's what's happening in the dormitory system</p></div></div>${action}</div>`;
    if (isStudent(user)) {
      const allocation = DormDB.activeAllocation(user.id);
      const myApps = DormDB.data.applications.filter(app => app.studentId === user.id).sort((a,b) => b.appliedAt.localeCompare(a.appliedAt));
      body += `<div class="stat-grid">
        <div class="stat-card"><div class="stat-label">My Room <span class="stat-icon">⌂</span></div><p class="stat-value" style="font-size:22px;color:var(--green)">${esc(allocation ? roomName(allocation.roomId) : "Not assigned")}</p>${allocation ? `<p class="help">Assigned ${date(allocation.dateAssigned)}</p>` : ""}</div>
        <div class="stat-card"><div class="stat-label">Applications <span class="stat-icon">▤</span></div><p class="stat-value">${myApps.length}</p></div>
        <div class="stat-card"><div class="stat-label">Quick Action <span class="stat-icon">⚡</span></div>${DormDB.hasPendingApplication(user.id) ? `<p class="help" style="margin-top:14px;color:var(--amber)">You have an application awaiting review.</p>` : `<a class="btn full" style="margin-top:14px" href="#application-create">Apply for Dorm</a>`}</div>
      </div>`;
      body += myApps.length ? panel("My Application History", `<div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Preferred Room</th><th>Status</th><th>Reviewed</th></tr></thead><tbody>${myApps.map(app => `<tr><td>${date(app.appliedAt)}</td><td>${esc(roomName(app.roomId))}</td><td>${badge(app.status)}</td><td>${date(app.reviewedAt)}</td></tr>`).join("")}</tbody></table></div>`) : "";
      return body;
    }
    const totalUsers = DormDB.data.users.filter(item => !item.deletedAt).length;
    const totalStudents = DormDB.studentUsers().filter(item => !item.deletedAt).length;
    const activeAllocations = DormDB.data.allocations.filter(item => item.status === "active").length;
    const pending = DormDB.data.applications.filter(item => item.status === "pending").length;
    const recentApps = [...DormDB.data.applications].sort((a,b) => b.appliedAt.localeCompare(a.appliedAt)).slice(0,5);
    const recentAlloc = [...DormDB.data.allocations].sort((a,b) => b.dateAssigned.localeCompare(a.dateAssigned)).slice(0,5);
    body += `<div class="stat-grid">${isAdmin(user) ? stat("Total Users", totalUsers, "♙") + stat("Total Students", totalStudents, "▣") : ""}
      ${stat("Total Rooms", DormDB.data.rooms.length, "▦")}
      ${stat(isManager(user) ? "Available Rooms" : "Active Allocations", isManager(user) ? DormDB.data.rooms.filter(room => room.status === "active" && DormDB.availableSlots(room) > 0).length : activeAllocations, isManager(user) ? "⌂" : "⇄")}
      ${stat("Pending Applications", pending, "◷")}</div>`;
    body += `<div class="split-grid">${panel("Recent Applications", recentApps.length ? recentApps.map(app => `<div class="feed-row"><div><strong>${esc(userName(app.studentId))}</strong><small>${date(app.appliedAt)} · ${esc(roomName(app.roomId))}</small></div>${badge(app.status)}</div>`).join("") : `<div class="empty">No applications yet.</div>`)}
      ${panel("Recent Allocations", recentAlloc.length ? recentAlloc.map(item => `<div class="feed-row"><div><strong>${esc(userName(item.studentId))}</strong><small>Room ${esc(roomName(item.roomId))}</small></div>${badge(item.status)}</div>`).join("") : `<div class="empty">No allocations yet.</div>`)}</div>`;
    if (isAdmin(user)) {
      const activity = DormDB.data.activities.slice(0,20);
      body += `<div style="margin-top:18px">${panel("Recent Activities · Last 20 actions", activity.length ? activity.map(item => `<div class="feed-row"><div><strong>${esc(item.description)}</strong><small>${date(item.createdAt)} · ${esc(userName(item.actorId))}</small></div>${badge(roleName(item.type), "info")}</div>`).join("") : `<div class="empty">No activities recorded yet. User actions are logged in this demo.</div>`)}</div>`;
    }
    return body;
  }

  function stat(label, value, icon) {
    return `<div class="stat-card"><div class="stat-label">${esc(label)}<span class="stat-icon">${icon}</span></div><p class="stat-value">${value}</p></div>`;
  }

  function usersPage(filters) {
    const filter = filters || {};
    let users = DormDB.data.users.filter(user => !user.deletedAt);
    users = users.filter(user => user.role !== "student" || DormDB.data.applications.some(app => app.studentId === user.id && app.status === "approved"));
    if (filter.search) users = users.filter(user => (user.name + " " + user.email).toLowerCase().includes(filter.search.toLowerCase()));
    if (filter.role) users = users.filter(user => user.role === filter.role);
    if (filter.status) users = users.filter(user => user.status === filter.status);
    users.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
    const rows = users.map(user => `<tr>
      <td><span class="primary-text">${esc(user.name)}${currentUser().id === user.id ? ` <small style="color:var(--indigo)">(You)</small>` : ""}</span></td>
      <td>${esc(user.email)}</td><td>${badge(roleName(user.role), "info")}</td><td>${badge(user.status)}</td><td>${date(user.createdAt)}</td>
      <td><div class="actions"><a class="btn secondary small" href="#profile/${user.id}">Edit</a>
      ${user.id !== currentUser().id && user.status === "inactive" ? `<button class="btn warning small" data-action="archive-user" data-id="${esc(user.id)}">Archive</button>` : ""}
      ${user.id !== currentUser().id && user.status === "active" ? `<span class="help" title="Deactivate before archiving">Deactivate before archive</span>` : ""}
      </div></td></tr>`).join("");
    const form = `<form class="filter-form" data-form="filter" data-filter-page="users">
      <div class="field grow"><label for="search">Search</label><input class="control" id="search" name="search" placeholder="Name or email..." value="${esc(filter.search || "")}"></div>
      ${select("Role", "role", [["","All roles"],["admin","Admin"],["dorm_manager","Dorm manager"],["student","Student"]], false, filter.role)}
      ${select("Status", "status", [["","All statuses"],["active","Active"],["inactive","Inactive"]], false, filter.status)}
      <button class="btn secondary" type="submit">Filter</button><button class="btn secondary" type="reset" data-action="reset-filter">Reset</button>
    </form>`;
    return pageHeader("User Management", "Manage all system users and their accounts", `<div class="actions"><a class="btn secondary" href="#archived">View Archived</a><a class="btn" href="#user-create">＋ Add User</a></div>`)
      + panel("Search and filter", form)
      + `<section class="panel" style="padding:0;margin-top:16px"><div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead><tbody>${rows || `<tr><td class="empty" colspan="6">No users found.</td></tr>`}</tbody></table></div></section>`;
  }

  function userForm(existing) {
    const edit = Boolean(existing);
    const user = existing || { name:"", email:"", role:"student", status:"active", student:{studentNumber:"",course:"",yearLevel:"",contactNumber:""} };
    const student = studentInfo(user);
    return pageHeader(edit ? "Edit User" : "Create New User", edit ? "Update profile and account information" : "Add a user to the demonstration system")
      + `<form class="panel" data-form="${edit ? "user-edit" : "user-create"}" data-id="${edit ? esc(user.id) : ""}" style="max-width:760px">
        <div class="form-grid">
          <div>${input("Full Name", "name", "text", "", true)}<script type="application/json" data-value="name">${jsonValue(user.name)}</script></div>
          <div>${input("Email", "email", "email", "", true)}<script type="application/json" data-value="email">${jsonValue(user.email)}</script></div>
          ${!edit ? `<div>${input("Password", "password", "password", "At least 8 characters", true, 'minlength="8"')}</div>` : `<div>${input("New Password (optional)", "password", "password", "Leave blank to keep current password", false, 'minlength="8"')}</div>`}
          <div>${select("Role", "role", [["student","Student"],["dorm_manager","Dorm manager"],["admin","Admin"]], true, user.role).replace('<select ', '<select data-role-select ')}</div>
          <div>${select("Status", "status", [["active","Active"],["inactive","Inactive"]], true, user.status)}</div>
        </div>
        <div data-student-fields ${user.role === "student" ? "" : 'class="hidden"'}><hr style="border-color:var(--border);margin:8px 0 20px"><h3 class="section-title">Student Information</h3><div class="form-grid">
          ${input("Student Number", "studentNumber", "text", "", false)}${input("Course", "course", "text", "", false)}
          ${select("Year Level", "yearLevel", [["","Select year"],["1st Year","1st Year"],["2nd Year","2nd Year"],["3rd Year","3rd Year"],["4th Year","4th Year"]], false, student.yearLevel)}
          ${input("Contact Number", "contactNumber", "tel", "", false)}
        </div></div>
        ${input("Profile Picture", "profilePicture", "file", "", false, 'accept="image/png,image/jpeg,image/webp"')}
        <p class="help" style="margin:-8px 0 18px">Optional image, maximum 2 MB. Stored in this browser demo.</p>
        <div class="actions"><button class="btn" type="submit">${edit ? "Save Changes" : "Create User"}</button><a class="btn secondary" href="#users">Cancel</a></div>
      </form>`;
  }

  function archivedPage(filters) {
    const search = (filters || {}).search || "";
    const rows = DormDB.data.users.filter(user => user.deletedAt && (user.name + user.email).toLowerCase().includes(search.toLowerCase()))
      .sort((a,b) => b.deletedAt.localeCompare(a.deletedAt))
      .map(user => `<tr><td class="primary-text">${esc(user.name)}</td><td>${esc(user.email)}</td><td>${badge(roleName(user.role), "info")}</td><td>${date(user.deletedAt)}</td><td><div class="actions"><button class="btn success small" data-action="restore-user" data-id="${esc(user.id)}">Restore</button><button class="btn danger small" data-action="delete-user" data-id="${esc(user.id)}">Delete permanently</button></div></td></tr>`).join("");
    return pageHeader("Archived Users", "Restore accounts or permanently delete demo records", `<a class="btn secondary" href="#users">← Back to Users</a>`)
      + `<section class="panel toolbar"><form class="filter-form" data-form="filter" data-filter-page="archived"><div class="field grow"><label>Search archived users</label><input class="control" name="search" value="${esc(search)}" placeholder="Name or email"></div><button class="btn secondary">Search</button><button class="btn secondary" type="reset" data-action="reset-filter">Reset</button></form></section>`
      + `<section class="panel" style="padding:0"><div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Archived</th><th>Actions</th></tr></thead><tbody>${rows || `<tr><td colspan="5" class="empty">No archived users.</td></tr>`}</tbody></table></div></section>`;
  }

  function roomsPage(filters) {
    const filter = filters || {};
    let rooms = [...DormDB.data.rooms];
    if (filter.search) rooms = rooms.filter(room => room.number.toLowerCase().includes(filter.search.toLowerCase()));
    if (filter.status) rooms = rooms.filter(room => room.status === filter.status);
    if (filter.availability === "available") rooms = rooms.filter(room => DormDB.availableSlots(room) > 0);
    if (filter.availability === "full") rooms = rooms.filter(room => DormDB.availableSlots(room) === 0);
    rooms.sort((a,b) => a.number.localeCompare(b.number));
    const cards = rooms.map(room => {
      const occupants = DormDB.allocationsForRoom(room.id, "active").length;
      const pending = DormDB.pendingForRoom(room.id).length;
      const reserved = occupants + pending;
      const pct = Math.min(100, Math.round(reserved / room.capacity * 100));
      const color = pct >= 100 ? "#ef4444" : pct >= 75 ? "#f59e0b" : "#10b981";
      return `<article class="panel room-card"><div class="room-card-head"><h2 class="room-number">${esc(room.number)}</h2>${badge(room.status)}</div>
        <div class="capacity-line"><span>Occupancy</span><strong>${occupants}/${room.capacity} beds</strong></div><div class="capacity-bar"><span style="width:${pct}%;background:${color}"></span></div>
        <div class="room-meta"><span>${DormDB.availableSlots(room)} slots available</span><span>${pending} pending</span></div>
        <div class="actions"><a class="btn secondary small" href="#room-view/${room.id}">View</a><a class="btn secondary small" href="#room-edit/${room.id}">Edit</a>${isAdmin(currentUser()) ? `<button class="btn danger small" data-action="delete-room" data-id="${esc(room.id)}">Delete</button>` : ""}</div>
      </article>`;
    }).join("");
    const filtersHtml = `<form class="filter-form" data-form="filter" data-filter-page="rooms">
      <div class="field grow"><label>Search</label><input class="control" name="search" value="${esc(filter.search || "")}" placeholder="Room number"></div>
      ${select("Status", "status", [["","All"],["active","Active"],["inactive","Inactive"]], false, filter.status)}
      ${select("Availability", "availability", [["","All"],["available","Available"],["full","Full"]], false, filter.availability)}
      <button class="btn secondary">Filter</button><button class="btn secondary" type="reset" data-action="reset-filter">Reset</button></form>`;
    return pageHeader("Room Management", "Manage dormitory rooms and their availability", `<a class="btn" href="#room-create">＋ Add Room</a>`)
      + `<section class="panel toolbar">${filtersHtml}</section>`
      + `<div class="room-grid">${cards || `<div class="panel empty" style="grid-column:1/-1">No rooms found. Create your first room to get started.</div>`}</div>`;
  }

  function roomForm(existing) {
    const edit = Boolean(existing);
    return pageHeader(edit ? "Edit Room " + existing.number : "Add New Room", "Manage room number, capacity, and operational status")
      + `<form class="panel" data-form="${edit ? "room-edit" : "room-create"}" data-id="${edit ? esc(existing.id) : ""}" style="max-width:560px">
        ${input("Room Number", "number", "text", "e.g. RM-101", true, 'maxlength="50"')}
        ${input("Capacity", "capacity", "number", "Number of beds", true, 'min="1" max="20"')}
        ${edit ? select("Status", "status", [["active","Active"],["inactive","Inactive"]], true, existing.status) : ""}
        <div class="actions"><button class="btn">${edit ? "Save Changes" : "Create Room"}</button><a class="btn secondary" href="#rooms">Cancel</a></div>
        <script type="application/json" data-value="number">${jsonValue(edit ? existing.number : "")}</script>
        <script type="application/json" data-value="capacity">${jsonValue(edit ? existing.capacity : "")}</script>
      </form>`;
  }

  function roomShow(room) {
    const active = DormDB.allocationsForRoom(room.id, "active");
    const pending = DormDB.pendingForRoom(room.id);
    const pct = Math.min(100, Math.round((active.length + pending.length) / room.capacity * 100));
    const occupants = active.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Student #</th><th>Course</th><th>Assigned</th></tr></thead><tbody>${active.map(item => {
      const student = DormDB.user(item.studentId);
      return `<tr><td class="primary-text">${esc(userName(item.studentId))}</td><td>${esc(student?.student?.studentNumber || "—")}</td><td>${esc(student?.student?.course || "—")}</td><td>${date(item.dateAssigned)}</td></tr>`;
    }).join("")}</tbody></table></div>` : `<div class="empty">This room is currently empty.</div>`;
    const pendingRows = pending.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Student #</th><th>Applied</th><th>Status</th></tr></thead><tbody>${pending.map(item => `<tr><td>${esc(userName(item.studentId))}</td><td>${esc(DormDB.user(item.studentId)?.student?.studentNumber || "—")}</td><td>${date(item.appliedAt)}</td><td>${badge("pending")}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No pending applications.</div>`;
    return pageHeader("Room " + room.number, "Room details and current occupants", `<a class="btn secondary" href="#rooms">← Back to Rooms</a>`)
      + `<div class="split-grid"><section class="panel"><h2 class="section-title">Room Information</h2>
        <div class="detail-grid"><div class="detail-item"><label>Room Number</label><p>${esc(room.number)}</p></div><div class="detail-item"><label>Status</label><p>${badge(room.status)}</p></div>
        <div class="detail-item"><label>Capacity</label><p>${room.capacity} beds</p></div><div class="detail-item"><label>Slots Available</label><p>${DormDB.availableSlots(room)}</p></div>
        <div class="detail-item detail-wide"><label>Occupancy including pending</label><div class="capacity-bar"><span style="width:${pct}%;background:${pct >= 100 ? "#ef4444" : pct >= 75 ? "#f59e0b" : "#10b981"}"></span></div></div></div>
        <div class="actions" style="margin-top:20px"><a class="btn secondary" href="#room-edit/${room.id}">Edit Room</a></div></section>
        <div>${panel("Current Occupants", occupants)}<div style="margin-top:16px">${panel("Pending Applications", pendingRows)}</div></div></div>`;
  }

  function applicationsPage(user, filters) {
    const filter = filters || {};
    let apps = [...DormDB.data.applications];
    if (isStudent(user)) apps = apps.filter(app => app.studentId === user.id);
    if (filter.status) apps = apps.filter(app => app.status === filter.status);
    apps.sort((a,b) => b.appliedAt.localeCompare(a.appliedAt));
    const rows = apps.map(app => `<tr>${!isStudent(user) ? `<td><span class="primary-text">${esc(userName(app.studentId))}</span><small style="display:block;color:var(--faint);margin-top:4px">${esc(DormDB.user(app.studentId)?.student?.studentNumber || "")}</small></td>` : ""}
      <td>${esc(roomName(app.roomId))}</td><td class="remarks-cell">${esc(app.remarks || "—")}</td><td>${badge(app.status)}</td><td>${date(app.appliedAt)}</td><td>${date(app.reviewedAt)}</td>
      <td><div class="actions"><a class="btn secondary small" href="#application-view/${app.id}">View</a>
      ${!isStudent(user) && app.status === "pending" ? `<button class="btn success small" data-action="review-app" data-id="${esc(app.id)}" data-status="approved">Approve</button><button class="btn danger small" data-action="review-app" data-id="${esc(app.id)}" data-status="rejected">Reject</button>` : ""}</div></td></tr>`).join("");
    const filtersHtml = `<form class="filter-form" data-form="filter" data-filter-page="applications">${select("Status", "status", [["","All statuses"],["pending","Pending"],["approved","Approved"],["rejected","Rejected"]], false, filter.status)}<button class="btn secondary">Filter</button><button class="btn secondary" type="reset" data-action="reset-filter">Reset</button></form>`;
    return pageHeader(isStudent(user) ? "My Applications" : "Application Monitoring", isStudent(user) ? "Track your dormitory applications" : "Review and manage student applications", isStudent(user) && !DormDB.hasPendingApplication(user.id) ? `<a class="btn" href="#application-create">＋ New Application</a>` : "")
      + `<section class="panel toolbar">${filtersHtml}</section><section class="panel" style="padding:0"><div class="table-wrap"><table class="table"><thead><tr>${!isStudent(user) ? "<th>Student</th>" : ""}<th>Preferred Room</th><th>Remarks</th><th>Status</th><th>Applied</th><th>Reviewed</th><th>Actions</th></tr></thead><tbody>${rows || `<tr><td class="empty" colspan="${isStudent(user) ? 6 : 7}">No applications found.</td></tr>`}</tbody></table></div></section>`;
  }

  function applicationCreate(user) {
    const rooms = DormDB.data.rooms.filter(room => room.status === "active" && DormDB.availableSlots(room) > 0);
    if (DormDB.hasPendingApplication(user.id)) return pageHeader("Apply for Dormitory", "Submit an application for accommodation")
      + `<div class="alert error">You already have a pending application. Please wait for it to be reviewed.</div><a class="btn secondary" href="#applications">View My Applications</a>`;
    const options = [["", "Any Available Room"], ...rooms.map(room => [room.id, `${room.number} — ${DormDB.availableSlots(room)}/${room.capacity} slots available`])];
    return pageHeader("Apply for Dormitory", "Submit your application for dormitory accommodation")
      + `<form class="panel" data-form="application-create" style="max-width:650px">
        ${select("Preferred Room (Optional)", "roomId", options, false)}
        <p class="help" style="margin:-8px 0 18px">Selecting a preferred room does not guarantee assignment.</p>
        <div class="field"><label for="remarks">Remarks / Reason</label><textarea class="control" id="remarks" name="remarks" maxlength="1000" placeholder="Tell us why you'd like dormitory accommodation"></textarea></div>
        <div class="actions"><button class="btn">Submit Application</button><a class="btn secondary" href="#applications">Cancel</a></div>
      </form>`;
  }

  function applicationShow(app, user) {
    if (isStudent(user) && app.studentId !== user.id) return `<div class="alert error">You cannot view another student's application.</div>`;
    const student = DormDB.user(app.studentId);
    const info = studentInfo(student);
    return pageHeader("Application #" + app.id, "Detailed view of this dormitory application", `<a class="btn secondary" href="#applications">← Back to Applications</a>`)
      + `<section class="panel" style="max-width:820px">
        <div class="detail-grid">
          ${!isStudent(user) ? `<div class="detail-item"><label>Student Name</label><p>${esc(student?.name || "N/A")}</p></div><div class="detail-item"><label>Student Number</label><p>${esc(info.studentNumber || "N/A")}</p></div><div class="detail-item"><label>Course</label><p>${esc(info.course || "N/A")}</p></div><div class="detail-item"><label>Year Level</label><p>${esc(info.yearLevel || "N/A")}</p></div>` : ""}
          <div class="detail-item"><label>Preferred Room</label><p>${esc(roomName(app.roomId))}</p></div><div class="detail-item"><label>Status</label><p>${badge(app.status)}</p></div>
          <div class="detail-item"><label>Applied At</label><p>${datetime(app.appliedAt)}</p></div><div class="detail-item"><label>Reviewed At</label><p>${datetime(app.reviewedAt)}</p></div>
          <div class="detail-item detail-wide"><label>Remarks</label><p>${esc(app.remarks || "No remarks provided.")}</p></div>
        </div>${!isStudent(user) && app.status === "pending" ? `<hr style="border-color:var(--border);margin:22px 0"><h3 class="section-title">Review Application</h3><div class="actions"><button class="btn success" data-action="review-app" data-id="${esc(app.id)}" data-status="approved">✓ Approve</button><button class="btn danger" data-action="review-app" data-id="${esc(app.id)}" data-status="rejected">✕ Reject</button></div>` : ""}
      </section>`;
  }

  function allocationsPage(filters) {
    const filter = filters || {};
    let items = [...DormDB.data.allocations];
    if (filter.status) items = items.filter(item => item.status === filter.status);
    if (filter.search) items = items.filter(item => userName(item.studentId).toLowerCase().includes(filter.search.toLowerCase()));
    items.sort((a,b) => b.dateAssigned.localeCompare(a.dateAssigned));
    const rows = items.map(item => `<tr><td class="primary-text">${esc(userName(item.studentId))}</td><td>${esc(DormDB.user(item.studentId)?.student?.studentNumber || "N/A")}</td><td>${badge(roomName(item.roomId), "info")}</td><td>${date(item.dateAssigned)}</td><td>${badge(item.status)}</td><td><div class="actions">
      <button class="btn ${item.status === "active" ? "warning" : "success"} small" data-action="toggle-allocation" data-id="${esc(item.id)}">${item.status === "active" ? "Deactivate" : "Reactivate"}</button>
      ${isAdmin(currentUser()) ? `<button class="btn danger small" data-action="delete-allocation" data-id="${esc(item.id)}">Delete</button>` : ""}</div></td></tr>`).join("");
    const form = `<form class="filter-form" data-form="filter" data-filter-page="allocations"><div class="field grow"><label>Search Student</label><input class="control" name="search" value="${esc(filter.search || "")}" placeholder="Student name"></div>${select("Status","status",[["","All"],["active","Active"],["inactive","Inactive"]],false,filter.status)}<button class="btn secondary">Filter</button><button class="btn secondary" type="reset" data-action="reset-filter">Reset</button></form>`;
    return pageHeader("Room Allocation", "Assign students to available dormitory rooms", `<a class="btn" href="#allocation-create">＋ Allocate Student</a>`)
      + `<section class="panel toolbar">${form}</section><section class="panel" style="padding:0"><div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Student #</th><th>Room</th><th>Date Assigned</th><th>Status</th><th>Actions</th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="empty">No allocations found.</td></tr>`}</tbody></table></div></section>`;
  }

  function allocationCreate() {
    const allocatedIds = new Set(DormDB.data.allocations.map(item => item.studentId));
    const students = DormDB.studentUsers().filter(user => user.status === "active" && !allocatedIds.has(user.id) && DormDB.data.applications.some(app => app.studentId === user.id && app.status === "approved"));
    const rooms = DormDB.data.rooms.filter(room => room.status === "active" && DormDB.availableSlots(room) > 0);
    return pageHeader("Allocate Student to Room", "Assign an eligible student to an available room")
      + `<form class="panel" data-form="allocation-create" style="max-width:650px">
        ${select("Select Student", "studentId", [["","Choose a student..."], ...students.map(user => [user.id, `${user.name} (${user.student.studentNumber}) — ${user.student.course}`])], true)}
        <p class="help" style="margin:-8px 0 18px">${students.length ? "Only active, unallocated students with an approved application are listed." : "No eligible students with approved applications."}</p>
        ${select("Select Room", "roomId", [["","Choose a room..."], ...rooms.map(room => [room.id, `${room.number} — ${DormDB.availableSlots(room)}/${room.capacity} slots available`])], true)}
        <p class="help" style="margin:-8px 0 18px">${rooms.length ? "Only active rooms with available capacity are listed." : "No rooms with available slots."}</p>
        <div class="actions"><button class="btn" ${!students.length || !rooms.length ? "disabled" : ""}>Allocate Student</button><a class="btn secondary" href="#allocations">Cancel</a></div>
      </form>`;
  }

  function profilePage(user, id) {
    const target = DormDB.user(id) || user;
    if (!isAdmin(user) && target.id !== user.id) return `<div class="alert error">You can only view your own profile.</div>`;
    const self = target.id === user.id;
    const canManageRole = isAdmin(user) && !self;
    const info = studentInfo(target);
    let body = pageHeader(self ? "My Profile" : "Edit User", "Update personal details and account settings", `<a class="btn secondary" href="${self ? "#dashboard" : "#users"}">← Back</a>`);
    body += `<form class="profile-grid" data-form="profile-save" data-id="${esc(target.id)}">
      <section class="panel profile-summary">${photo(target, true)}<h2 class="section-title" style="margin:0 0 4px">${esc(target.name)}</h2><p class="help">${esc(target.email)}</p>
        <div class="field" style="text-align:left;margin-top:18px"><label for="profilePicture">Upload Photo</label><input class="control" type="file" id="profilePicture" name="profilePicture" accept="image/png,image/jpeg,image/webp"></div>
        <p class="help" style="text-align:left">PNG, JPG, or WebP; maximum 2 MB.</p>${target.profilePicture ? `<label class="field" style="display:flex;gap:8px;align-items:center;color:var(--red);font-size:11px"><input type="checkbox" name="removePhoto"> Remove current photo</label>` : ""}
        <div class="detail-item" style="text-align:left;margin-top:17px"><label>Member Since</label><p>${date(target.createdAt)}</p><label style="margin-top:12px">Account Status</label><p>${badge(target.status)}</p></div>
      </section><div>
        <section class="panel"><h2 class="section-title">Basic Information</h2>
          <div class="form-grid">${input("Full Name", "name", "text", "", true)}${input("Email Address", "email", "email", "", true)}
          ${input("Change Password (optional)", "password", "password", "Leave blank to keep current password", false, 'minlength="8"')}
          </div><p class="help">Passwords must be at least 8 characters.</p>
          <div class="field"><label>Profile picture</label><small class="help">File preview is saved as a browser data URL for this demo only.</small></div>
        </section>
        ${canManageRole ? `<section class="panel" style="margin-top:16px"><h2 class="section-title">Role & Account Status</h2><div class="form-grid">${select("Role","role",[["student","Student"],["dorm_manager","Dorm manager"],["admin","Admin"]],true,target.role).replace('<select ', '<select data-role-select ')}${select("Status","status",[["active","Active"],["inactive","Inactive"]],true,target.status)}</div></section>` : ""}
        ${target.role === "student" || canManageRole ? `<section class="panel ${target.role === "student" ? "" : "hidden"}" data-student-fields style="margin-top:16px"><h2 class="section-title">Student Information</h2>
        ${input("Student Number","studentNumber","text","",false)}<div class="form-grid">${input("Course","course","text","",false)}${select("Year Level","yearLevel",[["","Select year"],["1st Year","1st Year"],["2nd Year","2nd Year"],["3rd Year","3rd Year"],["4th Year","4th Year"]],false,target.student?.yearLevel || "")}</div>
          ${input("Contact Number","contactNumber","tel","",false)}
        </section>` : ""}
        <div class="actions" style="margin-top:16px"><button class="btn">Save Changes</button><a class="btn secondary" href="${self ? "#dashboard" : "#users"}">Cancel</a></div>
      </div>
      <script type="application/json" data-value="name">${jsonValue(target.name)}</script><script type="application/json" data-value="email">${jsonValue(target.email)}</script>
      <script type="application/json" data-value="studentNumber">${jsonValue(info.studentNumber || "")}</script><script type="application/json" data-value="course">${jsonValue(info.course || "")}</script><script type="application/json" data-value="contactNumber">${jsonValue(info.contactNumber || "")}</script>
    </form>`;
    if (isAdmin(user) && self) {
      const logs = DormDB.data.activities.slice(0,20);
      body += `<div style="margin-top:18px">${panel("Recent System Activities", logs.length ? logs.map(item => `<div class="feed-row"><div><strong>${esc(item.description)}</strong><small>${datetime(item.createdAt)}</small></div>${badge(roleName(item.type),"info")}</div>`).join("") : `<div class="empty">No activities recorded yet.</div>`)}</div>`;
    }
    return body;
  }

  function setValues(container) {
    container.querySelectorAll("script[data-value]").forEach(node => {
      const field = container.querySelector(`[name="${CSS.escape(node.dataset.value)}"]`);
      if (field) field.value = JSON.parse(node.textContent);
      node.remove();
    });
  }

  function render() {
    const route = getRoute();
    let user = currentUser();
    if (route.page === "login" && user) {
      sessionStorage.removeItem(DormDB.sessionKey);
      localStorage.removeItem(DormDB.sessionKey);
      user = null;
    }
    if (!user || user.status !== "active" || user.deletedAt) {
      if (user) DormAuth.logout();
      const page = ["register","forgot","reset"].includes(route.page) ? route.page : "login";
      root.innerHTML = renderAuth(page);
      setValues(root);
      return;
    }
    if (route.page === "login" || route.page === "register" || route.page === "forgot" || route.page === "reset") {
      location.hash = "#dashboard";
      return;
    }
    if (!allowedPage(user, route.page)) {
      showToast("This role does not have permission to access that module.", true);
      location.hash = "#dashboard";
      return;
    }
    let content = "";
    const filters = state.filters[route.page] || {};
    if (route.page === "dashboard") content = dashboard(user);
    else if (route.page === "users") content = usersPage(filters);
    else if (route.page === "user-create") content = userForm(null);
    else if (route.page === "archived") content = archivedPage(filters);
    else if (route.page === "profile") content = profilePage(user, route.id || user.id);
    else if (route.page === "rooms") content = roomsPage(filters);
    else if (route.page === "room-create") content = roomForm(null);
    else if (route.page === "room-edit") {
      const room = DormDB.room(route.id);
      content = room ? roomForm(room) : `<div class="alert error">Room not found.</div><a class="btn secondary" href="#rooms">Back to rooms</a>`;
    } else if (route.page === "room-show") {
      const room = DormDB.room(route.id);
      content = room ? roomShow(room) : `<div class="alert error">Room not found.</div><a class="btn secondary" href="#rooms">Back to rooms</a>`;
    } else if (route.page === "applications") content = applicationsPage(user, filters);
    else if (route.page === "application-create") content = applicationCreate(user);
    else if (route.page === "application-view") {
      const app = DormDB.data.applications.find(item => item.id === route.id);
      content = app ? applicationShow(app, user) : `<div class="alert error">Application not found.</div><a class="btn secondary" href="#applications">Back to applications</a>`;
    } else if (route.page === "allocations") content = allocationsPage(filters);
    else if (route.page === "allocation-create") content = allocationCreate();
    else content = dashboard(user);
    root.innerHTML = shell(user, route.page, content);
    setValues(root);
    if (route.page === "users" || route.page === "archived" || route.page === "rooms" || route.page === "applications" || route.page === "allocations") {
      const form = root.querySelector('[data-form="filter"]');
      if (form && form.dataset.filterPage === route.page) {
        Object.entries(state.filters[route.page] || {}).forEach(([name, value]) => {
          if (form.elements[name]) form.elements[name].value = value;
        });
      }
    }
    root.querySelectorAll("[data-form='profile-save']").forEach(form => {
      const pass = form.elements.password;
      if (pass) pass.value = "";
    });
    document.getElementById("sidebar")?.classList.remove("open");
    document.getElementById("overlay")?.classList.remove("open");
  }

  function value(form, name) { return form.elements[name]?.value?.trim() || ""; }
  function fileData(file, maxBytes) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve("");
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return reject(new Error("Choose a JPG, PNG, or WebP image."));
      if (file.size > maxBytes) return reject(new Error("The image must be no larger than 2 MB."));
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("The image could not be read."));
      reader.readAsDataURL(file);
    });
  }

  async function submit(form) {
    const kind = form.dataset.form;
    const user = currentUser();
    const fd = new FormData(form);
    if (kind === "login") {
      await DormAuth.login(value(form,"email"), form.elements.password.value, form.elements.remember.checked);
    } else if (kind === "register") {
      await DormAuth.register({
        name:value(form,"name"), email:value(form,"email"), password:form.elements.password.value,
        confirmPassword:form.elements.confirmPassword.value, studentNumber:value(form,"studentNumber"),
        course:value(form,"course"), yearLevel:value(form,"yearLevel"), contactNumber:value(form,"contactNumber")
      });
    } else if (kind === "reset") {
      await DormAuth.resetPassword(value(form,"email"), form.elements.password.value, form.elements.confirmPassword.value);
      showToast("Demo password updated. Sign in with the new password.");
      location.hash = "#login";
    } else if (kind === "filter") {
      const filters = {};
      new FormData(form).forEach((item, key) => { if (String(item).trim()) filters[key] = String(item).trim(); });
      state.filters[form.dataset.filterPage] = filters;
      render();
    } else if (kind === "room-create" || kind === "room-edit") {
      const id = form.dataset.id;
      const number = value(form,"number");
      const capacity = Number(value(form,"capacity"));
      if (!number || number.length > 50 || !Number.isInteger(capacity) || capacity < 1 || capacity > 20) throw new Error("Enter a room number (max 50 characters) and capacity from 1 to 20.");
      if (DormDB.data.rooms.some(room => room.number.toLowerCase() === number.toLowerCase() && room.id !== id)) throw new Error("That room number already exists.");
      if (kind === "room-create") {
        const room = { id:DormDB.id("room"), number, capacity, status:"active", createdAt:new Date().toISOString() };
        DormDB.data.rooms.push(room);
        DormDB.log(user,"room_created",`${user.name} created room ${number}`);
      } else {
        const room = DormDB.room(id);
        const active = DormDB.allocationsForRoom(id,"active").length;
        const pending = DormDB.pendingForRoom(id).length;
        if (value(form,"status") === "inactive" && active > 0) throw new Error(`Cannot deactivate this room while ${active} active allocation(s) remain.`);
        if (capacity < active + pending) throw new Error(`Capacity cannot be below active occupants plus pending applications (${active + pending}).`);
        room.number = number; room.capacity = capacity; room.status = value(form,"status");
        DormDB.log(user,"room_updated",`${user.name} updated room ${number}`);
      }
      DormDB.save(); showToast(kind === "room-create" ? "Room created." : "Room updated."); location.hash = "#rooms";
    } else if (kind === "application-create") {
      if (!isStudent(user)) throw new Error("Only students can submit an application.");
      if (DormDB.hasPendingApplication(user.id)) throw new Error("You already have a pending application.");
      const roomId = value(form,"roomId") || null;
      if (roomId) {
        const room = DormDB.room(roomId);
        if (!room || room.status !== "active" || DormDB.availableSlots(room) <= 0) throw new Error("That room is no longer available.");
      }
      const app = { id:DormDB.id("app"), studentId:user.id, roomId, status:"pending", remarks:value(form,"remarks"), appliedAt:new Date().toISOString(), reviewedAt:null };
      DormDB.data.applications.push(app); DormDB.log(user,"application_submitted",`${user.name} submitted a dormitory application`);
      DormDB.save(); showToast("Application submitted."); location.hash = "#applications";
    } else if (kind === "allocation-create") {
      const student = DormDB.user(value(form,"studentId"));
      const room = DormDB.room(value(form,"roomId"));
      if (!student || !student.student || student.role !== "student" || student.status !== "active") throw new Error("Select an active student account.");
      if (DormDB.data.allocations.some(item => item.studentId === student.id)) throw new Error("This student already has an allocation record.");
      if (!room || room.status !== "active" || DormDB.availableSlots(room) <= 0) throw new Error("Select an active room with available capacity.");
      const approved = DormDB.data.applications.some(app => app.studentId === student.id && app.status === "approved" && app.roomId === room.id);
      if (!approved) throw new Error("The student needs an approved application for the selected room.");
      const allocation = { id:DormDB.id("alloc"), studentId:student.id, roomId:room.id, status:"active", dateAssigned:new Date().toISOString() };
      DormDB.data.allocations.push(allocation);
      DormDB.log(user,"student_allocated",`${user.name} allocated ${student.name} to Room ${room.number}`);
      DormDB.save(); showToast("Student allocated to room."); location.hash = "#allocations";
    } else if (kind === "user-create" || kind === "user-edit") {
      if (!isAdmin(user)) throw new Error("Only administrators can manage user accounts.");
      const existing = kind === "user-edit" ? DormDB.user(form.dataset.id) : null;
      const email = value(form,"email").toLowerCase();
      const name = value(form,"name");
      const role = value(form,"role");
      const status = value(form,"status");
      if (!name || name.length > 255) throw new Error("Enter a name of 1 to 255 characters.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
      if (DormDB.data.users.some(item => item.email.toLowerCase() === email && item.id !== existing?.id)) throw new Error("That email address is already in use.");
      if (!["student","dorm_manager","admin"].includes(role) || !["active","inactive"].includes(status)) throw new Error("Select a valid role and account status.");
      const password = form.elements.password.value;
      if (!existing && password.length < 8) throw new Error("Password must be at least 8 characters.");
      let student = existing?.student || null;
      if (role === "student") {
        const number = value(form,"studentNumber"), course = value(form,"course"), yearLevel = value(form,"yearLevel");
        if (!number || !course || !yearLevel) throw new Error("Student number, course, and year level are required.");
        if (DormDB.studentUsers().some(item => item.id !== existing?.id && item.student.studentNumber.toLowerCase() === number.toLowerCase())) throw new Error("That student number is already in use.");
        student = { studentNumber:number, course, yearLevel, contactNumber:value(form,"contactNumber") };
      }
      const picture = await fileData(form.elements.profilePicture?.files?.[0], 2 * 1024 * 1024);
      if (existing) {
        if (existing.id === user.id && (role !== existing.role || status !== existing.status)) throw new Error("You cannot change your own role or status.");
        const activeAlloc = existing.student && DormDB.activeAllocation(existing.id);
        if (status === "inactive" && existing.status === "active" && activeAlloc) throw new Error("Deactivate the user's active room allocation first.");
        existing.name = name; existing.email = email;
        if (canManageUser(user, existing)) { existing.role = role; existing.status = status; }
        if (role === "student") existing.student = student;
        if (password) await DormAuth.changePassword(existing, password);
        if (picture) existing.profilePicture = picture;
        DormDB.log(user,"user_updated",`${user.name} updated ${existing.name}'s account`);
      } else {
        const credentials = await DormAuth.createCredential(password);
        const created = { id:DormDB.id("usr"), name, email, role, status, passwordSalt:credentials.salt, passwordHash:credentials.hash, createdAt:new Date().toISOString(), deletedAt:null, profilePicture:picture, student:role === "student" ? student : null };
        DormDB.data.users.push(created); DormDB.log(user,"user_created",`${user.name} created ${name}'s account`);
      }
      DormDB.save(); showToast(existing ? "User updated." : "User created."); location.hash = existing ? (existing.id === user.id ? "#profile/" + existing.id : "#users") : "#users";
    } else if (kind === "profile-save") {
      const target = DormDB.user(form.dataset.id);
      if (!target || (!isAdmin(user) && target.id !== user.id)) throw new Error("You can only update your own profile.");
      const name = value(form,"name"), email = value(form,"email");
      if (!name || name.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid name and email address.");
      if (DormDB.data.users.some(item => item.email.toLowerCase() === email.toLowerCase() && item.id !== target.id)) throw new Error("That email address is already in use.");
      const password = form.elements.password.value;
      if (password) await DormAuth.changePassword(target,password);
      if (isAdmin(user) && target.id !== user.id) {
        const status = value(form,"status");
        if (status === "inactive" && target.status === "active" && DormDB.activeAllocation(target.id)) throw new Error("Deactivate the student's active allocation first.");
        target.role = value(form,"role"); target.status = status;
      }
      target.name = name; target.email = email.toLowerCase();
      if (value(form,"role") === "student" && (isAdmin(user) || target.role === "student")) {
        const studentNumber = value(form,"studentNumber");
        if (!studentNumber || !value(form,"course") || !value(form,"yearLevel")) throw new Error("Student number, course, and year level are required.");
        if (DormDB.studentUsers().some(item => item.id !== target.id && item.student.studentNumber.toLowerCase() === studentNumber.toLowerCase())) throw new Error("That student number is already in use.");
        target.student = { studentNumber, course:value(form,"course"), yearLevel:value(form,"yearLevel"), contactNumber:value(form,"contactNumber") };
      } else if (value(form,"role") !== "student" && isAdmin(user) && target.id !== user.id) {
        target.role = value(form,"role");
      }
      const picture = await fileData(form.elements.profilePicture?.files?.[0], 2 * 1024 * 1024);
      if (picture) target.profilePicture = picture;
      else if (form.elements.removePhoto?.checked) target.profilePicture = "";
      DormDB.log(user,"profile_updated",`${user.name} updated ${target.id === user.id ? "their profile" : target.name + "'s profile"}`);
      DormDB.save(); showToast("Profile updated."); render();
    }
  }

  function canManageUser(actor, target) {
    return isAdmin(actor) && actor.id !== target.id;
  }

  function confirmAction(message) {
    return window.confirm(message);
  }

  function clickAction(button) {
    const action = button.dataset.action;
    const id = button.dataset.id;
    const user = currentUser();
    if (action === "logout") DormAuth.logout();
    else if (action === "reset-demo-data") {
      if (!isAdmin(user) || !confirmAction("Restore the original sample records and remove all browser demo changes?")) return;
      DormDB.reset();
      DormDB.init().then(() => {
        showToast("Sample data restored. Sign in again to continue.");
        location.hash = "#login";
        render();
      }).catch(error => showToast(error.message, true));
    } else if (action === "restore-demo-logins") {
      if (!confirmAction("Reset the built-in demo account passwords to 'password' and reactivate those accounts? Other demo records will be kept.")) return;
      DormDB.restoreDemoAccounts().then(() => {
        sessionStorage.removeItem(DormDB.sessionKey);
        localStorage.removeItem(DormDB.sessionKey);
        showToast("Demo accounts restored. Use the listed email addresses and password 'password'.");
        render();
      }).catch(error => showToast(error.message, true));
    }
    else if (action === "toggle-menu") {
      document.getElementById("sidebar")?.classList.toggle("open");
      document.getElementById("overlay")?.classList.toggle("open");
    } else if (action === "reset-filter") {
      const form = button.closest("form");
      if (form) {
        form.reset();
        state.filters[form.dataset.filterPage] = {};
        render();
      }
    } else if (action === "review-app") {
      const app = DormDB.data.applications.find(item => item.id === id);
      if (!app || app.status !== "pending") return;
      const next = button.dataset.status;
      if (next === "approved" && app.roomId) {
        const room = DormDB.room(app.roomId);
        if (!room || room.status !== "active" || DormDB.allocationsForRoom(room.id,"active").length >= room.capacity) {
          showToast("Cannot approve: the selected room is inactive or full.", true); return;
        }
      }
      if (!confirmAction(`${next === "approved" ? "Approve" : "Reject"} this application?`)) return;
      app.status = next; app.reviewedAt = new Date().toISOString();
      DormDB.log(user, next === "approved" ? "application_accepted" : "application_rejected", `${user.name} ${next} ${userName(app.studentId)}'s application`);
      DormDB.save(); showToast(`Application ${next}.`); render();
    } else if (action === "delete-room") {
      if (!isAdmin(user)) return;
      const room = DormDB.room(id);
      if (!room) return;
      if (DormDB.allocationsForRoom(id,"active").length) { showToast("Cannot delete a room with active allocations.", true); return; }
      if (!confirmAction(`Delete room ${room.number}?`)) return;
      DormDB.data.rooms = DormDB.data.rooms.filter(item => item.id !== id);
      DormDB.data.applications.forEach(app => { if (app.roomId === id) app.roomId = null; });
      DormDB.data.allocations = DormDB.data.allocations.filter(item => item.roomId !== id);
      DormDB.log(user,"room_deleted",`${user.name} deleted room ${room.number}`);
      DormDB.save(); showToast("Room deleted."); render();
    } else if (action === "toggle-allocation") {
      const allocation = DormDB.data.allocations.find(item => item.id === id);
      if (!allocation) return;
      const next = allocation.status === "active" ? "inactive" : "active";
      if (next === "active") {
        const student = DormDB.user(allocation.studentId), room = DormDB.room(allocation.roomId);
        if (student?.status !== "active" || room?.status !== "active") { showToast("Cannot reactivate an inactive student or room.", true); return; }
        if (DormDB.allocationsForRoom(room.id,"active").length >= room.capacity) { showToast("Cannot reactivate: room is full.", true); return; }
      }
      if (!confirmAction(`${next === "active" ? "Reactivate" : "Deactivate"} this allocation?`)) return;
      allocation.status = next;
      DormDB.log(user, next === "active" ? "allocation_activated" : "allocation_deactivated", `${user.name} ${next === "active" ? "reactivated" : "deactivated"} ${userName(allocation.studentId)}'s room allocation`);
      DormDB.save(); showToast(`Allocation ${next}.`); render();
    } else if (action === "delete-allocation") {
      if (!isAdmin(user)) return;
      if (!confirmAction("Delete this allocation record permanently?")) return;
      DormDB.data.allocations = DormDB.data.allocations.filter(item => item.id !== id);
      DormDB.save(); showToast("Allocation deleted."); render();
    } else if (action === "archive-user") {
      const target = DormDB.user(id);
      if (!isAdmin(user) || !target || target.id === user.id) return;
      if (target.status !== "inactive") { showToast("Deactivate the user before archiving.", true); return; }
      if (DormDB.activeAllocation(target.id)) { showToast("Deactivate or remove their active allocation first.", true); return; }
      if (!confirmAction(`Archive ${target.name}? They can be restored later.`)) return;
      target.deletedAt = new Date().toISOString(); DormDB.log(user,"user_archived",`${user.name} archived ${target.name}`);
      DormDB.save(); showToast("User archived."); render();
    } else if (action === "restore-user") {
      const target = DormDB.user(id);
      if (!isAdmin(user) || !target) return;
      target.deletedAt = null; DormDB.save(); showToast("User restored."); render();
    } else if (action === "delete-user") {
      const target = DormDB.user(id);
      if (!isAdmin(user) || !target) return;
      if (DormDB.activeAllocation(id)) { showToast("Cannot delete a user with an active allocation.", true); return; }
      if (!confirmAction(`Permanently delete ${target.name} and related demo records?`)) return;
      DormDB.data.users = DormDB.data.users.filter(item => item.id !== id);
      DormDB.data.applications = DormDB.data.applications.filter(item => item.studentId !== id);
      DormDB.data.allocations = DormDB.data.allocations.filter(item => item.studentId !== id);
      DormDB.save(); showToast("User permanently deleted."); render();
    }
  }

  root.addEventListener("submit", async event => {
    const form = event.target.closest("form[data-form]");
    if (!form) return;
    event.preventDefault();
    if (!form.reportValidity()) return;
    const submitButton = form.querySelector('button[type="submit"],button:not([type])');
    if (submitButton) submitButton.disabled = true;
    try {
      await submit(form);
      if (form.dataset.form === "filter") return;
    } catch (error) {
      showToast(error.message || "The action could not be completed.", true);
    } finally {
      if (submitButton?.isConnected) submitButton.disabled = false;
    }
  });
  root.addEventListener("click", event => {
    const button = event.target.closest("[data-action]");
    if (button) clickAction(button);
  });
  root.addEventListener("change", event => {
    if (event.target.matches("[data-role-select]")) {
      const form = event.target.form;
      const studentFields = form?.querySelector("[data-student-fields]");
      if (studentFields) {
        const show = event.target.value === "student";
        studentFields.classList.toggle("hidden", !show);
        studentFields.querySelectorAll("input,select").forEach(field => {
          field.required = show && ["studentNumber","course","yearLevel"].includes(field.name);
        });
      }
    }
    if (event.target.name === "profilePicture") {
      const file = event.target.files?.[0];
      if (file && file.size > 2 * 1024 * 1024) { event.target.value = ""; showToast("The image must be no larger than 2 MB.", true); }
    }
  });
  window.addEventListener("hashchange", render);

  (async function start() {
    try {
      await DormDB.init();
      if (!location.hash) location.hash = "#login";
      render();
    } catch (error) {
      root.innerHTML = `<div class="auth-wrap"><section class="auth-card"><div class="brand"><h1>⌂ DormHub</h1></div><div class="alert error">${esc(error.message)}</div><button class="btn secondary full" data-action="reset-demo">Reset presentation data</button></section></div>`;
      root.addEventListener("click", async event => {
        if (event.target.closest('[data-action="reset-demo"]')) {
          try { DormDB.reset(); await DormDB.init(); location.hash = "#login"; render(); }
          catch (resetError) { showToast(resetError.message, true); }
        }
      });
    }
  })();
})();
