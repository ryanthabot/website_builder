// Loaded with NODE_OPTIONS=--require by every node process of a run: the runner of Playwright, each of its workers, and
// the dev server. Each one appends to TAP_FILE what it writes to stderr that names a WebSocket server error. A worker
// of Playwright hands its stderr to its runner, which writes it, so the line is the runner's.
const fs = require('node:fs');

const file = process.env.TAP_FILE;
if (file) {
  const write = process.stderr.write.bind(process.stderr);
  process.stderr.write = (chunk, ...rest) => {
    if (typeof chunk === 'string' && chunk.includes('WebSocket server error')) {
      try {
        fs.appendFileSync(file, `[pid ${process.pid}] ${chunk}`);
      } catch {
        // A report is best effort: never break the run over it.
      }
    }
    return write(chunk, ...rest);
  };
}
