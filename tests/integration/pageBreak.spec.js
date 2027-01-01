import assert from 'node:assert';
import IntegrationTestHelper from './integrationTestHelper.js';
import LayoutBuilder from '../../src/LayoutBuilder.js';

describe('Integration test: explicit page breaks', function () {
	var testHelper = new IntegrationTestHelper();

	[1, 2, 3, 4].forEach(function (startPage) {
		[
			{ mode: 'before', parity: null },
			{ mode: 'after', parity: null },
			{ mode: 'beforeOdd', parity: 1 },
			{ mode: 'afterOdd', parity: 1 },
			{ mode: 'beforeEven', parity: 0 },
			{ mode: 'afterEven', parity: 0 }
		].forEach(function (sample) {
			it('applies ' + sample.mode + ' from page ' + startPage, function () {
				var prefix = Array.from({ length: startPage - 1 }, (_, i) => ({ text: 'PREFIX' + i, pageBreak: 'after' }));
				var pages = testHelper.renderPages('A6', {
					content: prefix.concat([{ text: 'A' }, { text: 'B', pageBreak: sample.mode }, { text: 'C' }])
				});
				var targetPage = startPage + 1;
				if (sample.parity !== null && targetPage % 2 !== sample.parity) {
					targetPage++;
				}
				var expected = Array.from({ length: targetPage }, () => []);
				prefix.forEach((node, i) => expected[i].push(node.text));
				var before = sample.mode.startsWith('before');
				expected[startPage - 1] = before ? ['A'] : ['A', 'B'];
				expected[targetPage - 1] = before ? ['B', 'C'] : ['C'];
				assert.deepEqual(pages.map(page => page.items.map(item => item.item.inlines.map(inline => inline.text).join(''))), expected);
			});
		});
	});

	[1, 2].forEach(function (startPage) {
		[{ mode: 'afterOdd', parity: 1 }, { mode: 'afterEven', parity: 0 }].forEach(function (sample) {
			it('applies ' + sample.mode + ' after text spanning two pages from page ' + startPage, function () {
				var prefix = startPage === 2 ? [{ text: 'PREFIX', pageBreak: 'after' }] : [];
				var pages = testHelper.renderPages('A6', {
					content: prefix.concat([{ text: Array(30).fill('LONG').join('\n'), pageBreak: sample.mode }, { text: 'TARGET' }])
				});
				var targetPage = startPage + 2;
				if (targetPage % 2 !== sample.parity) {
					targetPage++;
				}
				assert.equal(pages.length, targetPage);
				assert.deepEqual(testHelper.getInlineTexts(pages, { page: targetPage - 1, item: 0 }), ['TARGET']);
				var longLines = pages.flatMap(page => page.items.filter(item => item.item.inlines[0].text === 'LONG'));
				assert.equal(longLines.length, 30);
				if (targetPage === startPage + 3) {
					assert.equal(pages[targetPage - 2].items.length, 0);
				}
			});
		});
	});

	describe('pageBreakBefore', function () {
		function content(isBreakExplicit) {
			const sections = Array.from({ length: 12 }, (_, index) => [
				{ text: 'heading-' + index, id: 'heading-' + index, headlineLevel: 1, pageBreak: isBreakExplicit && index > 0 ? 'before' : undefined },
				{ text: ['page ', { pageReference: 'heading-' + (index + 1) % 12 }, ' ', { textReference: 'heading-' + index }] },
				{ table: { dontBreakRows: true, headerRows: 1, body: [
					['code', 'name'],
					[{ text: 'span', rowSpan: 2 }, 'a'],
					['', 'b'],
					[{ text: Array.from({ length: 30 }, (_, line) => 'line-' + line).join('\n') }, 'c']
				] } },
				{ ul: ['first', { ol: ['second'] }] }
			]);
			return [{ toc: { title: { text: 'Contents' } } }, { text: 'Start', tocItem: true }].concat(...sections, [
				{ canvas: [{ type: 'rect', x: 1, y: 2, w: 10, h: 10 }], absolutePosition: { x: 5, y: 5 }, relativePosition: { x: 5, y: 5 } }
			]);
		}

		function items(pages) {
			return pages.map(page => page.items.map(({ type, item }) => ({
				type, x: item.x, y: item.y, x1: item.x1, y1: item.y1, x2: item.x2, y2: item.y2,
				text: item.inlines && item.inlines.map(inline => inline.text).join('')
			})));
		}

		it('creates the same pages as explicit page breaks without repeating the whole layout', function () {
			const options = { header: (page, count) => 'header ' + page + '/' + count, background: page => 'background ' + page };
			const tryLayout = vi.spyOn(LayoutBuilder.prototype, 'tryLayoutDocument');
			try {
				const expected = testHelper.renderPages('A6', { ...options, content: content(true) });
				const passCount = tryLayout.mock.calls.length;
				const actual = testHelper.renderPages('A6', {
					...options,
					content: content(false),
					pageBreakBefore: (node, nodes) => node.headlineLevel === 1 && nodes.getPreviousNodesOnPage().length > 1 && node.id !== 'heading-0'
				});
				assert.deepStrictEqual(items(actual), items(expected));
				assert.equal(tryLayout.mock.calls.length, 2 * passCount);
			} finally {
				tryLayout.mockRestore();
			}
		});

		it('reports the page count of the whole document after every page break', function () {
			const pageCounts = [];
			const pages = testHelper.renderPages('A6', {
				content: Array.from({ length: 6 }, (_, index) => ({ text: 'text-' + index })),
				pageBreakBefore: (node, nodes) => {
					if (!node.stack) {
						pageCounts.push(node.pages);
					}
					return !node.stack && nodes.getPreviousNodesOnPage().length > 1;
				}
			});
			assert.deepEqual(pageCounts, [1, 1, 2, 3, 4, 5]);
			assert.equal(pages.length, 6);
		});

		it('keeps the widths of tables that share their widths', function () {
			function render(isBreakExplicit) {
				const widths = ['auto', '*'];
				const table = text => ({ table: { widths, body: [[text, 'value']] } });
				return testHelper.renderPages('A6', {
					content: [table('a'), { text: 'MOVE', pageBreak: isBreakExplicit ? 'before' : undefined }, table('b'), table('a longer text')],
					pageBreakBefore: isBreakExplicit ? undefined : node => node.text === 'MOVE'
				});
			}
			assert.deepStrictEqual(items(render(false)), items(render(true)));
		});
	});
});
