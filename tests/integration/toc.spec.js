import assert from 'node:assert';
import IntegrationTestHelper from './integrationTestHelper.js';
import LayoutBuilder from '../../src/LayoutBuilder.js';
import Renderer from '../../src/Renderer.js';

describe('Integration test: table of contents', function () {
	var originalTryLayout;
	var passes;

	beforeEach(function () {
		passes = 0;
		originalTryLayout = LayoutBuilder.prototype.tryLayoutDocument;
		LayoutBuilder.prototype.tryLayoutDocument = function (...args) {
			assert.ok(++passes <= 6, 'table of contents layout must converge');
			return originalTryLayout.apply(this, args);
		};
	});

	afterEach(function () {
		LayoutBuilder.prototype.tryLayoutDocument = originalTryLayout;
	});

	function entryLines(prefix) {
		return Array.from({ length: 60 }, (_, index) => prefix + index);
	}

	function allTexts(pages) {
		return pages.flatMap(page => page.items.filter(entry => entry.type === 'line')
			.map(entry => entry.item.inlines.map(inline => inline.text).join('')));
	}

	it('splits a long entry and preserves its text, destination and page reference', function () {
		var helper = new IntegrationTestHelper();
		var expected = entryLines('entry-');
		var toc = { toc: { title: { text: 'Contents' } } };
		var heading = { id: 'long-entry', text: expected.join('\n'), tocItem: true };
		var pages = helper.renderPages('A6', { content: [toc, heading] });

		assert.equal(passes, 2);
		assert.deepEqual(allTexts(pages).filter(text => text.startsWith('entry-')), expected.concat(expected));
		var entryPages = pages.flatMap((page, index) => page.items
			.filter(entry => entry.type === 'line' && entry.item.inlines[0].text.startsWith('entry-') &&
				entry.item.inlines[0].linkToDestination === 'long-entry')
			.map(() => index + 1));
		assert.equal(entryPages.length, 60);
		assert.ok(new Set(entryPages).size > 1);

		new Renderer(helper.pdfDocument).renderPages(pages);
		var reference = pages.flatMap(page => page.items).find(entry => entry.type === 'line' && entry.item._pageNodeRef === heading);
		assert.equal(reference.item.inlines[0].text, heading.positions[0].pageNumber.toString());
		helper.pdfDocument.end();
	});

	it('preserves long entries in multiple contents with different sorting and styles', function () {
		var expected = entryLines('Z-entry-');
		var first = { toc: { id: 'first', sortBy: 'title', textStyle: { color: 'red' } } };
		var second = { toc: { id: 'second', textStyle: { color: 'blue' } } };
		var pages = new IntegrationTestHelper().renderPages('A6', { content: [first, second,
			{ text: expected.join('\n'), tocItem: ['first', 'second'] },
			{ text: 'A-entry', tocItem: ['first', 'second'] }
		] });

		assert.deepEqual(allTexts(pages).filter(text => text.startsWith('Z-entry-')), expected.concat(expected, expected));
		assert.equal(allTexts(pages).filter(text => text === 'A-entry').length, 3);
		function coloredEntries(color) {
			return pages.flatMap(page => page.items).filter(entry => entry.type === 'line' &&
				entry.item.inlines[0].color === color).map(entry => entry.item.inlines.map(inline => inline.text).join(''))
				.filter(text => text === 'A-entry' || text.startsWith('Z-entry-'));
		}
		assert.deepEqual(coloredEntries('red'), ['A-entry'].concat(expected));
		assert.deepEqual(coloredEntries('blue'), expected.concat(['A-entry']));
	});

	it('sorts styled titles by their full text while keeping their links and formatting', function () {
		var helper = new IntegrationTestHelper();
		var pages = helper.renderPages('A6', { content: [
			{ toc: { sortBy: 'title', sortLocale: 'sv' } },
			{ text: 'Åland', tocItem: true, pageBreak: 'before' },
			{ text: ['A', { text: ['l', { text: 'pha', color: 'red' }] }], id: 'alpha', tocItem: true, pageBreak: 'before' },
			{ text: 'Abc', tocItem: true, pageBreak: 'before' },
			{ text: 'Zebra', tocItem: true, pageBreak: 'before' }
		] });

		new Renderer(helper.pdfDocument).renderPages(pages);
		assert.deepEqual(allTexts([pages[0]]), ['Abc', '4', 'Alpha', '3', 'Zebra', '5', 'Åland', '2']);
		var inline = pages[0].items.flatMap(entry => entry.item.inlines || []).find(item => item.text === 'pha');
		assert.equal(inline.color, 'red');
		assert.equal(inline.linkToDestination, 'alpha');
		helper.pdfDocument.end();
	});

	it('uses the full styled heading for bookmarks unless an outline title is provided', function () {
		var pages = new IntegrationTestHelper().renderPages('A6', { content: [
			{ toc: { outlines: true } },
			{ text: ['Chapter ', { text: ['o', { text: 'ne', bold: true }] }], tocItem: true },
			{ text: ['See ', { text: ['Part ', { text: 'two', italics: true }], outline: true }] },
			{ text: ['Chapter ', { text: 'three', bold: true }], outline: true, outlineText: 'Custom title' }
		] });

		var titles = pages.flatMap(page => page.items).filter(entry => entry.item._outline)
			.map(entry => entry.item._outline.text);
		assert.deepEqual(titles, ['Chapter one', 'Part two', 'Custom title']);
	});

	it('preserves separate occurrences of the same source entry', function () {
		var expected = entryLines('repeated-');
		var pages = new IntegrationTestHelper().renderPages('A6', { content: [
			{ toc: { id: 'index' } },
			{ text: expected.join('\n'), tocItem: ['index', 'index'] }
		] });
		assert.equal(passes, 2);
		assert.deepEqual(allTexts(pages).filter(text => text.startsWith('repeated-')), expected.concat(expected, expected));
	});

	it('keeps a short entry together when only the remaining space is too small', function () {
		var toc = { toc: {} };
		var pages = new IntegrationTestHelper().renderPages('A6', { content: [
			{ text: Array(22).fill('before').join('\n') }, toc,
			{ id: 'short-entry', text: 'short-0\nshort-1\nshort-2', tocItem: true }
		] });
		var entryPages = pages.flatMap((page, index) => page.items
			.filter(entry => entry.type === 'line' && entry.item.inlines[0].text.startsWith('short-') &&
				entry.item.inlines[0].linkToDestination === 'short-entry')
			.map(() => index + 1));
		assert.equal(passes, 1);
		assert.deepEqual([...new Set(entryPages)], [2]);
		assert.deepEqual(allTexts(pages).filter(text => text.startsWith('short-')), [
			'short-0', 'short-1', 'short-2', 'short-0', 'short-1', 'short-2'
		]);
	});

	['columns', 'table'].forEach(function (type) {
		it('takes the width of the title and the entries in an auto width column of ' + type, function () {
			var helper = new IntegrationTestHelper();
			var parts = [
				{ width: 'auto', stack: [{ toc: { title: { text: 'Contents of this document' } }, margin: [0, 0, 10, 0] }] },
				{ width: 'auto', text: 'Label' }
			];
			var content = type === 'table' ? { table: { body: [parts] } } : { columns: parts };
			var pages = helper.renderPages('A6', { content: [content, { text: 'Heading', tocItem: true }] });
			var lines = pages[0].items.filter(entry => entry.type === 'line').map(entry => entry.item);
			var title = lines[0];
			var label = lines.find(line => line.inlines[0].text === 'Label');

			assert.equal(allTexts(pages).filter(text => text === 'Heading').length, 2);
			// a table adds the border and the padding on both sides of it
			var gap = 10 + (type === 'table' ? 9 : 0);
			assert.ok(Math.abs(label.x - (title.x + helper.getWidthOfString('Contents of this document') + gap)) < 0.01);
		});
	});
});
