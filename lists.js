// The two screens. They share all their code; only what is here differs.
// To change a word such as "Last time", change it here. Keep the field names
// (lastMet, lastEngaged, meetEvery...), since saved data uses them.
export const LISTS = {
  friends: {
    title: "Friends",
    kinds: {
      lastMet: {
        cls: "met", label: "Met", button: "Met today", date: "Last met", sort: "Longest since met",
        done: (name) => `Met ${name} today`,
        goal: "meetEvery", goalLabel: "Meet at least",
      },
      lastSpoke: {
        cls: "spoke", label: "Spoke", button: "Spoke today", date: "Last spoke", sort: "Longest since spoke",
        done: (name) => `Spoke with ${name} today`,
        goal: "talkEvery", goalLabel: "Talk at least",
      },
    },
    tieSort: "lastSpoke", // orders those with no goal
    goalSort: "Furthest past goal",
    addLabel: "New friend's name",
    addHint: "Friend's name",
    addButton: "Add friend",
    removeButton: "Remove friend",
    tagHint: "School, work, climbing",
    loading: "Loading your friends…",
    loadFailed: "Couldn't load your friends. Check your connection, then reload.",
    empty: "Add your first friend above, then set when you last met and spoke.",
    noMatch: "No friends match. Try another search or turn off a tag.",
    themeColor: { light: "#e6ecfa", dark: "#141a3d" },
  },
  pursuits: {
    title: "Pursuits",
    kinds: {
      lastEngaged: {
        cls: "engaged", label: "Last time", button: "Did it today", date: "Last time", sort: "Longest ago",
        done: (name) => `Logged ${name} for today`,
        goal: "engageEvery", goalLabel: "Do it at least",
      },
    },
    tieSort: "lastEngaged",
    goalSort: "Most overdue", // "goal" would be confusing next to life goals
    addLabel: "New goal, hobby or project",
    addHint: "Goal, hobby or project",
    addButton: "Add",
    removeButton: "Remove from pursuits",
    tagHint: "Hobby, project, fitness",
    loading: "Loading your pursuits…",
    loadFailed: "Couldn't load your pursuits. Check your connection, then reload.",
    empty: "Add a life goal, hobby or project above, then set the last time you did it.",
    noMatch: "No pursuits match. Try another search or turn off a tag.",
    themeColor: { light: "#e8f1eb", dark: "#18261f" },
  },
};
