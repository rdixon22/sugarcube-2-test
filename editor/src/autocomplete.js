/***********************************************************************************************************************

	editor/src/autocomplete.js

	Autocompletion for Twine's editor: macro names after `<<` or `<</`, and passage names inside a string
	argument that names a passage.  Runs on every keystroke, so it only looks at the cursor's line.

***********************************************************************************************************************/
'use strict';

const { parseArgs } = require('./args');
const { passageArgs } = require('./passage-args');
const TOKENS = require('./tokens');

const TAG_PREFIX_RE = /<<\/?([A-Za-z][\w-]*)$/;
const NAME_REST_RE  = /^[\w-]*/;
const QUOTES        = '"\'';

// Regions whose content is never parsed as markup (comments, verbatim, `<<script>>` bodies, …).
const isOpaqueRegion = region => region !== null && region !== 'macro-args';

const isTagOpener = token => token.type === TOKENS.BRACKET && (token.string === '<<' || token.string === '<</');

// Index of the closing quote of the string token `token`, or the token's end if it is unterminated.
function closingQuote(token, line) {
	const quote = line[token.start];

	for (let i = token.start + 1; i < token.end; ++i) {
		if (line[i] === '\\') {
			++i;
		}
		else if (line[i] === quote) {
			return i;
		}
	}

	return token.end;
}

/*
	Returns whether the string token `token` is still open at `ch`: `ch` is after its opening quote and not
	after its closing quote.
*/
function isOpenAt(token, line, ch) {
	return QUOTES.includes(line[token.start]) && ch > token.start && ch <= closingQuote(token, line);
}

function createAutocomplete(macroIndex) {
	// Catalog names, built-ins first and deprecated macros last (the sort is stable, so each group stays sorted).
	const isDeprecated = name => macroIndex.kindOf(name) === 'deprecated';
	const names        = macroIndex.names().sort((a, b) => isDeprecated(a) - isDeprecated(b));

	function macroCompletion(editor, cursor, token, name) {
		const nameStart = cursor.ch - name.length;
		const opener    = editor.getTokenAt({ line : cursor.line, ch : nameStart });

		if (token.start !== nameStart || opener.end !== nameStart || !isTagOpener(opener)) {
			return undefined;
		}

		const list = names.filter(candidate => candidate.startsWith(name));
		const nameEnd = cursor.ch + NAME_REST_RE.exec(editor.getLine(cursor.line).slice(cursor.ch))[0].length;

		return list.length > 0
			? { list, from : { line : cursor.line, ch : nameStart }, to : { line : cursor.line, ch : nameEnd } }
			: undefined;
	}

	function passageCompletion(editor, cursor, token, passageNames) {
		const line = editor.getLine(cursor.line);

		if (!isOpenAt(token, line, cursor.ch)) {
			return undefined;
		}

		// The innermost macro tag on this line still open at the string, and its name token.
		const tokens = editor.getLineTokens(cursor.line).filter(lineToken => lineToken.end <= token.start);
		let nameToken = null;

		tokens.forEach((lineToken, i) => {
			if (isTagOpener(lineToken)) {
				nameToken = lineToken.string === '<<' ? tokens[i + 1] : null;
			}
			else if (lineToken.type === TOKENS.BRACKET) {
				nameToken = null;
			}
		});

		if (!nameToken) {
			return undefined;
		}

		// Ask whether the partial string, completed as typed so far, would be a passage argument.
		const args   = parseArgs(line, nameToken.end, cursor.ch);
		const typed  = line.slice(token.start + 1, cursor.ch);
		const string = { type : 'string', value : typed, quote : line[token.start], start : token.start, end : cursor.ch };

		if (args.length === 0 || args[args.length - 1].start !== token.start) {
			return undefined;
		}

		args[args.length - 1] = string;

		if (!passageArgs(nameToken.string, args, line).includes(string)) {
			return undefined;
		}

		const needle = typed.toLowerCase();
		const list   = passageNames.filter(passageName => passageName.toLowerCase().includes(needle));
		const to     = { line : cursor.line, ch : closingQuote(token, line) };

		return list.length > 0
			? { list, from : { line : cursor.line, ch : token.start + 1 }, to }
			: undefined;
	}

	return function autocomplete(editor, context) {
		const cursor = editor.getCursor();
		const token  = editor.getTokenAt(cursor);
		const type   = token.type || '';

		if (type.includes(TOKENS.COMMENT) || isOpaqueRegion(token.state.region)) {
			return undefined;
		}

		if (type.includes(TOKENS.STRING)) {
			return passageCompletion(editor, cursor, token, context && context.passageNames || []);
		}

		const match = TAG_PREFIX_RE.exec(editor.getLine(cursor.line).slice(0, cursor.ch));
		return match ? macroCompletion(editor, cursor, token, match[1]) : undefined;
	};
}

module.exports = {
	createAutocomplete
};
