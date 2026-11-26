/***********************************************************************************************************************

	editor/src/tokens.js

	CodeMirror token styles used by the SugarCube mode.  Only built-in CodeMirror token names.

***********************************************************************************************************************/
'use strict';

module.exports = Object.freeze({
	BRACKET    : 'bracket',               // `<<`, `>>`, `<</`
	BUILTIN    : 'keyword',               // built-in macro name, closing-tag name
	CHILD_TAG  : 'def',                   // valid child tag name (`else`, `case`, `next`, …)
	USER_MACRO : 'variable-3',            // unknown / user macro name
	DEPRECATED : 'keyword strikethrough', // deprecated macro name
	STORY_VAR  : 'variable-2',            // `$story` variable (whole chain)
	TEMP_VAR   : 'variable',              // `_temp` variable (whole chain)
	STRING     : 'string',
	NUMBER     : 'number',
	OPERATOR   : 'operator',
	ATOM       : 'atom',
	LINK       : 'link',                  // `[[…]]`, `[img[…]]`
	COMMENT    : 'comment',
	VERBATIM   : null,                    // verbatim and `<<script>>` body content
	ERROR      : 'error'                  // structural error; replaces the name token's style
});
