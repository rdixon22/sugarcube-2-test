/***********************************************************************************************************************

	editor/src/toolbar.js

	Builds the Twine toolbar description.  Pure: every item is always enabled, so it doesn't read the editor.

***********************************************************************************************************************/
'use strict';

const { commandName } = require('./commands');
const { iconFor } = require('./icons');
const { labelsFor } = require('./locale');
const { MENUS, TOP_LEVEL } = require('./toolbar-items');

function toolbar(_editor, environment) {
	const labels   = labelsFor(environment.locale);
	const color    = environment.foregroundColor;
	const button   = item => ({
		type    : 'button',
		command : commandName(item),
		label   : labels[item.id]
	});
	const menuItem = item => item === 'separator' ? { type : 'separator' } : button(item);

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
