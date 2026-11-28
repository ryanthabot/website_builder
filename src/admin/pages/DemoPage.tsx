// The demo page (Task 4.10): `/admin/designs/:id/demo?v=N`, the design as a visitor sees it, filling the window.
//
// It stands behind the session check of the shell (`loggedInAdmin`, the same call) and draws nothing of a design
// before that answers: for nobody, it is the login page's. It has no bar of the panel, so the frame is as wide as
// the window. The id in the address is text: it is sent as the route's parameter and shown nowhere.
import { useEffect, useState } from 'preact/hooks';
import { photoUrl as storedPhoto } from '../../shared/api';
import { PreviewFrame } from '../../shared/preview/PreviewFrame';
import { DEVICE_WIDTHS } from '../../builder/controls/DeviceToggle';
import type { Device } from '../../builder/state';
import { getAdminDesign, type AdminDesign } from '../api';
import { loggedInAdmin } from '../auth/client';
import { designPage } from '../InboxTable';
import { nameOf } from '../SummaryPanel';
import { signInAgain, TOOL_CSS } from './DashboardPage';
import { panelFailure, SIZES_CSS, SizePicker } from './DesignPage';

export function DemoPage({ id, version }: { id: string; version?: number }) {
  const [me, setMe] = useState(false);
  const [state, setState] = useState<AdminDesign | undefined>(undefined);
  const [notice, setNotice] = useState('');
  const [size, setSize] = useState<Device>('desktop');

  useEffect(() => {
    void loggedInAdmin().then((admin) => {
      if (admin) setMe(true);
      else location.replace('/admin/login');
    });
  }, []);
  useEffect(() => {
    if (!me) return;
    getAdminDesign(id, version).then(setState, (error: unknown) => {
      if (!signInAgain(error)) setNotice(panelFailure(error, 'this design'));
    });
  }, [me, id, version]);

  return (
    <div class="a-full">
      <style>{`${TOOL_CSS}${SIZES_CSS}${DEMO_CSS}`}</style>
      {me && state ? (
        <>
          <header class="a-full-bar">
            <a class="a-back" href={designPage(id)}>
              Back to the design
            </a>
            <h1 class="a-full-title">{nameOf(state)}</h1>
            <SizePicker size={size} onSize={setSize} />
          </header>
          <div class="a-canvas-full">
            <PreviewFrame design={state.current.design} content={state.current.content} mode="view" width={DEVICE_WIDTHS[size]} photoUrl={(photoId) => storedPhoto(photoId, 'master')} />
          </div>
        </>
      ) : (
        <div class="a-full-wait">
          <p class="a-lede" role="status">
            {me ? notice || 'We are opening this design…' : 'We are checking your session…'}
          </p>
          {me ? (
            <p>
              <a class="ui-btn ui-btn-secondary" href="/admin">
                Back to the inbox
              </a>
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** The styles of the demo page. Tokens only, as everywhere. The frame is exactly as wide as the window at "Desktop". */
const DEMO_CSS = `
.a-full{display:grid;grid-template-rows:auto minmax(0,1fr);height:100dvh}
.a-full-bar{display:flex;flex-wrap:wrap;align-items:center;gap:.3rem var(--space-gap);min-height:var(--tap-min);padding-block:.3rem;padding-inline:var(--gutter);border-block-end:var(--border-w) var(--border-style) var(--line);background:var(--surface)}
.a-full-title{margin:0;margin-inline-end:auto;font-size:var(--text-base)}
.a-back{display:inline-flex;align-items:center;min-height:var(--tap-min);margin-inline-start:calc(-1 * .5rem);padding-inline:.5rem;color:var(--action-text);font-weight:var(--weight-medium);text-decoration:underline;text-underline-offset:.2em}
.a-canvas-full{display:flex;justify-content:center;min-height:0;overflow:hidden;background:var(--bg)}
.a-canvas-full > iframe{display:block;height:100%;border:0;background:var(--surface)}
.a-canvas-full > iframe:not([style*="100%"]){box-shadow:var(--shadow-md)}
.a-full-wait{margin:auto;padding:var(--space-gap) var(--gutter);display:grid;gap:.6rem;justify-items:start}
.a-full-wait p{margin:0}
`;
