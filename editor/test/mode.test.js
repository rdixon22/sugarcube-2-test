'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const generateCatalog = require('../build/generate-catalog');
const path = require('node:path');
const { describe, test } = require('node:test');
const { createEditor, runTokens } = require('./helpers/codemirror');
const { createMacroIndex } = require('../src/macro-index');
const { createModeFactory } = require('../src/mode');

const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/example-passage.txt'), 'utf8');
const factory = createModeFactory(createMacroIndex(generateCatalog(generateCatalog.defaults)));
const lines   = runTokens(factory, fixture);

// Tokens of the given 1-based fixture line.
function line(number) {
	return lines[number - 1];
}

function styleOf(tokens, text, nth = 0) {
	const found = tokens.filter(token => token.text === text);
	assert.ok(found.length > nth, `no token ${JSON.stringify(text)} (#${nth}) in ${JSON.stringify(tokens)}`);
	return found[nth].style;
}

function hasStyle(token, name) {
	return token.style !== null && token.style.split(' ').includes(name);
}

// Last line first, so most lines resume from cached (copied) states rather than one sequential run.
function editorTokens(editor) {
	const result = [];

	for (let i = editor.lineCount() - 1; i >= 0; --i) {
		const tokens = editor.getLineTokens(i, true);
		result.unshift(tokens.map(token => ({ text : token.string, style : token.type || null })));
	}

	return result;
}

describe('SugarCube CodeMirror mode on the example passage', () => {
	test('lines 1-22 have no errors', () => {
		lines.slice(0, 22).forEach((tokens, i) => {
			assert.ok(!tokens.some(token => hasStyle(token, 'error')), `error on line ${i + 1}`);
		});
	});

	test('line 1: macro names and variables', () => {
		assert.equal(styleOf(line(1), 'set'), 'keyword');
		assert.equal(styleOf(line(1), '$gold'), 'variable-2');
		assert.equal(styleOf(line(1), '_i'), 'variable');
	});

	test('line 2: child tags, closing tag, prose variable', () => {
		assert.equal(styleOf(line(2), 'elseif'), 'keyword');
		assert.equal(styleOf(line(2), 'else'), 'keyword');
		assert.equal(styleOf(line(2), 'if', 1), 'keyword');
		assert.equal(styleOf(line(2), '$gold', 1), 'variable-2');
	});

	test('line 3: variable chains', () => {
		const vars = line(3).filter(token => token.style === 'variable-2');
		assert.deepEqual(vars.map(token => token.text), ['$player.inventory[0]']);
		assert.equal(styleOf(line(3), '_i'), 'variable');
	});

	test('lines 4-5: switch and timed child tags', () => {
		assert.equal(styleOf(line(4), 'case'), 'keyword');
		assert.equal(styleOf(line(4), 'default'), 'keyword');
		assert.equal(styleOf(line(5), 'next'), 'keyword');
	});

	test('lines 6-9: multi-line arguments end at the closing >>', () => {
		assert.equal(styleOf(line(7), '1'), 'number');
		assert.equal(styleOf(line(7), '2'), 'number');
		assert.deepEqual(line(8).at(-1), { text : '>>', style : 'bracket' });
		assert.deepEqual(line(9)[0], { text : '<<', style : 'bracket' });
	});

	test('line 9: user macro', () => {
		assert.equal(styleOf(line(9), 'mywidget'), 'variable-3');
	});

	test('lines 10-11: built-in and deprecated macros', () => {
		assert.equal(styleOf(line(10), 'link'), 'keyword');
		assert.equal(styleOf(line(10), 'goto'), 'keyword');
		assert.equal(styleOf(line(11), 'include'), 'keyword');
		assert.equal(styleOf(line(11), 'button'), 'keyword');
		assert.equal(styleOf(line(11), 'back'), 'keyword');
		assert.equal(styleOf(line(11), 'choice'), 'keyword strikethrough');
	});

	test('line 12: prose links are single link tokens', () => {
		assert.equal(styleOf(line(12), '[[Attic]]'), 'link sugarcube-link');
		assert.equal(styleOf(line(12), '[img[images/map.png]]'), 'link sugarcube-link');
	});

	test('lines 14-17: comments', () => {
		lines.slice(13, 17).forEach(tokens => {
			tokens.filter(token => token.text.trim() !== '').forEach(token => {
				assert.equal(token.style, 'comment', JSON.stringify(token));
			});
		});
	});

	test('lines 18-19: verbatim and nowiki contents are not highlighted', () => {
		lines.slice(17, 19).forEach(tokens => {
			assert.ok(!tokens.some(token => ['keyword', 'variable', 'variable-2'].some(name => hasStyle(token, name))));
		});
	});

	test('lines 20-22: <<script>> body', () => {
		assert.equal(styleOf(line(20), 'script'), 'keyword');
		assert.ok(line(21).every(token => token.style === null));
		assert.equal(styleOf(line(22), 'script'), 'keyword');
	});

	test('lines 23-25: structural errors', () => {
		assert.equal(styleOf(line(23), 'for'), 'error');
		assert.equal(styleOf(line(24), 'else'), 'error');
		assert.equal(styleOf(line(25), 'if', 1), 'error');
	});

	test('lines 26-28: an unterminated string abandons the macro', () => {
		assert.ok(line(27).every(token => token.style === null));
		assert.ok(line(28).every(token => token.style === null));
		assert.equal(lines.length, 28);
	});
});

describe('SugarCube CodeMirror mode', () => {
	test('incremental highlighting matches a full run after an edit and undo', () => {
		const editor = createEditor(factory, fixture);
		const original = editorTokens(editor);

		assert.deepEqual(original, lines);

		editor.replaceRange('<<if $gold>>', { line : 9, ch : 0 }, { line : 9, ch : editor.getLine(9).length });
		assert.deepEqual(editorTokens(editor), runTokens(factory, editor.getValue()));

		editor.undo();
		assert.equal(editor.getValue(), fixture);
		assert.deepEqual(editorTokens(editor), lines);
	});

	test('performance: the example passage x 200 in under 2 s', () => {
		const text  = Array(200).fill(fixture).join('\n');
		const start = process.hrtime.bigint();
		const result = runTokens(factory, text);
		const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;

		assert.equal(result.length, 28 * 200);
		assert.ok(elapsedMs < 2000, `took ${elapsedMs} ms`);
	});

	test('unknown closing tags are not errors', () => {
		const [tokens] = runTokens(factory, '<<mywidget>>x<</mywidget>><<if 1>>y<</if>>');
		assert.ok(!tokens.some(token => hasStyle(token, 'error')));
	});

	test('legacy <<endX>> closes container X', () => {
		const [stray] = runTokens(factory, '<<if 1>>a<<else>>b<<endif>><</for>>');
		assert.deepEqual(stray.filter(token => hasStyle(token, 'error')).map(token => token.text), ['for']);
		assert.equal(styleOf(stray, 'endif'), 'keyword');

		const [nested] = runTokens(factory, '<<if 1>><<for _i to 0; _i lt 2; _i++>>x<<endfor>><<endif>>');
		assert.ok(!nested.some(token => hasStyle(token, 'error')));

		const [unopened] = runTokens(factory, '<<endif>>');
		assert.equal(styleOf(unopened, 'endif'), 'error');

		const [script] = runTokens(factory, '<<script>>x = 1;<<endscript>>after $v');
		assert.equal(styleOf(script, 'x = 1;'), null);
		assert.equal(styleOf(script, 'endscript'), 'keyword');
		assert.equal(styleOf(script, '$v'), 'variable-2');
	});

	test('bare URLs in unquoted HTML attributes stop at < and >', () => {
		for (const text of [
			'<img src=http://x/a.png><<if 1>>a<</if>>',
			'<a href=https://x.com>go</a><<if $x>>a<</if>>'
		]) {
			const [tokens] = runTokens(factory, text);
			assert.ok(!tokens.some(token => hasStyle(token, 'error')), text);
			assert.equal(styleOf(tokens, 'if', 1), 'keyword', text);
		}
	});

	test('quotes inside a multi-line comment in macro args do not open strings', () => {
		const tokens = runTokens(factory, "<<if $a /* player's\n>> choice */>>x<</if>>");
		assert.ok(!tokens.flat().some(token => hasStyle(token, 'error')));
		assert.equal(styleOf(tokens[1], '>> choice */'), 'comment');
		assert.equal(styleOf(tokens[1], 'if'), 'keyword');
	});

	test('a template literal spanning lines in container args does not abandon the macro', () => {
		const tokens = runTokens(factory, '<<if `a\nb` is $x>>x<</if>> then $y');
		assert.ok(!tokens.flat().some(token => hasStyle(token, 'error')));
		assert.equal(styleOf(tokens[1], 'b`'), 'string');
		assert.equal(styleOf(tokens[1], 'if'), 'keyword');
		assert.equal(styleOf(tokens[1], '$y'), 'variable-2');
	});

	test('>> and /* inside a continued template literal are part of the string', () => {
		for (const text of ['<<if $x>><<set _s to `a\n>> <</if>>`>><</if>>\nok $z', '<<if `a\n/* b` is $x>>x<</if>>\nok $z']) {
			const tokens = runTokens(factory, text);
			assert.ok(!tokens.flat().some(token => hasStyle(token, 'error')), text);
			assert.equal(styleOf(tokens.at(-1), '$z'), 'variable-2', text);
		}
	});

	test('<script> opens an opaque region only as a whole tag name', () => {
		const [tokens] = runTokens(factory, '<scriptX>$v<<if 1>>a<</if>>');
		assert.equal(styleOf(tokens, '$v'), 'variable-2');
		assert.equal(styleOf(tokens, 'if'), 'keyword');

		const [tag] = runTokens(factory, '<script type="x">$v</script>');
		assert.ok(!tag.some(token => token.style === 'variable-2'));
	});

	test('<< without a macro name is plain text', () => {
		const [first, second] = runTokens(factory, 'Press << to go back\nNext line $x.');
		assert.ok(!first.some(token => hasStyle(token, 'bracket') || hasStyle(token, 'keyword')));
		assert.equal(styleOf(second, '$x'), 'variable-2');
	});

	test('$5, $$ and HTML are not variables, macros or errors', () => {
		const [money] = runTokens(factory, 'costs $5 and $$5');
		assert.ok(!money.some(token => hasStyle(token, 'variable') || hasStyle(token, 'variable-2')));

		const [html] = runTokens(factory, '<b>bold</b> a < b > c');
		assert.ok(!html.some(token => hasStyle(token, 'error') || hasStyle(token, 'keyword')));
	});
});

test('true, false and the other literals get the SugarCube atom style', () => {
	const tokens = runTokens(factory, '<<set $a to true, $b to false, $c to null>>').flat();

	for (const word of ['true', 'false', 'null']) {
		assert.equal(styleOf(tokens, word), 'atom sugarcube-atom');
	}
});

test('the mode injects its link and atom colors into the page once', () => {
	createEditor(factory, '[[A]]');
	createEditor(factory, 'true');

	const styles = document.querySelectorAll('#cm-sugarcube-2');

	assert.equal(styles.length, 1);
	assert.match(styles[0].textContent, /\.cm-sugarcube-link \{/);
	assert.match(styles[0].textContent, /\[data-app-theme="dark"\] \.cm-s-default \.cm-sugarcube-atom \{/);
});
