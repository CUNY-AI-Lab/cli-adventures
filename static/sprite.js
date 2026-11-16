// Kale: the little sprite who lives by the prompt. It cheers when a challenge is done,
// nudges after a mistake, and gives hints when clicked. When the gateway is configured
// a small language model words its bubbles; otherwise it uses the scripted lines below.
const BitSprite = (() => {
    'use strict';

    const CHEERS = ['Nice one!', 'Yes! You got it.', 'Beep! That worked.', 'Smooth.', "That's the one!", 'Beep boop. Correct.', 'Ooh, tidy work.', 'Done. On to the next one.'];

    const ERROR_LINES = {
        not_found: "Hmm, I can't find that name here. 'ls' shows the exact spellings.",
        not_dir: "That's a file, not a directory. Files get 'cat', directories get 'cd'.",
        is_dir: "That one's a directory. 'ls' lists it, 'cd' changes into it.",
        file_as_command: "Files aren't commands! Put 'cat' in front to read it.",
        dir_as_command: "That's a directory name. Put 'cd' in front to change into it.",
        missing_arg: 'Almost! That command needs a name after it.',
        permission: 'Locked! The tip under the error says what to change.',
        syntax: 'A quote or symbol is missing. Quotes come in pairs!',
        not_installed: "That program isn't installed yet.",
        unsafe: 'Phew, pkg said no. Unverified packages are risky!',
        no_space: 'Too big for this disk! Try a smaller model.',
        not_logged_in: 'The agent needs its key before it can talk to the cloud.',
        tool_disabled: "That tool is switched off. 'agent tools' shows what's on.",
        guarded: 'Whoa, careful! We still need that.',
        exists: 'That name is already taken here.',
        no_match: "No matches. Try another word, or add -i to ignore upper and lower case.",
        offline: "This laptop is offline in the game, so downloads go nowhere. (Phew.)",
    };

    // 'quoted' commands, but not the apostrophes in words like you're
    const QUOTED = /(?<=^|[\s(])'([^'\n]+?)'(?=[\s.,;:!?)]|$)/g;
    const stripAnsi = text => text.replace(/\u001b\[[\d;]*m/g, '');

    const HELLOS = [
        "Howdy there, partner! I'm Kale. Ready for adventure?",
        "Well, look who wandered in. I'm Kale. Shall we?",
        'Ahoy! Kale here. The prompt awaits.',
        "Greetings, traveller. I'm Kale, and I know things.",
        "Oh good, a human. I'm Kale. Let's cause some output.",
        'Salutations! Kale, at your service. Mostly.',
        "Hello, hello. I'm Kale, your leafy sidekick.",
        "Psst. I'm Kale. Stick with me, I photosynthesize.",
    ];
    const HELLOS_AGAIN = [
        'Back again, partner? Kale kept your spot warm.',
        'Welcome back! The prompt missed you. I was fine.',
        'Ah, the return. Kale remembers everything.',
        'Howdy again! Same terminal, fresh courage.',
    ];
    const IDLE_WAITS = [45000, 120000];
    const IDLE_WINDOW = 5 * 60000;

    const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pick = list => list[Math.floor(Math.random() * list.length)];

    function create({ root, button, bubble, text, live, name, closeButton, canvas, ask, ladder, context, onLayout }) {
        let enabled = true;
        let asleep = false;
        let hideTimer = null;
        let moodTimer = null;
        let idleTimer = null;
        let request = 0;
        let asking = null;      // the model request in flight, so a newer line can cancel it
        let hinting = false;    // one hint at a time: extra clicks while Kale thinks do nothing
        let streak = { id: null, errors: 0, misses: 0, hints: 0 };
        let lastFailure = null;
        const arrived = Date.now();
        let nudges = 0;         // idle check-ins so far this visit

        function setMood(mood, hold = 2400) {
            root.dataset.mood = mood;
            clearTimeout(moodTimer);
            if (mood !== 'idle') moodTimer = setTimeout(() => { root.dataset.mood = asleep ? 'sleep' : 'idle'; }, hold);
        }

        function animate(name) {
            root.classList.remove('is-jumping', 'is-shaking');
            if (reduceMotion()) return;
            void root.offsetWidth;
            root.classList.add(name);
        }

        // Room under the output while a bubble shows, so it never covers the latest lines
        function layout() {
            const terminal = root.parentElement;
            terminal.classList.toggle('has-bubble', !bubble.hidden);
            if (!bubble.hidden) terminal.style.setProperty('--bubble-space', `${bubble.offsetHeight + 16}px`);
            root.dispatchEvent(new Event('cli:help-layout',{bubbles:true}));
            if (onLayout) onLayout();
        }

        function hide() {
            bubble.hidden = true;
            clearTimeout(hideTimer);
            layout();
        }

        function scheduleHide(ms) {
            clearTimeout(hideTimer);
            hideTimer = setTimeout(() => {
                if (bubble.matches(':hover, :focus-within')) scheduleHide(2000);
                else hide();
            }, ms);
        }

        // Plain text with 'quoted' commands shown as code
        function render(message) {
            text.replaceChildren();
            message.split(QUOTED).forEach((part, i) => {
                if (i % 2) {
                    const code = document.createElement('code');
                    code.textContent = part;
                    text.append(code);
                } else if (part) {
                    text.append(part);
                }
            });
        }

        // Records where a line came from (model or script) without showing it
        function setSource(model) {
            bubble.dataset.source = model ? 'model' : 'script';
        }

        function say(message, { mood = 'idle', hold = 9000, model = false } = {}) {
            if (!enabled || !message) return;
            request++;
            if (asking) { asking.abort(); asking = null; }
            hinting = false;
            bubble.classList.remove('is-thinking');
            setSource(model);
            render(message);
            live.textContent = `Kale says: ${message.replace(QUOTED, '$1')}`;
            bubble.hidden = false;
            layout();
            setMood(mood, Math.min(hold, 4000));
            scheduleHide(hold);
        }

        // Ask the model for a line, showing dots meanwhile; fall back to the scripted line,
        // also when the reply says more than this step allows
        async function sayFromModel(payload, fallback, options, accept = () => true) {
            if (!enabled) return;
            const mine = ++request;
            // A newer line replaces this one: stop waiting for (and paying for) the old request
            if (asking) asking.abort();
            const controller = typeof AbortController === 'function' ? new AbortController() : null;
            asking = controller;
            bubble.classList.add('is-thinking');
            setSource(false);
            text.textContent = 'Kale is thinking…';
            bubble.hidden = false;
            layout();
            clearTimeout(hideTimer);
            const reply = await ask(payload, controller ? controller.signal : undefined);
            if (asking === controller) asking = null;
            if (mine !== request) return;
            const usable = !!reply && accept(reply);
            say(usable ? reply : fallback, { ...options, model: usable });
        }

        function payload(event, extra = {}) {
            const ctx = context();
            return { kind: 'sprite', event, chapter: ctx.chapter, challenge: ctx.challenge, cwd: ctx.cwd, ...extra };
        }

        function track() {
            const id = context().challengeId;
            if (streak.id !== id) { streak = { id, errors: 0, misses: 0, hints: 0 }; lastFailure = null; }
        }

        // One step up the hint ladder; the coach decides how far Kale may go
        function hint() {
            track();
            if (asleep) {
                say("Zzz… I'm napping while you try these on your own.", { mood: 'sleep', hold: 5000 });
                return;
            }
            // While a hint is on its way, more clicks neither climb the ladder nor call the model again
            if (hinting) return;
            hinting = true;
            streak.hints++;
            const h = ladder.next(lastFailure || {});
            sayFromModel(payload('hint', { ...lastFailure, level: h.level, allowed: h.text, hint: h.reveal }), h.text, { mood: 'idle', hold: 14000 },
                reply => !ladder.leaks(reply, h.level));
        }

        function confetti(big) {
            if (reduceMotion() || !canvas.getContext) return;
            const ctx = canvas.getContext('2d');
            const ratio = window.devicePixelRatio || 1;
            canvas.width = innerWidth * ratio;
            canvas.height = innerHeight * ratio;
            canvas.hidden = false;
            const colors = ['#2f6b34', '#4f9a48', '#86c96f', '#cfe3b4', '#7fbf7f'];
            const from = button.getBoundingClientRect();
            const pieces = Array.from({ length: big ? 220 : 90 }, () => {
                const x = big ? Math.random() * innerWidth : from.left + from.width / 2;
                const y = big ? -20 - Math.random() * innerHeight * 0.3 : from.top;
                const angle = big ? Math.PI / 2 + (Math.random() - 0.5) : -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
                const speed = big ? 2 + Math.random() * 3 : 6 + Math.random() * 7;
                return {
                    x: x * ratio, y: y * ratio, vx: Math.cos(angle) * speed * ratio, vy: Math.sin(angle) * speed * ratio,
                    size: (5 + Math.random() * 6) * ratio, rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 0.3,
                    color: pick(colors), round: Math.random() < 0.3,
                };
            });
            const start = performance.now();
            const length = big ? 4200 : 2600;
            const frame = now => {
                const t = now - start;
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.globalAlpha = Math.max(0, Math.min(1, (length - t) / 700));
                for (const p of pieces) {
                    p.vy += 0.18 * ratio;
                    p.vx *= 0.99;
                    p.x += p.vx;
                    p.y += p.vy;
                    p.rot += p.spin;
                    ctx.save();
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.fillStyle = p.color;
                    if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.size / 2.4, 0, Math.PI * 2); ctx.fill(); }
                    else ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
                    ctx.restore();
                }
                if (t < length) requestAnimationFrame(frame);
                else { ctx.clearRect(0, 0, canvas.width, canvas.height); canvas.hidden = true; }
            };
            requestAnimationFrame(frame);
        }

        // React to one command's result from the engine
        function react(result, command) {
            track();
            if (asleep) {
                if (result.completed.length) animate('is-jumping');
                else if (result.error) animate('is-shaking');
                return;
            }
            if (result.gameComplete) {
                animate('is-jumping');
                say("You did it! Every chapter, from the command line.", { mood: 'happy', hold: 12000 });
                confetti(true);
                return;
            }
            if (result.chapterComplete) {
                animate('is-jumping');
                say(result.chapterComplete.outro, { mood: 'happy', hold: 9000 });
                confetti(false);
                return;
            }
            if (result.completed.length) {
                animate('is-jumping');
                say(pick(CHEERS), { mood: 'happy', hold: 3500 });
                return;
            }
            if (result.prompt === 'approval') {
                say("The agent is asking permission. Read exactly what it wants to run, then answer 'y' or 'n'.", { mood: 'worried', hold: 14000 });
                return;
            }
            if (!result.error) {
                lastFailure = null;
                // Commands that work but do not solve it: after three, Kale checks in once
                if (!asleep && ++streak.misses === 3) hint();
                return;
            }
            streak.errors++;
            const code = result.error.code;
            const repeated = lastFailure?.command === command ? lastFailure.attempts + 1 : 1;
            lastFailure = {command, output:stripAnsi(result.output || result.error.message || '').slice(0,600), code, attempts:repeated};
            const step = ladder.onError(lastFailure);
            let fallback = step.specific ? step.text : ERROR_LINES[code] || step.text;
            if (code === 'unknown_command' && result.events?.[0]?.meta?.suggestion) {
                fallback = `The shell does not recognize '${result.error.cmd}'. Did you mean '${result.events[0].meta.suggestion}'?`;
            }
            // Concrete shell diagnostics are immediate and keep their meaning after repeated errors.
            // Model wording is reserved for cases where the shell did not give a specific diagnosis.
            if (step.specific || ERROR_LINES[code] || code === 'unknown_command') {
                say(fallback, { mood:'worried', hold:14000 });
                return;
            }
            sayFromModel(
                payload(streak.errors >= 3 ? 'stuck' : 'error', { ...lastFailure, level:step.level, allowed:fallback }),
                fallback,
                { mood:'worried', hold:14000 },
                reply => !ladder.leaks(reply, step.level),
            );
        }

        // Kale checks in when a new arrival goes quiet: the next scripted hint after 45
        // seconds, one more two minutes later, and only in the first five minutes of a visit.
        // These never call the model, and never fire while the tab is hidden, the player is
        // typing, or a bubble is already up. After that Kale waits to be clicked.
        function activity(inputEmpty) {
            clearTimeout(idleTimer);
            if (!enabled || nudges >= IDLE_WAITS.length) return;
            const wait = IDLE_WAITS[nudges];
            if (Date.now() + wait - arrived > IDLE_WINDOW) return;
            idleTimer = setTimeout(() => {
                if (!asleep && !hinting && !document.hidden && inputEmpty() && bubble.hidden) {
                    nudges++;
                    track();
                    say(ladder.next(lastFailure || {}).text, { mood: 'idle', hold: 12000 });
                }
                activity(inputEmpty);
            }, wait);
        }

        root.addEventListener('animationend', e => {
            if (e.animationName === 'bit-jump' || e.animationName === 'bit-shake') root.classList.remove('is-jumping', 'is-shaking');
        });
        button.addEventListener('click', () => {
            animate('is-jumping');
            hint();
        });
        closeButton.addEventListener('click', hide);
        bubble.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });

        return {
            say, react, hint, confetti, activity, hide,
            greet(again) { say(pick(again ? HELLOS_AGAIN : HELLOS), { mood: 'happy', hold: 6000 }); },
            // During a chapter review Kale naps: no hints, no model calls
            setAsleep(on) {
                asleep = on;
                root.dataset.mood = on ? 'sleep' : 'idle';
                button.setAttribute('aria-label', on ? 'Kale is napping during the review' : 'Ask Kale for a hint');
                if (on) hide();
            },
            setEnabled(on) {
                enabled = on;
                button.hidden = !on;
                if (!on) hide();
            },
        };
    }

    return { create };
})();
