// Run: node --test scripts/test-stabilization.mjs (Node 22.13+)
// Dependency-free unit checks, not a substitute for PostgreSQL or browser tests.
import { strict as assert } from 'node:assert';
import { test, after } from 'node:test';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const temp = await mkdtemp(join(tmpdir(), 'dnd-stabilization-'));
after(() => rm(temp, { recursive: true, force: true }));
for (const name of ['auth-policy', 'meeting-input', 'dates', 'world-meta']) {
  const source = await readFile(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8');
  const js = stripTypeScriptTypes(source).replace(/from "\.\/dates"/g, 'from "./dates.mjs"');
  await writeFile(join(temp, `${name}.mjs`), js);
}
const policy = await import(pathToFileURL(join(temp, 'auth-policy.mjs')).href);
const meeting = await import(pathToFileURL(join(temp, 'meeting-input.mjs')).href);
const world = await import(pathToFileURL(join(temp, 'world-meta.mjs')).href);
const invite = 'test-only-not-a-real-invite-123456';

test('registration is closed without a configured sufficiently long invitation', () => {
  for (const code of [undefined, '', 'short-code', ' '+invite, invite+' ', 'a'.repeat(1025)]) {
    assert.equal(policy.inviteCodeConfigured(code), false);
    assert.equal(policy.matchesInviteCode(code, code), false);
  }
});
test('invitation must be an exact, case-sensitive match', () => {
  assert.equal(policy.matchesInviteCode(invite, invite), true);
  for (const code of ['', invite.toUpperCase(), invite+' ', null, new Blob([invite])]) assert.equal(policy.matchesInviteCode(invite, code), false);
});
test('rate limit bucket keys are stable, separated and do not contain raw values', () => {
  const email = 'player@example.invalid';
  assert.equal(policy.authBucket('login:account', email), policy.authBucket('login:account', email));
  assert.notEqual(policy.authBucket('login:account', email), policy.authBucket('login:network', email));
  assert.notEqual(policy.authBucket('login:account', email), policy.authBucket('login:account', email+'2'));
  assert.equal(policy.authBucket('login:account', email).includes(email), false);
});
test('IP buckets trust only a single valid platform IP on Vercel', () => {
  assert.equal(policy.trustedAuthNetwork(true, '192.0.2.1'), '192.0.2.1');
  assert.equal(policy.trustedAuthNetwork(true, '2001:db8::1'), '2001:db8::1');
  for (const header of [null,'','fake','192.0.2.1, 198.51.100.1']) assert.equal(policy.trustedAuthNetwork(true, header), 'shared-fallback');
  assert.equal(policy.trustedAuthNetwork(false, '192.0.2.1'), 'shared-fallback');
});
test('documented limits match code', () => {
  assert.equal(policy.AUTH_WINDOW_MINUTES, 15);
  assert.equal(policy.LOGIN_ACCOUNT_LIMIT, 8);
  assert.equal(policy.LOGIN_NETWORK_LIMIT, 40);
  assert.equal(policy.REGISTER_NETWORK_LIMIT, 12);
});
test('meeting revision accepts zero and valid integers only', () => {
  for (const [s,n] of [['0',0],['1',1],['42',42],['2147483647',2147483647]]) assert.equal(meeting.parseMeetingRevision(s), n);
  for (const invalid of [null, undefined, '', '00', ' 0', '-1', '+1', '1e2', '1.2', '2147483648', 0]) assert.equal(meeting.parseMeetingRevision(invalid), null);
});
test('only seven article types are valid and old bookmarks map to new types', () => {
  assert.equal(world.WORLD_TYPE_ORDER.length, 7);
  for (const old of ['SETTLEMENT','LEGEND']) assert.equal(world.isWorldArticleType(old), false);
  assert.equal(world.worldTypeFromUrl('SETTLEMENT'), 'LOCATION');
  assert.equal(world.worldTypeFromUrl('LEGEND'), 'HISTORY');
  assert.equal(world.WORLD_CATEGORY_LABEL.LOCATION, 'Города и локации');
  assert.equal(world.WORLD_CATEGORY_LABEL.HISTORY, 'Истории и легенды');
  for (const invalid of ['__proto__', 'unknown', null, ['LOCATION']]) assert.equal(world.worldTypeFromUrl(invalid), null);
});
