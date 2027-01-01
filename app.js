import { firebaseStore, demoStore, isConfigured } from "./store.js";
import { LISTS } from "./lists.js";
import { today, daysSince, ago, longDate, drift } from "./dates.js";

const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const isDemo = new URLSearchParams(location.search).has("demo");
const TICKS = [[0, "Today"], [7, "Week"], [30, "Month"], [90, "3 mo"], [365, "Year+"]];
const GOALS = [
  [1, "every day"], [3, "every 3 days"], [7, "every week"], [14, "every 2 weeks"], [21, "every 3 weeks"],
  [30, "every month"], [60, "every 2 months"], [90, "every 3 months"], [180, "every 6 months"], [365, "every year"],
];

const FLAG_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
  <path d="M5 22V3h14l-4 5.5 4 5.5H5" fill="currentColor" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const PIN_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
  <path d="M8 3h8l-1 7 3 4H6l3-4z" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/>
  <path d="M12 14v7" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>`;

const BOTTOM_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
  <path d="M12 4v11m-5-5 5 5 5-5M5 20h14" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

let store;
// Each list also holds: items, data (its part of the store), state ("loading", "ready" or "failed") and error.
for (const l of Object.values(LISTS)) Object.assign(l, { items: [], data: null, state: "loading", error: "" });
let list = LISTS.friends; // the one on screen
let openId = null;       // friend shown in the sheet
let openWhenAdded = null; // new friend whose sheet opens once the store reports them
let editingNote = null;  // note being edited in the sheet
let stopWatching = null;
const activeTags = new Set(); // tags the list is filtered by
const rows = new Map();

/* ---------- Choices remembered on this device ---------- */

function remember(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage is off: applies until reload */ }
}
function recall(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

/* ---------- Saving ---------- */

function failed(err) {
  console.error(err);
  showToast(
    err.code === "permission-denied"
      ? "Not saved. Check that firestore.rules is published in Firebase."
      : "Not saved. Check your connection and try again.",
  );
}
const save = (promise) => promise.catch(failed);

/* ---------- Friend list ---------- */

function makeRow(id) {
  const name = el("strong", { dir: "auto" });
  const note = el("span", { dir: "auto" });
  const open = el("button", { className: "open", onclick: () => openSheet(id) }, name, note);
  const pin = el("button", {
    className: "pin",
    onclick() {
      const f = list.items.find((x) => x.id === id);
      setPlace(f, placeOf(f) === "normal" ? "top" : "normal");
    },
  });
  const tags = el("ul", { className: "tags", ariaLabel: "Tags" });
  const track = el("div", { className: "track", ariaHidden: "true" });
  for (const [days] of TICKS) {
    const tick = el("i", { className: "tick" });
    tick.style.left = `${drift(days) * 100}%`;
    track.append(tick);
  }
  const contacts = el("div", { className: "contacts" });
  contacts.classList.toggle("single", Object.keys(list.kinds).length === 1);
  const parts = {};
  for (const [field, kind] of Object.entries(list.kinds)) {
    const mark = el("i", { className: `mark ${kind.cls}` });
    const when = el("p", { className: "when" });
    const flag = el("span", { className: "flag" });
    flag.innerHTML = FLAG_ICON;
    const over = el("span", { className: "over" });
    flag.append(over);
    const button = el("button", { onclick: () => logToday(id, field) }, el("span", { textContent: kind.button }));
    const post = el("i", { className: `goal ${kind.cls}` }); // the goal's flag on the line
    track.append(post, mark);
    contacts.append(
      el("div", { className: `contact ${kind.cls}` },
        el("div", {},
          el("p", { className: "label" }, el("i", { className: "key" }), kind.label, flag),
          when),
        button),
    );
    parts[field] = { mark, post, when, button, flag, over };
  }
  const node = el("li", { className: "friend" }, el("div", {}, el("div", { className: "who" }, open, pin), tags), el("div", {}, track, contacts));
  return { node, name, note, pin, tags, track, parts };
}

function fillRow(row, f) {
  row.name.textContent = f.name;
  const place = placeOf(f);
  row.pin.innerHTML = place === "bottom" ? BOTTOM_ICON : PIN_ICON;
  row.pin.ariaPressed = String(place !== "normal");
  row.pin.ariaLabel = place === "bottom" ? `Keep ${f.name} at the bottom` : `Pin ${f.name} to the top`;
  row.pin.title = { top: "Unpin", normal: "Pin to the top", bottom: "Stop keeping at the bottom" }[place];
  const latest = sortedNotes(f)[0];
  row.note.textContent = latest ? latest[1].text : "";
  row.note.hidden = !latest;
  row.tags.replaceChildren(...f.tags.map((t) => el("li", { dir: "auto", textContent: t })));
  row.track.classList.toggle("together", !!f.lastMet && f.lastMet === f.lastSpoke);
  for (const [field, { mark, post, when, button, flag, over }] of Object.entries(row.parts)) {
    const day = f[field];
    mark.hidden = !day;
    if (day) mark.style.left = `${drift(daysSince(day)) * 100}%`;
    when.textContent = ago(day);
    when.title = day ? longDate(day) : "";
    when.classList.toggle("none", !day);
    button.ariaLabel = `${list.kinds[field].button}: ${f.name}`;
    button.disabled = false;
    const goal = goalOf(f, field);
    const isOver = !!goal && goal.ratio > 1;
    post.hidden = !goal;
    if (goal) {
      post.style.left = `${drift(f[list.kinds[field].goal]) * 100}%`;
      post.title = `${list.kinds[field].goalLabel} ${goal.label}`;
    }
    flag.hidden = !isOver;
    flag.title = goal ? `Goal: ${goal.label}` : "";
    over.textContent = isOver ? goal.status : "";
    when.parentElement.parentElement.classList.toggle("late", isOver);
    button.style.visibility = day === today() ? "hidden" : "";
  }
}

// How a friend stands against one goal, or null if there is none.
// ratio is time passed over time allowed: above 1 is past the goal. It makes
// 2 weeks on a weekly goal count for more than 2 weeks on a yearly one.
function goalOf(f, field) {
  const every = f[list.kinds[field].goal];
  if (!every) return null;
  const label = GOALS.find(([days]) => days === every)?.[1] ?? `every ${every} days`;
  if (!f[field]) return { label, ratio: Infinity, status: "No date yet" };
  const left = every - daysSince(f[field]);
  const n = Math.abs(left);
  const days = `${n} day${n === 1 ? "" : "s"}`;
  return { label, ratio: (every - left) / every, status: left < 0 ? `${days} over` : left ? `${days} left` : "Due today" };
}

// The goal that is furthest along decides; -1 puts friends with no goal last.
const worstRatio = (f) => Math.max(...Object.keys(list.kinds).map((field) => goalOf(f, field)?.ratio ?? -1));

const PLACES = ["top", "normal", "bottom"];
const placeOf = (f) => (f.pinned ? "top" : f.atBottom ? "bottom" : "normal");

function setPlace(f, place) {
  const want = { pinned: place === "top", atBottom: place === "bottom" };
  // Send only what changes.
  const changes = Object.fromEntries(Object.entries(want).filter(([k, v]) => f[k] !== v));
  if (Object.keys(changes).length) save(list.data.update(f.id, changes));
}

const sortedNotes = (f) => Object.entries(f.notes).sort((a, b) => b[1].created - a[1].created);

function visibleFriends() {
  const q = $("search").value.trim().toLocaleLowerCase();
  const by = $("sort").value;
  // Oldest first; those with no date yet come before everyone.
  const byDate = (field) => (a, b) => {
    const x = a[field] ?? "", y = b[field] ?? "";
    return x < y ? -1 : x > y ? 1 : byName(a, b);
  };
  const byName = (a, b) => a.name.localeCompare(b.name);
  return list.items
    .filter((f) =>
      [...activeTags].every((t) => f.tags.includes(t)) &&
      [f.name, ...f.tags, ...Object.values(f.notes).map((n) => n.text)].some((t) => t.toLocaleLowerCase().includes(q)))
    .sort((a, b) => {
      const place = PLACES.indexOf(placeOf(a)) - PLACES.indexOf(placeOf(b));
      if (place) return place;
      if (by === "name") return byName(a, b);
      if (by === "goal") {
        const x = worstRatio(a), y = worstRatio(b);
        return x === y ? byDate(list.tieSort)(a, b) : y - x;
      }
      return byDate(by)(a, b);
    });
}

const allTags = () => [...new Set(list.items.flatMap((f) => f.tags))].sort((a, b) => a.localeCompare(b));

function renderTagFilter() {
  const tags = allTags();
  for (const t of activeTags) if (!tags.includes(t)) activeTags.delete(t);
  const focused = document.activeElement?.dataset.tag;
  $("tag-filter").hidden = !tags.length;
  $("tag-filter").replaceChildren(...tags.map((t) => {
    const button = el("button", {
      textContent: t, dir: "auto", ariaPressed: String(activeTags.has(t)),
      onclick() {
        if (!activeTags.delete(t)) activeTags.add(t);
        render();
      },
    });
    button.dataset.tag = t;
    return button;
  }));
  if (focused) [...$("tag-filter").children].find((b) => b.dataset.tag === focused)?.focus();
  $("known-tags").replaceChildren(...tags.map((t) => el("option", { value: t })));
}

function render() {
  renderTagFilter();
  const shown = visibleFriends();
  const focused = document.activeElement;
  const ids = new Set(shown.map((f) => f.id));
  for (const [id, row] of rows) {
    if (!ids.has(id)) {
      row.node.remove();
      rows.delete(id);
    }
  }
  shown.forEach((f, i) => {
    if (!rows.has(f.id)) rows.set(f.id, makeRow(f.id));
    const row = rows.get(f.id);
    fillRow(row, f);
    if ($("list").children[i] !== row.node) $("list").insertBefore(row.node, $("list").children[i] ?? null);
  });
  // Moving a row drops keyboard focus, so put it back.
  if (focused !== document.activeElement && focused.isConnected) focused.focus({ preventScroll: true });

  $("scale").hidden = !shown.length;
  $("empty").hidden = !!shown.length || list.state === "failed";
  $("empty").textContent = list.state === "loading" ? list.loading : list.items.length ? list.noMatch : list.empty;
  $("list-error").textContent = list.error;
  renderSheet();
}

function logToday(id, field) {
  const f = list.items.find((x) => x.id === id);
  const before = f[field];
  const { data } = list; // undo must reach this list even after switching screens
  save(data.update(id, { [field]: today() }));
  showToast(list.kinds[field].done(f.name), () => save(data.update(id, { [field]: before })));
}

/* ---------- Friend sheet ---------- */

function openSheet(id) {
  openId = id;
  editingNote = null;
  $("note-text").value = "";
  $("tag-text").value = "";
  $("date-error").textContent = "";
  for (const field of Object.keys(list.kinds)) $(`sheet-${field}`).max = today();
  renderSheet(true);
  $("sheet").showModal();
  $("sheet").scrollTop = 0;
  $("sheet-close").focus();
}

function renderSheet(force = false) {
  if (!openId) return;
  const f = list.items.find((x) => x.id === openId);
  if (!f) {
    $("sheet").close(); // removed here or on another device
    return;
  }
  // Leave a field alone while it is being typed in.
  const set = (input, value) => {
    if (force || document.activeElement !== input) input.value = value;
  };
  set($("sheet-name"), f.name);
  for (const [field, { goal }] of Object.entries(list.kinds)) {
    set($(`sheet-${field}`), f[field] ?? "");
    $(`sheet-${goal}`).value = f[goal] ?? "";
    $(`status-${field}`).textContent = goalOf(f, field)?.status ?? "";
    $(`status-${field}`).classList.toggle("late", goalOf(f, field)?.ratio > 1);
  }
  $("place").querySelector(`[value="${placeOf(f)}"]`).checked = true;
  renderTags(f);
  if (!editingNote || !f.notes[editingNote]) {
    editingNote = null;
    renderNotes(f);
  }
}

$("place").onchange = (e) => setPlace(list.items.find((f) => f.id === openId), e.target.value);

function renderTags(f) {
  $("tags").replaceChildren(...f.tags.map((t) =>
    el("li", {}, el("span", { dir: "auto", textContent: t }),
      el("button", {
        className: "quiet", textContent: "×", ariaLabel: `Remove tag ${t}`,
        onclick() {
          save(list.data.update(f.id, { tags: f.tags.filter((x) => x !== t) }));
          $("tag-text").focus();
        },
      }))));
}

$("tag-form").onsubmit = (e) => {
  e.preventDefault();
  const typed = $("tag-text").value.trim();
  $("tag-text").value = "";
  if (!typed) return;
  const f = list.items.find((x) => x.id === openId);
  // Reuse the existing spelling, so "work" and "Work" stay one tag.
  const same = (t) => t.toLocaleLowerCase() === typed.toLocaleLowerCase();
  if (f.tags.some(same)) return;
  if (f.tags.length >= 20) return showToast("20 tags is the most you can add here. Remove one first.");
  save(list.data.update(f.id, { tags: [...f.tags, allTags().find(same) ?? typed] }));
};

function renderNotes(f) {
  $("notes").replaceChildren(...sortedNotes(f).map(([noteId, n]) => {
    if (noteId === editingNote) return noteEditor(f, noteId, n);
    const created = new Date(n.created);
    return el("li", { className: "note" },
      el("p", { dir: "auto", textContent: n.text }),
      el("div", { className: "note-foot" },
        el("time", {
          dateTime: created.toISOString(),
          textContent: created.toLocaleDateString(undefined, { dateStyle: "medium" }),
        }),
        el("button", {
          className: "quiet", textContent: "Edit",
          onclick: () => { editingNote = noteId; renderNotes(f); },
        }),
        el("button", {
          className: "quiet", textContent: "Delete",
          onclick() {
            const { data } = list;
            save(data.removeNote(f.id, noteId));
            showToast("Note deleted", () => save(data.saveNote(f.id, noteId, n)));
          },
        })));
  }));
}

function noteEditor(f, noteId, n) {
  const area = el("textarea", { value: n.text, rows: 3, maxLength: 2000, dir: "auto", ariaLabel: "Edit note" });
  const done = () => { editingNote = null; render(); };
  queueMicrotask(() => area.focus());
  return el("li", { className: "note" }, area,
    el("div", { className: "note-foot" },
      el("button", {
        className: "quiet", textContent: "Save note",
        onclick() {
          const text = area.value.trim();
          if (text && text !== n.text) save(list.data.saveNote(f.id, noteId, { ...n, text }));
          done();
        },
      }),
      el("button", { className: "quiet", textContent: "Cancel", onclick: done })));
}

$("sheet").addEventListener("close", () => {
  openId = null;
  editingNote = null;
  placeToast();
});
$("sheet").addEventListener("click", (e) => {
  // The backdrop belongs to the dialog element; check the pointer is outside it.
  if (e.target === $("sheet") && e.clientX < $("sheet").getBoundingClientRect().left) $("sheet").close();
});
$("sheet-close").onclick = () => $("sheet").close();

$("sheet-name").onchange = (e) => {
  const name = e.target.value.trim();
  if (name) save(list.data.update(openId, { name }));
  else e.target.value = list.items.find((f) => f.id === openId).name;
};

// The dates and goals in the sheet: one column for each kind on this screen.
function buildSheetFields() {
  const kinds = Object.entries(list.kinds);
  const dates = kinds.map(([field, { cls, date }]) =>
    el("label", { className: cls }, `${date} `, el("input", {
      id: `sheet-${field}`, type: "date", min: "1900-01-01",
      onchange(e) {
        const input = e.target;
        input.max = today();
        const bad = !input.validity.valid;
        $("date-error").textContent = bad ? "Pick a real date that is not in the future." : "";
        if (!bad) save(list.data.update(openId, { [field]: input.value || null }));
      },
    })));
  const goals = kinds.map(([, { cls, goal, goalLabel }]) =>
    el("label", { className: cls }, `${goalLabel} `, el("select", {
      id: `sheet-${goal}`,
      onchange: (e) => save(list.data.update(openId, { [goal]: Number(e.target.value) || null })),
    }, new Option("No goal", ""), ...GOALS.map(([days, label]) => new Option(label, days)))));
  const statuses = kinds.map(([field]) => el("p", { id: `status-${field}` }));
  if (kinds.length === 1) statuses.unshift(el("p")); // keeps it under its goal
  $("fields").replaceChildren(...dates, ...goals, ...statuses);
}

$("note-form").onsubmit = (e) => {
  e.preventDefault();
  const text = $("note-text").value.trim();
  if (!text) return;
  // Letter first: ids are used inside Firestore field paths.
  const noteId = "n" + crypto.randomUUID().replaceAll("-", "");
  save(list.data.saveNote(openId, noteId, { text, created: Date.now() }));
  $("note-text").value = "";
};

$("remove").onclick = () => {
  const f = list.items.find((x) => x.id === openId);
  if (confirm(`Remove ${f.name} and all of the notes? This can't be undone.`)) save(list.data.remove(f.id));
};

/* ---------- Adding, searching, sorting ---------- */

$("add-form").onsubmit = (e) => {
  e.preventDefault();
  const name = $("add-name").value.trim();
  if (!name) return;
  $("add-name").value = "";
  $("search").value = "";
  activeTags.clear(); // so the new one is visible
  const { id, saved } = list.data.add(name);
  save(saved);
  openWhenAdded = id;
  openAdded();
};
function openAdded() {
  if (!list.items.some((f) => f.id === openWhenAdded)) return;
  const id = openWhenAdded;
  openWhenAdded = null;
  if (!$("sheet").open) openSheet(id);
}
$("search").oninput = render;
$("sort").onchange = () => {
  remember(sortKey(), $("sort").value);
  render();
};
const sortKey = () => (list === LISTS.friends ? "sort" : "sort-pursuits");

/* ---------- Switching between friends and pursuits ---------- */

function showList(key) {
  list = LISTS[key];
  document.body.dataset.list = key;
  for (const scheme of ["light", "dark"]) $(`theme-${scheme}`).content = list.themeColor[scheme];
  for (const tab of $("tabs").children) tab.ariaCurrent = tab.value === key ? "page" : "false";

  $("title").textContent = list.title;
  $("add-name").ariaLabel = list.addLabel;
  $("add-name").placeholder = list.addHint;
  $("add-button").textContent = list.addButton;
  $("remove").textContent = list.removeButton;
  $("tag-text").placeholder = list.tagHint;

  const byDate = Object.entries(list.kinds).map(([field, { sort }]) => new Option(sort, field));
  $("sort").replaceChildren(new Option(list.goalSort, "goal"), ...byDate, new Option("Name", "name"));
  const saved = recall(sortKey());
  $("sort").value = [...$("sort").options].some((o) => o.value === saved) ? saved : "goal";

  // Nothing typed or chosen for one list should affect the other.
  $("add-name").value = $("search").value = "";
  activeTags.clear();
  openWhenAdded = null;
  rows.clear();
  $("list").replaceChildren();
  buildSheetFields();
  render();
  scrollTo(0, 0);
}
for (const tab of $("tabs").children) {
  tab.onclick = () => {
    remember("list", tab.value);
    showList(tab.value);
  };
}

// How to show the time since: "both", "text" or "line". Remembered per device.
function setView(view) {
  document.body.dataset.view = view;
  $("view").value = view;
  remember("view", view);
}
$("view").onchange = (e) => setView(e.target.value);
{
  const saved = recall("view");
  setView(["both", "text", "line"].includes(saved) ? saved : "both");
}

// "3 days ago" goes stale if the page stays open overnight.
let renderedOn = today();
function refreshDay() {
  if (today() !== renderedOn && !$("tracker").hidden) {
    renderedOn = today();
    render();
  }
}
document.addEventListener("visibilitychange", refreshDay);
setInterval(refreshDay, 60_000);

/* ---------- Toast ---------- */

let toastTimer;
function placeToast() {
  // An open dialog covers the page, so the toast has to live inside it.
  ($("sheet").open ? $("sheet-toast-slot") : document.body).append($("toast"));
}
function showToast(text, undo) {
  const [span, button] = $("toast").children;
  placeToast();
  $("toast").hidden = false;
  span.textContent = text;
  button.hidden = !undo;
  button.onclick = () => {
    $("toast").hidden = true;
    undo();
  };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 7000);
}

/* ---------- Start ---------- */

const SIGN_IN_ERRORS = {
  "auth/popup-closed-by-user": "",
  "auth/cancelled-popup-request": "",
  "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups for this site and try again.",
  "auth/unauthorized-domain": `Add ${location.hostname} in Firebase under Authentication > Settings > Authorized domains.`,
  "auth/operation-not-allowed": "Turn on Google in Firebase under Authentication > Sign-in method.",
  "auth/configuration-not-found": "Turn on Google in Firebase under Authentication > Sign-in method.",
};

function showWelcome(text, { signIn = false, demo = false } = {}) {
  $("tracker").hidden = true;
  $("welcome").hidden = false;
  $("welcome-text").textContent = text;
  $("sign-in").hidden = !signIn;
  $("try-demo").hidden = !demo;
}

function onUser(user) {
  stopWatching?.();
  stopWatching = null;
  for (const l of Object.values(LISTS)) Object.assign(l, { items: [], state: "loading", error: "" });
  // Clear the previous person's data from the page.
  if ($("sheet").open) $("sheet").close();
  openId = null;
  openWhenAdded = null;
  $("toast").hidden = true;
  showList(user && recall("list") === "pursuits" ? "pursuits" : "friends");

  if (!user) {
    showWelcome("Keep track of when you last met and spoke with each friend, with notes for next time.", { signIn: true });
    return;
  }
  $("welcome").hidden = true;
  $("tracker").hidden = false;
  $("who").textContent = isDemo ? "Sample data" : user.email;
  $("sign-out").hidden = isDemo;
  const stops = Object.entries(LISTS).map(([key, l]) => {
    l.data = store.lists[key];
    return l.data.watch(
      (next) => {
        l.items = next.map((f) => ({ ...f, tags: f.tags ?? [], pinned: f.pinned ?? false, atBottom: f.atBottom ?? false }));
        l.state = "ready";
        if (l !== list) return;
        render();
        openAdded();
      },
      (err) => {
        console.error(err);
        l.state = "failed";
        l.error = err.code === "permission-denied"
          ? "Firebase refused access. Publish the contents of firestore.rules under Firestore > Rules, then reload."
          : l.loadFailed;
        if (l === list) render();
      },
    );
  });
  stopWatching = () => stops.forEach((stop) => stop());
}

$("sign-in").onclick = async () => {
  $("welcome-error").textContent = "";
  try {
    await store.signIn();
  } catch (err) {
    console.error(err);
    $("welcome-error").textContent = SIGN_IN_ERRORS[err.code] ?? `Sign-in failed (${err.code ?? err.message}).`;
  }
};
$("sign-out").onclick = () => store.signOut();

for (const [days, label] of TICKS) {
  const span = el("span", { textContent: label });
  span.style.left = `${drift(days) * 100}%`;
  $("scale").firstElementChild.append(span);
}

if (isDemo) {
  store = demoStore();
  store.onUser(onUser);
} else if (!isConfigured) {
  showWelcome("Firebase isn't connected yet. Follow the README to fill in firebase-config.js.", { demo: true });
} else {
  try {
    store = await firebaseStore();
    store.onUser(onUser);
  } catch (err) {
    console.error(err);
    showWelcome("Couldn't reach Firebase. Check your connection and firebase-config.js, then reload.");
  }
}
