// Silence Node's experimental warning for the built-in `node:sqlite` module.
// Imported first (before db.js) so the patch is in place before SQLite loads.
const orig = process.emit;
process.emit = function (name, data, ...rest) {
  if (
    name === 'warning' &&
    data &&
    data.name === 'ExperimentalWarning' &&
    /SQLite/i.test(String(data.message))
  ) {
    return false;
  }
  return orig.call(process, name, data, ...rest);
};
