'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, test } = require('node:test');
const { parsePassageText } = require('../src/references');

const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/example-passage.txt'), 'utf8');

function refs(text) {
	return new Set(parsePassageText(text));
}

describe('parsePassageText', () => {
	test('fixture references exactly the static passage arguments', () => {
		const names = parsePassageText(fixture);
		assert.deepEqual(
			new Set(names),
			new Set(['Cave', 'Hall', 'Study Hall', 'Sidebar', 'Vault', 'Lobby', 'Kitchen'])
		);
		assert.equal(names.length, new Set(names).size);

		for (const excluded of ['Attic', 'Hidden', 'Nowhere', 'Nowiki']) {
			assert.ok(!names.includes(excluded), excluded);
		}
	});

	test('image link targets in prose and in macro arguments', () => {
		const names = refs('[img[a.png][Cave]] <<link [img[b.png][Den]]>><</link>>');
		assert.ok(names.has('Cave'));
		assert.ok(names.has('Den'));
		assert.ok(!names.has('a.png'));
		assert.ok(!names.has('b.png'));
	});

	test('image link targets in any macro\'s arguments', () => {
		const names = refs('<<mywidget [img[a.png][Cave]] "Hall">> <<linkreplace [img[b.png][Den]]>>x<</linkreplace>>');
		assert.deepEqual(names, new Set(['Cave', 'Den']));
	});

	test('single-string <<back>> and <<link>> are link text, not passages', () => {
		assert.deepEqual(parsePassageText('<<back "Text">> <<link "Text">><</link>>'), []);
	});

	test('strings are unescaped', () => {
		assert.deepEqual(parsePassageText('<<goto "Hall \\"B\\"">>'), ['Hall "B"']);
	});

	test('<<link>> options are not passages', () => {
		assert.deepEqual(parsePassageText('<<link "t" "P" class "c">><</link>>'), ['P']);
		assert.deepEqual(parsePassageText('<<button "t" id "i" disabled "P">><</button>>'), ['P']);
		assert.deepEqual(parsePassageText('<<link "t" "class" "c">><</link>>'), []);
	});

	test('choice and actions', () => {
		assert.deepEqual(refs('<<choice "A" "text">>'), new Set(['A']));
		assert.deepEqual(refs('<<actions "A" [[x|B]] [img[i.png][C]]>>'), new Set(['A', 'B', 'C']));
	});
});
