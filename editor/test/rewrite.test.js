'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, test } = require('node:test');
const { parsePassageText } = require('../src/references');
const { rewritePassageText } = require('../src/rewrite');

const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/example-passage.txt'), 'utf8');

describe('rewritePassageText', () => {
	test('fixture: renames only the quoted passage arguments', () => {
		const lines = fixture.split('\n');
		lines[9]  = lines[9].replace('<<link "To the Hall" "Hall">>', '<<link "To the Hall" "Scary Hall">>');
		lines[12] = lines[12].replace('<<goto "Hall">>', '<<goto "Scary Hall">>');

		const result = rewritePassageText(fixture, 'Hall', 'Scary Hall');
		assert.equal(result, lines.join('\n'));
		assert.ok(result.includes('<<goto "Study Hall">>'));
		assert.deepEqual(result.split('\n').slice(13, 22), fixture.split('\n').slice(13, 22));
	});

	test('fixture: leaves [[links]] inside macros to Twine', () => {
		assert.equal(rewritePassageText(fixture, 'Vault', 'Safe'), fixture);
	});

	test('round trip with the original quote character', () => {
		const double = rewritePassageText('<<goto "Hall">>', 'Hall', 'Hall "B"');
		assert.deepEqual(parsePassageText(double), ['Hall "B"']);

		const single = rewritePassageText("<<goto 'Hall'>>", 'Hall', "It's");
		assert.equal(single, "<<goto 'It\\'s'>>");
		assert.deepEqual(parsePassageText(single), ["It's"]);

		const backslash = rewritePassageText('<<goto "Hall">>', 'Hall', 'a\\"b\'');
		assert.equal(backslash, '<<goto "a\\\\\\"b\'">>');
		assert.deepEqual(parsePassageText(backslash), ['a\\"b\'']);
	});

	test('image link targets change; sources never do', () => {
		assert.equal(
			rewritePassageText('[img[a.png][Cave][$x to 1]]', 'Cave', 'Grotto'),
			'[img[a.png][Grotto][$x to 1]]'
		);
		assert.equal(
			rewritePassageText('<<link [img[a.png][Cave]]>><</link>>', 'Cave', 'Grotto'),
			'<<link [img[a.png][Grotto]]>><</link>>'
		);

		const source = '[img[a.png][Cave]] [img[a.png]] <<link [img[a.png]]>><</link>>';
		assert.equal(rewritePassageText(source, 'a.png', 'b.png'), source);
	});

	test('image link targets change in any macro\'s arguments; other args do not', () => {
		assert.equal(
			rewritePassageText('<<mywidget [img[a.png][Cave]] "Cave" [[Cave]]>>', 'Cave', 'Grotto'),
			'<<mywidget [img[a.png][Grotto]] "Cave" [[Cave]]>>'
		);
		assert.equal(
			rewritePassageText('<<linkreplace [img[a.png][Cave]]>>x<</linkreplace>>', 'Cave', 'Grotto'),
			'<<linkreplace [img[a.png][Grotto]]>>x<</linkreplace>>'
		);
	});

	test('skips an image target the new name cannot be written into verbatim', () => {
		const text = '[img[a.png][Cave]]';
		assert.equal(rewritePassageText(text, 'Cave', 'Cave]'), text);
	});

	test('treats names literally', () => {
		assert.equal(rewritePassageText('<<goto "Hall (B)">>', 'Hall (B)', '$&-$1'), '<<goto "$&-$1">>');
	});

	test('leaves opaque regions alone', () => {
		for (const text of ['<html><<goto "Hall">></html>', '/* <<goto "Hall">> */']) {
			assert.equal(rewritePassageText(text, 'Hall', 'Den'), text);
		}
	});

	test('returns the same string when nothing matches', () => {
		assert.equal(rewritePassageText(fixture, 'X', 'Y'), fixture);
	});
});
