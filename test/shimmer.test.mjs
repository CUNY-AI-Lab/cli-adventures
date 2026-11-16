// The settle effect (static/shimmer.js): what each character shows as the band crosses. node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const Shimmer = createRequire(import.meta.url)('../static/shimmer.js');
const text = Array.from('✓ Challenge 42');

test('a letter counts up its own alphabet, a digit its digits, a mark stays', () => {
    assert.equal(Shimmer.behind('e', 2), 'c');
    assert.equal(Shimmer.behind('a', 1), 'z');
    assert.equal(Shimmer.behind('C', 2), 'A');
    assert.equal(Shimmer.behind('2', 3), '9');
    assert.equal(Shimmer.behind('✓', 3), '✓');
});

test('ahead of the band a character is absent; behind it, it is itself and faint', () => {
    const ahead = Shimmer.frame(text, 5, 5 - Shimmer.HALF_WIDTH);
    assert.equal(ahead.opacity, 0);
    const passed = Shimmer.frame(text, 5, 5 + Shimmer.HALF_WIDTH);
    assert.deepEqual(passed, { glyph: 'l', glow: 0, opacity: Shimmer.REST });
});

test('at the centre of the band a character is itself and brightest', () => {
    assert.deepEqual(Shimmer.frame(text, 3, 3), { glyph: 'h', glow: 1, opacity: 1 });
    assert.equal(Shimmer.frame(text, 3, 1.5).glyph, 'f');
});

test('fraying starts at the right and removes the finished line', async () => {
    const {readFileSync} = await import('node:fs');
    const {runInNewContext} = await import('node:vm');
    let next;
    const element = () => ({children:[], style:{setProperty(){}}, setAttribute(){}, append(child){this.children.push(child);}});
    const root = {matchMedia:()=>({matches:false}), requestAnimationFrame:fn=>{next=fn;}};
    runInNewContext(readFileSync(new URL('../static/shimmer.js',import.meta.url),'utf8'), {window:root,document:{createElement:element}});
    const line = {isConnected:true,classList:{remove(){}},replaceChildren(child){this.child=child;},remove(){this.isConnected=false;}};
    root.Shimmer.fray(line,'Challenge complete');
    next(0); next(100);
    const cells=line.child.children;
    assert.equal(Number(cells[0].style.opacity),.5);
    assert.ok(Number(cells.at(-1).style.opacity)<.5);
    next(2000);
    assert.equal(line.isConnected,false);
});
