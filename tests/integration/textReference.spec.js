import assert from 'node:assert/strict';
import IntegrationTestHelper from './integrationTestHelper.js';

describe('Integration test: textReference', function () {
	const testHelper = new IntegrationTestHelper();
	const getText = line => line.inlines.map(inline => inline.text).join('');

	it('renders an inline reference to a plain text node', function () {
		const [page] = testHelper.renderPages('A4', {
			content: [
				{ text: 'Chapter one', id: 'chapter' },
				{ text: ['See ', { textReference: 'chapter' }, ' for details'] }
			]
		});

		assert.equal(getText(page.items[1].item), 'See Chapter one for details');
	});

	it('uses the full text of a later target with nested spans and keeps the reference style and link', function () {
		const [page] = testHelper.renderPages('A4', {
			content: [
				{ text: ['See ', { textReference: 'chapter', color: 'blue' }, ' for details'] },
				{ text: ['Chapter ', { text: ['o', { text: 'ne', color: 'red' }] }], id: 'chapter' }
			]
		});

		const line = page.items[0].item;
		assert.equal(getText(line), 'See Chapter one for details');
		const linkedInlines = line.inlines.filter(inline => inline.linkToDestination === 'chapter');
		assert.equal(linkedInlines.map(inline => inline.text).join(''), 'Chapter one');
		assert.ok(linkedInlines.every(inline => inline.color === 'blue'));
	});

	it('preserves the original spans for a standalone reference to an inline reference', function () {
		const [page] = testHelper.renderPages('A4', {
			content: [
				{ text: ['Chapter ', { text: 'one', fontSize: 16 }], id: 'chapter' },
				{ text: ['See ', { textReference: 'chapter', id: 'alias' }] },
				{ textReference: 'alias' }
			]
		});

		assert.equal(getText(page.items[1].item), 'See Chapter one');
		const line = page.items[2].item;
		assert.equal(getText(line), 'Chapter one');
		assert.equal(line.inlines.find(inline => inline.text === 'one').fontSize, 16);
	});
});
