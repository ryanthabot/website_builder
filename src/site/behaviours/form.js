// The inquiry form: check the fields, send once, and tell the truth about what happened.
{
  const form = document.querySelector('form[data-inquiry]');
  if (form) {
    const note = form.querySelector('[data-form-note]');
    const button = form.querySelector('button[type="submit"]');
    const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    const say = (text) => { if (note) note.textContent = text; };

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      if (local) {
        say('The form does not send from a local preview. It works on the live site.');
        return;
      }

      const data = {};
      for (const field of form.elements) {
        if (!field.name || field.disabled || ['submit', 'button', 'reset', 'file', 'hidden'].includes(field.type)) continue;
        if (field.type === 'checkbox' || field.type === 'radio') {
          if (field.checked) data[field.name] = field.value;
        } else {
          data[field.name] = field.value;
        }
      }
      const lines = Object.entries(data).map(([key, value]) => key + ': ' + value).join('\n');
      const mailto = 'mailto:' + encodeURIComponent(form.dataset.email || '') +
        '?subject=' + encodeURIComponent('Message from ' + (data.name || 'the website')) +
        '&body=' + encodeURIComponent(lines);

      // A call is offered only when the business gave a phone number. The form carries it, or nothing.
      const phone = form.dataset.phone;
      const fallback = () => {
        say('Sending failed just now, so we opened your email program with the message filled in.' + (phone ? ' You can also call us on ' + phone + '.' : ''));
        if (button) button.disabled = false;
        location.href = mailto;
      };

      if (button) {
        button.disabled = true;
      }
      try {
        const response = await fetch(form.getAttribute('action') || '/api/inquiry', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(data),
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result || result.ok !== true) {
          fallback();
          return;
        }
        const done = document.createElement('div');
        done.setAttribute('data-form-success', '');
        done.setAttribute('role', 'status');
        done.setAttribute('tabindex', '-1');
        const title = document.createElement('p');
        title.className = 'ui-form-success-title';
        title.textContent = 'Request received';
        const line = document.createElement('p');
        line.textContent = form.dataset.successText || 'Thanks. We have your request.';
        done.append(title, line);
        if (result.copySent) {
          const copy = document.createElement('p');
          copy.textContent = 'We emailed a copy of your request to ' + (data.email || '') + '.';
          done.append(copy);
        }
        form.replaceWith(done);
        done.focus();
      } catch {
        fallback();
      }
    });
  }
}
