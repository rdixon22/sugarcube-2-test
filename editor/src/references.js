/***********************************************************************************************************************

	editor/src/references.js

	Static passage references in passage text, for Twine's story map.

***********************************************************************************************************************/
'use strict';

const { parseArgs } = require('./args');
const { passageArgs } = require('./passage-args');
const { scanPassage } = require('./scan');

/*
	Returns every static passage reference in `text`, in source order, as macro arguments: the `passageArgs` of
	each macro, plus every image link with a target (in prose or in any macro's arguments).
*/
function collectReferences(text) {
	const found = [];

	scanPassage(text).forEach(item => {
		if (item.kind === 'image') {
			if (item.target) {
				found.push({ type : 'image', target : item.target });
			}
		}
		else if (!item.closing) {
			const args = parseArgs(text, item.argsStart, item.argsEnd);
			const refs = new Set(passageArgs(item.name, args, text));

			// Image links are links wherever they appear, whatever the macro.
			found.push(...args.filter(arg => refs.has(arg) || arg.type === 'image' && arg.target));
		}
	});

	return found;
}

/*
	Returns the unique passage names that `text` references statically.
*/
function parsePassageText(text) {
	const names = new Set();

	collectReferences(text).forEach(ref => names.add(ref.type === 'string' ? ref.value : ref.target.value));

	return [...names];
}

module.exports = {
	collectReferences,
	parsePassageText
};
