/***********************************************************************************************************************

	editor/src/index.js

	Assembles SugarCube's Twine editor extensions, keyed by the Twine versions that support them.

***********************************************************************************************************************/
'use strict';

const { BASE_KEY, FULL_KEY } = require('./version-keys');
const { createAutocomplete } = require('./autocomplete');
const { createMacroIndex } = require('./macro-index');
const { createModeFactory } = require('./mode');
const { createCommands } = require('./commands');
const { parsePassageText } = require('./references');
const { rewritePassageText } = require('./rewrite');
const { toolbar } = require('./toolbar');

function createEditorExtensions(catalog) {
	const macroIndex   = createMacroIndex(catalog);
	const commands     = createCommands();
	const mode         = createModeFactory(macroIndex);
	const autocomplete = createAutocomplete(macroIndex);
	const baseSet = {
		codeMirror : { mode, toolbar, commands },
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
