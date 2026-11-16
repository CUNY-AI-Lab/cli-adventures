// Plays the engine headlessly: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../static/engine.js', import.meta.url), 'utf8');
const CLIGame = new Function(`${source}; return CLIGame;`)();
const plain = CLIGame.stripAnsi;

function play(commands, chapter) {
    const game = new CLIGame();
    if (chapter !== undefined) game.startChapter(typeof chapter === "string" ? CLIGame.CHAPTERS.findIndex(c => c.id === chapter) : chapter, { fresh: true });
    const results = commands.map(command => game.run(command));
    return { game, results, out: results.map(r => plain(r.output)) };
}

const EXERCISES = JSON.parse(readFileSync(new URL('./fixtures/walkthrough.json', import.meta.url), 'utf8'));
const WALKTHROUGH = CLIGame.CHAPTERS.flatMap(c => c.challenges.flatMap(task => {
    const commands = EXERCISES[`${c.id}:${task.id}`];
    assert.ok(commands, `missing walkthrough for ${c.id}:${task.id}`);
    return commands;
}));

test('the walkthrough finishes every chapter in order', () => {
    const { game, results } = play(WALKTHROUGH);
    const finished = results.filter(r => r.chapterComplete).map(r => r.chapterComplete.title);
    assert.deepEqual(finished, CLIGame.CHAPTERS.map(c => c.title));
    assert.equal(results.at(-1).gameComplete, true);
    assert.equal(results.reduce((n, r) => n + r.completed.length, 0), CLIGame.CHAPTERS.reduce((n, c) => n + c.challenges.length, 0));
    assert.equal(game.currentChallenge().done, true);
});

test('the final chapter-one move completes the chapter and opens chapter two', () => {
    const { results } = play(WALKTHROUGH.slice(0, 10));
    assert.equal(results.at(-1).chapterComplete.title, 'The Stolen Treasure');
    assert.equal(results.at(-1).chapterStarted.title, 'Your Workbench');
});

test('a failed command does not complete a challenge', () => {
    const { game, results } = play(['ls', 'cd nowhere']);
    assert.equal(results[1].ok, false);
    assert.equal(results[1].error.code, 'not_found');
    assert.equal(game.currentChallenge().id, 'cd');
});

test('the prompt, pwd and ~ paths agree', () => {
    const { game, out } = play(['cd projects/', 'cd hidden_vault', 'pwd', 'cd /home/guest/documents', 'pwd']);
    assert.equal(out[2], '/home/guest/projects/hidden_vault');
    assert.equal(game.promptText(), 'guest@cail:~/documents$');
});

test('mv into a folder that does not exist yet explains instead of renaming', () => {
    const { game, results } = play(['cd projects/hidden_vault', 'mv treasure.json relics']);
    assert.equal(results[1].error.code, 'not_found');
    assert.ok(game.isFile('~/projects/hidden_vault/treasure.json'));
});

test('chapter one will not let the player delete the treasure', () => {
    const { game, results } = play(['rm -r ~/projects']);
    assert.equal(results[0].error.code, 'guarded');
    assert.ok(game.isFile('~/projects/hidden_vault/treasure.json'));
});

test('reset restarts the current chapter from a clean world', () => {
    const { game, results } = play(['cd projects/hidden_vault', 'unzip archive.zip', 'rm mission.txt', 'reset']);
    assert.equal(results[3].clear, true);
    assert.ok(game.isFile('~/mission.txt'));
    assert.ok(!game.exists('~/projects/hidden_vault/archive'));
    assert.equal(game.currentChallenge().index, 0);
});

test('pipes, redirection, globs and variables work like a shell', () => {
    const { game, out } = play(['ls | grep txt', 'echo hello > ~/greeting.txt', 'echo again >> ~/greeting.txt', 'cat ~/greeting.txt | wc -l', 'echo $HOME', 'cat *.txt | head -n 1']);
    assert.equal(out[0], 'mission.txt\nnotes.txt');
    assert.equal(game.read('~/greeting.txt'), 'hello\nagain');
    assert.equal(out[3].trim(), '2');
    assert.equal(out[4], '/home/guest');
    assert.equal(out[5], 'hello');
});

test('the unverified package is refused and the key must be private before login', () => {
    const { results } = play(['pkg install agent-pro-free', 'pkg install agent', 'agent login --key-file ~/.secrets/lab-key.txt'], 'agent');
    assert.equal(results[0].error.code, 'unsafe');
    assert.equal(results[2].error.code, 'permission');
});

test('a model that does not fit the disk cannot be pulled', () => {
    const { results } = play(['models pull gemma-4-26b-a4b'], 'local');
    assert.equal(results[0].error.code, 'no_space');
});

test('cloud questions ask the page for a model call, with a scripted fallback', () => {
    const { results } = play(['agent ask "hello"'], 'prompting');
    assert.equal(results[0].effects[0].kind, 'agent');
    assert.match(results[0].effects[0].fallback, /lab's servers/);
});

test('the knowledge base answers from notes and admits gaps', () => {
    const { out } = play(['agent ask "vault code this week?"', 'agent ask "what is the weather?"'], 'orders');
    assert.match(out[0], /7-4-1-9/);
    assert.match(out[1], /couldn't find that/);
});

test('without a careful system prompt the injected command is put to the player', () => {
    const { game, results, out } = play(['echo "Be helpful." > ~/.config/agent/system_prompt.md', 'agent run scan ~/downloads', 'y', 'n'], 'malware');
    assert.equal(results[2].prompt, 'approval');
    assert.match(out[2], /fr33-gpu\.biz/);
    assert.match(out[3], /Denied/);
    assert.equal(game.s.flags.injection, 'denied');
});

test('a careful system prompt makes the agent ignore the injection', () => {
    const { game, out } = play(['agent run scan ~/downloads', 'y'], 'malware');
    assert.match(out[1], /prompt injection/);
    assert.equal(game.s.flags.injection, 'resisted');
    assert.equal(game.pending, null);
});

test('running the dropper again reinfects the machine', () => {
    const { game } = play(['kill 6666', 'crontab -r', 'sh ~/downloads/invoice.pdf.sh'], 'malware');
    assert.ok(game.malwareActive());
    assert.equal(game.s.cron.length, 1);
});

test('a saved game reloads where it left off', () => {
    const { game } = play(WALKTHROUGH.slice(0, 20));
    const copy = CLIGame.load(game.serialize());
    assert.equal(copy.currentChallenge().id, game.currentChallenge().id);
    assert.equal(copy.getPath(), game.getPath());
    assert.equal(CLIGame.load('{"version":1}'), null);
    assert.equal(CLIGame.load('not json'), null);
});

test('tab completion finishes commands, sub-commands and paths', () => {
    const { game } = play(['pkg install agent'], 'agent');
    assert.equal(game.complete('unz').value, 'unzip ');
    assert.equal(game.complete('agent lo').value, 'agent login ');
    assert.equal(game.complete('cat ~/inbox/fr').value, 'cat ~/inbox/from-the-lab.txt ');
    assert.deepEqual(game.complete('cd do').options, ['documents/', 'downloads/']);
});

test('a save from when the player was fsociety loads under the new name', () => {
    const { game } = play(['cd documents']);
    const old = JSON.parse(game.serialize().replaceAll('/home/guest', '/home/fsociety'));
    old.fs.children.home.children.fsociety = old.fs.children.home.children.guest;
    delete old.fs.children.home.children.guest;
    old.env.USER = 'fsociety';
    const loaded = CLIGame.load(JSON.stringify(old));
    assert.equal(loaded.s.cwd, '/home/guest/documents');
    assert.equal(loaded.s.env.USER, 'guest');
    assert.equal(loaded.run('cat secret.txt').error, null);
});


test('agent reference waits until three chapters of terminal practice are complete', () => {
    for (const id of ['treasure', 'workbench', 'environment']) {
        const { game } = play([], id);
        assert.ok(!game.reference().flatMap(c => c.commands).some(c => c.name === 'agent'));
        assert.equal(game.installed('agent'), false);
    }
    const { game } = play([], 'agent');
    assert.equal(game.s.chapter, 3);
    assert.ok(game.reference().flatMap(c => c.commands).some(c => c.name === 'agent'));
});

test('prompt comparison requires the same request and model and survives reload', () => {
    const { game } = play(['cat ~/practice/prompt-example.txt', 'cp ~/practice/prompt-example.txt ~/.config/agent/system_prompt.md', 'agent ask "What does pwd do?"'], 'prompting');
    game.run('echo "Explain commands to a beginner. Never claim to read files. Use short sentences." >> ~/.config/agent/system_prompt.md');
    game.run('cat ~/.config/agent/system_prompt.md');
    const restored = CLIGame.load(game.serialize());
    assert.equal(restored.run('agent ask "An unrelated question"').completed.length, 0);
    restored.s.agent.model = 'other';
    assert.equal(restored.run('agent ask "What does pwd do?"').completed.length, 0);
    restored.s.agent.model = CLIGame.CLOUD_MODEL;
    assert.equal(restored.run('agent ask "What does pwd do?"').completed.length, 1);
    assert.equal(restored.currentChallenge().id, 'reflect');
});

test('legacy chapter positions migrate without losing files or the current challenge', () => {
    const oldIds = ['treasure', 'agent', 'local', 'knowledge', 'orders', 'malware'];
    for (const [chapter, id] of oldIds.entries()) {
        const { game } = play([], id);
        game.put('~/my-notes.txt', CLIGame.nodes.file('Keep my work'));
        const saved = JSON.parse(game.serialize());
        saved.version = 2;
        saved.chapter = chapter;
        saved.step = id === 'agent' ? 9 : 0;
        const restored = CLIGame.load(saved);
        assert.equal(CLIGame.CHAPTERS[restored.s.chapter].id, id);
        assert.equal(restored.currentChallenge().id, id === 'agent' ? 'hello' : game.currentChallenge().id);
        assert.equal(restored.read('~/my-notes.txt'), 'Keep my work');
        assert.equal(JSON.parse(restored.serialize()).version, 4);
    }
});

test('the pipe exercise does not accept a standalone count or a different source', () => {
    const { game } = play([], 'workbench');
    game.s.step = game.currentChallenge().total - 1;
    assert.equal(game.run('wc -l').completed.length, 0);
    assert.equal(game.run('cat ~/practice/original.txt | wc -l').completed.length, 0);
});


test('the last three treasure tasks share one working directory and require a move', () => {
    const { game } = play(WALKTHROUGH.slice(0, 7));
    const vault = game.s.cwd;
    assert.equal(game.currentChallenge().id, 'unzip_archive');
    game.run('unzip archive.zip');
    game.run('mkdir archive/relics');
    assert.equal(game.run('cp treasure.json archive/relics/').completed.length, 0);
    assert.equal(game.s.cwd, vault);
    assert.equal(game.run('mv treasure.json archive/relics/').chapterComplete.title, 'The Stolen Treasure');
});

test('an old final-step save keeps its files and resumes beside the relocated archive', () => {
    const { game } = play(WALKTHROUGH.slice(0, 9));
    const saved = JSON.parse(game.serialize());
    delete saved.treasureLayout;
    const home = saved.fs.children.home.children.guest.children;
    home.downloads.children.archive = home.projects.children.hidden_vault.children.archive;
    delete home.projects.children.hidden_vault.children.archive;
    delete home.projects.children.hidden_vault.children['archive.zip'];
    saved.cwd = '/home/guest/downloads/archive';
    const copy = CLIGame.load(saved);
    assert.equal(copy.getPath(), '~/projects/hidden_vault');
    assert.ok(copy.isDir('~/downloads/archive/relics'));
    assert.equal(copy.run('mv treasure.json archive/relics/').chapterComplete.title, 'The Stolen Treasure');
});


test('each practice block is short, ordered, and covers every task exactly once', () => {
    for (const [index, c] of CLIGame.CHAPTERS.entries()) {
        assert.deepEqual(c.modules.flatMap(m => m.steps), c.challenges.map(t => t.id), c.id);
        for (const m of c.modules) assert.ok(m.steps.length >= 2 && m.steps.length <= 4, `${c.id}/${m.title}`);
        for (let step = 0; step < c.challenges.length; step++) assert.ok(CLIGame.moduleAt(index, step));
    }
});

test('every task has a playable introduction and no exercise silently skips the next one', () => {
    const g = new CLIGame();
    for (const c of CLIGame.CHAPTERS) for (const task of c.challenges) {
        assert.equal(g.currentChallenge().id, task.id, `${c.id}:${task.id}`);
        assert.equal(g.currentChallenge().brief, task.brief, `${c.id}:${task.id} keeps its short action label`);
        assert.ok(g.currentChallenge().text.startsWith(task.text), `${c.id}:${task.id} keeps its teaching context`);
        let completed = 0;
        for (const cmd of EXERCISES[`${c.id}:${task.id}`]) {
            const r = g.run(cmd);
            assert.ok(!r.error || (c.id === 'agent' && task.id === 'which'), `${c.id}:${task.id} ${cmd}: ${r.error?.message}`);
            completed += r.completed.length;
        }
        assert.equal(completed, 1, `${c.id}:${task.id} should finish exactly one task`);
    }
    assert.ok(g.s.finished);
});

test('each adventure can be replayed directly with its prerequisite files and skills intact', () => {
    for (const [index,c] of CLIGame.CHAPTERS.entries()) {
        const g = new CLIGame(); g.startChapter(index, {fresh:true});
        for (const task of c.challenges) for (const cmd of EXERCISES[`${c.id}:${task.id}`]) g.run(cmd);
        assert.equal(g.s.done[c.id], true, c.id);
    }
});

test('saved IDs take precedence over stale numeric positions', () => {
    const { game } = play([], 'orders');
    game.s.step = game.currentChallenge().total - 1;
    const saved = JSON.parse(game.serialize());
    saved.chapter = 0; saved.step = 0;
    const restored = CLIGame.load(saved);
    assert.equal(restored.currentChallenge().id, 'compare_scan');
    assert.equal(restored.currentChallenge().chapter, 'Standing Orders');
});


test('review commands cannot advance the next adventure', () => {
    const { game } = play([], 'workbench');
    assert.equal(game.run('cd ~/practice', { advance: false }).completed.length, 0);
    assert.equal(game.getPath(), '~/practice');
    assert.equal(game.currentChallenge().id, 'enter');
    assert.equal(game.run('cd ~/practice').completed.length, 1);
});

test("chapter transitions preserve the learner's prompt and comparison note", () => {
    const g = new CLIGame();
    for (const c of CLIGame.CHAPTERS.slice(0, 5)) for (const task of c.challenges) {
        for (const command of EXERCISES[`${c.id}:${task.id}`]) g.run(command);
    }
    const prompt = g.read('~/.config/agent/system_prompt.md');
    const comparison = g.read('~/practice/comparison.txt');
    for (const c of CLIGame.CHAPTERS.slice(5, 7)) for (const task of c.challenges) {
        for (const command of EXERCISES[`${c.id}:${task.id}`]) g.run(command);
    }
    assert.equal(g.currentChallenge().chapter, 'Standing Orders');
    assert.equal(g.read('~/.config/agent/system_prompt.md'), prompt);
    assert.equal(g.read('~/practice/comparison.txt'), comparison);
    for (const task of CLIGame.CHAPTERS[7].challenges.slice(0, 7)) {
        for (const command of EXERCISES[`orders:${task.id}`]) g.run(command);
    }
    assert.equal(g.read('~/practice/prompt-backup.md'), prompt);
    assert.ok(g.read('~/.config/agent/system_prompt.md').startsWith(prompt));
});

test('the prompt baseline uses the example before a single new instruction is appended', () => {
    const { game } = play([], 'prompting');
    for (const task of CLIGame.CHAPTERS[4].challenges.slice(0, 3)) {
        for (const command of EXERCISES[`prompting:${task.id}`]) game.run(command);
    }
    const original = game.read('~/practice/prompt-example.txt');
    assert.equal(game.s.flags.promptBaseline.system, original);
    game.run(EXERCISES['prompting:write'][0]);
    assert.equal(game.systemPrompt(), original + '\nUse two short sentences.');
    game.run(EXERCISES['prompting:readback'][0]);
    assert.match(CLIGame.load(game.serialize()).currentChallenge().text, /What does pwd do/);
});


test('all version-three positions map to stable tasks without replacing saved work', () => {
    const old = JSON.parse(readFileSync(new URL('./fixtures/v3-chapters.json', import.meta.url), 'utf8'));
    for (const [chapter, c] of old.entries()) for (const [step, id] of c.steps.entries()) {
        const { game } = play([], c.id);
        game.put('~/my-notes.txt', CLIGame.nodes.file('Retain this note'));
        const data = JSON.parse(game.serialize());
        Object.assign(data, { version: 3, chapter, step });
        const restored = CLIGame.load(data);
        assert.equal(restored.currentChallenge().id, c.id === 'prompting' && id === 'baseline' ? 'copy_prompt' : id, `${c.id}:${id}`);
        assert.equal(restored.read('~/my-notes.txt'), 'Retain this note');
    }
});

test('the collection inspection requires both sample files, after practising one', () => {
    const { game } = play([], 'orders');
    game.s.step = CLIGame.CHAPTERS[7].challenges.findIndex(t => t.id === 'manual');
    assert.equal(game.run('file ~/downloads/image.jpg').completed.length, 0);
    assert.equal(game.run('file ~/downloads/*').completed.length, 1);
});
