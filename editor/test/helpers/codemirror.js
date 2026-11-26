/***********************************************************************************************************************

	editor/test/helpers/codemirror.js

	Test helpers that run a CodeMirror 5 mode headlessly: `runTokens()` via the runmode addon and
	`createEditor()` via a jsdom-backed editor.

***********************************************************************************************************************/
'use strict';

const { JSDOM } = require('jsdom');
const RunMode = require('codemirror/addon/runmode/runmode.node.js');

const TEST_MODE = 'sc-test';

let realCodeMirror = null;

/*
	Tokenizes `text` in a single `runMode()` call and returns the tokens grouped by line.
*/
function runTokens(modeFactory, text) {
	const lines = [[]];

	RunMode.defineMode(TEST_MODE, modeFactory);
	RunMode.runMode(text, TEST_MODE, (tokenText, style) => {
		if (tokenText === '\n' && style === undefined) {
			lines.push([]);
		}
		else {
			lines[lines.length - 1].push({ text : tokenText, style : style || null });
		}
	});

	return lines;
}

function setGlobal(name, value) {
	Object.defineProperty(globalThis, name, { value, configurable : true, writable : true });
}

/*
	Loads the real CodeMirror into a jsdom environment once.  The runmode addon replaces the
	`codemirror` entry in the require cache with itself, so the real library is loaded around it.
*/
function loadCodeMirror() {
	if (realCodeMirror) {
		return realCodeMirror;
	}

	const { window } = new JSDOM('<!doctype html><html><body></body></html>');
	const zeroRect = { top : 0, right : 0, bottom : 0, left : 0, width : 0, height : 0 };

	window.document.createRange = () => ({
		setStart() {},
		setEnd() {},
		getBoundingClientRect : () => zeroRect,
		getClientRects        : () => []
	});
	window.focus = () => {}; // CodeMirror's focus() calls it; jsdom doesn't implement it
	setGlobal('window', window);
	setGlobal('document', window.document);
	setGlobal('navigator', window.navigator);

	const libPath = require.resolve('codemirror');
	const cached  = require.cache[libPath];
	delete require.cache[libPath];

	try {
		realCodeMirror = require(libPath);
	}
	finally {
		if (cached) {
			require.cache[libPath] = cached;
		}
	}

	return realCodeMirror;
}

/*
	Returns a jsdom-backed CodeMirror 5 editor holding `text`, highlighted by `modeFactory`.
*/
function createEditor(modeFactory, text) {
	const CodeMirror = loadCodeMirror();

	CodeMirror.defineMode(TEST_MODE, modeFactory);
	return new CodeMirror(document.body, { value : text, mode : TEST_MODE });
}

module.exports = {
	createEditor,
	runTokens
};
