/***********************************************************************************************************************

	editor/src/commands.js

	Command implementations for the toolbar buttons.

***********************************************************************************************************************/
'use strict';

const { MENUS, TOP_LEVEL } = require('./toolbar-items');

const CURSOR = '{{cursor}}';

function commandName(item) {
	return item.kind + item.id.charAt(0).toUpperCase() + item.id.slice(1);
}

/*
	Replaces each selection with the template and puts the caret at `{{cursor}}`, or after the insert.
*/
function apply(editor, template) {
	const sels     = editor.getSelections();
	const cursorAt = template.indexOf(CURSOR);
	const fill     = (text, sel) => text.split('{{sel}}').join(sel);

	editor.replaceSelections(sels.map(sel => fill(template.replace(CURSOR, ''), sel)), 'end');

	if (cursorAt !== -1) {
		const tail = template.slice(cursorAt + CURSOR.length);

		editor.setSelections(editor.listSelections().map((range, i) => {
			const pos = editor.posFromIndex(editor.indexFromPos(range.head) - fill(tail, sels[i]).length);

			return { anchor : pos, head : pos };
		}));
	}
}

function createCommands() {
	const commands = {};

	for (const item of [...TOP_LEVEL, ...MENUS.flatMap(menu => menu.items)]) {
		if (item !== 'separator') {
			commands[commandName(item)] = editor => apply(editor, item.template);
		}
	}

	return commands;
}

module.exports = { commandName, createCommands };
