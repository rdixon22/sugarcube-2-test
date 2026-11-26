/***********************************************************************************************************************

	editor/src/styles.js

	Extra editor colors for SugarCube tokens that Twine's theme would otherwise color the same as story variables.
	The mode tags these tokens with a SugarCube class on top of the built-in token name, so they keep Twine's
	default color if this stylesheet is missing.  Injected once into Twine's page, as Harlowe does for its mode.
	Twine sets `data-app-theme` on <body>; colors are OKLCH values in Twine's palette style, written as RGB.

***********************************************************************************************************************/
'use strict';

const STYLE_ID = 'cm-sugarcube-2';

const CSS = [
	// Links: medium green.  Dark theme uses Twine's `--green` (oklch 0.6 0.14 148).
	'.cm-s-default .cm-sugarcube-link { color: rgb(37, 124, 58); }', // oklch(0.52 0.13 148)
	'[data-app-theme="dark"] .cm-s-default .cm-sugarcube-link { color: var(--green, rgb(56, 150, 77)); }',
	// true, false, null, undefined, NaN, Infinity: a cyan-leaning blue beside the story variables' blue.
	'.cm-s-default .cm-sugarcube-atom { color: rgb(0, 103, 138); }', // oklch(0.48 0.1 228)
	'[data-app-theme="dark"] .cm-s-default .cm-sugarcube-atom { color: rgb(115, 203, 240); }' // oklch(0.8 0.1 228)
].join('\n');

function injectStyles() {
	if (typeof document === 'undefined' || !document.head || document.getElementById(STYLE_ID)) {
		return;
	}

	const style = document.createElement('style');

	style.id = STYLE_ID;
	style.textContent = CSS;
	document.head.appendChild(style);
}

module.exports = { STYLE_ID, injectStyles };
