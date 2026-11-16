(function (root) {
    'use strict';
    function constrain(rect, bounds) {
        const width = Math.max(Math.min(320, bounds.width), Math.min(rect.width, bounds.width));
        const height = Math.max(Math.min(260, bounds.height), Math.min(rect.height, bounds.height));
        return {width, height, x:Math.max(0, Math.min(rect.x, bounds.width - width)), y:Math.max(0, Math.min(rect.y, bounds.height - height))};
    }
    if (typeof module !== 'undefined') module.exports = {constrain};
    if (!root.document) return;
    const canvas = document.getElementById('terminalCanvas'), win = document.getElementById('terminalWindow');
    if (!canvas || !win) return;
    const title = win.querySelector('.title-bar'), grip = win.querySelector('.window-title');
    const desktop = matchMedia('(min-width: 960px)');
    const key = 'cail-terminal-layout-v1';
    let normalized = null, rect, gesture = null;
    try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (saved && ['x','y','width','height'].every(k => Number.isFinite(saved[k]) && saved[k] >= 0 && saved[k] <= 1)) normalized = saved;
    } catch {}
    const bounds = () => ({width:canvas.clientWidth, height:canvas.clientHeight});
    function remember() {
        const b = bounds();
        if (!b.width || !b.height) return;
        normalized = {x:rect.x/b.width,y:rect.y/b.height,width:rect.width/b.width,height:rect.height/b.height};
        try { localStorage.setItem(key, JSON.stringify(normalized)); } catch {}
    }
    function paint(next) {
        rect = constrain(next, bounds());
        Object.assign(win.style, {left:`${rect.x}px`,top:`${rect.y}px`,width:`${rect.width}px`,height:`${rect.height}px`});
    }
    function layout() {
        grip.tabIndex = desktop.matches ? 0 : -1;
        if (!desktop.matches) { win.removeAttribute('style'); return; }
        const b = bounds();
        if (!b.width || !b.height) return;
        const n = normalized || {x:0,y:0,width:1,height:1};
        paint({x:n.x*b.width,y:n.y*b.height,width:n.width*b.width,height:n.height*b.height});
    }
    function adjust(start, mode, dx, dy) {
        if (mode === 'move') return {...start,x:start.x+dx,y:start.y+dy};
        const next = {...start}, b = bounds();
        if (mode.includes('e')) next.width = Math.min(b.width-start.x, Math.max(Math.min(320,b.width),start.width+dx));
        if (mode.includes('s')) next.height = Math.min(b.height-start.y, Math.max(Math.min(260,b.height),start.height+dy));
        if (mode.includes('w')) { next.x = Math.max(0,Math.min(start.x+dx,start.x+start.width-Math.min(320,b.width))); next.width = start.width+start.x-next.x; }
        if (mode.includes('n')) { next.y = Math.max(0,Math.min(start.y+dy,start.y+start.height-Math.min(260,b.height))); next.height = start.height+start.y-next.y; }
        return next;
    }
    function start(event, mode) {
        if (!desktop.matches || event.button !== 0 || win.classList.contains('is-expanded')) return;
        if (mode === 'move' && event.target.closest('button,a')) return;
        event.preventDefault();
        gesture = {mode,x:event.clientX,y:event.clientY,rect:{...rect},target:event.currentTarget,id:event.pointerId};
        event.currentTarget.setPointerCapture(event.pointerId);
        win.classList.add('is-adjusting');
    }
    function move(event) {
        if (!gesture || event.pointerId !== gesture.id) return;
        paint(adjust(gesture.rect,gesture.mode,event.clientX-gesture.x,event.clientY-gesture.y));
    }
    function end(event) {
        if (!gesture || event.pointerId !== gesture.id) return;
        if (event.type === 'pointercancel') paint(gesture.rect);
        gesture = null; win.classList.remove('is-adjusting'); remember();
    }
    function wire(element, mode) {
        element.addEventListener('pointerdown',e=>start(e,mode));
        element.addEventListener('pointermove',move);
        element.addEventListener('pointerup',end);
        element.addEventListener('pointercancel',end);
        element.addEventListener('keydown',e=>{
            if (!desktop.matches || win.classList.contains('is-expanded') || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
            e.preventDefault(); const step=e.shiftKey?1:10;
            paint(adjust(rect,mode,e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0,e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0)); remember();
        });
    }
    grip.removeAttribute('aria-hidden'); grip.setAttribute('role','button');
    grip.setAttribute('aria-label','Move terminal. Use arrow keys to reposition.');
    title.title = 'Drag to move · Double-click to expand';
    wire(title,'move');
    title.addEventListener('dblclick',e=>{if (!e.target.closest('button,a')) document.getElementById('expandButton').click();});
    for (const edge of ['n','e','s','w','ne','nw','se','sw']) {
        const handle = document.createElement('div');
        handle.className = `resize-handle resize-${edge}`;
        if (edge === 'se') { handle.tabIndex=0; handle.setAttribute('role','button'); handle.setAttribute('aria-label','Resize terminal. Use arrow keys to change size.'); }
        else handle.setAttribute('aria-hidden','true');
        win.append(handle); wire(handle,edge);
    }
    new ResizeObserver(layout).observe(canvas);
    desktop.addEventListener('change',layout);
    layout();
})(typeof window !== 'undefined' ? window : globalThis);
