import assert from 'node:assert';
import integrationTestHelper from './integrationTestHelper.js';
import Renderer from '../../src/Renderer.js';

describe('Integration Test: svg\'s', function () {

	var testHelper = new integrationTestHelper();

	var INLINE_TEST_SVG = '<svg viewBox="0 0 500 500"><circle cx="250" cy="250" r="100" stroke="black" stroke-width="3" fill="red" /></svg>';

	describe('basics', function () {
		it('renders next element below svg', function () {
			var svgHeight = 150;
			var dd = {
				content: [
					{
						svg: INLINE_TEST_SVG,
						height: svgHeight
					},
					'some Text'
				]
			};

			var pages = testHelper.renderPages('A6', dd);

			assert.equal(pages.length, 1);

			var svg = pages[0].items[0].item;
			var someElementAfterSvg = pages[0].items[1].item;

			assert.equal(svg.x, testHelper.MARGINS.left);
			assert.equal(svg.y, testHelper.MARGINS.top);
			assert.equal(someElementAfterSvg.x, testHelper.MARGINS.left);
			assert.equal(someElementAfterSvg.y, testHelper.MARGINS.top + svgHeight);
		});

		it('renders svg below text', function () {
			var svgHeight = 150;
			var dd = {
				content: [
					'some Text',
					{
						svg: INLINE_TEST_SVG,
						height: svgHeight
					}
				]
			};

			var pages = testHelper.renderPages('A6', dd);

			assert.equal(pages.length, 1);

			var someElementBeforeSvg = pages[0].items[0].item;
			var image = pages[0].items[1].item;


			assert.equal(someElementBeforeSvg.x, testHelper.MARGINS.left);
			assert.equal(someElementBeforeSvg.y, testHelper.MARGINS.top);

			assert.equal(image.x, testHelper.MARGINS.left);
			assert.equal(image.y, testHelper.MARGINS.top + testHelper.LINE_HEIGHT);
		});
	});

	describe('dimensions', function () {
		[
			{ label: 'an XML declaration and doctype' },
			{ label: 'a multi-line SVG tag', attributes: '\n\t' },
			{ label: 'a comment containing an opening tag', comment: '<!-- <svg -->\n' },
			{ label: 'a comment containing other dimensions', comment: '<!-- <svg width="123" height="456"> -->\n' }
		].forEach(({ label, attributes = ' ', comment = '' }) => {
			it('reads dimensions in points with ' + label, function () {
				var svg = '<?xml version="1.0" encoding="UTF-8"?>\n' +
					'<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n' +
					comment + '<svg width="105pt"' + attributes + 'height="222pt" viewBox="0 0 105.43 222"></svg>';
				var pages = testHelper.renderPages('A6', { content: [{ svg }] });
				var item = pages[0].items[0].item;
				assert.deepStrictEqual([item._width, item._height], [105, 222]);
			});
		});


		it('reads height and width from svg', function () {
			var dd = {
				content: [
					{
						svg: '<svg width="200" height="100" viewBox="0 0 600 300"></svg>',
					}
				]
			};

			var pages = testHelper.renderPages('A6', dd);

			var svgNode = pages[0].items[0].item;

			assert.equal(svgNode._width, 200);
			assert.equal(svgNode._height, 100);
		});

		it('reads height and width from svg (decimals)', function () {
			var dd = {
				content: [
					{
						svg: '<svg width="200.15" height="100.35" viewBox="0 0 600 300"></svg>',
					}
				]
			};

			var pages = testHelper.renderPages('A6', dd);

			var svgNode = pages[0].items[0].item;

			assert.equal(Number(svgNode._width).toFixed(2), 200.15);
			assert.equal(Number(svgNode._height).toFixed(2), 100.35);
		});

		it('reads height and width from viewBox', function () {
			var dd = {
				content: [
					{
						svg: '<svg viewBox="0 0 600 300"></svg>',
					}
				]
			};

			var pages = testHelper.renderPages('A6', dd);

			var svgNode = pages[0].items[0].item;

			assert.equal(svgNode._width, 600);
			assert.equal(svgNode._height, 300);
		});

		it('reads height and width from viewBox (decimals)', function () {
			var dd = {
				content: [
					{
						svg: '<svg viewBox="0 0 600.10 300.20"></svg>',
					}
				]
			};

			var pages = testHelper.renderPages('A6', dd);

			var svgNode = pages[0].items[0].item;

			assert.equal(Number(svgNode._width).toFixed(2), 600.10);
			assert.equal(Number(svgNode._height).toFixed(2), 300.20);
		});

		it('uses width and height from the definition while keeping the SVG dimensions', function () {
			var dd = {
				content: [
					{
						svg: '<svg width="200" height="100" viewBox="0 0 600 300"></svg>',
						width: 400,
						height: 800
					}
				]
			};

			var pages = testHelper.renderPages('A6', dd);

			var svgNode = pages[0].items[0].item;
			assert.equal(svgNode._width, 400);
			assert.equal(svgNode._height, 800);
			assert.match(svgNode.svg, /width="200" height="100"/);
		});

		it('keeps decimal width and height from the definition', function () {
			var dd = {
				content: [
					{
						svg: '<svg width="200" height="100" viewBox="0 0 600 300"></svg>',
						width: 400.15,
						height: 800.35
					}
				]
			};

			var pages = testHelper.renderPages('A6', dd);

			var svgNode = pages[0].items[0].item;
			assert.equal(svgNode._width, 400.15);
			assert.equal(svgNode._height, 800.35);
		});

		[
			{ label: 'an explicit viewBox', attributes: 'viewBox="0 0 100 50"', bounds: [20, 10] },
			{ label: 'pixel dimensions', attributes: 'width="100px" height="50px"', bounds: [20, 10] },
			{ label: 'absolute units without a viewBox', attributes: 'width="10cm" height="5cm"', bounds: [5.291667, 2.645833] },
			{ label: 'percentages without a viewBox', attributes: 'width="100%" height="50%"', bounds: [10, 5] },
			{ label: 'an invalid viewBox', attributes: 'width="100" height="50" viewBox="0,,0,100,50"', bounds: [20, 10] },
			{ label: 'SVG pixels converted to points', attributes: 'viewBox="0 0 100 50"', options: { assumePt: false }, bounds: [20, 10] },
			{
				label: 'an explicit preserveAspectRatio viewport',
				attributes: 'viewBox="0 0 100 50"',
				options: { preserveAspectRatio: 'none', width: 120, height: 60 },
				bounds: [20, 10]
			},
			{
				label: 'a caller-supplied viewport override',
				attributes: 'width="100" height="50"',
				options: { viewportOverride: { width: 80, height: 40 } },
				bounds: [20, 10]
			},
			{
				label: 'an undefined viewport override',
				attributes: 'viewBox="0 0 100 50"',
				options: { viewportOverride: undefined },
				bounds: [20, 10]
			}
		].forEach(({ label, attributes, options, bounds }) => {
			it('renders the scaled SVG with ' + label, function () {
				var svg = '<svg ' + attributes + '><a href="https://example.com"><rect width="10" height="5"/></a></svg>';
				var pages = testHelper.renderPages('A4', { content: [{ svg, width: 200, height: 100, options }] });
				var doc = testHelper.pdfDocument;
				new Renderer(doc).renderPages(pages);
				var [{ data: { Rect: [x1, y1, x2, y2] } }] = doc.page.annotations;
				assert.deepStrictEqual([x2 - x1, y2 - y1].map(length => Number(length.toFixed(6))), bounds);
				assert.strictEqual(pages[0].items[0].item.svg, svg);
			});
		});

		it('accepts an SVG whose final dimensions are zero', function () {
			var pages = testHelper.renderPages('A4', { content: [{ svg: INLINE_TEST_SVG, fit: [0, 0] }] });
			var svgNode = pages[0].items[0].item;
			assert.deepStrictEqual([svgNode._width, svgNode._height], [0, 0]);
			new Renderer(testHelper.pdfDocument).renderPages(pages);
		});

		it('keeps the original dimensions when the same SVG element is used at two sizes', function () {
			class TestSVGElement {
				constructor() {
					this.nodeName = 'svg';
					this.nodeType = 1;
					this.childNodes = [];
					this.attributes = { width: '100px', height: '50px' };
				}

				getAttribute(name) {
					return this.attributes[name] ?? null;
				}

				getElementsByTagName() {
					return [];
				}
			}

			vi.stubGlobal('SVGElement', TestSVGElement);
			vi.stubGlobal('getComputedStyle', () => ({}));
			try {
				var svg = new TestSVGElement();
				var pages = testHelper.renderPages('A4', { content: [{ svg, width: 200 }, { svg, height: 25 }] });
				new Renderer(testHelper.pdfDocument).renderPages(pages);
				assert.deepStrictEqual(pages[0].items.map(({ item }) => [item._width, item._height]), [[200, 100], [50, 25]]);
				assert.deepStrictEqual(svg.attributes, { width: '100px', height: '50px' });
			} finally {
				vi.unstubAllGlobals();
			}
		});

		it('writes svg in header', function () {
			var dd = {
				content: [],
				header: function () {
					return {
						svg: '<svg width="200" height="100" viewBox="0 0 600 300"></svg>',
					};
				}
			};

			var pages = testHelper.renderPages('A6', dd);
			assert.equal(pages[0].items[0].type, 'svg');
		});

		it('writes svg in table', function () {
			var dd = {
				content: [
					{
						table: {
							body: [
								[{ svg: '<svg width="200" height="100" viewBox="0 0 600 300"></svg>' }]
							]
						}
					}
				],
			};

			var pages = testHelper.renderPages('A6', dd);

			var types = pages[0].items.map(item => item.type);
			assert.ok(types.includes('svg'));
		});

	});

});
