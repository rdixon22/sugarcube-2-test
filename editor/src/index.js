/***********************************************************************************************************************

	editor/src/index.js

	Assembles SugarCube's Twine editor extensions, keyed by the Twine versions that support them.

***********************************************************************************************************************/
'use strict';

const { BASE_KEY, FULL_KEY } = require('./version-keys');

/*
	Placeholder members; each is replaced by a real module in a later task.
*/
function mode() {
	return {
		token(stream) {
			stream.skipToEnd();
			return null;
		}
	};
}

function toolbar() {
	return [];
}

function parsePassageText() {
	return [];
}

function rewritePassageText(text) {
	return text;
}

function autocomplete() {
	return undefined;
}

function createEditorExtensions(catalog) { // eslint-disable-line no-unused-vars
	const baseSet = {
		codeMirror : { mode, toolbar, commands : {} },
		references : { parsePassageText }
	};
	const fullSet = {
		codeMirror : { ...baseSet.codeMirror, autocomplete },
		references : { ...baseSet.references, rewritePassageText }
	};

	return {
		twine : {
			[BASE_KEY] : baseSet,
			[FULL_KEY] : fullSet
		}
	};
}

module.exports = { createEditorExtensions };
