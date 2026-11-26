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

	Twine's editor is a controlled react-codemirror2 instance: it cancels the edit and replays it after React
	re-renders, then Twine restores a selection snapshot in a microtask.  So when the edit hasn't landed yet, the
	selection is placed on the next tick, once the text is there.
*/
function apply(editor, item) {
	const sels   = editor.getSelections();
	const parts  = sels.map(sel => expand(sel !== '' && item.selTemplate || item.template, sel));
	const before = editor.getValue();
	let   shift  = 0;
	const starts = editor.listSelections().map((range, i) => {
		const at = editor.indexFromPos(range.from()) + shift;

		shift += parts[i].text.length - sels[i].length;
		return at;
	});
	const place  = () => editor.setSelections(starts.map((at, i) => ({
		anchor : editor.posFromIndex(at + parts[i].from),
		head   : editor.posFromIndex(at + parts[i].to)
	})));

	editor.replaceSelections(parts.map(part => part.text), 'start');

	if (editor.getValue() !== before) {
		place();
	}
	else {
		setTimeout(() => editor.getValue() !== before && place());
	}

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
