# Friend tracker

See how long it has been since you last met and last spoke with each friend, tag them, and keep notes about them. A second screen, Pursuits, does the same for life goals, hobbies and projects. It is a static site: no build step, no server. GitHub Pages hosts it, Firebase handles Google sign-in and the database.

## Set up Firebase

1. At https://console.firebase.google.com, create a project. You can turn Analytics off.
2. On the project overview, click the web icon (`</>`) and register an app. Leave Firebase Hosting unticked. Copy the four matching values it shows into `firebase-config.js`.
3. **Security > Authentication > Sign-in method**: turn on **Google**.
4. **Authentication > Settings > Authorized domains**: add `fluflufley.github.io`.
5. **Databases & Storage > Firestore**: click **Create database**, choose a location near you, and start in **production mode**.
6. On Firestore's **Rules** tab, replace everything with the contents of `firestore.rules` and click **Publish**.

Do not skip step 6. The rules are what keep your notes private.

## Put it on GitHub Pages

1. Upload these files to the top level of `fluflufley/friends-tracker` (the files themselves, not the folder around them). On GitHub's free plan the repository must be public for Pages to work. Your friends and notes are never in it; they are only in Firebase.
2. **Settings > Pages**: deploy from a branch, `main`, folder `/ (root)`.
3. After a minute or so, open `https://fluflufley.github.io/friends-tracker/`.

## Good to know

- The values in `firebase-config.js` identify your project; they are not passwords. They are visible to anyone who opens the site, and that is expected.
- Anyone with a Google account could sign in to your site, but they would get their own empty list, never yours. To allow only yourself, change `isOwner` in the rules to also require `request.auth.token.email == 'you@gmail.com'`.
- "Met" and "Spoke" are separate. Logging a meeting does not change when you last spoke.
- A friend can have up to 20 tags. Choosing more than one tag above the list shows friends who have all of them.
- Set how often you want to meet or talk with someone in their panel. A flag on the line marks each goal, and the time turns orange once you are past it, and the **Furthest past goal** order compares time passed with time allowed, so 2 weeks on a weekly goal outranks 2 weeks on a monthly one.
- Pinned friends stay above everyone else, whichever way the list is sorted. To do the opposite, for example for someone who lives far away, open the friend and set **Place in the list** to **Bottom**.
- The menu at the top right shows the time since as text, a line, or both. Each device remembers its own choice.
- On a phone, tap the "Met" or "Spoke" box beside a friend to log it for today. To pin someone or read their notes, tap their name.
- Add `?demo` to the address to see sample friends without signing in.

## Install it on your phone

- **iPhone:** open the site in Safari, tap Share, then **Add to Home Screen**.
- **Android:** open the site in Chrome, open the menu, then **Add to Home screen** or **Install app**.

It needs an internet connection to load and save.

## Run it on your computer

Browsers won't load the app by double-clicking `index.html`. In this folder, run `python3 -m http.server 8000`, then open http://localhost:8000/?demo. To sign in there, `localhost` must be in the authorized domains too.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `styles.css` | The page and its look |
| `app.js` | List, friend panel, sign-in screen |
| `lists.js` | What differs between the two screens, mostly wording |
| `store.js` | Reading and writing Firebase, plus the sample data |
| `dates.js` | "3 weeks ago" and positions on the line |
| `sw.js` | Makes sure the newest version loads |
| `manifest.webmanifest`, `icons/` | Name and icon when installed on a phone |
| `firebase-config.js` | Your Firebase project's details |
| `firestore.rules` | Who can read and write (publish this in Firebase) |
