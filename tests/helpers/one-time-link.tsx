import { render } from 'preact';
import { useState } from 'preact/hooks';
import { AcceptPage } from '../../src/admin/pages/AcceptPage';
import { ResetPage } from '../../src/admin/pages/ResetPage';

/**
 * The two pages of a one-time link, mounted as the route picker of `src/builder/app.tsx` mounts them
 * (tests/unit/one-time-link-address.test.tsx): the token is read from the query of the address once, and is given to
 * the page alone. That picker is not loaded here, as it draws the whole builder in.
 */
function OneTimeLink() {
  const [token] = useState((): string => new URLSearchParams(location.search).get('token') ?? '');
  return location.pathname === '/admin/reset' ? <ResetPage token={token} /> : <AcceptPage token={token} />;
}

render(<OneTimeLink />, document.getElementById('app')!);
