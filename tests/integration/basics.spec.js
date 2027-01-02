import assert from 'node:assert';
import { PAGE_SIZES } from 'pdfkit';
import integrationTestHelper from './integrationTestHelper.js';

describe('Integration test: basics', function () {

	var testHelper = new integrationTestHelper();

	it('renders text on page', function () {
		var pages = testHelper.renderPages('A7', {
			content: [
				'First paragraph',
				'Second paragraph on three lines because it is longer'
			]
		});

		assert.equal(pages.length, 1);
		assert.equal(pages[0].items.length, 4);
		assert.deepEqual(pages[0].items.map(node => node.item).map(item => item.x), [testHelper.MARGINS.left, testHelper.MARGINS.left, testHelper.MARGINS.left, testHelper.MARGINS.left]);
		assert.deepEqual(pages[0].items.map(node => node.item).map(item => item.y), [testHelper.MARGINS.top, testHelper.MARGINS.top + testHelper.LINE_HEIGHT, testHelper.MARGINS.top + 2 * testHelper.LINE_HEIGHT, testHelper.MARGINS.top + 3 * testHelper.LINE_HEIGHT]);
		assert.deepEqual(testHelper.getInlineTexts(pages, { page: 0, item: 0 }), ['First ', 'paragraph']);
		assert.deepEqual(testHelper.getInlineTexts(pages, { page: 0, item: 1 }), ['Second ', 'paragraph ', 'on ']);
		assert.deepEqual(testHelper.getInlineTexts(pages, { page: 0, item: 2 }), ['three ', 'lines ', 'because ', 'it ', 'is ']);
		assert.deepEqual(testHelper.getInlineTexts(pages, { page: 0, item: 3 }), ['longer']);
	});

	it('renders the same node object used more than once (#465)', function () {
		var text = { text: 'This is a test' };
		var text2 = { text: 'This is also a test' };
		var stack = { stack: [{ text: 'First in stack' }, { text: 'Second in stack' }] };

		var pages = testHelper.renderPages('A4', {
			content: [text, text, text2, text2, stack, stack]
		});

		assert.equal(pages.length, 1);
		assert.equal(pages[0].items.length, 8);
		assert.deepEqual(testHelper.getInlineTexts(pages, { page: 0, item: 0 }), ['This ', 'is ', 'a ', 'test']);
		assert.deepEqual(testHelper.getInlineTexts(pages, { page: 0, item: 1 }), ['This ', 'is ', 'a ', 'test']);
		assert.deepEqual(testHelper.getInlineTexts(pages, { page: 0, item: 2 }), ['This ', 'is ', 'also ', 'a ', 'test']);
		assert.deepEqual(testHelper.getInlineTexts(pages, { page: 0, item: 3 }), ['This ', 'is ', 'also ', 'a ', 'test']);
		assert.deepEqual(testHelper.getInlineTexts(pages, { page: 0, item: 6 }), ['First ', 'in ', 'stack']);
		assert.deepEqual(testHelper.getInlineTexts(pages, { page: 0, item: 7 }), ['Second ', 'in ', 'stack']);
	});

	it('places footers in the bottom margin of each auto-height page (#2212)', function () {
		var headerHeights = [];
		var footerHeights = [];
		var pages = testHelper.renderPages('A6', {
			content: [
				{ section: ['First'], pageSize: { width: 300, height: 'auto' }, pageMargins: [20, 30, 20, 40] },
				{ section: ['Second', 'Third'], pageSize: 'inherit', pageMargins: 'inherit' }
			],
			header: (page, count, size) => {
				headerHeights.push(size.height);
				return 'Header';
			},
			footer: (page, count, size) => {
				footerHeights.push(size.height);
				return 'Footer';
			}
		});

		var bodyEnds = [30 + testHelper.LINE_HEIGHT, 30 + 2 * testHelper.LINE_HEIGHT];
		var heights = bodyEnds.map(y => y + 40);
		assert.deepEqual(headerHeights, heights);
		assert.deepEqual(footerHeights, heights);
		assert.deepEqual(pages.map(page => page.pageSize.height), heights);
		assert.deepEqual(pages.map(page => page.items[page.items.length - 1].item.y), bodyEnds);
	});

	it('includes the full ellipse on an auto-height page', function () {
		var pages = testHelper.renderPages('A6', {
			content: [{
				section: [{ canvas: [{ type: 'ellipse', x: 25, y: 80, r1: 15, r2: 60, color: 'red' }] }],
				pageSize: { width: 300, height: 'auto' },
				pageMargins: [20, 30, 25, 40]
			}]
		});

		assert.equal(pages.length, 1);
		assert.equal(pages[0].pageSize.height, 30 + 80 + 60 + 40);
	});

	it('includes the lowest positioned polyline point on an auto-height page', function () {
		var pages = testHelper.renderPages('A6', {
			content: [{
				section: [{
					absolutePosition: { x: 20, y: 100 },
					canvas: [{ type: 'polyline', points: [{ x: 0, y: -20 }, { x: 10, y: -10 }, { x: 20, y: -30 }] }]
				}],
				pageSize: { width: 300, height: 'auto' },
				pageMargins: [20, 30, 25, 40]
			}]
		});

		assert.equal(pages.length, 1);
		assert.equal(pages[0].pageSize.height, 100 - 10 + 40);
	});

	it('includes the full polyline on an auto-height page', function () {
		var pages = testHelper.renderPages('A6', {
			content: [{
				section: [{
					canvas: [
						{ type: 'polyline', points: [] },
						{ type: 'polyline', points: [{ x: 0, y: 10 }, { x: 50, y: 120 }, { x: 100, y: 30 }], lineColor: 'black' }
					]
				}],
				pageSize: { width: 300, height: 'auto' },
				pageMargins: [20, 30, 25, 40]
			}],
			footer: () => 'Footer'
		});

		assert.equal(pages.length, 1);
		assert.equal(pages[0].pageSize.height, 30 + 120 + 40);
		assert.equal(pages[0].items[pages[0].items.length - 1].item.y, 30 + 120);
	});

	it('includes the full path on an auto-height page', function () {
		var pages = testHelper.renderPages('A6', {
			content: [
				{
					section: [{ canvas: [{ type: 'path', d: 'M 0 0 L 100 120', y: 20, lineColor: 'black' }] }],
					pageSize: { width: 300, height: 'auto' },
					pageMargins: [20, 30, 25, 40]
				},
				{
					section: [
						'Heading',
						{
							unbreakable: true,
							stack: [{ canvas: [{ type: 'path', d: 'M 0 0 Q 50 160 100 0', lineColor: 'black' }] }]
						}
					],
					pageSize: { width: 300, height: 'auto' },
					pageMargins: [20, 30, 25, 40]
				}
			]
		});

		assert.equal(pages.length, 2);
		assert.equal(pages[0].pageSize.height, 30 + 20 + 120 + 40);
		assert.equal(pages[1].pageSize.height, 30 + testHelper.LINE_HEIGHT + 80 + 40);
	});

	it('renders text with margin', function () {
		var customMargin = 10;
		var anotherCustomMargin = 13;
		var dd = {
			content: [
				{ text: 'has margin', margin: customMargin },
				{ text: 'has only top/bottom margin', margin: [0, customMargin] },
				{
					text: 'has single set margin',
					margin: [anotherCustomMargin, anotherCustomMargin, anotherCustomMargin, anotherCustomMargin]
				},
				{ text: 'has only right margin', alignment: 'right', marginRight: 20 }
			]
		};

		var pages = testHelper.renderPages('A5', dd);

		assert.equal(pages.length, 1);
		assert.equal(pages[0].items[0].item.x, testHelper.MARGINS.left + customMargin);
		assert.equal(pages[0].items[0].item.y, testHelper.MARGINS.top + customMargin);

		assert.equal(pages[0].items[1].item.x, testHelper.MARGINS.left);
		assert.equal(pages[0].items[1].item.y, testHelper.MARGINS.top + customMargin * 3 + testHelper.LINE_HEIGHT);

		assert.equal(pages[0].items[2].item.x, testHelper.MARGINS.left + anotherCustomMargin);
		assert.equal(pages[0].items[2].item.y.toFixed(3), testHelper.MARGINS.top + customMargin * 4 + anotherCustomMargin + testHelper.LINE_HEIGHT * 2);

		assert.equal(pages[0].items[3].item.x, PAGE_SIZES.A5[0] - testHelper.MARGINS.right - 20 - testHelper.getWidthOfString('has only right margin'));
		assert.equal(pages[0].items[3].item.y.toFixed(3), (testHelper.MARGINS.top + customMargin * 4 + anotherCustomMargin * 2 + testHelper.LINE_HEIGHT * 3).toFixed(3));
	});

});
