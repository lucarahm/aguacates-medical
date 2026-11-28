// Generated and vendored files are skipped here explicitly: oxfmt and oxlint already ignore them, but both
// exit non-zero when every path they are handed is ignored, which would block a commit that touches only those files.
const SKIP = ['/packages/aguacate-web/src/components/ui/', '/packages/aguacate-server/drizzle/', '/dist/', '/.turbo/', '/.vscode/'];
/** @param {string[]} files */
const keep = (files) => files.filter((f) => !SKIP.some((s) => f.includes(s)));
/** @param {string[]} files */
const q = (files) => files.map((f) => `"${f}"`).join(' ');

export default {
  /** @param {string[]} files */
  '*.{ts,tsx,js,mjs}': (files) => {
    const f = keep(files);
    return f.length ? [`oxfmt ${q(f)}`, `oxlint ${q(f)}`] : [];
  },
  /** @param {string[]} files */
  '*.{css,json,yml,yaml}': (files) => {
    const f = keep(files);
    return f.length ? [`oxfmt ${q(f)}`] : [];
  },
};
