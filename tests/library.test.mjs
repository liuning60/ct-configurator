import assert from 'node:assert/strict';
import { defaults, families } from '../families.js';
import { readLink, serialize, writeLink } from '../library.js';

globalThis.location = new URL('https://example.org/tools/ct/?private=secret');
globalThis.history = {
  state: { keep: 1 },
  replaceState(state, title, hash) {
    assert.equal(state, this.state);
    assert.ok(hash.startsWith('#'));
    location.hash = hash;
  },
};
assert.equal(readLink(), null);

for (const { id } of families) {
  const plan = { id, params: defaults(id), scheme: 'engineering' };
  assert.equal(writeLink(plan), 'https://example.org/tools/ct/#id=' + id);
  assert.deepEqual(readLink(), plan);
  plan.scheme = 'product';
  assert.equal(writeLink(plan), 'https://example.org/tools/ct/#id=' + id + '&scheme=product');
  assert.deepEqual(readLink(), plan);
  const json = serialize({ ...plan, ignored: 'secret', name: 'private' });
  assert.deepEqual(JSON.parse(json), { version: 1, ...plan });
}

location.hash = '#id=BH8-0.66/100&W=140';
const bh = readLink();
assert.equal(bh.params.W, 140);
assert.equal(bh.params.WIN_T, 39.5);
assert.equal(writeLink(bh), 'https://example.org/tools/ct/#id=BH8-0.66/100&W=140');
location.hash = '#id=BH8-0.66%2F100&W=140';
assert.deepEqual(readLink(), bh);
assert.throws(() => serialize({ ...bh, version: 2 }));
assert.throws(() => serialize({ ...bh, params: { ...bh.params, W: 40 } }));
assert.throws(() => writeLink({ ...bh, scheme: 'unknown' }));
for (const hash of [
  'id=none', 'W=130', 'id=LC6-10&id=LC3-10', 'id=LC3-10&term_up=0',
  'id=LC3-10&baseZ=', 'id=LC6-10&D_in=0', 'id=BH8-0.66/100&W=40',
  'id=BH8-0.66/100&W=140.1', 'id=BH8-0.66/100&W=140mm',
  'id=BH8-0.66/100&W=140&W=160', 'id=LC3-10&scheme=bad',
  'id=LC6-10&constructor=1', 'id=LC6-10&__proto__=1', 'id=LC6-10&term_rc=NaN',
  'id=LC6-10&D_out=' + '9'.repeat(2050),
]) {
  location.hash = hash;
  assert.throws(readLink, Error, hash);
}

globalThis.location = new URL('file:///private/example/index.html');
assert.equal(writeLink(bh), '#id=BH8-0.66/100&W=140');
assert.deepEqual(readLink(), bh);
history.replaceState = () => { throw new Error('Blocked by browser'); };
assert.equal(writeLink({ ...bh, scheme: 'product' }), '#id=BH8-0.66/100&W=140&scheme=product');
console.log('Passed scheme, JSON, link validation, legacy URLs and local-file privacy tests.');
