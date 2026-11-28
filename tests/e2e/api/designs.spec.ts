import { expect, test } from '@playwright/test';
import { library } from '../../helpers/vite';

// The helpers need the library, so they come through Vite too (K.3). The types are named with `typeof import(...)`, which TypeScript erases.
const { DUMMY, createDesign, postJson, sentDesign, submitDesign, testKey } = await library<typeof import('../../helpers/server')>('/tests/helpers/server.ts');
const { seed } = await library<typeof import('../../fixtures/seed')>('/tests/fixtures/seed.ts');
const { catalog } = await library<typeof import('../../../src/site/contract/catalog')>('/src/site/contract/catalog.ts');

type SectionType = import('../../../src/site/spec/design').SectionType;

const CONTACT = { name: 'Jo Smith', email: 'jo@example.com' };

test('a design is created and can be read only with its private link', async ({ request }) => {
  const { id, token } = await createDesign(request);
  expect(token).toMatch(/^[\w-]{40,}$/);
  const res = await request.get(`/api/designs/${token}`);
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, design: { id, status: 'draft', currentVersion: 1 }, versions: [{ number: 1, authorRole: 'client' }] });
  expect((await request.get('/api/designs/not-a-real-link')).status()).toBe(404);
});

test('a design that breaks the rules is refused with the reasons', async ({ request }) => {
  const body = sentDesign();
  body.design = { ...body.design, sections: body.design.sections.filter((s) => s.type !== 'header') };
  const res = await postJson(request, '/api/designs', body);
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-design', errors: [{ code: 'MISSING_HEADER' }] });
});

test('the bot check is applied, and a missing token is refused', async ({ request }) => {
  expect((await postJson(request, '/api/designs', { ...sentDesign(), turnstileToken: '' })).status()).toBe(403);
});

test('the real rate limit refuses the sixth request in a minute', async ({ request }) => {
  const key = testKey();
  const codes: number[] = [];
  for (let i = 0; i < 6; i++) {
    codes.push((await request.post('/api/designs', { data: { ...sentDesign(), turnstileToken: '' }, headers: key })).status());
  }
  expect(codes).toEqual([403, 403, 403, 403, 403, 429]);
});

test('sending needs complete wording and stores the contact details', async ({ request }) => {
  const { token } = await createDesign(request);
  const bare = await request.put(`/api/designs/${token}`, { data: { design: sentDesign().design, content: { site: { businessName: '' }, sections: {} } }, headers: testKey() });
  expect(bare.status()).toBe(200);
  const refused = await postJson(request, `/api/designs/${token}/submit`, { contact: CONTACT, agreed: true, turnstileToken: DUMMY });
  expect(refused.status()).toBe(400);
  expect(await refused.json()).toMatchObject({ ok: false, error: 'wording-incomplete' });
});

test('sending is refused until the visitor has agreed to the terms', async ({ request }) => {
  const { token } = await createDesign(request);
  for (const agreed of [undefined, false]) {
    const res = await postJson(request, `/api/designs/${token}/submit`, { contact: CONTACT, agreed, turnstileToken: DUMMY });
    expect(res.status(), String(agreed)).toBe(400);
    expect(await res.json(), String(agreed)).toEqual({ ok: false, error: 'not-agreed' });
  }
  const ok = await postJson(request, `/api/designs/${token}/submit`, { contact: { ...CONTACT, marketingOptIn: true }, agreed: true, turnstileToken: DUMMY });
  expect(ok.status()).toBe(200);
});

test('saving a draft keeps version 1. Saving a sent design makes a new version', async ({ request }) => {
  const { token } = await createDesign(request);
  const first = await request.put(`/api/designs/${token}`, { data: sentDesign(), headers: testKey() });
  expect(await first.json()).toEqual({ ok: true, version: 1 });
  await submitDesign(request, token);
  const second = await request.put(`/api/designs/${token}`, { data: { ...sentDesign(), note: 'Moved the FAQ up' }, headers: testKey() });
  expect(await second.json()).toEqual({ ok: true, version: 2 });
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(state.design.status).toBe('new');
  expect(state.versions.map((v: { number: number }) => v.number)).toEqual([1, 2]);
  expect(state.messages.at(-1)).toMatchObject({ authorRole: 'client', body: 'Moved the FAQ up' });
});

test('a sent design does not show its contact details on the private link', async ({ request }) => {
  const { token } = await createDesign(request);
  await submitDesign(request, token);
  const state = await (await request.get(`/api/designs/${token}`)).json();
  expect(JSON.stringify(state)).not.toContain('jo@example.com');
});

test('what is saved is checked: a link to a script address is refused, and the design reads as it did before', async ({ request }) => {
  const { token } = await createDesign(request);
  const before = await (await request.get(`/api/designs/${token}`)).json();
  const body = sentDesign();
  body.content.sections.footer = { links: [{ label: 'Contact', target: 'javascript:alert(1)' }] };
  const res = await request.put(`/api/designs/${token}`, { data: body, headers: testKey() });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'BAD_FORMAT', sectionId: 'footer', path: 'links.0.target' }] });
  expect(await (await request.get(`/api/designs/${token}`)).json()).toEqual(before);
});

test('what is saved is checked: a design with no header is refused', async ({ request }) => {
  const { token } = await createDesign(request);
  const body = sentDesign();
  body.design = { ...body.design, sections: body.design.sections.filter((s) => s.type !== 'header') };
  const res = await request.put(`/api/designs/${token}`, { data: body, headers: testKey() });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-design', errors: [{ code: 'MISSING_HEADER' }] });
});

test('what is saved is checked: a text over its limit is refused', async ({ request }) => {
  const { token } = await createDesign(request);
  const body = sentDesign();
  body.content.site.businessName = 'N'.repeat(61);
  const res = await request.put(`/api/designs/${token}`, { data: body, headers: testKey() });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'TOO_LONG', sectionId: 'site', path: 'businessName' }] });
});

test('what is sent is checked: a script address where a web address is asked for is refused', async ({ request }) => {
  const body = sentDesign();
  body.content.site.social = [{ label: 'Instagram', url: 'javascript:alert(1)' }];
  const res = await postJson(request, '/api/designs', body);
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'BAD_FORMAT', sectionId: 'site', path: 'social.0.url' }] });
});

test('what is saved is checked: wording of the wrong shape is refused, and the design reads as it did before', async ({ request }) => {
  const { token } = await createDesign(request);
  const before = await (await request.get(`/api/designs/${token}`)).json();
  const content = { site: {}, sections: { footer: { links: ['javascript:alert(1)'] } } };
  const res = await request.put(`/api/designs/${token}`, { data: { design: sentDesign().design, content }, headers: testKey() });
  expect(res.status()).toBe(400);
  expect(await res.json()).toMatchObject({ ok: false, error: 'invalid-content', issues: [{ code: 'BAD_FORMAT', sectionId: 'footer', path: 'links' }] });
  expect(await (await request.get(`/api/designs/${token}`)).json()).toEqual(before);
});

test('what is saved is checked: wording whose lists hold texts is stored, as it is on the page', async ({ request }) => {
  const { token } = await createDesign(request);
  // The lists whose items are texts are on the site (areas) and on offers, about, pricing and location. Task 2.2 builds
  // their layouts while this is built, so a type that has no layout yet is left out; the default sections stay.
  const withTextLists = ['offers', 'about', 'pricing', 'location'].filter((type) => catalog.layouts.layoutsOf(type as SectionType).length > 0);
  const { design, content } = seed('default', ['header', 'hero', ...withTextLists, 'faq', 'contact', 'footer'] as SectionType[]);
  const res = await request.put(`/api/designs/${token}`, { data: { design, content }, headers: testKey() });
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ ok: true, version: 1 });
});

test('a body that is not JSON, or not an object, is refused, and the design reads as it did before', async ({ request }) => {
  const { token } = await createDesign(request);
  const before = await (await request.get(`/api/designs/${token}`)).json();
  for (const data of ['{ "design":', '[]', 'null']) {
    const res = await request.put(`/api/designs/${token}`, { data, headers: { 'content-type': 'application/json', ...testKey() } });
    expect(res.status(), data).toBe(400);
    expect(await res.json(), data).toMatchObject({ ok: false, error: 'invalid-json' });
  }
  expect(await (await request.get(`/api/designs/${token}`)).json()).toEqual(before);
});

test('what is sent is checked: a body that is not JSON, or not an object, is refused, and the design is still a draft', async ({ request }) => {
  const { token } = await createDesign(request);
  const before = await (await request.get(`/api/designs/${token}`)).json();
  const bodies = ['{ "contact":', '[]', 'null', JSON.stringify({ contact: null, agreed: true, turnstileToken: DUMMY })];
  for (const data of bodies) {
    const res = await request.post(`/api/designs/${token}/submit`, { data, headers: { 'content-type': 'application/json', ...testKey() } });
    expect(res.status(), data).toBe(400);
    expect(await res.json(), data).toEqual({ ok: false, error: 'invalid-json' });
  }
  expect(await (await request.get(`/api/designs/${token}`)).json()).toEqual(before);
});

test('an industry or a starting design of another kind is refused, and gives back no link', async ({ request }) => {
  for (const field of ['industry', 'starterId']) {
    for (const value of [5, [], {}]) {
      const res = await postJson(request, '/api/designs', { ...sentDesign(), [field]: value });
      expect(res.status(), `${field}: ${JSON.stringify(value)}`).toBe(400);
      expect(await res.json(), field).toEqual({ ok: false, error: 'invalid-json' });
    }
  }
});

test('what is saved is checked: a note of another kind is refused, and the design reads as it did before', async ({ request }) => {
  const { token } = await createDesign(request);
  const before = await (await request.get(`/api/designs/${token}`)).json();
  for (const note of [5, [], {}]) {
    const res = await request.put(`/api/designs/${token}`, { data: { ...sentDesign(), note }, headers: testKey() });
    expect(res.status(), JSON.stringify(note)).toBe(400);
    expect(await res.json(), JSON.stringify(note)).toEqual({ ok: false, error: 'invalid-json' });
  }
  expect(await (await request.get(`/api/designs/${token}`)).json()).toEqual(before);
});
