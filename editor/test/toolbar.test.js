'use strict';

const test = require('node:test');
const { after } = require('node:test');
const assert = require('node:assert/strict');
const { createCommands } = require('../src/commands');
const { labelsFor } = require('../src/locale');
const { toolbar } = require('../src/toolbar');
const generateCatalog = require('../build/generate-catalog');
const { createMacroIndex } = require('../src/macro-index');
const { MENUS, TOP_LEVEL } = require('../src/toolbar-items');
const { createEditor, runTokens } = require('./helpers/codemirror');
const { createModeFactory } = require('../src/mode');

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

// A focused CodeMirror keeps polling its input, which would keep the test process alive.
after(() => globalThis.window && globalThis.window.close());

const menuChildren = bar => bar.filter(i => i.type === 'menu').flatMap(m => m.items);
const allItems = () => [...TOP_LEVEL, ...MENUS.flatMap(menu => menu.items)];
const templatesOf = item => [item.template, item.selTemplate].filter(Boolean);
const stripMarkers = template => template.replace(/\{\{(sel|cursor|\/cursor)\}\}/g, '');
const caret = editor => [editor.getCursor('from').ch, editor.getCursor('to').ch];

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

test('menu labels are short (widget, run and script sit under "Control")', () => {
	assert.deepEqual(toolbar(fakeEditor(''), env).filter(i => i.type === 'menu').map(i => i.label), [
		'Nav', 'Logic', 'Display', 'Input', 'Audio', 'Control'
	]);
});

test('every item is enabled with or without a selection', () => {
	for (const sel of ['', 'text']) {
		for (const item of toolbar(fakeEditor(sel), env).flatMap(i => i.items || [i])) {
			assert.ok(!item.disabled, item.command);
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
	assert.equal(editor.getValue(), 'abc<<if condition>><</if>>');
	assert.equal(editor.getSelection(), 'condition');
	assert.deepEqual(caret(editor), [8, 17]);

	editor.setValue('abc');
	editor.setSelection({ line : 0, ch : 0 }, { line : 0, ch : 3 });
	createCommands().insertIf(editor);
	assert.equal(editor.getValue(), '<<if condition>>abc<</if>>');
	assert.equal(editor.getSelection(), 'condition');
});

test('set without a selection is a template with the caret after the sigil', () => {
	const editor = createEditor(plainMode, 'x ');

	editor.setCursor({ line : 0, ch : 2 });
	createCommands().insertSet(editor);
	assert.equal(editor.getValue(), 'x <<set $ to value>>');
	assert.deepEqual(caret(editor), [9, 9]);
});

test('caret placement survives Twine\'s controlled editor', async () => {
	const editor = createEditor(plainMode, 'x ');
	let deferred  = null;
	let replaying = false;

	// react-codemirror2's Controlled component cancels each edit and replays it after React re-renders.
	editor.on('beforeChange', (_cm, change) => {
		if (!replaying) {
			deferred = { text : change.text.join('\n'), from : change.from, to : change.to };
			change.cancel();
		}
	});
	editor.setCursor({ line : 0, ch : 2 });
	createCommands().insertSet(editor);

	const snapshot = editor.listSelections(); // Twine's handleExecCommand snapshots the selection...

	replaying = true;
	editor.replaceRange(deferred.text, deferred.from, deferred.to);
	replaying = false;
	await Promise.resolve();
	editor.setSelections(snapshot); // ...and restores it in a microtask.
	await new Promise(resolve => setTimeout(resolve));

	assert.equal(editor.getValue(), 'x <<set $ to value>>');
	assert.deepEqual(caret(editor), [9, 9]);
});

test('link shows what its arguments mean and selects the link text', () => {
	const editor = createEditor(plainMode, '');

	createCommands().insertLink(editor);
	assert.equal(editor.getValue(), '<<link "text" "Passage">><</link>>');
	assert.equal(editor.getSelection(), 'text');
});

test('wrap items work without a selection', () => {
	const editor = createEditor(plainMode, '');

	createCommands().wrapIfElse(editor);
	assert.equal(editor.getValue(), '<<if condition>><<else>><</if>>');
	assert.equal(editor.getSelection(), 'condition');

	editor.setValue('');
	createCommands().wrapNobr(editor);
	assert.equal(editor.getValue(), '<<nobr>><</nobr>>');
	assert.deepEqual(caret(editor), [8, 8]);
});

test('every command gives the editor focus back', () => {
	const commands = createCommands();
	const editor   = createEditor(plainMode, '');

	for (const name of Object.keys(commands)) {
		editor.getInputField().blur();
		assert.ok(!editor.hasFocus());
		commands[name](editor);
		assert.ok(editor.hasFocus(), name);
	}
});

test('selected text that looks like a marker is inserted literally', () => {
	const editor = createEditor(plainMode, '{{cursor}}');

	editor.execCommand('selectAll');
	createCommands().wrapSilent(editor);
	assert.equal(editor.getValue(), '<<silent>>{{cursor}}<</silent>>');
	assert.deepEqual(caret(editor), [20, 20]);
});

test('no template is flagged as an error by the SugarCube mode', () => {
	const factory = createModeFactory(createMacroIndex(generateCatalog(generateCatalog.defaults)));

	for (const item of allItems()) {
		for (const template of templatesOf(item)) {
			const tokens = runTokens(factory, stripMarkers(template).replace(/\{\{sel\}\}/g, '')).flat();

			assert.ok(!tokens.some(token => (token.style || '').split(' ').includes('error')), `${item.id}: ${template}`);
		}
	}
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

	for (const item of allItems()) {
		const text   = stripMarkers(item.template);
		const opened = [...text.matchAll(/<<([^\s>/]+)/g)].map(match => match[1]);

		for (const name of new Set(opened)) {
			if (index.isContainer(name)) {
				assert.ok(text.includes(`<</${name}>>`), `${item.id} opens <<${name}>> without closing it`);
			}
		}

		if (item.template.startsWith('<<widget')) {
			assert.match(text, /^<<widget "[^"]*">>/, 'widget needs a quoted name');
			assert.match(item.template, /^<<widget "\{\{cursor\}\}name\{\{\/cursor\}\}">>/, 'widget name is the placeholder');
		}
	}
});
