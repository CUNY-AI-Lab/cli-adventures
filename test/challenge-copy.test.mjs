import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const CLIGame = new Function(`${read('../static/engine.js')}; return CLIGame;`)();
const RealChapters = new Function('CLIGame', `${read('../static/realchapters.js')}; return RealChapters;`)(CLIGame);
const Coach = createRequire(import.meta.url)('../static/coach.js');

// 32 fixed-width characters leave room inside the footer of a 320px phone.
// Check the authored words, rather than truncating a task the player must read.
function compact(task, name) {
    assert.match(task.brief || '', /^[\x20-\x7e]{1,32}$/, `${name} needs a short, single-line action`);
    assert.equal(task.brief, task.brief.trim(), `${name} has unnecessary whitespace`);
    assert.ok(task.text, `${name} needs its full instructions in Task details`);
}

test('every adventure action has mobile-sized copy and retains its full instructions', () => {
    const listed = new CLIGame().chapterList();
    for (const [i, chapter] of CLIGame.CHAPTERS.entries()) {
        for (const [j, task] of chapter.challenges.entries()) {
            compact(task, `${chapter.id}:${task.id}`);
            assert.equal(listed[i].challenges[j].brief, task.brief);
        }
    }
    const complete = new CLIGame();
    complete.startChapter(CLIGame.CHAPTERS.length - 1, { fresh: true });
    complete.s.step = CLIGame.CHAPTERS.at(-1).challenges.length;
    compact(complete.currentChallenge(), 'all adventures complete');
});

test('Linux uses the same short action and full instructions for every task', () => {
    const real = new RealChapters.Game({}, CLIGame.CHAPTERS);
    for (let i = 0; i < real.challenges().length; i++) {
        real.step = i;
        const current = real.currentChallenge(), source = real.challenges()[i];
        compact(current, `Linux:${source.id}`);
        assert.equal(current.brief, source.brief);
        assert.equal(current.text, source.text);
    }
    real.step++;
    compact(real.currentChallenge(), 'Linux complete');
});

test('all review variants keep scoped paths in the details and short actions in the footer', () => {
    for (const [id, task] of Object.entries(Coach.TASKS)) compact(task, `review:${id}`);
    for (let chapter = 0; chapter < CLIGame.CHAPTERS.length; chapter++) {
        for (const mode of ['sim', 'real']) {
            for (const task of Coach.create().pickReview(chapter, mode, 20)) {
                compact(task, `${mode}:${chapter}:${task.concept}`);
                assert.equal(task.brief, Coach.TASKS[task.concept].brief);
                assert.ok(task.text.includes(`~/review/chapter-${chapter + 1}`));
            }
        }
    }
});
