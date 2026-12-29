// Where friends are kept. Both stores offer the same methods, so app.js
// does not care whether it is talking to Firebase or to sample data.
//
// Friend: { id, name, lastMet, lastSpoke, notes, tags, pinned, atBottom, meetEvery, talkEvery }
//   lastMet / lastSpoke: "YYYY-MM-DD" or null
//   tags: [string], missing on friends saved before tags existed
//   pinned, atBottom: true or false, missing until first set; never both true
//   meetEvery, talkEvery: most days to let pass, or null/missing for no goal
//   notes: { [noteId]: { text, created } }, created in milliseconds
import { firebaseConfig } from "./firebase-config.js";
import { shiftDay } from "./dates.js";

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

  const list = () => F.collection(db, "users", auth.currentUser.uid, "friends");
  const ref = (id) => F.doc(list(), id);

  return {
    onUser: (cb) => A.onAuthStateChanged(auth, cb),
    signIn: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    signOut: () => A.signOut(auth),
    watch: (cb, onError) =>
      F.onSnapshot(
        list(),
        (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        onError,
      ),
    // Returns the id at once; `saved` settles when the server confirms.
    add(name) {
      const r = F.doc(list());
      return { id: r.id, saved: F.setDoc(r, { name, lastMet: null, lastSpoke: null, notes: {}, tags: [] }) };
    },
    update: (id, fields) => F.updateDoc(ref(id), fields),
    remove: (id) => F.deleteDoc(ref(id)),
    saveNote: (id, noteId, note) => F.updateDoc(ref(id), { [`notes.${noteId}`]: note }),
    removeNote: (id, noteId) => F.updateDoc(ref(id), { [`notes.${noteId}`]: F.deleteField() }),
  };
}

// Sample friends held in memory. Reloading the page resets them.
export function demoStore() {
  const note = (text, daysAgo) => ({ text, created: Date.now() - daysAgo * 864e5 });
  const make = (name, met, spoke, notes = [], tags = [], meetEvery = null, talkEvery = null) => ({
    id: crypto.randomUUID(),
    name,
    tags,
    meetEvery,
    talkEvery,
    lastMet: met === null ? null : shiftDay(-met),
    lastSpoke: spoke === null ? null : shiftDay(-spoke),
    notes: Object.fromEntries(notes.map((n, i) => [`n${i}`, n])),
  });
  let friends = [
    make("Maya", 4, 1, [note("Starts the new job on the 10th. Ask how week one went.", 4)], ["Work"], 14, 7),
    make("Tom", 74, 12, [note("Training for a half marathon", 12), note("Allergic to walnuts", 200)], ["School", "Running"], 60, 7),
    make("נועה", 23, 23, [note("עוברת דירה בחודש הבא", 23)], ["משפחה"], 30, 14),
    make("Priya", 410, 33, [note("Lent her the blue tent", 410)], ["School"], 365, 30),
    make("Daniel", 9, 0, [], ["Work", "Running"]),
  ];
  let emit = () => {};
  const change = (id, fn) => {
    friends = friends.map((f) => (f.id === id ? fn(structuredClone(f)) : f));
    emit(friends);
    return Promise.resolve();
  };
  return {
    onUser: (cb) => cb({ email: "" }),
    signOut: async () => {},
    watch(cb) {
      emit = cb;
      cb(friends);
      return () => {};
    },
    add(name) {
      const f = make(name, null, null);
      friends = [...friends, f];
      emit(friends);
      return { id: f.id, saved: Promise.resolve() };
    },
    update: (id, fields) => change(id, (f) => ({ ...f, ...fields })),
    remove(id) {
      friends = friends.filter((f) => f.id !== id);
      emit(friends);
      return Promise.resolve();
    },
    saveNote: (id, noteId, n) => change(id, (f) => ((f.notes[noteId] = n), f)),
    removeNote: (id, noteId) => change(id, (f) => (delete f.notes[noteId], f)),
  };
}
