const { performance } = require('node:perf_hooks');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');

function previous(array) {
	function flatten(items) {
		return items.reduce((prev, cur) => {
			const current = Array.isArray(cur.text) ? flatten(cur.text) : cur;
			return prev.concat([].concat(current).some(Array.isArray) ? flatten(current) : current);
		}, []);
	}
	return flatten(Array.isArray(array) ? array : [array]);
}

(async () => {
	let directory;
	let pdfmake;
	const baseline = process.argv.includes('--previous');
	try {
		if (baseline) {
			const { rolldown } = require('rolldown');
			const cache = path.join(root, 'node_modules/.cache');
			fs.mkdirSync(cache, { recursive: true });
			directory = fs.mkdtempSync(path.join(cache, 'pdfmake-benchmark-'));
			const output = path.join(directory, 'baseline.mjs');
			const bundle = await rolldown({
				input: path.join(root, 'src/pdfmake.js'), platform: 'node',
				external: (id, importer, resolved) => Boolean(importer) && !resolved && !id.startsWith('.') && !path.isAbsolute(id),
				plugins: [{ name: 'previous-text-flattener', transform(code, id) {
					if (!id.replaceAll('\\', '/').endsWith('/src/TextInlines.js')) return;
					const start = code.indexOf('const flattenTextArray = array => {');
					const end = code.indexOf('\n};', start);
					if (start < 0 || end < 0) throw new Error('Text flattener source changed; review the benchmark baseline.');
					return code.slice(0, start) + 'const flattenTextArray = ' + previous.toString() + ';' + code.slice(end + 3);
				} }]
			});
			try { await bundle.write({ file: output, format: 'esm' }); } finally { await bundle.close(); }
			pdfmake = (await import(pathToFileURL(output).href)).default;
		} else pdfmake = require('..');
		const fonts = require('../standard-fonts/Helvetica');
		pdfmake.addFonts(fonts);
		pdfmake.setUrlAccessPolicy(() => false);
		pdfmake.setLocalAccessPolicy(name => Object.values(fonts.Helvetica).includes(name));
		for (const size of [1000, 5000, 15000]) {
			const times = [];
			let bytes;
			for (let run = 0; run < 4; run++) {
				const definition = { defaultStyle: { font: 'Helvetica', fontSize: 10 }, content: [{ text:
					Array.from({ length: size }, (_, i) => ({ text: `word${i} `, bold: i % 3 === 0 }))
				}] };
				const start = performance.now();
				bytes = await pdfmake.createPdf(definition).getBuffer();
				if (run) times.push(performance.now() - start);
			}
			times.sort((a, b) => a - b);
			console.log(JSON.stringify({ algorithm: baseline ? 'previous' : 'optimized', node: process.version,
				platform: process.platform, inlines: size, medianMs: +times[1].toFixed(2), bytes: bytes.length,
				pages: Number(bytes.toString('latin1').match(/\/Count (\d+)/)[1]) }));
		}
	} finally {
		if (directory) {
			const cache = path.join(root, 'node_modules/.cache') + path.sep;
			if (!path.resolve(directory).startsWith(cache)) throw new Error('Benchmark cleanup must stay in its cache.');
			fs.rmSync(directory, { recursive: true, force: true });
		}
	}
})().catch(error => { console.error(error); process.exitCode = 1; });
