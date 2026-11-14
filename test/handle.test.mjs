import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const Handle = createRequire(import.meta.url)('../static/handle.js');

test('a handle is two plain lowercase words joined by a hyphen', () => {
    for (let i = 0; i < 200; i++) assert.match(Handle.make(), /^[a-z]{3,8}-[a-z]{3,8}$/);
    assert.match(Handle.name, /^[a-z]+-[a-z]+$/);
});

test('every word is reachable and the picker chooses them', () => {
    assert.equal(Handle.make(() => 0), 'fuzzy-koala');
    assert.equal(Handle.make(n => n - 1), `${Handle.FIRST.at(-1)}-${Handle.SECOND.at(-1)}`);
    for (const list of [Handle.FIRST, Handle.SECOND]) assert.equal(new Set(list).size, list.length, 'no word is listed twice');
});
