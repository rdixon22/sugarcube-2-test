'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const generateCatalog = require('../build/generate-catalog');
const { createAutocomplete } = require('../src/autocomplete');
const { createMacroIndex } = require('../src/macro-index');
const { createModeFactory } = require('../src/mode');
const { createEditor } = require('./helpers/codemirror');

const macroIndex   = createMacroIndex(generateCatalog(generateCatalog.defaults));
const autocomplete = createAutocomplete(macroIndex);
const modeFactory  = createModeFactory(macroIndex);
const passageNames = ['Cave', 'Study Hall'];

// Runs the provider on `text` with the cursor at `ch` on its last line (default: the end of that line).
function complete(text, ch) {
	const editor = createEditor(modeFactory, text);
	const line   = editor.lastLine();

	editor.setCursor({ line, ch : ch === undefined ? editor.getLine(line).length : ch });
	return autocomplete(editor, { passageNames });
}

const texts = result => result.list.map(item => typeof item === 'string' ? item : item.text);

describe('macro name completion', () => {
	test('opening tag prefix', () => {
		const result = complete('<<go');
		assert.ok(texts(result).includes('goto'));
		assert.deepEqual([result.from.ch, result.to.ch], [2, 4]);
	});

	test('closing tag prefix', () => {
		const result = complete('<</i');
		assert.ok(texts(result).includes('if'));
		assert.equal(result.from.ch, 3);
	});

	test('deprecated macros come after built-ins', () => {
		assert.deepEqual(texts(complete('<<si')), ['silent', 'silently']);
		assert.deepEqual(texts(complete('<<c')).slice(-1), ['choice']);
	});

	test('no candidates', () => {
		assert.equal(complete('<<zzz'), undefined);
	});

	test('inside an existing name, replaces the whole name', () => {
		const result = complete('<<goto "Cave">>', 4);
		assert.ok(texts(result).includes('goto'));
		assert.deepEqual([result.from.ch, result.to.ch], [2, 6]);
	});

	test('does not swallow a following word that is not the rest of the name', () => {
		assert.deepEqual([complete('<<goCave', 4).to.ch], [4]);
	});
});

describe('passage name completion', () => {
	test('goto string argument', () => {
		const result = complete('<<goto "');
		assert.deepEqual(texts(result), passageNames);
		assert.deepEqual([result.from.ch, result.to.ch], [8, 8]);
	});

	test('filters by the typed text, ignoring case', () => {
		const result = complete('<<goto "st');
		assert.deepEqual(texts(result), ['Study Hall']);
		assert.equal(result.from.ch, 8);
	});

	test('include and back passage positions', () => {
		assert.deepEqual(texts(complete('<<include \'')), passageNames);
		assert.deepEqual(texts(complete('<<back "x" "')), passageNames);
	});

	test('link passage follows the link text', () => {
		assert.deepEqual(texts(complete('<<link "To the Hall" "')), passageNames);
		assert.equal(complete('<<link "'), undefined);
	});

	test('inside an existing string, replaces up to the closing quote', () => {
		const result = complete('<<goto "Cave">>', 10);
		assert.deepEqual(texts(result), ['Cave']);
		assert.deepEqual([result.from.ch, result.to.ch], [8, 12]);
	});

	test('in an unterminated or malformed string, replaces only up to the cursor', () => {
		assert.equal(complete('You walk <<goto "Ca into the cave.', 19).to.ch, 19);
		assert.equal(complete('<<goto "Ca then she said "hi">>', 10).to.ch, 10);
	});

	test('without a context, offers no passage names and does not throw', () => {
		const editor = createEditor(modeFactory, '<<goto "');

		editor.setCursor({ line : 0, ch : 8 });
		assert.equal(autocomplete(editor), undefined);
	});

	test('non-passage arguments and closed macros', () => {
		assert.equal(complete('<<set $x to "'), undefined);
		assert.equal(complete('<<link "x">> "'), undefined);
	});
});

describe('no completion', () => {
	test('inside comments', () => {
		assert.equal(complete('/* <<go'), undefined);
		assert.equal(complete('<!-- <<goto "'), undefined);
	});

	test('inside verbatim and script regions', () => {
		assert.equal(complete('"""<<go'), undefined);
		assert.equal(complete('<<script>>\n<<go'), undefined);
	});

	test('macro syntax inside a macro argument', () => {
		assert.equal(complete('<<link "x" <<go'), undefined);
		assert.equal(complete('<<print "<<go'), undefined);
	});
});
