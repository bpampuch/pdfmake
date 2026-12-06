const fs = require('fs');
const path = require('path');

const sourceDirectory = path.join(__dirname, 'src/browser-extensions/fonts');
const outputDirectory = path.join(__dirname, 'build/fonts');
const footer = `
var _global = typeof window === 'object' ? window : typeof global === 'object' ? global : typeof self === 'object' ? self : this;
if (typeof _global.pdfMake !== 'undefined' && typeof _global.pdfMake.addFontContainer !== 'undefined') {
	_global.pdfMake.addFontContainer(fontContainer);
}
if (typeof module !== 'undefined') {
	module.exports = fontContainer;
}
`;

for (const entry of fs.readdirSync(sourceDirectory, { withFileTypes: true })) {
	if (!entry.isFile() || !entry.name.endsWith('.js')) {
		continue;
	}

	const fontName = path.basename(entry.name, '.js');
	const fontContainer = require(path.join(sourceDirectory, entry.name));
	const fontDirectory = path.join(__dirname, 'fonts', fontName);
	fs.cpSync(fontDirectory, path.join(outputDirectory, fontName), { recursive: true });

	const content = 'var fontContainer = ' + JSON.stringify(fontContainer, null, 2) + ';\n' + footer;
	fs.writeFileSync(path.join(outputDirectory, entry.name), content);
}
