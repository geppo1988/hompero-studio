# Mac app

The same Electron wrapper as `windows/`, for Apple silicon and Intel, macOS 13 or later.

- `main.js` and `preload.js` are derived from `windows/` by `python3 make.py`. Run it again after a change in `windows/`: it stops if a passage it replaces is no longer there.
- What differs: a Mac menu (without it Cmd+C, Cmd+V and Cmd+Z do nothing), no "download and install" for updates.
- Build, on a Mac: `npm install`, then `npm run dist`. It makes one `.dmg` for each processor in `dist/`.
- The app is signed ad hoc, not notarized: the first time, users allow it in System Settings > Privacy & Security > Open Anyway. Notarizing needs a paid Apple developer account.
