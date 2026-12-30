import assert from 'node:assert';
import qrEnc from '../../src/qrEnc.js';

describe('QR encoding', function () {
	for (const text of ['Hello', 'café', '日本語', 'Hello 😀', '𠮷', '😀🚀!', '\uDBFF\uDFFF', '\uD800x', 'x\uDC00']) {
		it(`should encode ${JSON.stringify(text)} as UTF-8`, function () {
			const options = { mode: 'octet', mask: 0 };
			const actual = qrEnc.measure({ qr: text, ...options });
			const expected = qrEnc.measure({ qr: Array.from(Buffer.from(text, 'utf8')), ...options });

			assert.deepStrictEqual(actual._canvas, expected._canvas);
			assert.strictEqual(actual._width, expected._width);
		});
	}
});
