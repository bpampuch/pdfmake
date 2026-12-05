import { createRequire } from 'node:module';
import pdfmake from 'pdfmake';
import legacy from 'pdfmake/js/index.js';
import fonts from 'pdfmake/standard-fonts/Helvetica.js';
import type { TDocumentDefinitions } from 'pdfmake/interfaces.js';
import { strict as assert } from 'node:assert';

const require = createRequire(import.meta.url);
assert.strictEqual(pdfmake, require('pdfmake'), 'ESM and CommonJS must share their singleton');
assert.match(import.meta.resolve('pdfmake'), /pdfmake\.node\.mjs$/);
assert.strictEqual(legacy, pdfmake, 'Legacy Node entry must use the same singleton');
pdfmake.addFonts(fonts);
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy(name => name.startsWith('Helvetica'));
const definition: TDocumentDefinitions = { content: [{ table: { body: [['ESM', 'TypeScript'], ['Promise', 'Output']] } }], defaultStyle: { font: 'Helvetica' } };
const buffer: Buffer = await pdfmake.createPdf(definition).getBuffer();
assert.equal(buffer.subarray(0, 5).toString(), '%PDF-');

const esmOptions: pdfmake.CreatePdfOptions = { unbreakableOverflow: 'error' };
void esmOptions;
