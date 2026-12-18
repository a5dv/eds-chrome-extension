// Opens Chromium with the extension from this repo.
// Usage: node .claude/skills/browser/open.js [--headed] [url]
// The browser stays open until you stop this script.
// Other scripts connect with chromium.connectOverCDP('http://localhost:9222').
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../../..');
const profile =
  process.env.PROFILE_DIR ||
  path.join(os.homedir(), '.cache/eds-chrome-extension-profile');
const headed = process.argv.includes('--headed');
const url = process.argv.slice(2).find((arg) => !arg.startsWith('--'));

// Chrome makes the ID of an unpacked extension from its folder path.
const id = [
  ...crypto.createHash('sha256').update(root).digest('hex').slice(0, 32),
]
  .map((c) => String.fromCharCode(97 + parseInt(c, 16)))
  .join('');

(async () => {
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: !headed,
    viewport: null,
    // The AIMS certificate is expired.
    ignoreHTTPSErrors: true,
    args: [
      `--disable-extensions-except=${root}`,
      `--load-extension=${root}`,
      '--remote-debugging-port=9222',
    ],
  });
  // Without a handler, Playwright dismisses each dialog at once.
  // Leave dialogs to the scripts that connect over CDP.
  const keepDialogs = (p) => p.on('dialog', () => {});
  context.pages().forEach(keepDialogs);
  context.on('page', keepDialogs);
  const page = context.pages()[0] || (await context.newPage());
  if (url) await page.goto(url);
  console.log(`Extension ID: ${id}`);
  console.log(`Popup: chrome-extension://${id}/src/popup/popup.html`);
  console.log('CDP: http://localhost:9222');
  context.on('close', () => process.exit(0));
})();
