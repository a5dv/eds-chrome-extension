# AIMS Better Experience Chrome Extension

A Manifest V3 extension for the AIMS faculty portal (`aims1.eac.edu.ph`).
It makes data entry faster. It has no backend and no build step.

## Features

| Page                                | Script                                                                    | Function                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| All AIMS pages                      | `src/content/init-config.js`, `src/content/disable-window-open.js`        | Permits right-click and copy. Opens popup windows as tabs.                                                                                   |
| Grading Sheet, period dialog        | `src/content/gradesheet-paste.js`                                         | Pastes a grade column from Excel. Arrow keys and Enter move between students. Clears the selected grades.                                    |
| Attendance (`modules/studList.php`) | `src/content/studList-accessibility.js`, `src/content/studList-bridge.js` | Pastes attendance values. Clears the attendance of the selected students. The popup has the paste direction and the **Sync Changes** button. |

## Development

1. Run `npm install`.
2. Run `npx playwright install chromium` one time.
3. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the repo folder.
4. After a code change, click the reload icon on the extension card. Then reload the AIMS tab.

`npm run dev` is an alternative to steps 3 and 4. It opens Chrome with the extension and reloads the extension when a file changes.

| Command        | Function                                              |
| -------------- | ----------------------------------------------------- |
| `npm test`     | Runs the offline tests.                               |
| `npm run lint` | Runs ESLint and the Prettier check.                   |
| `npm run dev`  | Opens Chrome with the extension and automatic reload. |
| `./build.sh`   | Makes the zip for distribution.                       |

GitHub Actions runs `npm run lint` and `npm test` on each pull request and on each push to `main` (`.github/workflows/ci.yml`).

### Tests

The tests do not connect to AIMS and cannot write data.
`tests/fixtures/` has copies of AIMS pages with the student data removed.
Each test opens a copy in Chromium, runs a content script on it and records the save requests.
The tests use the same jQuery versions as AIMS: 1.6.1 (`tests/fixtures/js/`) on the grading sheet page and 1.9.1 on the attendance page.
One test loads the real extension on `eacbed` and `eaccvt` URLs. It checks the `matches`, `world` and `run_at` values in `manifest.json`.

To add a page:

1. Save the HTML of the page into `tests/fixtures/`.
2. Replace the names, the student numbers and the faculty code.
3. Add a test to `tests/paste.test.js`.

### Manifests

There is one manifest. Development and production use the same file, so you test what you ship.

Content scripts that use the jQuery of the page must have `"world": "MAIN"`.
A `MAIN` script cannot use `chrome.*`. `studList-bridge.js` shows how to relay storage and messages with `CustomEvent`.

## Test before you send an update

Do all steps in sequence. Stop if a step fails.

### 1. Automated checks

1. Run `npm run lint`.
2. Run `npm test`.

### 2. Manual test in Chrome

The automated tests use page copies. Only this manual test proves that the real site accepts the saves.

1. Open `chrome://extensions` and click the reload icon on the extension card.
2. Make sure that the card shows no **Errors** button.
3. Log in to AIMS.

Grade paste:

1. Open **Grading Sheet**, select a period and click **Search**.
2. Click a section. Then click the period column header.
3. Make sure that the green hint line of the extension is above the student list.
4. Copy three grades from an Excel column.
5. Click the grade input of the first student and press Ctrl+V.
6. Make sure that the three inputs become green.
7. Close the dialog and open the section again. Make sure that the three grades are there.
8. Paste a column that has a blank row. Make sure that no student is skipped.
9. Paste a column that has the value `101`. Make sure that this input becomes red and stays empty.
10. Press Arrow Down, Arrow Up and Enter. Make sure that the focus moves between students.

Attendance paste:

1. Open **Class List** and click **Enter Attendance**.
2. Copy two values from Excel, click an input and press Ctrl+V.
3. Make sure that the inputs become yellow.
4. Open the extension popup and click **Sync Changes**.
5. Make sure that the inputs become green.
6. Reload the page. Make sure that the two values are there.

All pages:

1. Right-click on a page. Make sure that the menu opens.
2. Click a link that opens a popup window. Make sure that it opens as a tab.

Use a sheet that is not finalized. Correct the test values after the test.

### 3. Package

1. Increase `version` in `manifest.json`. The Chrome Web Store refuses a version that it already has.
2. Run `./build.sh`.
3. Load the zip content one time with **Load unpacked** to make sure that the package starts.
4. Upload the zip, or use the **Publish** workflow.

### 4. Publish with GitHub Actions

`.github/workflows/publish.yml` makes the zip and submits it to the Chrome Web Store for review.

1. Do the manual test. A merge that changes the version publishes it.
2. Merge the version change to `main`.
3. Open the **Actions** tab and make sure that the **Publish** run is green.

After the upload, the workflow creates the tag `v<version>`. If that tag exists, the workflow publishes nothing. If the upload fails, the workflow creates no tag. Fix the cause and start the workflow again from the **Actions** tab with **Run workflow**.

#### One-time setup of the secrets

1. Open [Google Cloud Console](https://console.cloud.google.com/) with the Google account that owns the extension. Make a project.
2. Enable the **Chrome Web Store API**.
3. Configure the **OAuth consent screen** with the type **External**. Set the publishing status to **In production**. In **Testing**, the refresh token expires after 7 days.
4. Make an **OAuth client ID** with the type **Web application**. Add `https://developers.google.com/oauthplayground` as an authorized redirect URI.
5. Open the [OAuth Playground](https://developers.google.com/oauthplayground). Click the gear icon, select **Use your own OAuth credentials** and enter the client ID and the client secret.
6. In step 1, enter the scope `https://www.googleapis.com/auth/chromewebstore` and click **Authorize APIs**. Log in with the owner account.
7. In step 2, click **Exchange authorization code for tokens**. Copy the refresh token.
8. In the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole), copy the extension ID and the publisher ID.
9. In the GitHub repo, open **Settings > Secrets and variables > Actions**. Add these secrets: `EXTENSION_ID`, `PUBLISHER_ID`, `CLIENT_ID`, `CLIENT_SECRET`, `REFRESH_TOKEN`.

Pull requests from forks cannot read the secrets.

## How AIMS works

All paths are below a school folder, such as `https://aims1.eac.edu.ph/eacbed/` or `https://aims1.eac.edu.ph/eaccvt/`. The extension runs in all school folders. Only `eacbed` has the attendance page. The pages use jQuery and PHP endpoints that return HTML. The grading sheet page has jQuery 1.6.1, which has no `.on()`. The offline tests use jQuery 1.9.1.

### Login

- Page: `faculty/`
- Request: `POST process/new.validate.php` with `usertype`, `username`, `password` and `_token`.
- The page encrypts `usertype`, `username` and `password` with GibberishAES (AES-256-CBC, OpenSSL format). The key is in the inline script of the page.
- The session is a `PHPSESSID` cookie.

### Grading Sheet (`faculty/faculty.gradesheet.php`)

The page loads each step into `#content` with a `POST` request.

| Step                         | Site function                 | Endpoint                           |
| ---------------------------- | ----------------------------- | ---------------------------------- |
| Search                       | `loadgradingsheet_config()`   | `gs_2/gradingsheet.config.fac.php` |
| Click a section              | `displaygradingsheet(...)`    | `gs_2/gradingsheet.display.php`    |
| Click a period column header | `doviewcomponents(periodId)`  | `gs_2/componententry.list.php`     |
| The dialog loads its inputs  | `displaycomponentdetails("")` | `gs_2/entry.component.php`         |

- The dialog has one `input[gtype='mc']` for each student. The `gid` attribute identifies the grade record.
- The students are in the sequence MALE, then FEMALE.
- The `blur` handler of the input saves the grade: `POST gs_2/save.grade.scompo.php` with `job=main`, `pid`, `gid`, `cid`, `grade`, `deptType`.
- The handler accepts numbers from 0 to 100 and the values `INC`, `O`, `VS`, `S`, `FS`, `DE`.
- A value above 100 makes the handler show an alert and save an empty grade.
- An empty input saves an empty grade when it loses focus.
- Inputs are `readonly` after the teacher finalizes the sheet.

### Attendance (`modules/studList.php?FCode=&SY=&Sem=`)

- Open it from Class List with the **Enter Attendance** button.
- Each student has one `Present` input and one `Tardy` input for each month.
- Input attributes: `sno`, `month_key`, `atype`, `maxmonth`, `name`.
- The `blur` handler of the input saves the value: `POST process/studListtodb.php` with `adv`, `sy`, `sem`, `val`, `mnth`, `sno`, `name`, `atype`.
- The extension removes this handler and saves the staged inputs when the user clicks **Sync Changes**.

### Devtools block

Each page loads `js/disable-devtool/disable-devtool.min.js`. That script closes the page when the Chrome devtools are open.

- `src/rules.json` blocks the script with `declarativeNetRequest`. This lets you inspect the HTML of the pages.
- `init-config.js` defines a mock `window.DisableDevtool` for page code that uses it.
