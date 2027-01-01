import path from 'node:path';
import { defineConfig } from 'rolldown';
import pkg from './package.json' with {type: 'json'};

const banner = `/*! ${pkg.name} v${pkg.version}, @license ${pkg.license}, @link ${pkg.homepage} */`;

export const supportedBrowsers = {
	'chrome': '109',
	'edge': '109',
	'firefox': '115',
	'safari': '16'
};

export default defineConfig({
	input: './src/browser-extensions/pdfMake.js',
	platform: 'browser',
	resolve: {
		alias: {
			fs: path.join(import.meta.dirname, 'src/browser-extensions/virtual-fs-cjs.js')
		}
	},
	transform: {
		target: Object.entries(supportedBrowsers).map(([name, version]) => (`${name}${version}`)),
		define: {
			'import.meta.dirname': "'/'",
			'import.meta.url': 'undefined' // pdfkit registers its ICC profile in the browser entry point
		},
		inject: {
			Buffer: ['buffer/', 'Buffer']
		}
	},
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
