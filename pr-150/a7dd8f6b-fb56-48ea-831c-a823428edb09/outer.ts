// A one-off outer page for the screenshots of PR #150 (issue #148). It shows ./frame.html in a frame of a given width,
// so that the page is laid out as a viewport of that width lays it out, whatever the width of this window. The frame
// grows to the height of the page, so that no scrollbar of its own takes width from it.
//
//   index.html?state=before&w=390
const params = new URLSearchParams(location.search);
const state = params.get('state') === 'before' ? 'before' : 'after';
const width = Number(params.get('w')) || 1280;

const frame = document.createElement('iframe');
frame.title = `The shared parts, ${state}, at ${width}px`;
frame.style.width = `${width}px`;
frame.src = `./frame.html?state=${state}`;
document.getElementById('host')!.append(frame);

const tick = setInterval(() => {
  const doc = frame.contentDocument;
  if (!doc?.documentElement.dataset.ready) return;
  clearInterval(tick);
  frame.style.height = `${Math.ceil(Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight))}px`;
  document.documentElement.dataset.ready = '1';
}, 50);
