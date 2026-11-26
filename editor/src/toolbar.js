/***********************************************************************************************************************

	editor/src/toolbar.js

	Builds the Twine toolbar description.  Pure: it only reads the current selection.

***********************************************************************************************************************/
'use strict';

const { commandName } = require('./commands');
const { iconFor } = require('./icons');
const { labelsFor } = require('./locale');
const { MENUS, TOP_LEVEL } = require('./toolbar-items');

function toolbar(editor, environment) {
	const labels   = labelsFor(environment.locale);
	const color    = environment.foregroundColor;
	const noSel    = editor.getSelection() === '';
	const button   = item => ({
		type    : 'button',
		command : commandName(item),
		label   : labels[item.id]
	});
	const menuItem = item => item === 'separator'
		? { type : 'separator' }
		: { ...button(item), disabled : item.kind === 'wrap' && noSel };

	return [
		...TOP_LEVEL.map(item => ({ ...button(item), icon : iconFor(item.id, color) })),
		...MENUS.map(menu => ({
			type  : 'menu',
			label : labels[`menu.${menu.id}`],
			icon  : iconFor(menu.icon, color),
			items : menu.items.map(menuItem)
		}))
	];
}

module.exports = { toolbar };
