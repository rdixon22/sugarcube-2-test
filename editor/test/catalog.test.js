'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const generateCatalog = require('../build/generate-catalog');
const os = require('node:os');
const path = require('node:path');
const { after, describe, test } = require('node:test');

const repoRoot = path.resolve(__dirname, '../..');
const { macros } = generateCatalog(generateCatalog.defaults);

describe('catalog from real macro sources', () => {
	test('if is a container with elseif and else', () => {
		assert.deepEqual(macros.if, { container : true, childTags : ['elseif', 'else'], deprecated : false });
	});

	test('switch and timed child tags', () => {
		assert.deepEqual(macros.switch.childTags, ['case', 'default']);
		assert.deepEqual(macros.timed.childTags, ['next']);
	});

	test('tags: null makes a container without child tags', () => {
		assert.equal(macros.script.container, true);
		assert.deepEqual(macros.script.childTags, []);
		assert.equal(macros.set.container, false);
	});

	test('array-named definitions produce every name', () => {
		assert.ok(Object.hasOwn(macros, '='));
		assert.ok(Object.hasOwn(macros, '-'));
		assert.ok(Object.hasOwn(macros, 'link'));
		assert.ok(Object.hasOwn(macros, 'button'));
	});

	test('macros in the deprecated file are deprecated', () => {
		assert.equal(macros.choice.deprecated, true);
		assert.equal(macros.actions.deprecated, true);
	});

	test('silently is a deprecated alias of silent', () => {
		assert.equal(macros.silently.aliasOf, 'silent');
		assert.equal(macros.silently.deprecated, true);
		assert.equal(macros.silently.container, macros.silent.container);
	});

	test('audio container macros survive the no-op redefinition', () => {
		for (const name of ['createaudiogroup', 'createplaylist']) {
			assert.equal(macros[name].container, true, name);
			assert.ok(macros[name].childTags.includes('track'), name);
		}
	});

	test('Macro.add calls inside handlers are skipped', () => {
		assert.ok(!Object.hasOwn(macros, 'widgetName'));
	});
});

describe('catalog from temporary sources', () => {
	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-catalog-'));
	const deprecatedFile = path.join(repoRoot, generateCatalog.defaults.deprecatedFile);

	after(() => fs.rmSync(tmpDir, { recursive : true, force : true }));

	test('picks up a new macro file', () => {
		const macroDir = path.join(tmpDir, 'macros');
		fs.mkdirSync(macroDir);
		fs.copyFileSync(path.join(repoRoot, 'src/macro/macros/goto.js'), path.join(macroDir, 'goto.js'));
		fs.writeFileSync(path.join(macroDir, 'zztest.js'), "Macro.add('zztest', {handler() {}});\n");

		const catalog = generateCatalog({ macroDir, deprecatedFile });

		assert.ok(Object.hasOwn(catalog.macros, 'zztest'));
		assert.ok(Object.hasOwn(catalog.macros, 'goto'));
	});

	test('throws naming the file for a non-literal top-level macro name', () => {
		const macroDir = path.join(tmpDir, 'bad');
		fs.mkdirSync(macroDir);
		fs.writeFileSync(path.join(macroDir, 'dynamic-name.js'), 'Macro.add(someVariable, {handler() {}});\n');

		assert.throws(() => generateCatalog({ macroDir, deprecatedFile }), err => {
			assert.ok(err instanceof Error);
			assert.match(err.message, /dynamic-name\.js/);
			return true;
		});
	});

	test('throws naming the file for a non-literal tags value', () => {
		['TAGS', "[...TAGS, 'b']", "['a', b]"].forEach((tags, i) => {
			const macroDir = path.join(tmpDir, `bad-tags-${i}`);
			fs.mkdirSync(macroDir);
			fs.writeFileSync(path.join(macroDir, 'dynamic-tags.js'), `Macro.add('x', {tags : ${tags}, handler() {}});\n`);

			assert.throws(() => generateCatalog({ macroDir, deprecatedFile }), /dynamic-tags\.js/, tags);
		});
	});
});
