import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Owner-approved ADR 0024 exception. This tool cannot select the PROD project.
export const testProject = 'khisehiglabbldatbmpl';
export const devOrigin = 'https://digitalcardbox-app-dev.rcummings71300.workers.dev';
export const uatOrigin = 'https://digitalcardbox-app-test.rcummings71300.workers.dev';
const endpoint = `https://api.supabase.com/v1/projects/${testProject}/config/auth`;
const paths = ['/auth/callback', '/auth/callback?state=*', '/auth/confirmed', '/auth/verify', '/auth/recover'];
const templateFields = {
  mailer_templates_confirmation_content: 'confirm-signup-shared-test.html',
  mailer_templates_recovery_content: 'reset-password-shared-test.html',
};

export function sharingPatch(current, templates) {
  if (current.site_url !== devOrigin) throw Error('Unexpected test Site URL; review before changing.');
  const redirects = (current.uri_allow_list || '').split(',').map(s => s.trim()).filter(Boolean);
  // Preserve existing DEV/test callbacks, but never silently include PROD.
  for (const value of redirects) {
    const parsed = new URL(value);
    if (parsed.origin !== devOrigin && parsed.origin !== uatOrigin &&
        !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) {
      throw Error('Unexpected existing redirect origin; review before changing.');
    }
  }
  for (const [key, name] of Object.entries(templateFields)) {
    if (typeof templates[key] !== 'string' || !templates[key].includes('{{ .TokenHash }}') ||
        !templates[key].includes('{{ if eq .RedirectTo "' + uatOrigin) ||
        templates[key].includes('https://thedigitalcardbox.com')) {
      throw Error(`Invalid shared-test template: ${name}`);
    }
  }
  return {
    uri_allow_list: [...new Set([...redirects, ...[devOrigin, uatOrigin].flatMap(origin => paths.map(path => origin + path))])].join(','),
    ...templates,
  };
}

export async function configureSharing({ token, templates, apply = false, fetcher = fetch }) {
  if (typeof token !== 'string' || token.length < 20 || /\s/.test(token)) throw Error('Invalid access token.');
  async function call(method, patch) {
    const response = await fetcher(endpoint, {
      method, redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(patch ? { body: JSON.stringify(patch) } : {}),
    });
    // Management responses can contain secrets; never log them or their body.
    if (!response.ok) throw Error(`Supabase Auth configuration request failed (${response.status}).`);
    return response.json();
  }
  const before = await call('GET');
  const patch = sharingPatch(before, templates);
  if (!apply) return { project: testProject, mode: 'plan', fields: Object.keys(patch), redirects: patch.uri_allow_list.split(',') };
  await call('PATCH', patch);
  const after = await call('GET');
  for (const [key, value] of Object.entries(patch)) {
    if (after[key] !== value) throw Error(`Auth configuration read-back mismatch: ${key}.`);
  }
  for (const key of ['site_url', 'smtp_host', 'smtp_user', 'smtp_port', 'smtp_admin_email', 'smtp_sender_name',
    'mailer_autoconfirm', 'password_min_length', 'external_google_enabled', 'external_apple_enabled', 'external_facebook_enabled']) {
    if (after[key] !== before[key]) throw Error(`Unexpected concurrent Auth change: ${key}.`);
  }
  return { project: testProject, sharedTestRedirectsAndTemplatesVerified: true, productionUntouched: true,
    providerActivationStillRequired: true, verifiedAt: new Date().toISOString() };
}

async function privatePrompt() {
  if (!process.stdin.isTTY) throw Error('Run in a local interactive Terminal; do not supply tokens as arguments.');
  process.stdout.write('Supabase personal access token (hidden; not saved): ');
  process.stdin.setRawMode(true);
  return new Promise((resolve, reject) => {
    let text = '';
    function finish(error) {
      process.stdin.off('data', input); process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write('\n');
      if (error) reject(error); else resolve(text);
      text = '';
    }
    function input(chunk) {
      for (const char of chunk.toString()) {
        if (char === '\u0003' || char === '\u0004') return finish(Error('Canceled.'));
        if (char === '\r' || char === '\n') return finish();
        if (char === '\u007f' || char === '\b') text = text.slice(0, -1);
        else if (char >= ' ' && char !== '\u001b') text += char;
        if (text.length > 8192) return finish(Error('Invalid access token.'));
      }
    }
    process.stdin.on('data', input); process.stdin.resume();
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const action = process.argv[2];
    if (!['plan', 'apply'].includes(action) || process.argv.length !== 3) throw Error('Usage: node scripts/configure-shared-test-auth.mjs plan|apply');
    const templates = Object.fromEntries(await Promise.all(Object.entries(templateFields).map(async ([key, name]) =>
      [key, await readFile(new URL('../docs/email-templates/' + name, import.meta.url), 'utf8')])));
    const token = await privatePrompt();
    console.log(JSON.stringify(await configureSharing({ token, templates, apply: action === 'apply' }), null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
