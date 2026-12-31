# Mac app

The same Electron wrapper as `windows/`, for Apple silicon and Intel, macOS 13 or later.

- `main.js` and `preload.js` are derived from `windows/` by `python3 make.py`. Run it again after a change in `windows/`: it stops if a passage it replaces is no longer there.
- What differs: a Mac menu (without it Cmd+C, Cmd+V and Cmd+Z do nothing), the update notice opens the new `.dmg` in the browser instead of installing it ("download and install" needs an app signed with an Apple developer account).
- Build, on a Mac: `npm install`, then `npm run dist`. It makes one `.dmg` for each processor in `dist/`.
- Without a Mac: GitHub > Actions > "Mac app" > Run workflow. The two `.dmg` files are in the run's artifacts (`.github/workflows/mac.yml`). For a release, put them into `mac/dist/` before `node site/build.mjs` and attach them to the GitHub release.
- The app is signed ad hoc, not notarized: the first time, users allow it in System Settings > Privacy & Security > Open Anyway. Notarizing needs a paid Apple developer account.
