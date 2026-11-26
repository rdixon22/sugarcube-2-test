/***********************************************************************************************************************

	editor/src/macro-index.js

	Lookup helpers over the generated macro catalog.

***********************************************************************************************************************/
'use strict';

function createMacroIndex(catalog) {
	const macros    = new Map(Object.entries(catalog.macros));
	const childTags = new Set();
	const sorted    = [...macros.keys()].sort();

	macros.forEach(def => def.childTags.forEach(tag => childTags.add(tag)));

	return {
		// 'builtin', 'deprecated' or 'unknown' (user widgets and macros from story JavaScript).
		kindOf(name) {
			const def = macros.get(name);

			if (!def) {
				return 'unknown';
			}

			return def.deprecated ? 'deprecated' : 'builtin';
		},

		isContainer(name) {
			const def = macros.get(name);
			return Boolean(def && def.container);
		},

		childTagsOf(name) {
			const def = macros.get(name);
			return def ? [...def.childTags] : [];
		},

		// Whether `name` is a child tag of any container.
		isChildTag(name) {
			return childTags.has(name);
		},

		names() {
			return [...sorted];
		}
	};
}

module.exports = {
	createMacroIndex
};
