/***********************************************************************************************************************

	editor/src/rewrite.js

	Rewrites passage references on rename.  Only quoted-string passage arguments and image link targets are
	edited; `[[…]]` markup is left to Twine's own relinking.

***********************************************************************************************************************/
'use strict';

const { collectReferences } = require('./references');

const UNSAFE_TARGET_RE = /["\\[\]\n\r]/;

// A string literal, using `quote`, that SugarCube reads back as exactly `value`.
function quoteString(value, quote) {
	let body = '';

	for (const ch of value) {
		if (ch === '\\' || ch === quote) {
			body += `\\${ch}`;
		}
		else if (ch === '\n') {
			body += '\\n';
		}
		else if (ch === '\r') {
			body += '\\r';
		}
		else {
			body += ch;
		}
	}

	return quote + body + quote;
}

// Whether `name`, written verbatim as an image link target, reads back as exactly `name` in prose and in macros.
function isSafeTarget(name) {
	return name !== '' && name === name.trim() && name[0] !== '~' && !UNSAFE_TARGET_RE.test(name);
}

/*
	Returns `text` with its references to the passage `oldName` changed to `newName`, or `text` itself when
	there is nothing to change.
*/
function rewritePassageText(text, oldName, newName) {
	if (typeof text !== 'string' || oldName === newName) {
		return text;
	}

	const edits = [];

	collectReferences(text).forEach(ref => {
		if (ref.type === 'string') {
			if (ref.value === oldName) {
				edits.push({ start : ref.start, end : ref.end, insert : quoteString(newName, ref.quote) });
			}
		}
		else if (ref.type === 'image' && ref.target.value === oldName && isSafeTarget(newName)) {
			edits.push({ start : ref.target.start, end : ref.target.end, insert : newName });
		}
	});

	let result = text;

	// Edits are in source order and never overlap.
	for (let i = edits.length - 1; i >= 0; --i) {
		const { start, end, insert } = edits[i];
		result = result.slice(0, start) + insert + result.slice(end);
	}

	return result;
}

module.exports = {
	rewritePassageText
};
