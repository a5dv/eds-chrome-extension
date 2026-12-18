(function () {
  // The grade inputs of the period dialog (Grading Sheet > section > period).
  const GRADE_INPUT = "input[gtype='mc']";
  // The site accepts these non-numeric grades.
  const LETTER_GRADES = ['INC', 'O', 'VS', 'S', 'FS', 'DE'];

  const isValidGrade = (val) =>
    LETTER_GRADES.includes(val) ||
    (/^\d+(\.\d+)?$/.test(val) && Number(val) <= 100);

  // --- 1. PASTE A COLUMN FROM EXCEL ---
  // Value 1 goes to the focused student. The next values go to the students below.
  // Blank rows are ignored. In Excel they are divider rows (MALE / FEMALE).
  const handlePaste = async (e) => {
    const active = document.activeElement;
    if (!active.matches(GRADE_INPUT)) return;

    e.preventDefault();
    // If the copy has more than one column, the grade is the last column.
    const values = e.clipboardData
      .getData('text')
      .split(/\r?\n/)
      .map((row) => row.split('\t').pop().trim())
      .filter((val) => val !== '');
    const inputs = Array.from(document.querySelectorAll(GRADE_INPUT));
    const start = inputs.indexOf(active);

    for (let i = 0; i < values.length; i++) {
      const input = inputs[start + i];
      if (!input) break;
      if (input.readOnly) continue;

      const val = values[i];

      if (!isValidGrade(val)) {
        input.style.backgroundColor = '#ffccd5'; // Error Red
        continue;
      }

      await saveGrade(input, val);
    }
  };

  const saveGrade = async (input, val) => {
    input.style.backgroundColor = '#fff3cd'; // Saving Yellow
    // The blur handler of the site saves the grade. An empty value clears it.
    $(input).val(val).triggerHandler('blur');

    // Throttle: 100ms delay keeps the PHP server stable
    await new Promise((r) => setTimeout(r, 100));
  };

  // --- 2. CLEAR SELECTED GRADES ---
  // The checkboxes are in the first cell of each row. In the grade cell they
  // would break the arrow keys of AIMS, which focus the first input of a cell.
  const addClearControls = () => {
    const inputs = $(GRADE_INPUT)
      .not('[readonly]')
      .filter(
        (i, input) => !$(input).closest('tr').find('.aims-be-select').length,
      );
    if (inputs.length === 0) return;
    inputs.each((i, input) => {
      $(input)
        .closest('tr')
        .children()
        .first()
        .prepend('<input type="checkbox" class="aims-be-select">');
    });
    inputs
      .first()
      .closest('table')
      .before(
        '<p style="background:#d4edda;padding:6px;margin:0 0 6px">' +
          '✅ AIMS Better Experience is ready. Click the first grade and ' +
          'press Ctrl+V to paste a column from Excel.<br>' +
          '<label><input type="checkbox" class="aims-be-select-all"> Select all</label> ' +
          '<button type="button" class="aims-be-clear">Clear selected grades</button></p>',
      );
  };

  // Each dialog tab has its own hint line and table.
  const selectBoxes = (el) =>
    $(el).closest('p').next('table').find('.aims-be-select');

  // The grading sheet page has jQuery 1.6, which has no .on().
  document.addEventListener('change', (e) => {
    if (!e.target.matches('.aims-be-select-all')) return;
    selectBoxes(e.target).prop('checked', e.target.checked);
  });

  document.addEventListener('click', async (e) => {
    if (!e.target.matches('.aims-be-clear')) return;
    const inputs = selectBoxes(e.target)
      .filter(':checked')
      .map((i, box) => $(box).closest('tr').find(GRADE_INPUT)[0])
      .get();
    if (inputs.length === 0) return;
    if (!confirm(`Clear ${inputs.length} grades? AIMS saves this at once.`)) {
      return;
    }
    for (const input of inputs) await saveGrade(input, '');
  });

  // --- 3. READY HINT AND SAVE RESULT ---
  $(document).ajaxComplete((e, xhr, settings) => {
    // The period dialog loaded its inputs.
    if (settings.url.includes('entry.component.php')) {
      addClearControls();
      return;
    }
    if (!settings.url.includes('save.grade.scompo.php')) return;

    const gid = new URLSearchParams(settings.data).get('gid');
    const input = document.querySelector(`${GRADE_INPUT}[gid="${gid}"]`);
    if (input) {
      input.style.backgroundColor = xhr.status === 200 ? '#d4edda' : '#ffccd5';
    }
  });

  // --- 4. NAVIGATION ---
  const handleNavigation = (e) => {
    const active = document.activeElement;
    if (!active.matches(GRADE_INPUT)) return;
    if (!['ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) return;
    // Some AIMS pages move the focus on keyup. Do not move it a second time.
    if ($._data(active, 'events')?.keyup) return;

    const inputs = Array.from(document.querySelectorAll(GRADE_INPUT));
    const index = inputs.indexOf(active);
    const target = inputs[e.key === 'ArrowUp' ? index - 1 : index + 1];

    if (target) {
      e.preventDefault();
      target.focus();
      target.select();
    }
  };

  document.addEventListener('paste', handlePaste);
  document.addEventListener('keydown', handleNavigation);
})();
