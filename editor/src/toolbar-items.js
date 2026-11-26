/***********************************************************************************************************************

	editor/src/toolbar-items.js

	Single source of truth for the toolbar buttons and their commands.  Templates use `{{sel}}` for the current
	selection and `{{cursor}}` for the caret position.

***********************************************************************************************************************/
'use strict';

const ins  = (id, template) => ({ id, kind : 'insert', template });
const wrap = (id, template) => ({ id, kind : 'wrap', template });
const tag  = (id, name = id) => wrap(id, `<<${name}>>{{sel}}<</${name}>>`);
const call = (id, args = '{{cursor}}') => ins(id, `<<${id} ${args}>>`);
const bare = id => ins(id, `<<${id}>>`);

const TOP_LEVEL = [
	ins('set', '<<set {{sel}}{{cursor}}>>'),
	ins('if', '<<if {{cursor}}>>{{sel}}<</if>>'),
	ins('link', '<<link "{{cursor}}">>{{sel}}<</link>>')
];

const MENUS = [
	{
		id    : 'navigation',
		icon  : 'navigation',
		items : [
			call('goto', '"{{cursor}}"'),
			call('include', '"{{cursor}}"'),
			bare('back'),
			bare('return'),
			ins('linkToPassage', '[[{{cursor}}]]'),
			wrap('button', '<<button "{{cursor}}">>{{sel}}<</button>>')
		]
	},
	{
		id    : 'logic',
		icon  : 'logic',
		items : [
			wrap('ifElse', '<<if {{cursor}}>>{{sel}}<<else>><</if>>'),
			ins('switch', '<<switch {{cursor}}>><<case >><</switch>>'),
			wrap('for', '<<for {{cursor}}>>{{sel}}<</for>>'),
			bare('break'),
			bare('continue'),
			wrap('capture', '<<capture {{cursor}}>>{{sel}}<</capture>>'),
			call('unset')
		]
	},
	{
		id    : 'display',
		icon  : 'display',
		items : [
			call('print'),
			tag('nobr'),
			tag('silent'),
			wrap('type', '<<type {{cursor}}>>{{sel}}<</type>>'),
			wrap('replace', '<<replace "{{cursor}}">>{{sel}}<</replace>>'),
			wrap('append', '<<append "{{cursor}}">>{{sel}}<</append>>'),
			wrap('prepend', '<<prepend "{{cursor}}">>{{sel}}<</prepend>>'),
			call('addclass', '"{{cursor}}" ""'),
			call('removeclass', '"{{cursor}}" ""'),
			call('toggleclass', '"{{cursor}}" ""')
		]
	},
	{
		id    : 'input',
		icon  : 'input',
		items : [
			call('textbox', '"_var" "{{cursor}}"'),
			call('textarea', '"_var" "{{cursor}}"'),
			call('numberbox', '"_var" {{cursor}}'),
			call('checkbox', '"_var" false true'),
			call('radiobutton', '"_var" "{{cursor}}"'),
			ins('cycle', '<<cycle "_var">>{{cursor}}<<option "">><</cycle>>'),
			ins('listbox', '<<listbox "_var">>{{cursor}}<<option "">><</listbox>>')
		]
	},
	{
		id    : 'audio',
		icon  : 'audio',
		items : [
			call('audio', '"{{cursor}}" play'),
			call('cacheaudio', '"{{cursor}}" "url"'),
			call('playlist', '"{{cursor}}"'),
			call('masteraudio', '{{cursor}}'),
			bare('waitforaudio')
		]
	},
	{
		id    : 'timing',
		icon  : 'timing',
		items : [
			wrap('timed', '<<timed {{cursor}}s>>{{sel}}<</timed>>'),
			wrap('repeat', '<<repeat {{cursor}}s>>{{sel}}<</repeat>>'),
			bare('stop'),
			tag('done'),
			wrap('widget', '<<widget "{{cursor}}">>{{sel}}<</widget>>'),
			call('run'),
			tag('script')
		]
	}
];

module.exports = { MENUS, TOP_LEVEL };
