// The coach: what the game knows about the player, kept in plain code the model never sees.
// - Skills: a running estimate per concept, from what each command did (not what it said).
// - The hint ladder: six steps from encouragement to the exact command. How high Kale may go
//   is capped by the player's errors, time and skill, never by what they type to Kale.
//   A click at the cap gets a pointer to the page instead (the menus, Tab, the path).
// - The review: when a chapter ends, Kale naps and the player does two short tasks alone,
//   chosen from their weakest concepts, spacing out recently passed skills. Results feed skills.
const Coach = (() => {
    'use strict';

    const KEY_VERSION = 1;

    // Concepts in the order the chapters teach them; `chapter` is where each first appears
    const CONCEPTS = [
        { id: 'navigate', label: 'Moving around', chapter: 0, commands: ['cd', 'pwd', 'ls'],
          idea: "'ls' lists names, 'cd' changes directory, and 'pwd' shows your current directory.",
          question: "Use 'pwd' to check where you are before choosing a path." },
        { id: 'read', label: 'Reading files', chapter: 0, commands: ['cat', 'less', 'head', 'tail'],
          idea: "'cat' displays a file. Give it the file name or its path.",
          question: "Which file has it, and is it even in this directory?" },
        { id: 'organize', label: 'Making and moving files', chapter: 0, commands: ['mkdir', 'touch', 'cp', 'mv', 'rm'],
          idea: "'mkdir' creates a directory. 'cp' copies a file, and 'mv' moves or renames one.",
          question: "What should exist when you're done, and where?" },
        { id: 'archives', label: 'Archives', chapter: 0, commands: ['unzip', 'zip', 'tar'],
          idea: "'unzip' needs an archive name. It extracts files into your current directory.",
          question: "I wonder which directory the archive is in." },
        { id: 'permissions', label: 'Permissions', chapter: 2, commands: ['chmod'],
          idea: "'ls -l' shows permissions. 'chmod' changes who can read, write or run a file.",
          question: "Who can read that file right now? 'ls -l' will tell on them." },
        { id: 'environment', label: 'Variables and programs', chapter: 2, commands: ['export', 'env', 'which', 'pkg', 'agent'],
          idea: "'export NAME=value' sets a variable. 'which' locates an installed program.",
          question: "What name and value is the program expecting?" },
        { id: 'processes', label: 'Processes and disk', chapter: 2, commands: ['ps', 'kill', 'df', 'du', 'models'],
          idea: "'ps' lists processes. 'df -h' reports free disk space.",
          question: "What's running, and what's free? Something reports that." },
        { id: 'search', label: 'Searching text', chapter: 1, commands: ['grep', 'wc', 'find'],
          idea: "'grep' searches text. Give it the word to find, then the file to search.",
          question: "What word would be on the line you want?" },
        { id: 'redirect', label: 'Writing output to files', chapter: 1, commands: ['echo'],
          idea: "'>' replaces a file's contents. '>>' adds to the end without replacing them.",
          question: "What text, into which file?" },
        { id: 'scripts', label: 'Scripts and schedules', chapter: 8, commands: ['sh', 'crontab', 'file', 'curl'],
          idea: "'crontab -l' lists scheduled jobs, 'file' identifies what a file really is. Trust neither blindly.",
          question: "What runs without being asked, and who scheduled it?" },
    ];
    const BY_ID = Object.fromEntries(CONCEPTS.map(c => [c.id, c]));
    const BY_COMMAND = {};
    for (const c of CONCEPTS) for (const cmd of c.commands) BY_COMMAND[cmd] = c.id;

    const LEVELS = ['encourage', 'restate', 'concept', 'question', 'approach', 'command'];
    const START = 0.3;      // skill before any evidence
    const RATE = 0.3;       // how far one command moves the estimate
    const REVIEW_RATE = 0.5; // a solo review task counts for more
    const STUCK_MS = 90000;

    // The concepts a command line exercises: its programs, plus pipes and redirects
    function conceptsOf(line) {
        const found = new Set();
        for (const part of String(line).split(/\||&&|;/)) {
            const word = part.trim().split(/\s+/)[0];
            if (BY_COMMAND[word]) found.add(BY_COMMAND[word]);
        }
        if (/\|/.test(line)) found.add('search');
        if (/>/.test(line)) found.add('redirect');
        return [...found];
    }

    // The command a challenge's official hint shows, e.g. "Type 'cd documents'" -> cd documents
    function hintCommand(hint) {
        const quoted = [...String(hint || '').matchAll(/'([^']+)'/g)].map(m => m[1].trim());
        const command = quoted.filter(value => BY_COMMAND[value.split(/\s+/)[0]]).at(-1) || '';
        const program = command.split(/\s+/)[0] || '';
        return { command, program, needsArg: command.includes(' '), concept: BY_COMMAND[program] || null };
    }

    // A challenge as a full sentence, whatever punctuation it came with
    const sentence = text => String(text).trim().replace(/[.:;,]*$/, '.');

    // What Kale says when clicked again before the player has earned the next step: pointers
    // to the page itself, in order, then round again. None of them names the answer.
    const ASIDES = [
        () => "The Commands menu explains each command and its arguments.",
        () => 'Type the first letters of a name, then press Tab to complete it.',
        ctx => `The status bar says you're in ${ctx.cwd || '~'}. Check paths from there.`,
        () => 'Up arrow recalls your last command. Typos are fixable.',
        () => "Open Hint under the challenge for a worked example.",
    ];

    const normalize = text => String(text).toLowerCase().replace(/[`'"]/g, '').replace(/\s+/g, ' ').trim();

    // Diagnose only what the command and shell error establish; never guess the filesystem.
    function failureAdvice(ctx) {
        const command = String(ctx.command || '').trim();
        const output = String(ctx.output || '').replace(/\u001b\[[\d;]*m/g, '');
        const code = ctx.code || '';
        if (!command || (!output && !code)) return '';
        const words = command.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
        const program = words[0] || '';
        const args = words.slice(1).map(w => w.replace(/^['"]|['"]$/g, ''));
        const cwd = String(ctx.cwd || '~');
        const repeated = Number(ctx.attempts) >= 2;
        if (code === 'missing_arg' || /missing (?:file|destination|operand|argument)|usage:/i.test(output)) {
            if (['mv', 'cp'].includes(program)) return `'${program}' needs a source and a destination. Add both paths after the command, separated by a space.`;
            if (program === 'unzip') return `Add the archive name after 'unzip'. Use 'ls' to check its spelling in ${cwd}.`;
            return `Add the required name or path after '${program}'. The Commands menu shows its syntax.`;
        }
        if (code === 'not_found' || /no such file|cannot find|can't find|cannot stat|not found/i.test(output)) {
            if (/command not found/i.test(output)) return `The shell does not recognize '${program}'. Check its spelling in Commands.`;
            const folder = cwd.replace(/\/$/, '').split('/').at(-1);
            const duplicated = args.find(path => !path.startsWith('/') && !path.startsWith('~') && folder && path.split('/')[0] === folder);
            if (duplicated) return `You're already in ${cwd}. Starting a path with '${folder}/' looks for another ${folder} inside it. Check the path from here.`;
            if (program === 'mv' || program === 'cp') return repeated
                ? `That path error happened again. From ${cwd}, check the source and destination separately with 'ls' before retrying.`
                : `A source or destination path could not be found from ${cwd}. Check both with 'ls'; don't create another directory until you've checked the destination.`;
            return `That path wasn't found from ${cwd}. Use 'ls' to check the names here, or start a home-directory path with '~/'.`;
        }
        if (code === 'not_dir' || /not a directory/i.test(output)) return `That path names a file. Use 'cd' for directories and 'cat' to read a file.`;
        if (code === 'is_dir' || /is a directory/i.test(output)) return `That path names a directory. Use 'ls' to see the files inside it.`;
        if (code === 'permission' || /permission denied/i.test(output)) return `Access was denied. Check the permissions with 'ls -l' before changing them.`;
        if (code === 'exists' || /file exists|already exists/i.test(output)) return `That name already exists. Use 'ls' to check it before choosing a different name or continuing.`;
        return '';
    }

    function create(saved) {
        let s = null;
        try { s = saved ? JSON.parse(saved) : null; } catch (_) { s = null; }
        if (!s || s.v !== KEY_VERSION) s = { v: KEY_VERSION, skills: {}, log: [], reviews: [] };
        // Per-challenge working state is not saved: a reload starts the ladder fresh
        let here = { id: null, start: 0, errors: 0, level: -1, asides: 0 };
        let pending = null; // the last hint shown, until the next command shows whether it was used

        const skill = id => (Object.hasOwn(s.skills, id) ? s.skills[id] : START);
        const nudge = (id, outcome, rate) => { s.skills[id] = skill(id) + rate * (outcome - skill(id)); };

        function enter(id, now) {
            if (here.id === id) return;
            here = { id, start: now, errors: 0, level: -1, asides: 0 };
            pending = null;
        }

        // The highest ladder step Kale may use right now: more help after errors, time stuck
        // or low skill; less once the concept is solid
        function cap(ctx) {
            enter(ctx.challengeId, ctx.now);
            const concept = hintCommand(ctx.hint).concept;
            let c = 1 + here.errors;
            if (ctx.now - here.start > STUCK_MS) c++;
            if (concept && skill(concept) < 0.4) c++;
            if (concept && skill(concept) >= 0.75) c--;
            return Math.max(1, Math.min(5, c));
        }

        // The words for one ladder step. Only the top step names the command.
        function text(level, ctx) {
            const h = hintCommand(ctx.hint);
            const concept = BY_ID[h.concept];
            switch (LEVELS[level]) {
                case 'encourage': return 'Try one step at a time. Start by checking your current directory.';
                case 'restate': return sentence(ctx.challenge);
                case 'concept': return concept ? concept.idea : sentence(ctx.challenge);
                case 'question': return concept ? concept.question : 'Check the current directory and the names shown by ls.';
                case 'approach': return h.program
                    ? (h.needsArg ? `Use '${h.program}' with the name or path required by this challenge.` : `Run '${h.program}' without an argument.`)
                    : ctx.hint;
                default: return ctx.hint;
            }
        }

        // Clicking Kale: one step further up the ladder, never past the cap
        function nextHint(ctx) {
            const ceiling = cap(ctx);
            const level = Math.min(ceiling, Math.max(1, here.level + 1));
            const held = level <= here.level; // at the cap: the same step again
            here.level = level;
            s.shown = (s.shown || 0) + 1;
            const h = hintCommand(ctx.hint);
            pending = { challenge: ctx.challengeId, level, program: h.program, at: ctx.now };
            // At the cap a click still earns something new: the next pointer to the page itself
            const aside = held && level < 5;
            const advice = level < 5 ? failureAdvice(ctx) : '';
            const words = advice || (aside ? ASIDES[here.asides++ % ASIDES.length](ctx) : text(level, ctx));
            return { level, ceiling, held, name: LEVELS[level], text: words, reveal: level === 5 ? ctx.hint : '' };
        }

        // Kale's line after a failed command: the step the cap allows, without the command itself
        function errorHint(ctx) {
            const level = Math.min(cap(ctx), 4);
            const advice = failureAdvice(ctx);
            return { level, name: LEVELS[level], text: advice || text(level, ctx), specific: !!advice };
        }

        // A model's reply below the top step must not contain the exact command
        function leaks(reply, ctx, level) {
            if (level >= 5) return false;
            const commands = [...String(ctx.hint || '').matchAll(/'([^']+)'/g)].map(m => m[1].trim());
            return commands.some(command => BY_COMMAND[command.split(/\s+/)[0]] && command.includes(' ') && normalize(reply).includes(normalize(command)));
        }

        // One command's result: update skills, the challenge's error count and the hint log
        function observe({ line, ok, completed, challengeId, hint, now }) {
            enter(challengeId, now);
            let concepts = conceptsOf(line);
            // A command the shell did not know still tells us about the concept being practised
            if (!concepts.length && !ok) concepts = [hintCommand(hint).concept].filter(Boolean);
            const helped = pending && pending.level >= 4;
            for (const id of concepts) nudge(id, ok ? (helped ? 0.5 : 1) : 0, RATE);
            if (!ok) here.errors++;
            if (pending) {
                const program = String(line).trim().split(/\s+/)[0];
                const used = !!pending.program && program === pending.program;
                s.log.push({ challenge: pending.challenge, level: pending.level, used, ok: !!ok, completed: !!completed, seconds: Math.round((now - pending.at) / 1000) });
                if (s.log.length > 300) s.log.splice(0, s.log.length - 300);
                // Fade: help that was taken up and worked steps back down
                if (used && ok && !completed) here.level = Math.max(0, here.level - 2);
                pending = null;
            }
        }

        // Skills for the concepts taught up to `chapter`, in teaching order
        function skills(chapter) {
            return CONCEPTS.filter(c => c.chapter <= chapter).map(c => {
                const p = skill(c.id);
                const seen = Object.hasOwn(s.skills, c.id);
                return { id: c.id, label: c.label, p, band: !seen ? 'new' : p >= 0.75 ? 'solid' : p >= 0.45 ? 'getting there' : 'practising' };
            });
        }

        function hintStats() {
            const shown = s.shown || s.log.length;
            const used = s.log.filter(e => e.used).length;
            const worked = s.log.filter(e => e.used && e.ok).length;
            return { shown, used, worked };
        }

        // Give solid skills a chapter's gap after a passed review. Struggling skills
        // stay eligible immediately; within each group, practise the weakest first.
        function pickReview(chapter, mode, count = 2) {
            const order = id => CONCEPTS.findIndex(c => c.id === id);
            const candidates = CONCEPTS
                .filter(c => c.chapter <= chapter && TASKS[c.id] && TASKS[c.id].modes.includes(mode))
                .map(c => ({ id: c.id, p: skill(c.id), recent: skill(c.id) >= 0.75 && s.reviews.some(r => r.chapter === chapter - 1 && r.concept === c.id && r.passed) }))
                .sort((a, b) => Number(a.recent) - Number(b.recent) || a.p - b.p || order(a.id) - order(b.id))
                .slice(0, count)
                .sort((a, b) => order(a.id) - order(b.id));
            return candidates.map(c => {
                const task = TASKS[c.id];
                const root = `~/review/chapter-${chapter + 1}`;
                // Each chapter has fresh practice materials so an earlier answer cannot
                // silently complete a later review. Paths remain explicit from any cwd.
                const scoped = io => ({
                    ...Object.fromEntries(['mkdir', 'write', 'isFile', 'isDir', 'read', 'mode'].map(key => [key, (path, ...args) => io[key](path.replace('~/review', root), ...args)])),
                    env: name => io.env(name),
                    cwd: async () => (await io.cwd()).replace(`/review/chapter-${chapter + 1}`, '/review'),
                });
                return { concept: c.id, label: BY_ID[c.id].label, modes: task.modes, brief: task.brief,
                    text: task.text.replaceAll('~/review', root),
                    setup: io => task.setup(scoped(io)), check: io => task.check(scoped(io)) };
            });
        }

        function recordReview(concept, passed, chapter) {
            nudge(concept, passed ? 1 : 0, REVIEW_RATE);
            s.reviews.push({ chapter, concept, passed });
        }

        return {
            cap, nextHint, errorHint, leaks, observe, skills, hintStats, pickReview, recordReview,
            serialize: () => JSON.stringify(s),
            export: () => JSON.parse(JSON.stringify(s)),
        };
    }

    // Review tasks. Each sets up its own files under ~/review, so it never depends on what the
    // chapter left behind, and checks the end state, so any correct command counts.
    // `io` is the same small interface for the simulator and for the real Linux.
    const TASKS = {
        navigate: {
            modes: ['sim', 'real'],
            brief: 'Enter the review inbox',
            text: 'Change into ~/review/inbox. Reuse the home-directory shortcut from the adventure.',
            setup: io => io.mkdir('~/review/inbox'),
            check: async io => (await io.cwd()).endsWith('/review/inbox'),
        },
        read: {
            modes: ['sim', 'real'],
            brief: 'Name a directory from the clue',
            text: 'Read ~/review/clue.txt. Use its code word as the name of a new directory inside ~/review.',
            setup: io => io.write('~/review/clue.txt', 'The code word is: lantern\n'),
            check: io => io.isDir('~/review/lantern'),
        },
        organize: {
            modes: ['sim', 'real'],
            brief: 'Move review notes into keep',
            text: 'Create ~/review/keep and move ~/review/notes.txt into it. Reuse mkdir and mv.',
            setup: io => io.write('~/review/notes.txt', 'Keep this one.\n'),
            check: async io => await io.isFile('~/review/keep/notes.txt') && !(await io.isFile('~/review/notes.txt')),
        },
        permissions: {
            modes: ['sim', 'real'],
            brief: 'Make the review key private',
            text: 'Make ~/review/secret.key readable and writable by you only (no one else).',
            setup: io => io.write('~/review/secret.key', 'not-a-real-key\n', 0o644),
            check: async io => (await io.mode('~/review/secret.key')) === '600',
        },
        environment: {
            modes: ['sim'],
            brief: 'Save $PATH in path.txt',
            text: 'Save the value of $PATH in ~/review/path.txt. Combine echo with the file-writing operator.',
            setup: io => io.mkdir('~/review'),
            check: async io => ((await io.read('~/review/path.txt')) || '').trim() === await io.env('PATH'),
        },
        search: {
            modes: ['sim', 'real'],
            brief: 'Find ERROR; name a directory',
            text: '~/review/log.txt has one ERROR line naming a user. Find it, then create a directory named after that user inside ~/review.',
            setup: io => io.write('~/review/log.txt', 'INFO backup done by sam\nINFO login by ana\nERROR disk full, reported by priya\nINFO logout by ana\n'),
            check: io => io.isDir('~/review/priya'),
        },
        redirect: {
            modes: ['sim', 'real'],
            brief: 'Write all clear to status.txt',
            text: "Save the words all clear into a new file, ~/review/status.txt.",
            setup: io => io.mkdir('~/review'),
            check: async io => /all clear/i.test((await io.read('~/review/status.txt')) || ''),
        },
    };

    return { create, CONCEPTS, LEVELS, TASKS, conceptsOf, hintCommand, failureAdvice };
})();

if (typeof module !== 'undefined') module.exports = Coach;
