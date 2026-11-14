// The settle effect on a success line, after the Codex CLI shimmer: a band of brightness
// crosses the text once. Ahead of the band each letter is absent; inside it the letter
// counts up the alphabet (a digit up the digits) to its own value; behind it the letter
// rests, faint. The page controller calls Shimmer.settle(line, text).
(function (root) {
    'use strict';

    const HALF_WIDTH = 5;      // characters either side of the band's centre
    const SPEED = 26;          // characters the band crosses per second
    const REST = 0.5;          // opacity a settled letter keeps

    const SETS = ['abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '0123456789'];

    // Brightness (0..1) of a character `dist` places from the band's centre.
    // Codex uses this raised cosine: full at the centre, zero at the edge, smooth between.
    function glow(dist) {
        const d = Math.abs(dist);
        return d >= HALF_WIDTH ? 0 : 0.5 * (1 + Math.cos(Math.PI * d / HALF_WIDTH));
    }

    // The glyph `steps` places before `char` in its own set; other marks do not cycle.
    function behind(char, steps) {
        const set = SETS.find(s => s.includes(char));
        if (!set || steps <= 0) return char;
        return set[(set.indexOf(char) - steps + set.length * steps) % set.length];
    }

    // What character `index` of `text` shows when the band's centre is at `centre`.
    function frame(text, index, centre) {
        const ahead = index - centre;
        if (ahead >= HALF_WIDTH) return { glyph: text[index], glow: 0, opacity: 0 };
        const g = glow(ahead);
        if (ahead > 0) return { glyph: behind(text[index], Math.ceil(ahead)), glow: g, opacity: g };
        return { glyph: text[index], glow: g, opacity: REST + (1 - REST) * g };
    }

    function settle(line, text) {
        const still = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
        line.classList.add('shimmer');
        if (still || !root.requestAnimationFrame) {
            line.textContent = text;
            line.classList.add('is-settled');
            return;
        }
        // A screen reader hears the finished text once; the moving letters are for the eye
        const spoken = document.createElement('span');
        spoken.className = 'visually-hidden';
        spoken.textContent = text;
        const shown = document.createElement('span');
        shown.setAttribute('aria-hidden', 'true');
        const cells = Array.from(text, char => {
            if (char === ' ') { shown.append(' '); return null; }
            const cell = document.createElement('span');
            cell.className = 'shimmer-cell';
            cell.style.opacity = '0';
            cell.textContent = char;
            shown.append(cell);
            return cell;
        });
        line.replaceChildren(spoken, shown);

        const chars = Array.from(text);
        let start = null;
        function tick(now) {
            if (start === null) start = now;
            const centre = -HALF_WIDTH + (now - start) / 1000 * SPEED;
            cells.forEach((cell, i) => {
                if (!cell) return;
                const f = frame(chars, i, centre);
                if (cell.textContent !== f.glyph) cell.textContent = f.glyph;
                cell.style.opacity = f.opacity.toFixed(3);
                cell.style.setProperty('--glow', f.glow.toFixed(3));
            });
            if (centre < chars.length + HALF_WIDTH && line.isConnected) root.requestAnimationFrame(tick);
            else { line.textContent = text; line.classList.add('is-settled'); }
        }
        root.requestAnimationFrame(tick);
    }

    const api = { settle, frame, glow, behind, HALF_WIDTH, REST };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.Shimmer = api;
})(typeof window !== 'undefined' ? window : globalThis);
