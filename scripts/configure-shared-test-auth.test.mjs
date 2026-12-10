import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { configureSharing, sharingPatch, devOrigin, uatOrigin, testProject } from './configure-shared-test-auth.mjs';

const templates = {
  mailer_templates_confirmation_content: await readFile(new URL('../docs/email-templates/confirm-signup-shared-test.html', import.meta.url), 'utf8'),
  mailer_templates_recovery_content: await readFile(new URL('../docs/email-templates/reset-password-shared-test.html', import.meta.url), 'utf8'),
};
const current = { site_url: devOrigin, uri_allow_list: devOrigin + '/auth/callback**', smtp_host: 'unchanged.example', mailer_autoconfirm: false, password_min_length: 12, external_google_enabled: false };

test('sharing updates only test redirects/templates, preserves existing entries and is idempotent', () => {
  const patch = sharingPatch(current, templates);
  assert.deepEqual(Object.keys(patch).sort(), ['uri_allow_list', ...Object.keys(templates)].sort());
  for (const origin of [devOrigin, uatOrigin]) assert.ok(patch.uri_allow_list.includes(origin + '/auth/callback?state=*'));
  assert.ok(patch.uri_allow_list.includes(current.uri_allow_list));
  assert.deepEqual(sharingPatch({ ...current, ...patch }, templates), patch);
  assert.throws(() => sharingPatch({ ...current, site_url: 'https://thedigitalcardbox.com' }, templates), /Site URL/);
  assert.throws(() => sharingPatch({ ...current, uri_allow_list: 'https://thedigitalcardbox.com/auth/verify' }, templates), /origin/);
});

test('shared templates route only the exact UAT action to UAT; other values fall back to DEV', () => {
  for (const [field, source] of Object.entries(templates)) {
    const action = field.includes('confirmation') ? '/auth/confirmed' : '/auth/recover';
    const target = field.includes('confirmation') ? '/auth/verify' : '/auth/recover';
    const branch = source.match(/\{\{ if eq \.RedirectTo "([^"]+)" \}\}([^<]+?)\{\{ else \}\}([^<]+?)\{\{ end \}\}/);
    assert.ok(branch); assert.equal(branch[1], uatOrigin + action);
    assert.equal(branch[2], uatOrigin); assert.equal(branch[3], devOrigin);
    assert.ok(source.includes('{{ end }}' + target + '?token_hash={{ .TokenHash }}'));
    assert.ok(!source.includes('{{ .RedirectTo }}')); assert.ok(!source.includes('{{ .SiteURL }}'));
  }
});

test('fixed-project Management API read-back verifies updates and never sends SMTP/provider credentials', async () => {
  let saved = { ...current }; const requests = [];
  const fetcher = async (url, options) => {
    assert.equal(url, `https://api.supabase.com/v1/projects/${testProject}/config/auth`);
    assert.equal(options.redirect, 'error'); requests.push(options.method);
    if (options.method === 'PATCH') {
      const patch = JSON.parse(options.body); assert.deepEqual(Object.keys(patch).sort(), Object.keys(sharingPatch(current, templates)).sort());
      saved = { ...saved, ...patch };
    }
    return Response.json(saved);
  };
  const result = await configureSharing({ token: 'private-test-only-placeholder', templates, apply: true, fetcher });
  assert.equal(result.sharedTestRedirectsAndTemplatesVerified, true); assert.deepEqual(requests, ['GET', 'PATCH', 'GET']);
  assert.ok(!JSON.stringify(result).includes('smtp')); assert.ok(!JSON.stringify(result).includes('placeholder'));
});

test('plan is read-only; API errors and read-back mismatch fail without disclosing response secrets', async () => {
  let calls = 0;
  await configureSharing({ token: 'private-test-only-placeholder', templates, fetcher: async (_, options) => {
    calls++; assert.equal(options.method, 'GET'); return Response.json(current);
  } }); assert.equal(calls, 1);
  await assert.rejects(configureSharing({ token: 'private-test-only-placeholder', templates, apply: true,
    fetcher: async () => Response.json({ smtp_pass: 'DO-NOT-LOG' }, { status: 403 }) }), error => !error.message.includes('DO-NOT-LOG') && /403/.test(error.message));
  await assert.rejects(configureSharing({ token: 'private-test-only-placeholder', templates, apply: true,
    fetcher: async () => Response.json(current) }), /read-back mismatch/);
});
