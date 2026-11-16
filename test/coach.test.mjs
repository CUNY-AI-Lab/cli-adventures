// The coach (static/coach.js): skills, the hint ladder's cap, and the review. node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const Coach = createRequire(import.meta.url)('../static/coach.js');

const CTX = { challengeId: '0:cd', challenge: 'Change into a directory in your home directory', hint: "Type 'cd documents'", now: 0 };
const at = (seconds, extra = {}) => ({ ...CTX, now: seconds * 1000, ...extra });

test('commands map to the concepts they exercise, including pipes and redirects', () => {
    assert.deepEqual(Coach.conceptsOf('cd documents'), ['navigate']);
    assert.deepEqual(Coach.conceptsOf('grep ERROR log.txt | wc -l').sort(), ['search']);
    assert.deepEqual(Coach.conceptsOf('echo hi > a.txt').sort(), ['redirect']);
    assert.deepEqual(Coach.conceptsOf('nosuch'), []);
});

test('the ladder climbs one step per click, starts at the goal, and never passes the cap', () => {
    const coach = Coach.create();
    const steps = [1, 2, 3, 4].map(() => coach.nextHint(at(0)));
    // A fresh player with no errors: cap is 2 (1, plus 1 for an untested concept)
    assert.deepEqual(steps.map(s => s.level), [1, 2, 2, 2]);
    assert.equal(steps[0].text, 'Change into a directory in your home directory.');
    assert.notEqual(steps[2].text, steps[3].text, 'each click at the cap says something new');
    assert.match(steps[2].text, /Commands menu/, 'and points at the page');
    assert.ok(steps.every(s => s.reveal === ''), 'no step below the top reveals the command');
});

test('clicking on at the cap walks the page pointers, with no colons and no answer', () => {
    const coach = Coach.create();
    const said = Array.from({ length: 9 }, () => coach.nextHint(at(0, { cwd: '~/documents' })));
    assert.ok(said.every(s => s.level <= 2 && s.reveal === ''));
    assert.ok(said.every(s => !/[:;\n]/.test(s.text)), 'no colons, semicolons or line breaks');
    assert.ok(said.every(s => s.text.length <= 100), 'short');
    assert.ok(said.every(s => !s.text.includes('cd documents')), 'the command is held back');
    assert.ok(said.some(s => s.text.includes("you're in ~/documents")), 'one pointer reads the current folder');
    assert.equal(new Set(said.slice(2, 7).map(s => s.text)).size, 5, 'five different pointers before any repeat');
    assert.equal(said[7].text, said[2].text, 'then round again');
});

test('errors and time stuck raise the cap; only the top step names the command', () => {
    const coach = Coach.create();
    for (let i = 0; i < 4; i++) coach.observe({ line: 'cd docs', ok: false, completed: false, challengeId: CTX.challengeId, hint: CTX.hint, now: 0 });
    assert.equal(coach.cap(at(10)), 5);
    let step;
    for (let i = 0; i < 5; i++) step = coach.nextHint(at(10));
    assert.equal(step.level, 5);
    assert.equal(step.reveal, "Type 'cd documents'");

    const other = Coach.create();
    assert.equal(other.cap(at(0)), 2);
    assert.equal(other.cap(at(120)), 3, 'stuck for over 90 seconds');
});

test('a solid skill lowers the cap; asking again never raises it', () => {
    const coach = Coach.create();
    for (let i = 0; i < 8; i++) coach.observe({ line: 'cd projects', ok: true, completed: false, challengeId: 'x', hint: CTX.hint, now: 0 });
    assert.equal(coach.cap(at(0)), 1);
    for (let i = 0; i < 6; i++) assert.equal(coach.nextHint(at(0)).level, 1);
});

test('hint uptake is logged, and help that worked fades back down', () => {
    const coach = Coach.create();
    for (let i = 0; i < 3; i++) coach.observe({ line: 'cd docs', ok: false, completed: false, challengeId: CTX.challengeId, hint: CTX.hint, now: 0 });
    coach.nextHint(at(1)); coach.nextHint(at(1)); coach.nextHint(at(1));
    const before = coach.nextHint(at(1)).level;
    coach.observe({ line: 'cd projects', ok: true, completed: false, challengeId: CTX.challengeId, hint: CTX.hint, now: 5000 });
    assert.deepEqual(coach.hintStats(), { shown: 4, used: 1, worked: 1 });
    assert.ok(coach.nextHint(at(6)).level < before, 'the next hint starts lower');
    assert.deepEqual(coach.export().log[0], { challenge: '0:cd', level: before, used: true, ok: true, completed: false, seconds: 4 });
});

test('a model reply below the top step may not contain the exact command', () => {
    const coach = Coach.create();
    assert.equal(coach.leaks("Try typing `cd   Documents` now!", CTX, 3), true);
    assert.equal(coach.leaks("Use 'cd' with the folder name.", CTX, 3), false);
    assert.equal(coach.leaks('Type cd documents', CTX, 5), false);
});

test('the review picks the weakest concepts taught so far, in teaching order, per mode', () => {
    const coach = Coach.create();
    coach.observe({ line: 'cd x', ok: true, completed: false, challengeId: 'a', hint: '', now: 0 });
    coach.observe({ line: 'cat x', ok: false, completed: false, challengeId: 'a', hint: '', now: 0 });
    coach.observe({ line: 'mkdir x', ok: false, completed: false, challengeId: 'a', hint: '', now: 0 });
    assert.deepEqual(coach.pickReview(0, 'real').map(t => t.concept), ['read', 'organize']);
    // Concepts from later chapters wait until they have been taught
    assert.ok(coach.pickReview(0, 'sim').every(t => ['navigate', 'read', 'organize'].includes(t.concept)));
    // The environment task only exists in the simulator
    const sim = Coach.create().pickReview(2, 'sim', 10).map(t => t.concept);
    const real = Coach.create().pickReview(2, 'real', 10).map(t => t.concept);
    assert.ok(sim.includes('environment') && !real.includes('environment'));
});

test('review results move skills more than a single command does', () => {
    const coach = Coach.create();
    coach.recordReview('read', true, 0);
    const read = coach.skills(0).find(k => k.id === 'read');
    assert.ok(Math.abs(read.p - 0.65) < 1e-9);
    assert.deepEqual(coach.skills(0).map(k => k.id), ['navigate', 'read', 'organize', 'archives']);
});

test('review tasks check end state through the shared file interface', async () => {
    const files = new Map();
    const io = {
        mkdir: () => {}, write: (p, t, mode) => files.set(p, { t, mode: (mode || 0o644).toString(8) }),
        isFile: p => files.has(p), isDir: p => files.has(p), read: p => files.get(p)?.t ?? null, mode: p => files.get(p)?.mode ?? '',
        env: () => '', cwd: () => '/home/guest',
    };
    const { read, permissions, redirect, navigate } = Coach.TASKS;
    await read.setup(io);
    assert.equal(await read.check(io), false);
    files.set('~/review/lantern', { t: '' });
    assert.equal(await read.check(io), true);
    await permissions.setup(io);
    assert.equal(await permissions.check(io), false);
    files.get('~/review/secret.key').mode = '600';
    assert.equal(await permissions.check(io), true);
    files.set('~/review/status.txt', { t: 'All clear\n' });
    assert.equal(await redirect.check(io), true);
    assert.equal(await navigate.check({ ...io, cwd: () => '/home/guest/review/inbox' }), true);
});

test('a broken or old save starts fresh', () => {
    assert.equal(Coach.create('{not json').hintStats().shown, 0);
    assert.equal(Coach.create(JSON.stringify({ v: 0, log: [1, 2] })).hintStats().shown, 0);
});

test('archive hints follow the action after changing directory', () => {
    assert.deepEqual(Coach.hintCommand("Type 'cd ~/downloads', then 'unzip archive.zip'"), {
        command:'unzip archive.zip', program:'unzip', needsArg:true, concept:'archives',
    });
    const coach=Coach.create();
    const ctx={...CTX,hint:"Type 'cd ~/downloads', then 'unzip archive.zip'"};
    assert.ok(coach.leaks('Run unzip archive.zip',ctx,3));
});

test('a bare unzip gets the missing argument and current directory explained', () => {
    const advice=Coach.failureAdvice({command:'unzip',output:'Usage: unzip [-l] ZIPFILE',cwd:'~/downloads'});
    assert.match(advice,/archive name/);
    assert.match(advice,/~\/downloads/);
    assert.doesNotMatch(advice,/archive\.zip/,'the solution is not revealed');
});

test('repeating mv keeps source and destination diagnostics instead of generic encouragement', () => {
    const coach=Coach.create();
    const ctx={...CTX,challengeId:'0:move',hint:"Type 'mv source target'",cwd:'~',command:'mv projects/hidden_vault/treasure.json downloads/projects/archive/relics',output:'mv: cannot move file to target: No such file or directory',code:'not_found'};
    for(let attempt=1;attempt<=3;attempt++) {
        coach.observe({line:ctx.command,ok:false,completed:false,challengeId:ctx.challengeId,hint:ctx.hint,now:attempt});
        const h=coach.errorHint({...ctx,attempts:attempt});
        assert.ok(h.specific);
        assert.match(h.text,/source.*destination/);
        assert.doesNotMatch(h.text,/mkdir|mv source target/);
        assert.ok(h.level<5);
    }
    assert.match(coach.nextHint({...ctx,attempts:3}).text,/source.*destination/);
});

test('a redundant relative directory is diagnosed without claiming files exist', () => {
    const advice=Coach.failureAdvice({command:'cd downloads',output:'cd: downloads: No such file or directory',cwd:'~/downloads'});
    assert.match(advice,/already in ~\/downloads/);
    assert.match(advice,/another downloads inside/);
    assert.doesNotMatch(advice,/mkdir/);
    assert.equal(Coach.failureAdvice({command:'echo okay',output:'okay',cwd:'~'}),'');
});


test('review checks reuse taught commands and have chapter-specific absolute-home paths', async () => {
    const CoachTasks = Coach.create();
    const review = CoachTasks.pickReview(0, 'real', 10);
    assert.ok(review.every(t => t.text.includes('~/review/chapter-1/')));
    assert.ok(review.every(t => !/empty file|copy|export/.test(t.text)), 'first review introduces no new operation');
    const paths = new Set();
    const io = { mkdir: p => paths.add(p), write: p => paths.add(p), isDir: p => paths.has(p), isFile: p => paths.has(p), read: () => '', mode: () => '', env: () => '', cwd: () => '/home/guest' };
    const a = review.find(t => t.concept === 'read');
    const b = CoachTasks.pickReview(1, 'sim', 10).find(t => t.concept === 'read');
    await a.setup(io); paths.add('~/review/chapter-1/lantern');
    assert.equal(await a.check(io), true);
    assert.equal(await b.check(io), false, 'previous review cannot satisfy a later task');
});


test('a recently passed solid skill gets a gap, while a weak one remains eligible', () => {
    const saved = { v: 1, skills: Object.fromEntries(Coach.CONCEPTS.map(c => [c.id, 0.99])), log: [], reviews: [{ chapter: 3, concept: 'permissions', passed: true }] };
    saved.skills.permissions = 0.8;
    const spaced = Coach.create(JSON.stringify(saved)).pickReview(4, 'sim');
    assert.ok(!spaced.some(t => t.concept === 'permissions'));
    saved.skills.permissions = 0.4;
    assert.ok(Coach.create(JSON.stringify(saved)).pickReview(4, 'sim').some(t => t.concept === 'permissions'));
    saved.skills.permissions = 0.8;
    assert.ok(Coach.create(JSON.stringify(saved)).pickReview(5, 'sim').some(t => t.concept === 'permissions'));
});
