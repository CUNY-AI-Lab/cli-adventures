// The name before @cail in the prompt: two random words, new on every page load, such as
// fuzzy-koala. It is decoration only. It is never saved, sent anywhere or given to the
// machine, where the user is always `guest`.
(function (root) {
    'use strict';

    const FIRST = ['fuzzy', 'curly', 'leafy', 'frilly', 'crisp', 'mossy', 'sleepy', 'gentle', 'quiet', 'sunny',
        'breezy', 'dewy', 'nimble', 'plucky', 'merry', 'mellow', 'peppy', 'snug', 'tidy', 'wobbly',
        'zesty', 'bouncy', 'cosy', 'dapper', 'fluffy', 'jolly', 'lucky', 'perky', 'rustic', 'spry'];
    const SECOND = ['koala', 'spiral', 'otter', 'sprout', 'pebble', 'acorn', 'badger', 'beetle', 'clover', 'comet',
        'cricket', 'fennel', 'finch', 'gecko', 'heron', 'lemur', 'maple', 'marmot', 'newt', 'orbit',
        'panda', 'pickle', 'puffin', 'quokka', 'radish', 'robin', 'tadpole', 'turnip', 'walrus', 'wombat'];

    // A whole number below `n`, from the browser's random source where there is one
    function below(n) {
        const c = root.crypto;
        if (c && c.getRandomValues) return c.getRandomValues(new Uint32Array(1))[0] % n;
        return Math.floor(Math.random() * n);
    }

    function make(pick = below) {
        return `${FIRST[pick(FIRST.length)]}-${SECOND[pick(SECOND.length)]}`;
    }

    const api = { make, name: make(), FIRST, SECOND };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.Handle = api;
})(typeof window !== 'undefined' ? window : globalThis);
