/***********************************************************************************************************************

	editor/src/scan.js

	Single-pass passage scanner: reports macro tags and prose image links, in source order, with raw offsets.
	Mirrors the Wikifier parsers in `src/markup/parserlib.js` that decide where macros can occur.

***********************************************************************************************************************/
'use strict';

const { MACRO_NAME, VARIABLE_RE } = require('./patterns');
const { parseSquareBracketed } = require('./args');

const NAME_RE         = new RegExp(`/?${MACRO_NAME}`, 'y');
const SPACE_RUN_RE    = /\s*/y;
const URL_RE          = /(?:file|https?|mailto|ftp|javascript|irc|news|data):[^\s'"]+/y;
const URL_FIRST       = 'fhmjind';
const IMAGE_OPEN_RE   = /\[[<>]?[Ii][Mm][Gg]\[/y;
const NOWIKI_OPEN_RE  = /<[Nn][Oo][Ww][Ii][Kk][Ii]>/y;
const HTML_OPEN_RE    = /<[Hh][Tt][Mm][Ll]>/y;
const SCRIPT_OPEN_RE  = /<[Ss][Cc][Rr][Ii][Pp][Tt](?=[\s>])/y;
const NOWIKI_CLOSE_RE = /<\/[Nn][Oo][Ww][Ii][Kk][Ii]>/g;
const HTML_CLOSE_RE   = /<\/[Hh][Tt][Mm][Ll]>/g;
const SCRIPT_CLOSE_RE = /<\/[Ss][Cc][Rr][Ii][Pp][Tt]>/g;
const BLOCK_CLOSE_RE  = /\n\}\}\}(?=[\n\r\u2028\u2029]|$)/g;
const LINE_END_RE     = /[\n\r\u2028\u2029]/g; // what `.` does not match
const CR_LF_RE        = /[\r\n]/g;
const NOT_DOT_RE      = /[\r\u2028\u2029]/g;   // what `(?:.|\n)` does not match
const TERMINATORS     = '\n\r\u2028\u2029';

/*
	Scanning context.  `find()` memoizes forward searches so repeated failed lookaheads stay linear.
*/
function createContext(text) {
	const cache = new Map();

	function find(needle, from) {
		const hit = cache.get(needle);

		if (hit && hit.from <= from && (hit.index === -1 || hit.index >= from)) {
			return hit.index;
		}

		let index;

		if (typeof needle === 'string') {
			index = text.indexOf(needle, from);
		}
		else {
			needle.lastIndex = from; // eslint-disable-line no-param-reassign
			const match = needle.exec(text);
			index = match ? match.index : -1;
		}

		cache.set(needle, { from, index });
		return index;
	}

	return {
		text,
		find,
		lastClose : text.lastIndexOf('>>') // a macro can only end at a `>>` at or before this index
	};
}

function stickyMatchEnd(re, text, pos) {
	re.lastIndex = pos; // eslint-disable-line no-param-reassign
	return re.test(text) ? re.lastIndex : -1;
}

/*
	Index of `closer` at or after `from`, where everything between may be matched by `(?:.|\n)*?`;
	otherwise -1.
*/
function verbatimClose(ctx, closer, from) {
	const index = ctx.find(closer, from);

	if (index === -1) {
		return -1;
	}

	const blocked = ctx.find(NOT_DOT_RE, from);
	return blocked !== -1 && blocked < index ? -1 : index;
}

// End of a quoted run (`"…"`, `'…'`, `` `…` ``, `/…/`) opening at `pos`, as the macro lookahead matches it.
function quotedEnd(text, pos, quote, limit) {
	for (let i = pos + 1; i < limit; ++i) {
		const ch = text[i];

		if (ch === '\\') {
			if (i + 1 >= text.length || TERMINATORS.includes(text[i + 1])) {
				return -1;
			}

			++i;
		}
		else if (ch === quote) {
			return i + 1;
		}
	}

	return -1;
}

/*
	End of the multi-character macro argument token at `pos` (comment, string, template, regexp, or
	square-bracketed markup), choosing as the lookahead regexp's backtracking would: the first alternative
	that still leaves a closing `>>` reachable.  Returns -1 if none applies.
*/
function argTokenEnd(ctx, pos) {
	const { text, lastClose } = ctx;
	const ch = text[pos];

	if (ch === '"' || ch === "'" || ch === '`') {
		return quotedEnd(text, pos, ch, lastClose);
	}

	if (ch === '/') {
		if (text[pos + 1] === '*') {
			const close = ctx.find('*/', pos + 2);

			if (close !== -1 && close + 2 <= lastClose) {
				return close + 2;
			}
		}

		if (text[pos + 1] === '/') {
			const lineEnd = ctx.find(LINE_END_RE, pos + 2);

			if (lineEnd !== -1 && text[lineEnd] === '\n' && lineEnd + 1 <= lastClose) {
				return lineEnd + 1;
			}
		}

		return quotedEnd(text, pos, '/', lastClose);
	}

	if (ch === '[') {
		// `\[(?:[<>]?[Ii][Mm][Gg])?\[[^\r\n]*?\]\]+`
		let contentStart = stickyMatchEnd(IMAGE_OPEN_RE, text, pos);

		if (contentStart === -1) {
			if (text[pos + 1] !== '[') {
				return -1;
			}

			contentStart = pos + 2;
		}

		const close   = ctx.find(']]', contentStart);
		const lineEnd = ctx.find(CR_LF_RE, contentStart);

		if (close === -1 || lineEnd !== -1 && lineEnd < close) {
			return -1;
		}

		let runEnd = close + 2;

		while (text[runEnd] === ']') {
			++runEnd;
		}

		const end = Math.min(runEnd, lastClose);
		return end >= close + 2 ? end : -1;
	}

	return -1;
}

/*
	Parses the macro tag whose `<<` is at `at`, as the `macro` parser's lookahead does.
	Returns `{ rawName, name, closing, start, end, argsStart, argsEnd }` or null.
*/
function parseTag(ctx, at) {
	const { text, lastClose } = ctx;
	const nameEnd = stickyMatchEnd(NAME_RE, text, at + 2);

	if (nameEnd === -1) {
		return null;
	}

	const argsStart = stickyMatchEnd(SPACE_RUN_RE, text, nameEnd);

	if (lastClose < argsStart) {
		return null;
	}

	let pos = argsStart;

	while (text[pos] !== '>' || text[pos + 1] !== '>') {
		if (pos >= text.length) {
			return null;
		}

		const tokenEnd = argTokenEnd(ctx, pos);
		pos = tokenEnd === -1 ? pos + 1 : tokenEnd;
	}

	const rawName = text.slice(at + 2, nameEnd);
	const closing = rawName[0] === '/';

	return {
		rawName,
		name    : closing ? rawName.slice(1) : rawName,
		closing,
		start   : at,
		end     : pos + 2,
		argsStart,
		argsEnd : pos
	};
}

/*
	Finds the tag that closes the `<<script>>` whose open tag ends at `from`, walking tags as `parseBody()`
	does.  Returns `{ close, next }`: the closing tag (or null) and the index to resume scanning from.
*/
function skipScriptBody(ctx, from) {
	const { text } = ctx;
	let opened = 1;
	let pos    = from;

	for (;;) {
		const at = ctx.find('<<', pos);

		if (at === -1) {
			return { close : null, next : from }; // unclosed: SugarCube wikifies the body as normal text
		}

		const tag = parseTag(ctx, at);

		if (!tag) {
			pos = at + 2;
			continue;
		}

		const { rawName } = tag;
		const hasArgs = text.slice(tag.argsStart, tag.argsEnd).trim() !== '';
		const skipTo  = at + 2 + rawName.length;

		if (rawName === 'script') {
			++opened;
		}
		else if (rawName === '/script' || rawName === 'endscript') {
			if (hasArgs) {
				return { close : null, next : skipTo }; // malformed closing tag: SugarCube errors and resumes here
			}

			--opened;
		}
		else if (hasArgs && (rawName[0] === '/' || rawName.startsWith('end'))) {
			pos = skipTo;
			continue;
		}

		if (opened === 0) {
			return { close : tag, next : tag.end };
		}

		pos = tag.end;
	}
}

function macroItem(tag) {
	return {
		kind      : 'macro',
		name      : tag.name,
		closing   : tag.closing,
		start     : tag.start,
		end       : tag.end,
		argsStart : tag.argsStart,
		argsEnd   : tag.argsEnd
	};
}

function isLineStart(text, pos) {
	return pos === 0 || TERMINATORS.includes(text[pos - 1]);
}

/*
	Handles the markup starting at `pos`, pushing any items, and returns the index to continue from.
*/
function scanAt(ctx, pos, items) {
	const { text } = ctx;
	const ch   = text[pos];
	const next = text[pos + 1];

	switch (ch) {
		case '<': {
			if (next === '<') {
				const tag = parseTag(ctx, pos);

				if (!tag) {
					return pos + 2;
				}

				items.push(macroItem(tag));

				if (tag.rawName !== 'script') {
					return tag.end;
				}

				const body = skipScriptBody(ctx, tag.end);

				if (body.close) {
					items.push(macroItem(body.close));
				}

				return body.next;
			}

			if (next === '!' && text.startsWith('<!--', pos)) {
				const close = verbatimClose(ctx, '-->', pos + 4);
				return close === -1 ? pos + 4 : close + 3;
			}

			let openEnd = stickyMatchEnd(NOWIKI_OPEN_RE, text, pos);

			if (openEnd !== -1) {
				const close = verbatimClose(ctx, NOWIKI_CLOSE_RE, openEnd);
				return close === -1 ? openEnd : close + 9;
			}

			openEnd = stickyMatchEnd(HTML_OPEN_RE, text, pos);

			if (openEnd !== -1) {
				const close = verbatimClose(ctx, HTML_CLOSE_RE, openEnd);
				return close === -1 ? openEnd : close + 7;
			}

			if (stickyMatchEnd(SCRIPT_OPEN_RE, text, pos) !== -1) {
				const gt = ctx.find('>', pos + 7);

				if (gt === -1) {
					return pos + 1;
				}

				const close = verbatimClose(ctx, SCRIPT_CLOSE_RE, gt + 1);
				return close === -1 ? gt + 1 : close + 9;
			}

			return pos + 1;
		}

		case '[': {
			if (next === '[' && pos + 2 < text.length && text[pos + 2] !== '[') {
				const markup = parseSquareBracketed(text, pos, text.length);
				return markup ? markup.pos : pos + 3;
			}

			const openEnd = stickyMatchEnd(IMAGE_OPEN_RE, text, pos);

			if (openEnd === -1) {
				return pos + 1;
			}

			const markup = parseSquareBracketed(text, pos, text.length);

			if (!markup) {
				return openEnd;
			}

			items.push({ kind : 'image', start : pos, end : markup.pos, target : markup.target });
			return markup.pos;
		}

		case '/': {
			if (next === '/') {
				return pos + 2; // italics marker, which hides a following `*` or `%`
			}

			if (next === '*' || next === '%') {
				const close = verbatimClose(ctx, `${next}/`, pos + 2);
				return close === -1 ? pos + 2 : close + 2;
			}

			return pos + 1;
		}

		case '"': {
			if (!text.startsWith('"""', pos)) {
				return pos + 1;
			}

			const close = verbatimClose(ctx, '"""', pos + 3);
			return close === -1 ? pos + 3 : close + 3;
		}

		case '{': {
			if (!text.startsWith('{{{', pos)) {
				return pos + 1;
			}

			if (text[pos + 3] === '\n' && isLineStart(text, pos)) {
				const close = ctx.find(BLOCK_CLOSE_RE, pos + 4);

				if (close === -1) {
					return pos + 4;
				}

				return text[close + 4] === '\n' ? close + 5 : close + 4;
			}

			const close = verbatimClose(ctx, '}}}', pos + 3);
			return close === -1 ? pos + 3 : close + 3;
		}

		case '$':
		case '_': {
			if (ch === '$' && next === '$') {
				return pos + 2;
			}

			const end = stickyMatchEnd(VARIABLE_RE, text, pos);
			return end === -1 ? pos + 1 : end;
		}

		default: {
			if (URL_FIRST.includes(ch)) {
				const end = stickyMatchEnd(URL_RE, text, pos);
				return end === -1 ? pos + 1 : end;
			}

			return pos + 1;
		}
	}
}

/*
	Returns the macro tags and prose image links in `text`, in source order.  Never throws.
*/
function scanPassage(text) {
	const items = [];

	if (typeof text !== 'string') {
		return items;
	}

	const ctx = createContext(text);
	let pos = 0;

	while (pos < text.length) {
		pos = scanAt(ctx, pos, items);
	}

	return items;
}

module.exports = {
	scanPassage
};
