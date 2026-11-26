'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCommands } = require('../src/commands');
const { labelsFor } = require('../src/locale');
const { toolbar } = require('../src/toolbar');
const generateCatalog = require('../build/generate-catalog');
const { createMacroIndex } = require('../src/macro-index');
const { MENUS, TOP_LEVEL } = require('../src/toolbar-items');
const { createEditor } = require('./helpers/codemirror');

const env = { appTheme : 'light', foregroundColor : 'black', locale : 'en-US' };
const plainMode = () => ({ token : stream => { stream.skipToEnd(); return null; } });

function fakeEditor(sel) {
	const strict = new Proxy({
		getSelection      : () => sel,
		somethingSelected : () => sel !== ''
	}, {
		get(target, name) {
			if (!(name in target)) {
				throw new Error(`unexpected editor call: ${String(name)}`);
			}
			return target[name];
		}
	});

	return strict;
}

const menuChildren = bar => bar.filter(i => i.type === 'menu').flatMap(m => m.items);
const wraps = new Set(MENUS.flatMap(m => m.items).filter(i => i !== 'separator' && i.kind === 'wrap').map(i => i.id));

test('top level buttons and menus', () => {
	const bar    = toolbar(fakeEditor(''), env);
	const labels = labelsFor('en-US');

	assert.deepEqual(bar.slice(0, 3).map(i => [i.type, i.label]), [
		['button', labels.set], ['button', labels.if], ['button', labels.link]
	]);
	assert.deepEqual(bar.slice(3).map(i => i.type), Array(6).fill('menu'));
	assert.equal(bar.length, 9);

	for (const item of bar) {
		assert.ok(item.type && item.label && item.icon.startsWith('data:image/svg+xml'));
	}
	for (const child of menuChildren(bar)) {
		assert.ok(child.type);
		if (child.type !== 'separator') {
			assert.ok(child.label);
			assert.equal(child.icon, undefined);
		}
	}
});

test('menu labels cover their items (widget, run and script sit under "Timing & code")', () => {
	assert.deepEqual(toolbar(fakeEditor(''), env).filter(i => i.type === 'menu').map(i => i.label), [
		'Navigation', 'Logic', 'Display', 'Input', 'Audio', 'Timing & code'
	]);
});

test('wrap items are disabled only without a selection', () => {
	for (const [sel, expected] of [['', true], ['text', false]]) {
		const children = menuChildren(toolbar(fakeEditor(sel), env)).filter(i => i.type === 'button');

		for (const child of children) {
			const isWrap = wraps.has(child.command.replace(/^(wrap|insert)/, '').replace(/^./, chr => chr.toLowerCase()));

			assert.equal(child.disabled, isWrap && expected, child.command);
		}
	}
});

test('every toolbar command exists', () => {
	const commands = createCommands();

	for (const item of toolbar(fakeEditor(''), env).flatMap(i => i.items || [i])) {
		if (item.type === 'button') {
			assert.equal(typeof commands[item.command], 'function', item.command);
		}
	}
});

test('unknown locale falls back to English; toolbar is pure', () => {
	assert.deepEqual(labelsFor('xy'), labelsFor('en-US'));
	assert.deepEqual(toolbar(fakeEditor(''), env), toolbar(fakeEditor(''), env));
});

test('insertReturn inserts at the cursor', () => {
	const editor = createEditor(plainMode, 'abcdef');

	editor.setCursor({ line : 0, ch : 3 });
	createCommands().insertReturn(editor);
	assert.equal(editor.getValue(), 'abc<<return>>def');
});

test('wrapSilent wraps the selection', () => {
	const editor = createEditor(plainMode, 'x selected text y');

	editor.setSelection({ line : 0, ch : 2 }, { line : 0, ch : 15 });
	createCommands().wrapSilent(editor);
	assert.equal(editor.getValue(), 'x <<silent>>selected text<</silent>> y');
});

test('wrap applies to every selection', () => {
	const editor = createEditor(plainMode, 'a b');

	editor.setSelections([
		{ anchor : { line : 0, ch : 0 }, head : { line : 0, ch : 1 } },
		{ anchor : { line : 0, ch : 2 }, head : { line : 0, ch : 3 } }
	]);
	createCommands().wrapSilent(editor);
	assert.equal(editor.getValue(), '<<silent>>a<</silent>> <<silent>>b<</silent>>');
});

test('cursor placement and selection wrapping for if', () => {
	const editor = createEditor(plainMode, 'abc');

	editor.setCursor({ line : 0, ch : 3 });
	createCommands().insertIf(editor);
	assert.equal(editor.getValue(), 'abc<<if >><</if>>');
	const cursor = editor.getCursor();

	assert.deepEqual([cursor.line, cursor.ch], [0, 8]);

	editor.setValue('abc');
	editor.setSelection({ line : 0, ch : 0 }, { line : 0, ch : 3 });
	createCommands().insertIf(editor);
	assert.equal(editor.getValue(), '<<if >>abc<</if>>');
});

test('set puts the selection inside the macro', () => {
	const editor = createEditor(plainMode, 'x $gold to 5 y');

	editor.setSelection({ line : 0, ch : 2 }, { line : 0, ch : 12 });
	createCommands().insertSet(editor);
	assert.equal(editor.getValue(), 'x <<set $gold to 5>> y');
	assert.deepEqual([editor.getCursor().line, editor.getCursor().ch], [0, 18]);
});

test('every template closes the container macros it opens', () => {
	const catalog = generateCatalog(generateCatalog.defaults);
	const index   = createMacroIndex(catalog);

	for (const item of [...TOP_LEVEL, ...MENUS.flatMap(menu => menu.items)]) {
		const text   = item.template.split('{{sel}}').join('').split('{{cursor}}')
			.join('');
		const opened = [...text.matchAll(/<<([^\s>/]+)/g)].map(match => match[1]);

		for (const name of new Set(opened)) {
			if (index.isContainer(name)) {
				assert.ok(text.includes(`<</${name}>>`), `${item.id} opens <<${name}>> without closing it`);
			}
		}

		if (item.template.startsWith('<<widget')) {
			assert.match(text, /^<<widget "[^"]*">>/, 'widget needs a quoted name');
			assert.match(item.template, /^<<widget "\{\{cursor\}\}">>/, 'widget name is the cursor position');
		}
	}
});
