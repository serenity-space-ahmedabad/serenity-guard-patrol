# Play Store / App Store packaging (Capacitor) – ready, not started

The website in `web/` is the only code base. The same files can later be wrapped as phone apps with Capacitor, without a second app to maintain.

## What is already in place
- `capacitor.config.json` points Capacitor at `dist/`, the build made by `node tools/web/build.mjs`.
- No page depends on its web address. Links that leave the app (asset QR stickers, meal passes) use `SSP.publicUrl()`. Inside a packaged app, this function returns the website address (`SSP_CONFIG.PUBLIC_URL`, default https://serenity-space-ahmedabad.github.io/serenity-guard-patrol/).
- The camera (selfies, plate photos, QR), location, push and storage use standard browser APIs that work inside Capacitor's web view.

## Steps when the committee decides to publish (needs a developer account: Google ₹2,100 once, Apple US$99 a year)
1. `npm i -D @capacitor/cli @capacitor/core @capacitor/android @capacitor/ios`
2. `node tools/web/build.mjs && npx cap add android && npx cap add ios`
3. Add the camera and location permission texts (AndroidManifest / Info.plist).
4. For phone push in the packaged app, add `@capacitor/push-notifications` and send to FCM/APNs from the existing notify function. Web push keeps working for the website.
5. Build, sign, and upload. Use three app entries (Residents `events.html`, Admin `admin.html`, Guard `index.html`), or one app with a start screen.
