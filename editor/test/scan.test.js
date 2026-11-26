'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, test } = require('node:test');
const { parseArgs } = require('../src/args');
const { scanPassage } = require('../src/scan');

const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/example-passage.txt'), 'utf8');

// Offset of the first character of the given 1-based fixture line.
function lineStart(line) {
	let offset = 0;

	for (let i = 1; i < line; ++i) {
		offset = fixture.indexOf('\n', offset) + 1;
	}

	return offset;
}

function macros(text) {
	return scanPassage(text).filter(item => item.kind === 'macro');
}

// Args of the first macro in `text`.
function argsOf(text) {
	const macro = macros(text)[0];
	return parseArgs(text, macro.argsStart, macro.argsEnd);
}

describe('scanPassage on the fixture', () => {
	const items = scanPassage(fixture);

	test('line 10 reports link, closing link, goto, goto', () => {
		const line10 = items.filter(item => item.start >= lineStart(10) && item.start < lineStart(11));
		assert.deepEqual(
			line10.map(item => [item.name, item.closing]),
			[['link', false], ['link', true], ['goto', false], ['goto', false]]
		);
		assert.equal(fixture.slice(line10[1].start, line10[1].end), '<</link>>');
	});

	test('only the script open and close macros start inside lines 14-22', () => {
		const inside = items.filter(item => item.start >= lineStart(14) && item.start < lineStart(23));
		assert.deepEqual(inside.map(item => [item.name, item.closing]), [['script', false], ['script', true]]);
		assert.ok(inside[0].start >= lineStart(20) && inside[0].start < lineStart(21));
		assert.ok(inside[1].start >= lineStart(22) && inside[1].start < lineStart(23));
	});

	test('multi-line macro args span lines', () => {
		const set = items.find(item => item.start === lineStart(6));
		assert.equal(fixture.slice(set.argsStart, set.argsEnd), '$list to [\n\t1, 2\n]');
		assert.equal(fixture.slice(set.end - 2, set.end), '>>');
	});
});

describe('parseArgs', () => {
	test('two double-quoted strings', () => {
		const text = '<<link "To the Hall" "Hall">>';
		const args = argsOf(text);
		assert.deepEqual(args.map(arg => [arg.type, arg.value]), [['string', 'To the Hall'], ['string', 'Hall']]);
		assert.equal(text.slice(args[1].start, args[1].end), '"Hall"');
		assert.equal(args[1].quote, '"');
	});

	test('link arg target is the passage after the pipe', () => {
		const text = '<<button [[Open|Vault]]>>';
		const args = argsOf(text);
		assert.equal(args.length, 1);
		assert.equal(args[0].type, 'link');
		assert.equal(args[0].target.value, 'Vault');
		assert.equal(text.slice(args[0].target.start, args[0].target.end), 'Vault');
	});

	test('link arg targets for arrow forms', () => {
		const right = '<<button [[Go -> Hall]]>>';
		const left = '<<button [[ Hall <-Go]]>>';
		const [rightArg] = argsOf(right);
		const [leftArg] = argsOf(left);
		assert.equal(rightArg.target.value, 'Hall');
		assert.equal(right.slice(rightArg.target.start, rightArg.target.end), 'Hall');
		assert.equal(leftArg.target.value, 'Hall');
		assert.equal(left.slice(leftArg.target.start, leftArg.target.end), 'Hall');
	});

	test('escaped quotes are unescaped', () => {
		assert.equal(argsOf('<<goto "Hall \\"B\\"">>')[0].value, 'Hall "B"');

		const [single] = argsOf("<<goto 'It\\'s'>>");
		assert.equal(single.value, "It's");
		assert.equal(single.quote, "'");
	});

	test('variables and backtick expressions are other', () => {
		for (const text of ['<<goto $dest>>', '<<goto `Hall`>>']) {
			const args = argsOf(text);
			assert.equal(args.length, 1);
			assert.equal(args[0].type, 'other');
			assert.equal(text.slice(args[0].start, args[0].end), text.slice(7, -2));
		}
	});

	test('image arg target', () => {
		const text = '<<button [img[a.png][Cave]]>>';
		const [arg] = argsOf(text);
		assert.equal(arg.type, 'image');
		assert.equal(arg.target.value, 'Cave');
		assert.equal(text.slice(arg.target.start, arg.target.end), 'Cave');
	});
});

describe('prose images', () => {
	function image(text) {
		return scanPassage(text).find(item => item.kind === 'image');
	}

	test('image with link target', () => {
		const text = 'See [img[a.png][Cave]] here';
		const item = image(text);
		assert.equal(item.target.value, 'Cave');
		assert.equal(text.slice(item.target.start, item.target.end), 'Cave');
		assert.equal(text.slice(item.start, item.end), '[img[a.png][Cave]]');
	});

	test('image without link target', () => {
		assert.equal(image('[img[images/map.png]]').target, null);
	});

	test('image with setter', () => {
		assert.equal(image('[img[a.png][Cave][$x to 1]]').target.value, 'Cave');
	});
});

describe('opaque regions and robustness', () => {
	test('verbatim html, script tags and monospace hide macros', () => {
		for (const text of ['<html><<goto "A">></html>', '<script>x = "<<goto \'B\'>>"</script>', '{{{<<goto "C">>}}}']) {
			assert.deepEqual(macros(text), [], text);
		}
	});

	test('<script> hides macros only as a whole tag name', () => {
		assert.deepEqual(macros('<scriptX><<goto "A">></script>').map(item => item.name), ['goto']);
		assert.deepEqual(macros('<script type="x"><<goto "A">></script>'), []);
	});

	test('unterminated macro is not reported and does not throw', () => {
		assert.deepEqual(macros('<<set $x to "abc\nplain'), []);
	});

	test('scanning resumes after an unterminated macro', () => {
		const items = scanPassage('<<set $x to [img[a.png][Cave]]');
		assert.deepEqual(items.map(item => [item.kind, item.start]), [['image', 12]]);
	});

	test('many unmatched openers scan quickly', () => {
		const started = Date.now();
		assert.deepEqual(scanPassage('<<'.repeat(10000)), []);
		assert.ok(Date.now() - started < 1000);
	});
});
