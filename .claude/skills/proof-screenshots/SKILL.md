---
name: proof-screenshots
description: Take screenshots of the extension on AIMS as proof of testing and put them in the PR. Use for each PR that changes what the extension does on a page, and when the user asks for screenshots or proof of testing.
---

# Proof screenshots for a PR

Each PR that changes behavior on a page has screenshots as proof of testing. The repo is public, so the screenshots must not show student data.

## What to show

- The ✅ "AIMS Better Experience is ready" hint on each page, tab or period that the PR changes. This proves that the extension loaded.
- The result of the action, for example the green, red and skipped inputs after a paste.
- One screenshot for each state. Name them `<feature>-<n>-<state>.png`, for example `eaccvt-2-final-exam-pasted.png`.

## Steps

1. Open the page with the browser skill. Block the saves as that skill tells you.
2. Crop each screenshot to the element that you test, for example the grade dialog. Do not take the full page.
3. Mask all student data with the Playwright `mask` option: student numbers, names, and grades that the test did not type.

   ```js
   const rows = '#dialog tr:has(input[gtype="mc"])';
   await page.locator('#dialog').screenshot({
     path: 'docs/screenshots/<name>.png',
     mask: [
       page.locator(`${rows} td:nth-child(2)`),
       page.locator(`${rows} td:nth-child(3)`),
     ],
   });
   ```

4. Read each image with the Read tool. Make sure that no name, student number or real grade shows. Make sure that the hint shows.
5. Commit the images to `docs/screenshots/` on the PR branch and push.
6. In the PR description, add a **Proof of testing** section. Show each image with a link to the commit SHA, so the link works after the branch is deleted:

   ```md
   ![FINAL EXAM ready](https://github.com/a5dv/eds-chrome-extension/blob/<sha>/docs/screenshots/<name>.png?raw=true)
   ```

7. Below the images, list what you did not test and why.
