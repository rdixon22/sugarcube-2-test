/***********************************************************************************************************************

	editor/src/commands.js

	Command implementations for the toolbar buttons.

***********************************************************************************************************************/
'use strict';

const { MENUS, TOP_LEVEL } = require('./toolbar-items');

const SEL    = '{{sel}}';
const CURSOR = '{{cursor}}';
const END    = '{{/cursor}}';

function commandName(item) {
	return item.kind + item.id.charAt(0).toUpperCase() + item.id.slice(1);
}

/*
	Expands a template for one selection.  Returns the text and the caret or placeholder range within it.  The
	markers are located before the selection is filled in, so selected text that looks like a marker is inert.
*/
function expand(template, sel) {
	const fill  = part => part.split(SEL).join(sel);
	const start = template.indexOf(CURSOR);

	if (start === -1) {
		const text = fill(template);

		return { text, from : text.length, to : text.length };
	}

	const end  = template.indexOf(END, start);
	const head = fill(template.slice(0, start));
	const mid  = end === -1 ? '' : fill(template.slice(start + CURSOR.length, end));
	const tail = fill(template.slice(end === -1 ? start + CURSOR.length : end + END.length));

	return { text : head + mid + tail, from : head.length, to : head.length + mid.length };
}

/*
	Replaces each selection with its expanded template, selects the placeholder (or places the caret), and gives
	the editor focus back so that Space or Enter types into the passage instead of re-pressing the toolbar button.
*/
function apply(editor, item) {
	const parts = editor.getSelections().map(sel => expand(sel !== '' && item.selTemplate || item.template, sel));

	editor.replaceSelections(parts.map(part => part.text), 'start');
	editor.setSelections(editor.listSelections().map((range, i) => {
		const at = editor.indexFromPos(range.from());

		return { anchor : editor.posFromIndex(at + parts[i].from), head : editor.posFromIndex(at + parts[i].to) };
	}));
	editor.focus();
}

function createCommands() {
	const commands = {};

	for (const item of [...TOP_LEVEL, ...MENUS.flatMap(menu => menu.items)]) {
		if (item !== 'separator') {
			commands[commandName(item)] = editor => apply(editor, item);
		}
	}

	return commands;
}

module.exports = { commandName, createCommands };
