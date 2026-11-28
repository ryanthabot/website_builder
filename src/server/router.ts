import { BODY_LIMIT, Refusal, drain, error, json, sameOrigin, secured } from './security';
import { config } from './routes/config';
import { createDesign, getDesign, saveDesign, submitDesign } from './routes/designs';
import { PHOTO_LIMIT, deletePhoto, getPhoto, putPhoto } from './routes/photos';
import { approveDesign, postMessage } from './routes/review';

/** What a handler is given: the request, the bindings, the context (absent in a test that calls the Worker in Node), and the `:name` segments of its path. */
export type Handler = (request: Request, env: Env, ctx: ExecutionContext | undefined, params: Params) => Response | Promise<Response>;

export type Params = Record<string, string>;

export type RouteOptions = {
  /** The most bytes the body may have. A route that gives none takes no body. */
  maxBytes?: number;
};

type Route = { method: string; segments: string[]; handler: Handler; maxBytes: number; path: string };

/** Every route, in the order they were registered. */
const routes: Route[] = [];

/** Registers a handler for a method and a path, as `/api/designs/:token`. A segment that starts with `:` takes any one segment. */
export function route(method: string, path: string, handler: Handler, options: RouteOptions = {}): void {
  routes.push({ method: method.toUpperCase(), segments: path.split('/').slice(1), handler, maxBytes: options.maxBytes ?? 0, path });
}

// ---------- The routes of Appendix J that are written so far ----------

route('GET', '/api/config', config);
// Task 4.3 (J.1). The three that read JSON take a body up to the limit; `readJson` in each counts it as it is read.
route('POST', '/api/designs', createDesign, { maxBytes: BODY_LIMIT });
route('GET', '/api/designs/:token', getDesign);
route('PUT', '/api/designs/:token', saveDesign, { maxBytes: BODY_LIMIT });
route('POST', '/api/designs/:token/submit', submitDesign, { maxBytes: BODY_LIMIT });
// Task 4.4 (J.1). An upload takes a body of at most 4 MB, counted as the route reads it too.
route('PUT', '/api/designs/:token/photos/:photoId', putPhoto, { maxBytes: PHOTO_LIMIT });
route('GET', '/api/photos/:photoId/:kind', getPhoto);
route('DELETE', '/api/designs/:token/photos/:photoId', deletePhoto);
// Task 4.5 (J.1). The conversation and the approve step: the private link is their only key, and each is counted apart.
route('POST', '/api/designs/:token/messages', postMessage, { maxBytes: BODY_LIMIT });
route('POST', '/api/designs/:token/approve', approveDesign, { maxBytes: BODY_LIMIT });

// ---------- Dispatching ----------

/** The methods that change something. Each of them must come from the builder's own pages. */
const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** The route a method and a path match, and every route of that path. */
function find(method: string, path: string[]): { found?: Route; others: Route[] } {
  const others = routes.filter((one) => one.segments.length === path.length && one.segments.every((segment, at) => segment.startsWith(':') || segment === path[at]));
  return { found: others.find((one) => one.method === method), others };
}

/**
 * Answers a refusal. The body is drained first, so that the answer does not leave while a body is still arriving
 * (`drain` in security.ts).
 */
async function refuse(request: Request, response: Response): Promise<Response> {
  await drain(request);
  return response;
}

/**
 * Answers a request under `/api/`. An unknown path answers 404 as JSON, and a path that exists with another method
 * 405 with `Allow`. Then, for a method that changes something, the size of the body and the site it comes from, in
 * that order, before any handler runs. A refusal a handler throws becomes its answer, and any other failure a 500 that
 * tells the visitor nothing. Every answer carries the security headers, a HEAD answer included.
 */
export async function handle(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const method = request.method.toUpperCase();
  let path: string[] | null = new URL(request.url).pathname.split('/').slice(1);
  try {
    path = path.map(decodeURIComponent);
  } catch {
    path = null;
  }
  const { found, others } = path ? find(method === 'HEAD' ? 'GET' : method, path) : { others: [] };
  if (!found) {
    if (others.length === 0) return refuse(request, error(404, 'not-found'));
    const allowed = [...new Set(others.map((one) => one.method))].sort();
    return refuse(request, json({ ok: false, error: 'method-not-allowed', allowed }, 405, { Allow: allowed.join(', ') }));
  }
  if (STATE_CHANGING.has(method)) {
    // By the `Content-Length` the request declares, so that nothing is read to refuse it. `readJson` counts as a handler reads.
    if (Number(request.headers.get('Content-Length')) > found.maxBytes) return refuse(request, error(413, 'too-large'));
    if (!sameOrigin(request)) return refuse(request, error(403, 'cross-origin'));
  }
  const params: Params = {};
  found.segments.forEach((segment, at) => {
    if (segment.startsWith(':')) params[segment.slice(1)] = path![at]!;
  });
  try {
    const answer = await found.handler(request, env, ctx, params);
    if (!(answer instanceof Response)) throw new Error('A handler answered with something that is not a Response.');
    // What a handler left of the body is drained, so that its answer does not leave while a body is still arriving.
    await drain(request);
    if (method === 'HEAD') return secured(new Response(null, { status: answer.status, statusText: answer.statusText, headers: answer.headers }));
    return secured(answer);
  } catch (refused) {
    if (refused instanceof Refusal) return refuse(request, error(refused.status, refused.code, refused.extra, refused.headers));
    // The route's pattern, never the path: a private link's path holds its token.
    console.error(`${method} ${found.path}: a handler failed, and the visitor got 500.`, refused);
    return error(500, 'server-error');
  }
}
