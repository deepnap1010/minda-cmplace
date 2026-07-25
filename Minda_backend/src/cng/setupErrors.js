// Minda_backend/src/cng/setupErrors.js
// Turns "this table/column was never created" into something the person reading
// it can act on.
//
// The CNG module's newer features each add a table or column through a script in
// package.json. Between deploying code and running those scripts, a write lands
// on a missing object and the driver says `Invalid object name 'cng_setting'` —
// which tells an admin nothing. This maps the object the driver named back to
// the exact command that creates it, so the message carries its own fix.
//
// Deliberately keyed by object name rather than by call site: a generic "run the
// setup" hint attached to whichever service happened to throw would name the
// WRONG command as soon as two features are missing at once, and sending someone
// to re-run a migration that isn't the problem is worse than saying nothing.

const SETUP_BY_OBJECT = {
  cng_operator_line: 'npm run cng:line-setup',
  cng_setting: 'npm run cng:setting-setup',
  cng_blade_change: 'npm run cng:blade-setup',
  cng_checklist_template: 'npm run cng:checklist-template-setup',
  cng_checklist_stage_form: 'npm run cng:checklist-template-setup',
  material_sizes: 'npm run cng:material-setup',
};

const MISSING_OBJECT = /invalid object name '([^']+)'|no such table:?\s*(\S+)|relation "([^"]+)" does not exist/i;
const MISSING_COLUMN = /invalid column name '([^']+)'|unknown column '([^']+)'/i;
// An older build of the checklist feature keyed forms by stage_no. If that table
// survives, inserts fail on a column that no longer exists — and re-running the
// migration will NOT fix it, because sync() never alters an existing table. That
// needs its own instruction, not the setup hint.
const STALE_SCHEMA = /cannot insert the value null into column '(stage_no)'/i;

const objectIn = (msg) => {
  const m = MISSING_OBJECT.exec(msg) || MISSING_COLUMN.exec(msg);
  if (!m) return null;
  const raw = (m[1] || m[2] || m[3] || '').trim();
  // SQL Server may report dbo.cng_setting, or a column as table.column.
  return raw.split('.').pop().toLowerCase();
};

// Is this error "the schema isn't set up", as opposed to a real failure?
export const isSetupError = (e) => {
  const msg = e?.message || '';
  if (STALE_SCHEMA.test(msg)) return true;
  const obj = objectIn(msg);
  return !!(obj && SETUP_BY_OBJECT[obj]);
};

// The message to show instead of the driver's. Falls back to naming the object
// when it isn't one we know — still more useful than the raw error, and it never
// invents a command that wouldn't help.
export const setupMessage = (e) => {
  const msg = e?.message || '';
  if (STALE_SCHEMA.test(msg)) {
    return (
      'The checklist form tables are from an older version of this feature. ' +
      'Re-running the setup will not fix them — drop them first: ' +
      'DROP TABLE cng_checklist_stage_form; DROP TABLE cng_checklist_template; ' +
      'then run: npm run cng:checklist-template-setup'
    );
  }
  const obj = objectIn(msg);
  const cmd = obj ? SETUP_BY_OBJECT[obj] : null;
  if (cmd) return `This feature isn't set up on the server yet. Run: ${cmd}`;
  return obj
    ? `The database is missing "${obj}". Run the CNG setup on the server: npm run cng:setup`
    : 'The database schema is out of date. Run the CNG setup on the server: npm run cng:setup';
};