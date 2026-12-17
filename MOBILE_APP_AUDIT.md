# Mobile Application Audit — First Pass

## Finding

There is no native iOS or Android project in this repository yet. The apps are planned
as Capacitor wrappers around the same web app (`package.json`'s `mobile:setup` script:
`npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android ... && npx
cap add ios && npx cap add android`). That script has never been run and committed — no
`ios/` or `android/` directory exists. `capacitor.config.json` exists and looks correctly
configured, but there is nothing to build, install, or test on a device yet.

This means: section 13 of the original brief (iOS builds, Android builds, deep links,
push notifications, native document-upload UI, session expiration in-app, etc.) is not
yet testable — there is no app binary. It's not a failing area, it's a not-yet-started
one, and it should be called that rather than marked as a blocked test.

## What is true today

- The web app already serves iOS and Android identically to the browser (one codebase,
  per CLAUDE.md), and the session token mechanism (`createToken`/`readToken` in
  `server/lib/auth.js`) explicitly supports both a cookie (web) and a `Authorization:
  Bearer` header (for exactly this future native-app use), so the backend side of
  mobile auth is already built and covered by the same tests as the web login flow.
- `capacitor.config.json` was reviewed and its shape looks standard; it wasn't tested
  against an actual Capacitor build since the native projects don't exist.

## Recommendation

Run `npm run mobile:setup` (needs network access this sandbox's Bash tool doesn't have —
npm installs are blocked here) in an environment that can reach the npm registry, then
`npm run mobile:sync`, then open and build each project (`npm run ios` / `npm run
android`) on a machine with Xcode/Android Studio installed. None of that is possible in
this sandbox. This should be one of the first things done in a developer environment
with full network and native toolchains before any mobile-specific testing can start.
