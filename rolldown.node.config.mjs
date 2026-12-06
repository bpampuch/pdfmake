import { isAbsolute } from 'node:path';
import { defineConfig } from 'rolldown';

export const supportedNode = {
	'node': '20.19'
};

export default defineConfig([
	{
		input: './src/pdfmake.js',
		platform: 'node',
		external: (id, importer, isResolved) => Boolean(importer) && !isResolved && !id.startsWith('.') && !isAbsolute(id),
		transform: { target: Object.entries(supportedNode).map(([name, version]) => (`${name}${version}`)) },
		output: {
			file: './js/pdfmake.node.mjs',
			format: 'esm',
			sourcemap: true
		}
	},
	{
		input: './src/server-cjs.cjs',
		platform: 'node',
		external: ['./pdfmake.node.mjs'],
		transform: { target: Object.entries(supportedNode).map(([name, version]) => (`${name}${version}`)) },
		output: {
			file: './js/pdfmake.node.cjs',
			format: 'cjs',
			exports: 'default',
			sourcemap: true
		}
	}
]);
