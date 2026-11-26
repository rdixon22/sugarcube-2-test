/***********************************************************************************************************************

	editor/src/icons.js

	Simple 24x24 line glyphs for the top-level toolbar buttons and menus, as URL-encoded SVG data URLs.

***********************************************************************************************************************/
'use strict';

const GLYPHS = {
	set        : 'M5 9h14M5 15h14',
	if         : 'M6 4v16M6 12h6l6-6M12 12l6 6',
	link       : 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
	navigation : 'M4 12h16M14 6l6 6-6 6',
	logic      : 'M12 4v6M12 10l-6 4v6M12 10l6 4v6',
	display    : 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
	input      : 'M3 7h18v10H3zM7 10v4',
	audio      : 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12',
	timing     : 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2'
};

function iconFor(id, color) {
	const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" '
		+ `stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${GLYPHS[id]}"/></svg>`;

	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

module.exports = { iconFor };
