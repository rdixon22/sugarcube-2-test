/***********************************************************************************************************************

	editor/build/generate-catalog.js

	Builds the editor's macro catalog by statically parsing SugarCube's macro sources for `Macro.add()` calls.

***********************************************************************************************************************/
'use strict';

const fs = require('node:fs');
const { parse } = require('@babel/parser');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '../..');

function isMacroAdd(node) {
	if (node.type !== 'CallExpression') {
		return false;
	}

	const callee = node.callee;

	return callee.type === 'MemberExpression'
		&& !callee.computed
		&& callee.object.type === 'Identifier'
		&& callee.object.name === 'Macro'
		&& callee.property.type === 'Identifier'
		&& callee.property.name === 'add';
}

/*
	Collects `Macro.add()` calls without descending into them, so calls made at play time from
	within a macro definition (e.g., `<<widget>>`'s handler) are skipped.
*/
function findMacroAddCalls(node, calls) {
	if (Array.isArray(node)) {
		node.forEach(child => findMacroAddCalls(child, calls));
	}
	else if (node !== null && typeof node === 'object' && typeof node.type === 'string') {
		if (isMacroAdd(node)) {
			calls.push(node);
		}
		else {
			Object.values(node).forEach(child => findMacroAddCalls(child, calls));
		}
	}

	return calls;
}

function sourceError(file, node, message) {
	return new Error(`${file}:${node.loc.start.line}: ${message}`);
}

function macroNames(call, file) {
	const arg = call.arguments[0];
	const elements = arg && arg.type === 'ArrayExpression' ? arg.elements : [arg];

	if (elements.length === 0 || !elements.every(el => el && el.type === 'StringLiteral')) {
		throw sourceError(file, arg || call, 'Macro.add() name must be a string literal or an array of string literals');
	}

	return elements.map(el => el.value);
}

function propertyKeyName(prop) {
	if (prop.computed) {
		return undefined;
	}

	return prop.key.type === 'Identifier' ? prop.key.name : prop.key.value;
}

function macroDefinition(call, file, deprecated) {
	const arg = call.arguments[1];

	if (arg && arg.type === 'StringLiteral') {
		return { container : false, childTags : [], deprecated, aliasOf : arg.value };
	}

	if (!arg || arg.type !== 'ObjectExpression') {
		throw sourceError(file, arg || call, 'Macro.add() definition must be an object literal or an alias name string');
	}

	const tagsProp = arg.properties.find(prop => prop.type === 'ObjectProperty' && propertyKeyName(prop) === 'tags');
	const tags     = tagsProp && tagsProp.value;

	if (tags && tags.type !== 'NullLiteral'
		&& !(tags.type === 'ArrayExpression' && tags.elements.every(el => el && el.type === 'StringLiteral'))) {
		throw sourceError(file, tags, 'Macro.add() tags must be null or an array of string literals');
	}

	const childTags = tags && tags.type === 'ArrayExpression' ? tags.elements.map(el => el.value) : [];

	return { container : Boolean(tagsProp), childTags, deprecated };
}

/*
	A name defined more than once (e.g., the audio macros' no-op fallbacks) keeps the container
	definition and the union of all child tags.
*/
function addDefinition(definitions, name, def) {
	const prev = definitions.get(name);

	if (!prev) {
		definitions.set(name, def);
		return;
	}

	prev.container = prev.container || def.container;
	prev.childTags = [...new Set([...prev.childTags, ...def.childTags])];
	prev.deprecated = prev.deprecated || def.deprecated;
}

function readFileDefinitions(definitions, file, deprecated) {
	const ast = parse(fs.readFileSync(file, 'utf8'), { sourceType : 'script' });

	findMacroAddCalls(ast.program, []).forEach(call => {
		const def = macroDefinition(call, file, deprecated);
		macroNames(call, file).forEach(name => {
			addDefinition(definitions, name, { ...def, childTags : [...def.childTags] });
		});
	});
}

function generateCatalog({ macroDir, deprecatedFile }) {
	const dir = path.resolve(REPO_ROOT, macroDir);
	const definitions = new Map();

	fs.readdirSync(dir)
		.filter(name => name.endsWith('.js'))
		.sort()
		.forEach(name => readFileDefinitions(definitions, path.join(dir, name), false));
	readFileDefinitions(definitions, path.resolve(REPO_ROOT, deprecatedFile), true);

	const macros = {};

	definitions.forEach((def, name) => {
		if (def.aliasOf === undefined) {
			macros[name] = { container : def.container, childTags : def.childTags, deprecated : def.deprecated };
			return;
		}

		const target = definitions.get(def.aliasOf) || def;

		macros[name] = {
			container  : target.container,
			childTags  : [...target.childTags],
			deprecated : def.deprecated,
			aliasOf    : def.aliasOf
		};
	});

	return { macros };
}

generateCatalog.defaults = {
	macroDir       : 'src/macro/macros',
	deprecatedFile : 'src/macro/deprecated-macros.js'
};

module.exports = generateCatalog;
