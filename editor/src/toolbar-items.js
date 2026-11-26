/***********************************************************************************************************************

	editor/src/toolbar-items.js

	Single source of truth for the toolbar buttons and their commands.  Each template is a mini-template the
	author fills in: placeholder words show what each argument means.  Template markers:

		{{sel}}                    the current selection (wrap items put it in the macro body)
		{{cursor}}                 where the caret goes after the insert
		{{cursor}}word{{/cursor}}  a placeholder that is selected after the insert, so typing replaces it

	An item may give a `selTemplate`, used instead of `template` when the selection is not empty.

***********************************************************************************************************************/
'use strict';

const CARET = '{{cursor}}';

const ph   = word => `${CARET}${word}{{/cursor}}`;
const ins  = (id, template, extra) => ({ id, kind : 'insert', template, ...extra });
const wrap = (id, template) => ({ id, kind : 'wrap', template });
const tag  = (id, name = id) => wrap(id, `<<${name}>>{{sel}}${CARET}<</${name}>>`);
const call = (id, args) => ins(id, `<<${id} ${args}>>`);
const bare = id => ins(id, `<<${id}>>`);

const TOP_LEVEL = [
	ins('set', `<<set $${CARET} to value>>`, { selTemplate : `<<set {{sel}}${CARET}>>` }),
	ins('if', `<<if ${ph('condition')}>>{{sel}}<</if>>`),
	ins('link', `<<link "${ph('text')}" "Passage">>{{sel}}<</link>>`)
];

const MENUS = [
	{
		id    : 'navigation',
		icon  : 'navigation',
		items : [
			call('goto', `"${ph('Passage')}"`),
			call('include', `"${ph('Passage')}"`),
			bare('back'),
			bare('return'),
			ins('linkToPassage', `[[${ph('text')}|Passage]]`),
			wrap('button', `<<button "${ph('text')}" "Passage">>{{sel}}<</button>>`)
		]
	},
	{
		id    : 'logic',
		icon  : 'logic',
		items : [
			wrap('ifElse', `<<if ${ph('condition')}>>{{sel}}<<else>><</if>>`),
			ins('switch', `<<switch ${ph('expression')}>><<case value>><<default>><</switch>>`),
			wrap('for', `<<for _${CARET} range $list>>{{sel}}<</for>>`),
			bare('break'),
			bare('continue'),
			wrap('capture', `<<capture _${CARET}>>{{sel}}<</capture>>`),
			call('unset', `$${CARET}`)
		]
	},
	{
		id    : 'display',
		icon  : 'display',
		items : [
			call('print', ph('expression')),
			tag('nobr'),
			tag('silent'),
			wrap('type', `<<type ${ph('40ms')}>>{{sel}}<</type>>`),
			wrap('replace', `<<replace "${ph('#id')}">>{{sel}}<</replace>>`),
			wrap('append', `<<append "${ph('#id')}">>{{sel}}<</append>>`),
			wrap('prepend', `<<prepend "${ph('#id')}">>{{sel}}<</prepend>>`),
			call('addclass', `"${ph('#id')}" "class"`),
			call('removeclass', `"${ph('#id')}" "class"`),
			call('toggleclass', `"${ph('#id')}" "class"`)
		]
	},
	{
		id    : 'input',
		icon  : 'input',
		items : [
			call('textbox', `"$${CARET}" "default"`),
			call('textarea', `"$${CARET}" "default"`),
			call('numberbox', `"$${CARET}" 0`),
			call('checkbox', `"$${CARET}" false true`),
			call('radiobutton', `"$${CARET}" "value"`),
			ins('cycle', `<<cycle "$${CARET}">><<option "label" "value">><</cycle>>`),
			ins('listbox', `<<listbox "$${CARET}">><<option "label" "value">><</listbox>>`)
		]
	},
	{
		id    : 'audio',
		icon  : 'audio',
		items : [
			call('audio', `"${ph('trackId')}" play`),
			call('cacheaudio', `"${ph('trackId')}" "url"`),
			call('playlist', `"${ph('listId')}" play`),
			call('masteraudio', ph('stop')),
			bare('waitforaudio')
		]
	},
	{
		id    : 'timing',
		icon  : 'timing',
		items : [
			wrap('timed', `<<timed ${ph('2s')}>>{{sel}}<</timed>>`),
			wrap('repeat', `<<repeat ${ph('1s')}>>{{sel}}<</repeat>>`),
			bare('stop'),
			tag('done'),
			wrap('widget', `<<widget "${ph('name')}">>{{sel}}<</widget>>`),
			call('run', ph('expression')),
			tag('script')
		]
	}
];

module.exports = { MENUS, TOP_LEVEL };
