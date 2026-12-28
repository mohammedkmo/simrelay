import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const file = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
// The Docker image holds only the server.
const skip = !existsSync(new URL('../../docs/index.html', import.meta.url));

test('the website offers the same prompt as DEPLOY_PROMPT.md', { skip }, () => {
  const words = (text) => text.trim().split(/\s+/).join(' ');
  const guide = /```text\n(.*?)```/s.exec(file('DEPLOY_PROMPT.md'))[1];
  const page = /<pre id="prompt"[^>]*>(.*?)<\/pre>/s.exec(file('docs/index.html'))[1];
  assert.equal(words(page.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')), words(guide));
});

test('the website counts messages the way the server does', { skip }, () => {
  assert.equal(file('docs/site/sms.js'), file('server/src/sms.js'));
});
