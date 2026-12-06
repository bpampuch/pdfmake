import path from 'node:path';
import { defineConfig, RolldownMagicString } from 'rolldown';
import pkg from './package.json' with {type: 'json'};

const banner = `/*! ${pkg.name} v${pkg.version}, @license ${pkg.license}, @link ${pkg.homepage} */`;

export const supportedBrowsers = {
	'chrome': '109',
	'edge': '109',
	'firefox': '115',
	'safari': '16'
};

const pdfkitIccProfile = {
	name: 'pdfkit-icc-profile',
	transform(code, id) {
		const filename = id.replaceAll('\\', '/');
		const iccProfileDeclaration = 'let iccProfilePath;';

		if (!filename.endsWith('/pdfkit/js/pdfkit.browser.mjs') || !code.includes(iccProfileDeclaration)) {
			return;
		}

		// pdfkit bundles the ICC profile; use a stable registry key instead of a file URL.
		const source = new RolldownMagicString(code)
			.replace(iccProfileDeclaration, "let iccProfilePath = 'pdfkit/builtin/sRGB_IEC61966_2_1.icc';");

		return { code: source.toString(), map: source.generateMap({ source: id, includeContent: true }) };
	}
};

const fileSaverCompatibility = {
	name: 'filesaver-compatibility',
	transform(code, id) {
		const filename = id.replaceAll('\\', '/');
		if (!filename.endsWith('/FileSaver.min.js')) {
			return;
		}

		// temporary bugfix for FileSaver: added hack for mobile device support, see https://github.com/bpampuch/pdfmake/issues/1664
		// waiting to merge and release PR https://github.com/eligrey/FileSaver.js/pull/533
		const source = new RolldownMagicString(code)
			.replace('"download"in HTMLAnchorElement.prototype', '(typeof HTMLAnchorElement !== "undefined" && "download" in HTMLAnchorElement.prototype)');

		return { code: source.toString(), map: source.generateMap({ source: id, includeContent: true }) };
	}
};

export default defineConfig({
	input: './src/browser-extensions/pdfMake.js',
	platform: 'browser',
	resolve: {
		alias: {
			fs: path.join(import.meta.dirname, 'src/browser-extensions/virtual-fs-cjs.js'),
			stream: false
		}
	},
	transform: {
		target: Object.entries(supportedBrowsers).map(([name, version]) => (`${name}${version}`)),
		define: {
			'import.meta.dirname': "'/'",
			'import.meta.url': 'undefined' // see pdfkitIccProfile plugin
		},
		inject: {
			Buffer: ['buffer/', 'Buffer']
		}
	},
	plugins: [pdfkitIccProfile, fileSaverCompatibility],
	output: [
		{
			file: './build/pdfmake.js',
			format: 'umd',
			name: 'pdfMake',
			exports: 'default',
			postBanner: banner,
			sourcemap: true
		},
		{
			file: './build/pdfmake.min.js',
			format: 'umd',
			name: 'pdfMake',
			exports: 'default',
			postBanner: banner,
			sourcemap: true,
			minify: true,
			keepNames: true,
			comments: false
		}
	]
});
