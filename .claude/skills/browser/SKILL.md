---
name: browser
description: Open Chromium with this extension loaded, headless or headed, and drive it with Playwright to test a change. Use when asked to test the extension in a browser, open the popup, or check a content script on an AIMS page. For screenshots in a PR, also use the proof-screenshots skill.
---

# Test the extension in a browser

`open.js` opens Playwright's Chromium with the extension from this repo. It keeps the browser open and serves CDP at `http://localhost:9222`. You drive the browser with short Playwright scripts that connect to it.

## Choose the mode

- **Headless:** use this for automated checks and screenshots. This is the default.
- **Headed:** use this when the user must see the browser or act in it, for example to log in to AIMS. Add `--headed`.

Headed needs a display. If `DISPLAY` is empty, start a virtual display first: `Xvfb :99 -screen 0 1280x800x24` in the background, then set `DISPLAY=:99`. The user cannot see a virtual display. Use it only for screenshots of headed behavior. If the user must see the browser, tell them to run `open.js --headed` in their own terminal.

## Steps

1. Run `node .claude/skills/browser/open.js [--headed] [url]` in the background. Wait for the `CDP:` line in its output.
2. Note the extension ID and the popup URL from the output.
3. Write a script in the scratchpad that connects to the browser:

   ```js
   const { chromium } = require('playwright');
   (async () => {
     const browser = await chromium.connectOverCDP('http://localhost:9222');
     const page = await browser.contexts()[0].newPage();
     await page.goto('chrome-extension://<id>/src/popup/popup.html');
     await page.screenshot({ path: '<scratchpad>/popup.png' });
     await browser.close(); // Disconnects only. The browser stays open.
   })();
   ```

4. Run it with `NODE_PATH=<repo>/node_modules node <script>`. Read the screenshots with the Read tool.
5. After code changes, stop `open.js` and start it again. This reloads the extension.
6. When you finish, stop `open.js` and `Xvfb` by their process IDs.

## Profile

- The profile is in `~/.cache/eds-chrome-extension-profile`. Set `PROFILE_DIR` to use a different folder.
- The AIMS session cookie does not stay after a restart. Log in again after each start of `open.js`.
- Only one `open.js` can use a profile at a time.
- Type AIMS credentials only when the user gives them. Pass them to the script in environment variables. Do not write them to a file or to memory.
- If no credentials are given, ask the user to log in with `--headed`.
- AIMS pages keep connections open. Wait for `domcontentloaded`, not `networkidle`.
- If `connectOverCDP` times out, stop `open.js` and start it again.

## Safety on the real AIMS site

- The content scripts run only on `aims1.eac.edu.ph`. A test there writes real grades and attendance.
- The AIMS certificate expired on 2026-12-15. `open.js` sets `ignoreHTTPSErrors`, so AIMS pages still open.
- Before you paste, type into or blur an AIMS input, get the user's approval for that page.
- To test a paste on the real site without a save, add `page.route('**/*', (r) => r.fulfill({ status: 200, body: '' }))` before the paste. Also route `/save/i` for the full test, because a tab click blurs the last input. After the test, open the page again and make sure that the server values did not change.
- For tests that must not write data, use `npm test`. It uses the page copies in `tests/fixtures/`. To route a page to a copy, use the `page.route` pattern in `tests/paste.test.js`.
