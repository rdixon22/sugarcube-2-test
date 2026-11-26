/***********************************************************************************************************************

	editor/build/build-hydrate.js

	Bundles the editor extensions into the story format's `hydrate` string, which Twine runs as
	`new Function(hydrate).call(target)` to obtain `target.editorExtensions`.

***********************************************************************************************************************/
'use strict';

const esbuild = require('esbuild');
const path = require('node:path');

const GLOBAL_NAME = 'SugarCubeEditor';

async function buildHydrate(catalog) {
	const result = await esbuild.build({
		entryPoints : [path.join(__dirname, '../src/index.js')],
		bundle      : true,
		format      : 'iife',
		globalName  : GLOBAL_NAME,
		minify      : true,
		platform    : 'neutral',
		target      : 'es2019',
		write       : false,
		logLevel    : 'silent'
	});
	const bundle = result.outputFiles[0].text;

	return `${bundle}\nthis.editorExtensions = ${GLOBAL_NAME}.createEditorExtensions(${JSON.stringify(catalog)});`;
}

module.exports = buildHydrate;
