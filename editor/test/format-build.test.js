'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const semver = require('semver');
const { before, describe, test } = require('node:test');
const { BASE_KEY, FULL_KEY } = require('../src/version-keys');

const repoRoot = path.resolve(__dirname, '../..');
const formatFile = path.join(repoRoot, 'build/twine2/sugarcube-2/format.js');

function runHydrate(hydrate) {
	const target = {};
	new Function(hydrate).call(target); // eslint-disable-line no-new-func
	return target;
}

function matchingKeys(twine, version) {
	return Object.keys(twine).filter(key => semver.satisfies(version, key));
}

describe('Twine 2 format.js', () => {
	let captured;
	let target;

	before(() => {
		execFileSync('node', ['build.js', '-b', '2'], { cwd : repoRoot, stdio : 'pipe' });

		const hadWindow = Object.hasOwn(globalThis, 'window');
		const savedWindow = globalThis.window;
		globalThis.window = { storyFormat : obj => { captured = obj; } };

		try {
			new Function(fs.readFileSync(formatFile, 'utf8'))(); // eslint-disable-line no-new-func
		}
		finally {
			if (hadWindow) {
				globalThis.window = savedWindow;
			}
			else {
				delete globalThis.window;
			}
		}

		target = runHydrate(captured.hydrate);
	});

	test('JSONP carries hydrate, not editorExtensions', () => {
		assert.equal(captured.editorExtensions, undefined);
		assert.equal(typeof captured.hydrate, 'string');
	});

	test('Twine 2.12.1 matches only the base key', () => {
		assert.deepEqual(matchingKeys(target.editorExtensions.twine, '2.12.1'), [BASE_KEY]);
	});

	test('Twine 2.13.0 matches only the full key', () => {
		assert.deepEqual(matchingKeys(target.editorExtensions.twine, '2.13.0'), [FULL_KEY]);
	});

	test('base set has mode, toolbar, commands and parsePassageText only', () => {
		const base = target.editorExtensions.twine[BASE_KEY];
		assert.equal(typeof base.codeMirror.mode, 'function');
		assert.equal(typeof base.codeMirror.toolbar, 'function');
		assert.equal(typeof base.codeMirror.commands, 'object');
		assert.equal(typeof base.references.parsePassageText, 'function');
		assert.equal(Object.hasOwn(base.references, 'rewritePassageText'), false);
		assert.equal(Object.hasOwn(base.codeMirror, 'autocomplete'), false);
	});

	test('full set has all six members', () => {
		const full = target.editorExtensions.twine[FULL_KEY];
		assert.equal(typeof full.codeMirror.mode, 'function');
		assert.equal(typeof full.codeMirror.toolbar, 'function');
		assert.equal(typeof full.codeMirror.commands, 'object');
		assert.equal(typeof full.codeMirror.autocomplete, 'function');
		assert.equal(typeof full.references.parsePassageText, 'function');
		assert.equal(typeof full.references.rewritePassageText, 'function');
	});

	test('hydrate leaks no globals', () => {
		const globalsBefore = Object.getOwnPropertyNames(globalThis);
		runHydrate(captured.hydrate);
		assert.deepEqual(Object.getOwnPropertyNames(globalThis), globalsBefore);
	});

	test('extension code stays out of the runtime source', () => {
		assert.equal(captured.source.includes('SugarCubeEditor'), false);
		assert.equal(captured.source.includes('rewritePassageText'), false);
	});
});
