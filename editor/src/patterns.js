/***********************************************************************************************************************

	editor/src/patterns.js

	Markup patterns shared by the editor extensions; mirrors `src/lib/patterns.js` and the `nakedVariable`
	parser in `src/markup/parserlib.js`.

***********************************************************************************************************************/
'use strict';

const identifier = '[$A-Z_a-z][$0-9A-Z_a-z]*';
const variable   = `[$_]${identifier}`;

// Macro name pattern (source string).
const MACRO_NAME = '[A-Za-z][\\w-]*|[=-]';

// Naked variable: sigil + identifier, followed by a `.prop` / `[n]` / `["k"]` / `['k']` / `[$v]` chain.
const VARIABLE_RE = new RegExp(
	`${variable}(?:(?:\\.${identifier})|(?:\\[\\d+\\])|(?:\\["(?:\\\\.|[^"\\\\])+"\\])|(?:\\['(?:\\\\.|[^'\\\\])+'\\])|(?:\\[${variable}\\]))*`,
	'y'
);

module.exports = {
	MACRO_NAME,
	VARIABLE_RE
};
