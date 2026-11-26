/***********************************************************************************************************************

	editor/src/args.js

	Square-bracketed markup (`[[…]]`, `[img[…]]`) and macro argument classification; mirrors
	`parseSquareBracketedMarkup()` in `src/markup/wikifier-util.js` and the macro argument lexer in
	`src/markup/parserlib.js`.  Nothing is evaluated and nothing throws.

***********************************************************************************************************************/
'use strict';

const IMG_OPEN_RE    = /[Ii][Mm][Gg]\[/y;
const SPACE_RE       = /\s/;
const IMG_META       = '<>IiMmGg';
const ESCAPE_RE      = /\\(u\{([0-9A-Fa-f]+)\}|u([0-9A-Fa-f]{4})|x([0-9A-Fa-f]{2})|0(?![0-9])|[\s\S])/g;
const ESCAPE_CHARS   = 'bfnrtv';
const ESCAPED_VALUES = '\b\f\n\r\t\v';

/*
	Returns the index just past the closing `quote` of the quoted run whose opening quote precedes `pos`,
	or -1 if the run is not closed before `end` or a raw newline.  A backslash escapes any character other
	than a newline.
*/
function slurpQuote(text, pos, end, quote) {
	for (let i = pos; i < end; ++i) {
		const ch = text[i];

		if (ch === '\\') {
			if (i + 1 >= end || text[i + 1] === '\n') {
				return -1;
			}

			++i;
		}
		else if (ch === '\n') {
			return -1;
		}
		else if (ch === quote) {
			return i + 1;
		}
	}

	return -1;
}

// A link or image target span: trimmed, with any forced-internal `~` prefix removed.
function targetSpan(text, start, end) {
	const raw = text.slice(start, end);
	let value = raw.trim();
	let from  = start + raw.length - raw.trimStart().length;

	if (value[0] === '~') {
		value = value.slice(1);
		++from;
	}

	return { value, start : from, end : from + value.length };
}

/*
	Parses square-bracketed markup starting at `start`, treating `end` as the end of the source.
	Returns `{ isLink, target, pos }` (`target` is a Span or null, `pos` is the index after the markup)
	or null if the markup is malformed.
*/
function parseSquareBracketed(text, start, end) {
	let pos = start;
	let isLink;

	if (text[pos] !== '[' || pos + 1 >= end) {
		return null;
	}

	++pos;

	if (text[pos] === '[') {
		isLink = true;
		++pos;
	}
	else {
		if (text[pos] === '<' || text[pos] === '>') {
			++pos;
		}

		IMG_OPEN_RE.lastIndex = pos;

		if (!IMG_OPEN_RE.test(text) || IMG_OPEN_RE.lastIndex > end) {
			return null;
		}

		isLink = false;
		pos = IMG_OPEN_RE.lastIndex;
	}

	let depth     = 2;
	let itemStart = pos;
	let rtl       = false;
	let delimited = false;
	let target    = null;

	// Core components: link text and destination, or image text and source.
	for (;;) {
		if (pos >= end) {
			return null;
		}

		const ch = text[pos++];

		if (ch === '\n') {
			return null;
		}
		else if (ch === '"') {
			pos = slurpQuote(text, pos, end, '"');

			if (pos === -1) {
				return null;
			}
		}
		else if (!delimited && (ch === '|' || ch === '-' && text[pos] === '>' && pos < end)) {
			delimited = true;
			pos += ch === '-' ? 1 : 0;
			itemStart = pos;
		}
		else if (!delimited && ch === '<' && text[pos] === '-' && pos < end) {
			delimited = rtl = true;

			if (isLink) {
				target = targetSpan(text, itemStart, pos - 1);
			}

			++pos;
			itemStart = pos;
		}
		else if (ch === '[') {
			++depth;
		}
		else if (ch === ']' && --depth === 1) {
			const next = pos < end ? text[pos] : null;

			if (next !== '[' && next !== ']') {
				return null;
			}

			if (isLink && !rtl) {
				target = targetSpan(text, itemStart, pos - 1);
			}

			++pos;

			if (next === ']') {
				return { isLink, target, pos };
			}

			++depth;
			break;
		}
	}

	// Image link component: `[img[…][Target]…`.
	if (!isLink) {
		itemStart = pos;

		for (;;) {
			if (pos >= end) {
				return null;
			}

			const ch = text[pos++];

			if (ch === '\n') {
				return null;
			}
			else if (ch === '"') {
				pos = slurpQuote(text, pos, end, '"');

				if (pos === -1) {
					return null;
				}
			}
			else if (ch === '[') {
				++depth;
			}
			else if (ch === ']' && --depth === 1) {
				const next = pos < end ? text[pos] : null;

				if (next !== '[' && next !== ']') {
					return null;
				}

				target = targetSpan(text, itemStart, pos - 1);
				++pos;

				if (next === ']') {
					return { isLink, target, pos };
				}

				++depth;
				break;
			}
		}
	}

	// Setter component: `…][$x to 1]]`.
	for (;;) {
		if (pos >= end) {
			return null;
		}

		const ch = text[pos++];

		if (ch === '\n') {
			return null;
		}
		else if (ch === '"' || ch === "'") {
			pos = slurpQuote(text, pos, end, ch);

			if (pos === -1) {
				return null;
			}
		}
		else if (ch === '[') {
			++depth;
		}
		else if (ch === ']' && --depth === 1) {
			if (pos >= end || text[pos] !== ']') {
				return null;
			}

			return { isLink, target, pos : pos + 1 };
		}
	}
}

/*
	Returns the index after a square-bracketed macro argument starting at `pos` (the macro argument lexer's
	looser extent rules), or -1 if it is malformed or unterminated.
*/
function bracketArgEnd(text, pos, end) {
	let i = pos + 1;

	while (i < end && IMG_META.includes(text[i])) {
		++i;
	}

	if (i >= end || text[i] !== '[') {
		return -1;
	}

	let depth = 2;

	for (++i; i < end; ++i) {
		const ch = text[i];

		if (ch === '\\') {
			if (i + 1 >= end || text[i + 1] === '\n') {
				return -1;
			}

			++i;
		}
		else if (ch === '\n') {
			return -1;
		}
		else if (ch === '[') {
			++depth;
		}
		else if (ch === ']') {
			if (--depth < 0) {
				return -1;
			}

			if (depth === 1 && text[i + 1] === ']' && i + 1 < end) {
				return i + 2;
			}
		}
	}

	return -1;
}

// Unescapes the body of a JavaScript string literal (best effort; invalid escapes yield the escaped character).
function unescapeString(raw) {
	return raw.replace(ESCAPE_RE, (match, esc, codePoint, hex4, hex2) => {
		if (codePoint) {
			const cp = parseInt(codePoint, 16);
			return cp <= 0x10FFFF ? String.fromCodePoint(cp) : match;
		}

		if (hex4 || hex2) {
			return String.fromCharCode(parseInt(hex4 || hex2, 16));
		}

		if (esc === '0') {
			return '\0';
		}

		if (ESCAPE_CHARS.includes(esc)) {
			return ESCAPED_VALUES[ESCAPE_CHARS.indexOf(esc)];
		}

		return /[\n\r\u2028\u2029]/.test(esc) ? '' : esc;
	});
}

/*
	Classifies the macro arguments in `text.slice(argsStart, argsEnd)`.  A lexing error (e.g. an
	unterminated string) turns the rest of the arguments into a single `other` argument.
*/
function parseArgs(text, argsStart, argsEnd) {
	const args = [];
	let pos = argsStart;

	for (;;) {
		while (pos < argsEnd && SPACE_RE.test(text[pos])) {
			++pos;
		}

		if (pos >= argsEnd) {
			return args;
		}

		const start = pos;
		const ch    = text[pos];
		let end;

		if (ch === '"' || ch === "'" || ch === '`') {
			end = slurpQuote(text, pos + 1, argsEnd, ch);

			if (end === -1) {
				args.push({ type : 'other', start, end : argsEnd });
				return args;
			}

			args.push(ch === '`'
				? { type : 'other', start, end }
				: { type : 'string', value : unescapeString(text.slice(start + 1, end - 1)), quote : ch, start, end }
			);
		}
		else if (ch === '[') {
			end = bracketArgEnd(text, pos, argsEnd);

			if (end === -1) {
				args.push({ type : 'other', start, end : argsEnd });
				return args;
			}

			const markup = parseSquareBracketed(text, start, end);

			if (!markup || markup.pos !== end) {
				args.push({ type : 'other', start, end });
			}
			else {
				args.push({ type : markup.isLink ? 'link' : 'image', target : markup.target });
			}
		}
		else {
			end = pos + 1;

			while (end < argsEnd && !SPACE_RE.test(text[end])) {
				++end;
			}

			args.push({ type : 'other', start, end });
		}

		pos = end;
	}
}

module.exports = {
	parseArgs,
	parseSquareBracketed
};
