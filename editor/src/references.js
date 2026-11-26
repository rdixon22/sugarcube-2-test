/***********************************************************************************************************************

	editor/src/references.js

	Static passage references in passage text, for Twine's story map.

***********************************************************************************************************************/
'use strict';

const { parseArgs } = require('./args');
const { passageArgs } = require('./passage-args');
const { scanPassage } = require('./scan');

/*
	Returns every static passage reference in `text`, in source order, as macro arguments: `string` arguments
	and `link`/`image` arguments (prose image links included) whose target is a Span.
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
			found.push(...passageArgs(item.name, parseArgs(text, item.argsStart, item.argsEnd), text));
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
