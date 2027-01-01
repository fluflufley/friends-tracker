// Where everything is kept. Both stores offer the same methods, so app.js
// does not care whether it is talking to Firebase or to sample data.
// store.lists.friends and store.lists.pursuits are two separate collections.
//
// Friend:  { id, name, notes, tags, pinned, atBottom, lastMet, lastSpoke, meetEvery, talkEvery }
// Pursuit: { id, name, notes, tags, pinned, atBottom, lastEngaged, engageEvery }
//   lastMet / lastSpoke / lastEngaged: "YYYY-MM-DD" or null
//   tags: [string], missing on friends saved before tags existed
//   pinned, atBottom: true or false, missing until first set; never both true
//   meetEvery, talkEvery, engageEvery: most days to let pass, or null/missing for no goal
//   notes: { [noteId]: { text, created } }, created in milliseconds
import { firebaseConfig } from "./firebase-config.js";
import { shiftDay } from "./dates.js";
import { LISTS } from "./lists.js";

// One of something for each list: eachList((key) => ...) gives { friends, pursuits }.
const eachList = (fn) => Object.fromEntries(Object.keys(LISTS).map((key) => [key, fn(key)]));
const noDates = (key) => Object.fromEntries(Object.keys(LISTS[key].kinds).map((field) => [field, null]));

export const isConfigured = !Object.values(firebaseConfig).includes("PASTE_HERE");

const SDK = "https://www.gstatic.com/firebasejs/13.5.1";

export async function firebaseStore() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);

  return {
    onUser: (cb) => A.onAuthStateChanged(auth, cb),
    signIn: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    signOut: () => A.signOut(auth),
    lists: eachList((key) => firestoreList(F, () => F.collection(db, "users", auth.currentUser.uid, key), noDates(key))),
  };
}

function firestoreList(F, list, dates) {
  const ref = (id) => F.doc(list(), id);
  return {
    watch: (cb, onError) =>
      F.onSnapshot(
        list(),
        (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        onError,
      ),
    // Returns the id at once; `saved` settles when the server confirms.
    add(name) {
      const r = F.doc(list());
      return { id: r.id, saved: F.setDoc(r, { name, ...dates, notes: {}, tags: [] }) };
    },
    update: (id, fields) => F.updateDoc(ref(id), fields),
    remove: (id) => F.deleteDoc(ref(id)),
    saveNote: (id, noteId, note) => F.updateDoc(ref(id), { [`notes.${noteId}`]: note }),
    removeNote: (id, noteId) => F.updateDoc(ref(id), { [`notes.${noteId}`]: F.deleteField() }),
  };
}

// Sample data held in memory. Reloading the page resets it.
export function demoStore() {
  const day = (daysAgo) => (daysAgo === null ? null : shiftDay(-daysAgo));
  const make = (name, fields, notes = []) => ({
    id: crypto.randomUUID(),
    name,
    tags: [],
    ...fields,
    notes: Object.fromEntries(notes.map(([text, daysAgo], i) => [`n${i}`, { text, created: Date.now() - daysAgo * 864e5 }])),
  });
  const friend = (name, met, spoke, tags, meetEvery, talkEvery, ...notes) =>
    make(name, { lastMet: day(met), lastSpoke: day(spoke), tags, meetEvery, talkEvery }, notes);
  const pursuit = (name, engaged, tags, engageEvery, ...notes) =>
    make(name, { lastEngaged: day(engaged), tags, engageEvery }, notes);

  const samples = {
    friends: [
      friend("Maya", 4, 1, ["Work"], 14, 7, ["Starts the new job on the 10th. Ask how week one went.", 4]),
      friend("Tom", 74, 12, ["School", "Running"], 60, 7, ["Training for a half marathon", 12], ["Allergic to walnuts", 200]),
      friend("נועה", 23, 23, ["משפחה"], 30, 14, ["עוברת דירה בחודש הבא", 23]),
      friend("Priya", 410, 33, ["School"], 365, 30, ["Lent her the blue tent", 410]),
      friend("Daniel", 9, 0, ["Work", "Running"], null, null),
    ],
    pursuits: [
      pursuit("Guitar", 11, ["Hobby"], 7, ["Stuck on the bridge, slow it down", 11]),
      pursuit("Learn Italian", 2, ["Life goal"], 3, ["Finished unit 6", 2]),
      pursuit("Build a bookshelf", 40, ["Project"], 30, ["Needs 4 more boards and wood glue", 40]),
      pursuit("Pottery", 95, ["Hobby"], null),
      pursuit("Run a marathon", 0, ["Life goal", "Fitness"], 3),
    ],
  };
  return {
    onUser: (cb) => cb({ email: "" }),
    signOut: async () => {},
    lists: eachList((key) => memoryList(samples[key], (name) => make(name, noDates(key)))),
  };
}

function memoryList(items, blank) {
  let emit = () => {};
  const set = (next) => {
    items = next;
    emit(items);
    return Promise.resolve();
  };
  const change = (id, fn) => set(items.map((x) => (x.id === id ? fn(structuredClone(x)) : x)));
  return {
    watch(cb) {
      emit = cb;
      cb(items);
      return () => {};
    },
    add(name) {
      const item = blank(name);
      return { id: item.id, saved: set([...items, item]) };
    },
    update: (id, fields) => change(id, (x) => ({ ...x, ...fields })),
    remove: (id) => set(items.filter((x) => x.id !== id)),
    saveNote: (id, noteId, n) => change(id, (x) => ((x.notes[noteId] = n), x)),
    removeNote: (id, noteId) => change(id, (x) => (delete x.notes[noteId], x)),
  };
}
