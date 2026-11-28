// Consent: nothing a tool needs runs before the visitor says yes.
// Each tool sits in the page as a script the browser will not run (type="text/plain").
// After "Accept" it becomes a real script. The choice lives in one cookie, and only a click sets it.
(function () {
  var banner = document.querySelector('[data-consent]');
  if (!banner) return;
  var read = function () {
    var match = document.cookie.match(/(?:^|;\s*)consent=(accept|reject)/);
    return match ? match[1] : '';
  };
  // Whether a tool runs in this page. A script that has run cannot be taken back, so the page loads again once one has.
  var running = false;
  var load = function () {
    Array.prototype.forEach.call(document.querySelectorAll('script[type="text/plain"][data-consent-tool]'), function (held) {
      var script = document.createElement('script');
      Array.prototype.forEach.call(held.attributes, function (attr) { script.setAttribute(attr.name, attr.value); });
      script.removeAttribute('type');
      script.removeAttribute('data-consent-tool');
      held.replaceWith(script);
    });
    running = true;
  };
  var choice = read();
  if (choice === 'accept') load();
  // The Cookie policy page keeps the banner open, and says which choice is stored.
  var always = banner.hasAttribute('data-consent-always');
  var state = banner.querySelector('[data-consent-state]');
  var say = function (stored) {
    if (!state || !stored) return;
    state.hidden = false;
    state.textContent = banner.getAttribute(stored === 'accept' ? 'data-accepted' : 'data-rejected');
  };
  say(choice);
  if (!always && !choice) banner.hidden = false;
  banner.addEventListener('click', function (event) {
    var button = event.target.closest('[data-consent-accept], [data-consent-reject]');
    if (!button) return;
    var accepted = button.hasAttribute('data-consent-accept');
    var stored = accepted ? 'accept' : 'reject';
    document.cookie = 'consent=' + stored + '; Max-Age=31536000; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');
    // The page loads again only when a tool runs in the page (#137): "accept" was stored when the page opened, or
    // "Accept" was clicked in this page. A script that has run cannot be taken back: a fresh page can only match the new
    // choice. On the Cookie policy page the banner stays open, so a later "Reject" has to take the tool back.
    if (running) { location.reload(); return; }
    // No tool runs in the page, so it stays. Each is still held: "Accept" turns each into a real script where it stands.
    if (accepted) load();
    // The banner closes, unless the page keeps it open. There it says which choice is stored.
    if (always) say(stored);
    else banner.hidden = true;
  });
})();
