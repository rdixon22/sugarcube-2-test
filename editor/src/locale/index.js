/***********************************************************************************************************************

	editor/src/locale/index.js

	Selects the toolbar label table for a locale.  Only English exists; every locale falls back to it.

***********************************************************************************************************************/
'use strict';

const en = require('./en');

const TABLES = { en };

function labelsFor(locale) {
	const language = String(locale || '').split(/[-_]/)[0].toLowerCase();

	return TABLES[language] || en;
}

module.exports = { labelsFor };
