/***********************************************************************************************************************

	editor/src/mode.js

	CodeMirror 5 mode for SugarCube passages: a line-by-line state machine that highlights macros, variables,
	links and opaque regions, and marks structural errors (stray closing tags and misplaced child tags).

	Intentional divergences from SugarCube's runtime parsing, for a streaming line-by-line mode:
	  - An unterminated "/' string in macro args abandons the macro at the end of its line.  A template
	    literal may span lines; an unterminated one runs to the end of the passage (the runtime instead ends
	    the tag at the first `>>`).
	  - `/` in macro args is always division, never the start of a regexp literal (R4).
	  - Legacy `<<endX>>` tags close the catalog container `X` (R5).
	  - An unclosed opaque opener (comment, verbatim, `<nowiki>`, `<html>`, `<script>`, `{{{`) runs to the
	    end of the passage.
	  - Line 26 of the example fixture keeps macro styling on its own line before the macro is abandoned (R7).

***********************************************************************************************************************/
'use strict';

/* eslint-disable no-param-reassign -- CodeMirror's mode API works by advancing the stream and mutating the state. */

const { MACRO_NAME, VARIABLE_RE } = require('./patterns');
const { injectStyles } = require('./styles');
const TOKENS = require('./tokens');
const { parseSquareBracketed } = require('./args');

const TAG_RE           = new RegExp(`<<(/?${MACRO_NAME})`, 'y');
const PLAIN_RUN_RE     = /[^<[/"{$_:]+/y;
const URL_SCHEME_RE    = /(?:file|https?|mailto|ftp|javascript|irc|news|data)$/;
const URL_REST_RE      = /:[^\s'"<>]+/y; // stops at `<` and `>`, so unquoted HTML attributes end the URL
const IMAGE_OPEN_RE    = /\[[<>]?[Ii][Mm][Gg]\[/y;
const NOWIKI_OPEN_RE   = /<nowiki>/iy;
const HTML_OPEN_RE     = /<html>/iy;
const SCRIPT_OPEN_RE   = /<script(?=[\s>])[^>]*>/iy;
const SCRIPT_CLOSER_RE = /<<(?:\/|end)script\s*>>/g;
const SPACE_RE         = /\s+/y;
const ARG_LINK_RE      = /\[(?:[<>]?[Ii][Mm][Gg])?\[[^\r\n]*?\]\]+/y;
const NUMBER_RE        = /(?:0[Xx][\dA-Fa-f]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?)(?![\w$])/y;
const WORD_RE          = /[\w$]+/y;
const OPERATOR_RE      = /(?:[-+*%=<!&|^~?:]|>(?!>))+/y;
const ATOMS            = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);
const WORD_OPERATORS   = new Set(['to', 'eq', 'neq', 'is', 'isnot', 'gt', 'gte', 'lt', 'lte', 'and', 'or', 'not', 'def', 'ndef']);

// Opaque regions: what ends each one and how its contents are styled.
const OPAQUE = {
	'comment-block'   : { close : '*/', style : TOKENS.COMMENT },
	'comment-percent' : { close : '%/', style : TOKENS.COMMENT },
	'comment-html'    : { close : '-->', style : TOKENS.COMMENT },
	verbatim          : { close : '"""', style : TOKENS.VERBATIM },
	nowiki            : { close : /<\/nowiki>/gi, style : TOKENS.VERBATIM },
	html              : { close : /<\/html>/gi, style : TOKENS.VERBATIM },
	'script-tag'      : { close : /<\/script>/gi, style : TOKENS.VERBATIM },
	'code-block'      : { close : '}}}', style : TOKENS.VERBATIM }
};

// End of the sticky `re` match at `pos` in `string`, or -1.
function matchEnd(re, string, pos) {
	re.lastIndex = pos;
	return re.test(string) ? re.lastIndex : -1;
}

// Index just past the first `close` at or after `pos` in `string`, or -1.
function closeEnd(close, string, pos) {
	if (typeof close === 'string') {
		const at = string.indexOf(close, pos);
		return at === -1 ? -1 : at + close.length;
	}

	close.lastIndex = pos;
	const match = close.exec(string);
	return match ? match.index + match[0].length : -1;
}

/*
	Consumes opaque-region content up to and including its closer, or to the end of the line.
*/
function opaqueToken(stream, state) {
	const region = OPAQUE[state.region];
	const end    = closeEnd(region.close, stream.string, stream.pos);

	if (end === -1) {
		stream.skipToEnd();
	}
	else {
		stream.pos = end;
		state.region = null;
	}

	return region.style;
}

function openRegion(stream, state, region, openerEnd) {
	stream.pos = openerEnd;
	state.region = region;
	return opaqueToken(stream, state);
}

function variableToken(stream) {
	const end = matchEnd(VARIABLE_RE, stream.string, stream.pos);

	if (end === -1) {
		stream.next();
		return null;
	}

	const sigil = stream.peek();
	stream.pos = end;
	return sigil === '$' ? TOKENS.STORY_VAR : TOKENS.TEMP_VAR;
}

// Prose `[[…]]` and `[img[…]]` links, as SugarCube's link and image parsers match them.
function proseLinkToken(stream) {
	const { string, pos } = stream;
	let failEnd = pos + 1;

	if (string[pos + 1] === '[' && pos + 2 < string.length && string[pos + 2] !== '[') {
		failEnd = pos + 3;
	}
	else {
		const openEnd = matchEnd(IMAGE_OPEN_RE, string, pos);

		if (openEnd === -1) {
			stream.next();
			return null;
		}

		failEnd = openEnd;
	}

	const markup = parseSquareBracketed(string, pos, string.length);
	stream.pos = markup ? markup.pos : failEnd;
	return markup ? TOKENS.LINK : null;
}

function createModeFactory(macroIndex) {
	/*
		Returns `X` if `name` is a legacy `endX` closing tag for the catalog container `X`, as SugarCube's
		`parseBody()` accepts; otherwise null.
	*/
	function legacyCloserTarget(name) {
		if (!name.startsWith('end') || macroIndex.kindOf(name) !== 'unknown') {
			return null;
		}

		const target = name.slice(3);
		return macroIndex.isContainer(target) ? target : null;
	}

	/*
		Starts a macro tag at `<<` (or `<</`) if a macro name follows; returns false otherwise.
	*/
	function openMacro(stream, state) {
		const end = matchEnd(TAG_RE, stream.string, stream.pos);

		if (end === -1) {
			return false;
		}

		const rawName  = stream.string.slice(stream.pos + 2, end);
		const slashed  = rawName[0] === '/';
		const tagName  = slashed ? rawName.slice(1) : rawName;
		const closesTo = slashed ? tagName : legacyCloserTarget(tagName);
		const name     = closesTo || tagName;

		stream.pos += slashed ? 3 : 2;
		state.region = 'macro-args';
		state.macro = {
			name,
			kind       : macroIndex.kindOf(name),
			closing    : Boolean(closesTo),
			inString   : null,
			inComment  : false,          // inside a `/* */` comment that spans lines
			error      : false,
			nameLength : tagName.length, // length of the name token as written
			named      : false,          // whether the name token has been emitted
			push       : false,          // push `name` onto the stack at `>>`
			popTo      : -1              // truncate the stack to this length at `>>`
		};
		return true;
	}

	function closingTagStyle(state) {
		const { macro, stack } = state;

		if (macro.kind === 'unknown') {
			return TOKENS.BUILTIN;
		}

		let at = stack.length - 1;

		while (at >= 0 && stack[at].name !== macro.name) {
			--at;
		}

		macro.popTo = at;

		if (at !== -1 && at === stack.length - 1) {
			return TOKENS.BUILTIN;
		}

		macro.error = true;
		return TOKENS.ERROR;
	}

	function openingTagStyle(state) {
		const { macro, stack } = state;
		const top = stack[stack.length - 1];

		if (top && macroIndex.childTagsOf(top.name).includes(macro.name)) {
			return TOKENS.CHILD_TAG;
		}

		if (macro.kind === 'unknown') {
			if (macroIndex.isChildTag(macro.name)) {
				macro.error = true;
				return TOKENS.ERROR;
			}

			return TOKENS.USER_MACRO;
		}

		macro.push = macroIndex.isContainer(macro.name);
		return macro.kind === 'deprecated' ? TOKENS.DEPRECATED : TOKENS.BUILTIN;
	}

	// Applies the tag's stack change at its closing `>>`.
	function closeMacro(state) {
		const { macro, stack } = state;

		if (macro.popTo !== -1) {
			stack.length = macro.popTo;
		}

		if (macro.push) {
			stack.push({ name : macro.name });
		}

		state.region = macro.push && macro.name === 'script' ? 'script-macro' : null;
		state.macro = null;
	}

	// A string in macro args, or the rest of a template literal continued from an earlier line.
	function stringToken(stream, state) {
		const { string } = stream;
		const { macro } = state;
		const quote = macro.inString || string[stream.pos];

		for (let i = macro.inString ? stream.pos : stream.pos + 1; i < string.length; ++i) {
			if (string[i] === '\\') {
				++i;
			}
			else if (string[i] === quote) {
				stream.pos = i + 1;
				macro.inString = null;
				return TOKENS.STRING;
			}
		}

		stream.skipToEnd();
		state.macro.inString = quote;
		return TOKENS.STRING;
	}

	// A `/* */` comment in macro args, which may span lines; quotes and `>>` inside it are inert.
	function argCommentToken(stream, state) {
		const { macro } = state;
		const end = closeEnd('*/', stream.string, macro.inComment ? stream.pos : stream.pos + 2);

		if (end === -1) {
			stream.skipToEnd();
		}
		else {
			stream.pos = end;
		}

		macro.inComment = end === -1;
		return TOKENS.COMMENT;
	}

	function wordToken(stream) {
		const start = stream.pos;
		stream.pos = matchEnd(WORD_RE, stream.string, start);
		const word = stream.string.slice(start, stream.pos);

		if (ATOMS.has(word)) {
			return TOKENS.ATOM;
		}

		return WORD_OPERATORS.has(word) ? TOKENS.OPERATOR : null;
	}

	function argToken(stream, state) {
		const { string, pos } = stream;
		const ch = string[pos];
		let end;

		if (state.macro.inString) {
			return stringToken(stream, state); // a template literal continued from an earlier line
		}

		if (state.macro.inComment || ch === '/' && string[pos + 1] === '*') {
			return argCommentToken(stream, state);
		}

		if (ch === '>' && string[pos + 1] === '>') {
			stream.pos += 2;
			closeMacro(state);
			return TOKENS.BRACKET;
		}

		if (ch === '"' || ch === "'" || ch === '`') {
			return stringToken(stream, state);
		}

		if (ch === '$' || ch === '_') {
			return variableToken(stream);
		}

		if ((end = matchEnd(SPACE_RE, string, pos)) !== -1) {
			stream.pos = end;
			return null;
		}

		if ((end = matchEnd(ARG_LINK_RE, string, pos)) !== -1) {
			stream.pos = end;
			return TOKENS.LINK;
		}

		if ((end = matchEnd(NUMBER_RE, string, pos)) !== -1) {
			stream.pos = end;
			return TOKENS.NUMBER;
		}

		if (matchEnd(WORD_RE, string, pos) !== -1) {
			return wordToken(stream);
		}

		if ((end = matchEnd(OPERATOR_RE, string, pos)) !== -1) {
			stream.pos = end;
			return TOKENS.OPERATOR;
		}

		stream.next();
		return ch === '/' ? TOKENS.OPERATOR : null; // `/` is division, never a regexp literal
	}

	function macroToken(stream, state) {
		const { macro } = state;

		if (!macro.named) {
			macro.named = true;
			stream.pos += macro.nameLength;
			return macro.closing ? closingTagStyle(state) : openingTagStyle(state);
		}

		const style = argToken(stream, state);

		// An unterminated "/' string abandons the macro, so the following lines read as prose; a template
		// literal may span lines.
		if (state.macro && state.macro.inString && state.macro.inString !== '`' && stream.eol()) {
			state.macro = null;
			state.region = null;
		}

		return style;
	}

	// `<<script>>` body: unstyled up to its `<</script>>` (or legacy `<<endscript>>`).
	function scriptBodyToken(stream, state) {
		SCRIPT_CLOSER_RE.lastIndex = stream.pos;
		const match = SCRIPT_CLOSER_RE.exec(stream.string);

		if (!match) {
			stream.skipToEnd();
			return TOKENS.VERBATIM;
		}

		if (match.index > stream.pos) {
			stream.pos = match.index;
			return TOKENS.VERBATIM;
		}

		openMacro(stream, state);
		return TOKENS.BRACKET;
	}

	function proseToken(stream, state) {
		const { string, pos } = stream;
		const ch   = string[pos];
		const next = string[pos + 1];
		let end;

		switch (ch) {
			case '<':
				if (next === '<') {
					if (openMacro(stream, state)) {
						return TOKENS.BRACKET;
					}

					stream.pos += 2;
					return null;
				}

				if (string.startsWith('<!--', pos)) {
					return openRegion(stream, state, 'comment-html', pos + 4);
				}

				if ((end = matchEnd(NOWIKI_OPEN_RE, string, pos)) !== -1) {
					return openRegion(stream, state, 'nowiki', end);
				}

				if ((end = matchEnd(HTML_OPEN_RE, string, pos)) !== -1) {
					return openRegion(stream, state, 'html', end);
				}

				if ((end = matchEnd(SCRIPT_OPEN_RE, string, pos)) !== -1) {
					return openRegion(stream, state, 'script-tag', end);
				}

				break;

			case '[':
				return proseLinkToken(stream);

			case '/':
				if (next === '/') {
					stream.pos += 2;
					return null; // italics marker, which hides a following `*` or `%`
				}

				if (next === '*' || next === '%') {
					return openRegion(stream, state, next === '*' ? 'comment-block' : 'comment-percent', pos + 2);
				}

				break;

			case '"':
				if (string.startsWith('"""', pos)) {
					return openRegion(stream, state, 'verbatim', pos + 3);
				}

				break;

			case '{':
				if (string.startsWith('{{{', pos)) {
					return openRegion(stream, state, 'code-block', pos + 3);
				}

				break;

			case '$':
				if (next === '$') {
					stream.pos += 2;
					return null;
				}

				return variableToken(stream);

			case '_':
				return variableToken(stream);

			case ':':
				// A bare URL, whose `//` and `/*` must not start italics or comments.
				if (URL_SCHEME_RE.test(string.slice(Math.max(0, pos - 10), pos))
					&& (end = matchEnd(URL_REST_RE, string, pos)) !== -1) {
					stream.pos = end;
					return null;
				}

				break;

			default:
				stream.pos = matchEnd(PLAIN_RUN_RE, string, pos);
				return null;
		}

		stream.next();
		return null;
	}

	return function sugarCubeMode() {
		injectStyles();

		return {
			startState() {
				return { stack : [], region : null, macro : null };
			},

			copyState(state) {
				return {
					stack  : state.stack.map(entry => ({ name : entry.name })),
					region : state.region,
					macro  : state.macro && { ...state.macro }
				};
			},

			token(stream, state) {
				switch (state.region) {
					case null:
						return proseToken(stream, state);

					case 'macro-args':
						return macroToken(stream, state);

					case 'script-macro':
						return scriptBodyToken(stream, state);

					default:
						return opaqueToken(stream, state);
				}
			}
		};
	};
}

module.exports = {
	createModeFactory
};
