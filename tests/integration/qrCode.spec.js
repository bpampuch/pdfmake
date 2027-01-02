import assert from 'node:assert/strict';
import IntegrationTestHelper from './integrationTestHelper.js';

describe('Integration test: QR code', function () {
	const testHelper = new IntegrationTestHelper();

	it('renders a fixed QR version, correction level and mask with fit, padding and colors', function () {
		const [page] = testHelper.renderPages('A5', {
			content: [{
				qr: 'HELLO',
				version: 2,
				eccLevel: 'm',
				mask: 0,
				fit: 102,
				padding: 2,
				background: 'yellow',
				foreground: 'red'
			}]
		});
		const [background, ...modules] = page.items.map(({ item }) => item);
		assert.deepEqual(
			[background.x, background.y, background.w, background.h, background.color],
			[40, 40, 116, 116, 'yellow']
		);
		assert.ok(modules.every(({ w, h, color }) => w === 4 && h === 4 && color === 'red'));

		// Check an asymmetric row of the symbol, including its format information.
		const darkColumns = new Set(modules.filter(({ y }) => y === 80).map(({ x }) => (x - 48) / 4));
		const row = Array.from({ length: 25 }, (_, x) => darkColumns.has(x) ? '1' : '0').join('');
		assert.equal(row, '1010101000111000100010010');
	});

	it('rejects invalid versions and masks before rendering a symbol', function () {
		const render = options => testHelper.renderPages('A5', { content: [{ qr: 'HELLO', ...options }] });

		assert.throws(() => render({ version: 41 }), /Invalid QR version/);
		assert.throws(() => render({ mask: 8 }), /Invalid QR mask/);
	});
});
