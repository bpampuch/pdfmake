import { createRequire } from 'node:module';
import assert from 'node:assert';

const require = createRequire(import.meta.url);
const pdfmake = require('../../build/pdfmake.js');

describe('Browser virtual file system', function () {
	it('should reject a missing or null virtual file system', function () {
		const expectedError = { name: 'Error', message: "Parameter 'vfs' is required." };
		assert.throws(() => pdfmake.addVirtualFileSystem(), expectedError);
		assert.throws(() => pdfmake.addVirtualFileSystem(null), expectedError);
	});

	it('should import files named like Object.prototype properties', function () {
		const files = {
			['__proto__']: 'Zmlyc3Q=',
			hasOwnProperty: { data: 'second', encoding: 'utf8' }
		};

		try {
			pdfmake.addVirtualFileSystem(files);
			assert.strictEqual(pdfmake.sharedVirtualfs.readFileSync('__proto__', 'utf8'), 'first');
			assert.strictEqual(pdfmake.sharedVirtualfs.readFileSync('hasOwnProperty', 'utf8'), 'second');
		} finally {
			for (const filename of Object.keys(files)) {
				if (pdfmake.sharedVirtualfs.existsSync(filename)) {
					pdfmake.sharedVirtualfs.unlinkSync(filename);
				}
			}
		}
	});
});
