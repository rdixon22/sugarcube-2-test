/***********************************************************************************************************************

	editor/src/passage-args.js

	Which macro arguments name a passage, following the handlers in `src/macro/macros/goto.js`, `include.js`,
	`button-link.js`, `back-return.js` and `src/macro/deprecated-macros.js` (`actions`, `choice`).

***********************************************************************************************************************/
'use strict';

const OPTIONS_WITH_VALUE = ['class', 'id'];
const OPTIONS            = [...OPTIONS_WITH_VALUE, 'disabled'];

function isMarkup(arg) {
	return arg !== undefined && (arg.type === 'link' || arg.type === 'image');
}

function stringAt(args, index) {
	const arg = args[index];
	return arg !== undefined && arg.type === 'string' ? [arg] : [];
}

// The runtime string value of a `string` argument or a bareword (barewords are their own text).
function optionName(arg, text) {
	if (arg.type === 'string') {
		return arg.value;
	}

	return arg.type === 'other' ? text.slice(arg.start, arg.end) : null;
}

/*
	`<<link>>`/`<<button>>` with link text: the passage is the last argument after the text that is not a
	`class value`, `id value` or `disabled` option.
*/
function linkPassageArgs(args, text) {
	let passage = null;

	for (let i = 1; i < args.length; ++i) {
		const name = optionName(args[i], text);

		if (OPTIONS.includes(name)) {
			i += OPTIONS_WITH_VALUE.includes(name) ? 1 : 0;
		}
		else {
			passage = args[i];
		}
	}

	return passage && passage.type === 'string' ? [passage] : [];
}

function candidateArgs(macroName, args, text) {
	switch (macroName) {
		case 'goto':
		case 'include':
			return isMarkup(args[0]) ? [args[0]] : stringAt(args, 0);

		case 'link':
		case 'button':
			return isMarkup(args[0]) ? [args[0]] : linkPassageArgs(args, text);

		case 'back':
		case 'return':
			return isMarkup(args[0]) ? [args[0]] : stringAt(args, 1);

		case 'choice':
			return args.length === 1 && isMarkup(args[0]) ? [args[0]] : stringAt(args, 0);

		case 'actions':
			return args.filter(arg => arg.type === 'string' || isMarkup(arg));

		default:
			return [];
	}
}

/*
	Returns the arguments of the `macroName` macro that name a passage: `string`, `link` or `image`
	arguments (`image` only with a target).  `text` is the source the argument offsets refer to; it is needed
	to read bareword options.
*/
function passageArgs(macroName, args, text = '') {
	return candidateArgs(macroName, args, text).filter(arg => arg.type === 'string' || arg.target);
}

module.exports = {
	passageArgs
};
