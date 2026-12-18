// Offline tests. Each test opens an anonymized copy of an AIMS page,
// runs a content script on it and records the save requests.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
let browser;
before(async () => {
  browser = await chromium.launch();
});
after(() => browser.close());

// Serves the page copy for each request and records the save requests.
const fixtureRoute = (fixture, saves, saveUrl) => (route) => {
  const url = route.request().url();
  // The same jQuery versions as AIMS: 1.6.1 on the grading sheet page,
  // 1.9.1 on the attendance page.
  if (url.includes('/js/jquery.js')) {
    return route.fulfill({
      path: path.join(__dirname, 'fixtures/js/jquery-1.6.1.js'),
    });
  }
  if (url.includes('/js/jquery')) {
    return route.fulfill({ path: require.resolve('jquery/jquery.js') });
  }
  if (url.includes(saveUrl)) {
    saves.push(
      Object.fromEntries(new URLSearchParams(route.request().postData())),
    );
    return route.fulfill({ body: '' });
  }
  return route.fulfill({
    contentType: 'text/html',
    path: path.join(__dirname, 'fixtures', fixture),
  });
};

async function openPage(pagePath, fixture, script, saveUrl) {
  const page = await browser.newPage();
  const saves = [];
  await page.route('**/*', fixtureRoute(fixture, saves, saveUrl));
  await page.goto(`https://aims.test/eacbed/${pagePath}`);
  await page.addScriptTag({ path: path.join(root, 'src/content', script) });
  return { page, saves };
}

const paste = (page, text) =>
  page.evaluate((text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text', text);
    document.activeElement.dispatchEvent(
      new ClipboardEvent('paste', {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  }, text);

test('grade paste saves the valid grades of an Excel column', async () => {
  const { page, saves } = await openPage(
    'faculty/faculty.gradesheet.php',
    'gradesheet-entry.html',
    'gradesheet-paste.js',
    'save.grade.scompo.php',
  );
  const inputs = page.locator("input[gtype='mc']");

  // The site loads the dialog inputs with this request.
  await page.evaluate(() => $.post('../gs_2/entry.component.php'));
  await page.getByText('AIMS Better Experience is ready').waitFor();

  await inputs.first().focus();
  await paste(page, 'A\t90\r\nB\t\r\nC\t101\r\nD\tINC\r\n');
  await page.waitForTimeout(500);

  assert.deepStrictEqual(
    saves.map((s) => [s.gid, s.grade]),
    [
      ['1001', '90'],
      ['1003', 'INC'],
    ],
  );
  assert.deepStrictEqual(
    await inputs.evaluateAll((els) =>
      els.slice(0, 4).map((el) => [el.value, el.style.backgroundColor]),
    ),
    [
      ['90', 'rgb(212, 237, 218)'], // saved
      ['', 'rgb(255, 204, 213)'], // above 100: not saved
      ['INC', 'rgb(212, 237, 218)'], // saved. The blank row is ignored.
      ['', ''],
    ],
  );

  await page.keyboard.press('ArrowDown');
  assert.strictEqual(
    await inputs.nth(1).evaluate((el) => el === document.activeElement),
    true,
  );

  // Some AIMS pages (eaccvt) have their own keyup handler, as in
  // gs_2/entry.component.php. The focus must move one student, not two.
  await page.evaluate(
    (sel) =>
      $(sel).bind('keyup', function (e) {
        if (e.which == 40 || e.which == 13) {
          const i = $(sel).index(this);
          $(sel)
            .eq(i + 1)
            .focus();
        }
      }),
    "input[gtype='mc']",
  );
  await page.keyboard.press('ArrowDown');
  assert.strictEqual(
    await inputs.nth(2).evaluate((el) => el === document.activeElement),
    true,
  );
});

test('attendance paste stages the values and sync saves them', async () => {
  const { page, saves } = await openPage(
    'modules/studList.php?FCode=F000&SY=2627&Sem=A',
    'studList.html',
    'studList-accessibility.js',
    'studListtodb.php',
  );

  await page.locator('input[sno]').first().focus();
  await paste(page, '5\r\n6\r\n');
  assert.deepStrictEqual(saves, []);

  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent('aims-attendance-sync')),
  );
  await page.waitForTimeout(500);

  assert.deepStrictEqual(
    saves.map((s) => [s.adv, s.sno, s.mnth, s.atype, s.val]),
    [
      ['F000', '0000C00001', '06', 'Present', '5'],
      ['F000', '0000C00002', '06', 'Present', '6'],
    ],
  );
});

test('clear selected grades saves empty grades after the confirm', async () => {
  const { page, saves } = await openPage(
    'faculty/faculty.gradesheet.php',
    'gradesheet-entry.html',
    'gradesheet-paste.js',
    'save.grade.scompo.php',
  );
  await page.evaluate(() => $.post('../gs_2/entry.component.php'));
  await page.getByText('AIMS Better Experience is ready').waitFor();
  const boxes = page.locator('.aims-be-select');

  // Cancel in the confirm: nothing is saved.
  page.once('dialog', (d) => d.dismiss());
  await boxes.nth(0).check();
  await page.getByText('Clear selected grades').click();
  await page.waitForTimeout(300);
  assert.deepStrictEqual(saves, []);

  page.once('dialog', (d) => d.accept());
  await boxes.nth(2).check();
  await page.getByText('Clear selected grades').click();
  await page.waitForTimeout(500);
  assert.deepStrictEqual(
    saves.map((s) => [s.gid, s.grade]),
    [
      ['1001', ''],
      ['1003', ''],
    ],
  );

  await page.getByLabel('Select all').check();
  assert.strictEqual(
    await boxes.evaluateAll((els) => els.every((el) => el.checked)),
    true,
  );
});

test('clear selected students stages empty attendance for sync', async () => {
  const { page, saves } = await openPage(
    'modules/studList.php?FCode=F000&SY=2627&Sem=A',
    'studList.html',
    'studList-accessibility.js',
    'studListtodb.php',
  );
  // Student 1 has two values on the server.
  await page.evaluate(() => {
    const inputs = document.querySelectorAll("input[sno='0000C00001']");
    inputs[0].value = '10';
    inputs[1].value = '1';
  });

  await page.locator('.aims-be-select').first().check();
  await page.getByText('Clear selected students').click();
  assert.deepStrictEqual(saves, []);
  assert.deepStrictEqual(
    await page
      .locator("input[sno='0000C00001']")
      .evaluateAll((els) =>
        els.slice(0, 3).map((el) => [el.value, el.style.backgroundColor]),
      ),
    [
      ['', 'rgb(255, 243, 205)'], // staged
      ['', 'rgb(255, 243, 205)'], // staged
      ['', ''], // was empty: not staged
    ],
  );

  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent('aims-attendance-sync')),
  );
  await page.waitForTimeout(500);
  assert.deepStrictEqual(
    saves.map((s) => [s.sno, s.mnth, s.atype, s.val]),
    [
      ['0000C00001', '06', 'Present', ''],
      ['0000C00001', '06', 'Tardy', ''],
    ],
  );
});

// Loads the real extension, so manifest.json (matches, world, run_at) is
// tested too. The AIMS URLs get the page copies.
test('the extension runs on the grade and attendance pages of all school folders', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`],
  });
  try {
    for (const site of ['eacbed', 'eaccvt']) {
      const grades = await context.newPage();
      await grades.route(
        '**/*',
        fixtureRoute('gradesheet-entry.html', [], 'save.grade.scompo.php'),
      );
      await grades.goto(
        `https://aims1.eac.edu.ph/${site}/faculty/faculty.gradesheet.php`,
      );
      await grades.evaluate(() => $.post('../gs_2/entry.component.php'));
      await grades.getByText('AIMS Better Experience is ready').waitFor();
      assert.ok(await grades.getByText('Clear selected grades').isVisible());

      const attendance = await context.newPage();
      await attendance.route(
        '**/*',
        fixtureRoute('studList.html', [], 'studListtodb.php'),
      );
      await attendance.goto(
        `https://aims1.eac.edu.ph/${site}/modules/studList.php?FCode=F000&SY=2627&Sem=A`,
      );
      await attendance.getByText('Clear selected students').waitFor();
    }
  } finally {
    await context.close();
  }
});
