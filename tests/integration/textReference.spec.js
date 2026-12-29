import assert from 'node:assert/strict';
import IntegrationTestHelper from './integrationTestHelper.js';

describe('Integration test: textReference', function () {

	const getText = node => node.inlines.map(inline => inline.text).join('');

	const renderReference = target => {
		const testHelper = new IntegrationTestHelper();
		const pages = testHelper.renderPages('A4', {
			content: [
				{ text: target, id: 'chapter' },
				{ text: ['See ', { textReference: 'chapter' }, ' for details'] }
			]
		});

		return pages[0].items[1].item;
	};

	it('should print a referenced text inside a text array', function () {
		assert.equal(getText(renderReference('Chapter one')), 'See Chapter one for details');
	});

	it('should print a referenced text array inside a text array', function () {
		assert.equal(getText(renderReference(['Chapter ', { text: 'one', bold: true }])), 'See Chapter one for details');
	});

	it('should print a referenced nested text array inside a text array', function () {
		assert.equal(getText(renderReference(['Chapter ', { text: ['o', { text: 'ne', italics: true }] }])), 'See Chapter one for details');
	});

});
