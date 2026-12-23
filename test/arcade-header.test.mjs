import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('the game opens with the branded Arcade home link and its account control', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const nav = html.match(/<nav\b[^>]*\bdata-arcade-header\b[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav, 'the shared Arcade navigation is present');
    const links = [...nav.matchAll(/<a\b([^>]+)>([\s\S]*?)<\/a>/g)];
    assert.equal(links.length, 2);
    const [, home, brand] = links[0];
    const [, account, label] = links[1];
    assert.match(home, /\bdata-arcade-home\b/);
    assert.match(home, /href="https:\/\/games\.ailab-452\.workers\.dev\/"/);
    assert.match(brand, /<img\b[^>]*\bsrc="static\/cail-logo-white\.png"/);
    assert.match(brand, />Games<\/span>/);
    assert.match(account, /\bdata-arcade-account\b/);
    assert.match(account, /\bid="accountLink"/);
    assert.equal(label.trim(), 'CUNY Login');
    assert.match(html, /<link\b[^>]*href="static\/arcade-header\.css"/);
});
