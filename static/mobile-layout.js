(function(root) {
    'use strict';
    function keyboardState(previous, {height, layoutHeight, width, focused}) {
        const changedWidth = previous.width !== undefined && Math.abs(previous.width-width) > 60;
        let resting = changedWidth ? Math.max(height,layoutHeight) : previous.resting || Math.max(height,layoutHeight);
        const occluded = Math.max(resting,layoutHeight)-height > 120;
        const active = width < 960 && occluded && (focused || previous.active);
        if (!active && !focused) resting = height;
        return {resting,width,active};
    }
    // Preserve output space before allowing help or a long command to grow.
    function budget(height, helpVisible, {chrome=42, helpGap=4} = {}) {
        const output = Math.min(72,Math.max(32,height*.28));
        const room = Math.max(24,height-output-chrome);
        const help = helpVisible ? Math.min(70,Math.max(0,room-24-helpGap)*.35) : 0;
        const command = Math.max(24,Math.min(160,room-help-(help?helpGap:0)));
        return {output,help,command};
    }
    const api={keyboardState,budget};
    if(typeof module!=='undefined') module.exports=api;
    else root.CliMobileLayout=api;
})(typeof window!=='undefined'?window:globalThis);
