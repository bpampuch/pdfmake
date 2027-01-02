import assert from 'node:assert';
import { PAGE_SIZES } from 'pdfkit';
import integrationTestHelper from './integrationTestHelper.js';

describe('Integration test: tables', function () {

	var testHelper = new integrationTestHelper();

	it('keeps the right margin after a table spans pages inside a nested list', function () {
		var table = { widths: ['*'], body: Array.from({ length: 24 }, (_, i) => ['Row ' + i]) };
		var pages = testHelper.renderPages('A6', {
			content: [
				{ margin: [20, 0, 15, 0], ol: [{ ol: [{ columns: [{ table }] }] }] },
				{ text: 'Total', alignment: 'right' }
			]
		});

		assert.equal(pages.length, 2);
		var total = pages[1].items.find(item => item.type === 'line' && item.item.inlines[0].text === 'Total').item;
		assert.ok(Math.abs(total.x + total.getWidth() - (PAGE_SIZES.A6[0] - testHelper.MARGINS.right)) < 0.000001);
	});

	it('preserves stack margins when pageBreakBefore moves a table cell', function () {
		var pages = testHelper.renderPages('A6', {
			content: [
				{
					margin: [20, 0, 15, 0],
					stack: [
						{
							margin: [7, 0, 3, 0],
							table: { widths: ['*'], body: [['First'], [{ id: 'next', text: 'Second', margin: [3, 0, 5, 0] }]] }
						},
						{ text: 'Inside' }
					]
				},
				{ text: 'Outside' }
			],
			pageBreakBefore: node => node.id === 'next'
		});

		assert.equal(pages.length, 2);
		var lines = pages[1].items.filter(item => item.type === 'line').map(item => item.item);
		assert.deepEqual(lines.map(line => line.inlines[0].text), ['Second', 'Inside', 'Outside']);
		var width = PAGE_SIZES.A6[0] - testHelper.MARGINS.left - testHelper.MARGINS.right;
		assert.ok(Math.abs(lines[1].maxWidth - (width - 20 - 15)) < 0.000001);
		assert.ok(Math.abs(lines[2].maxWidth - width) < 0.000001);
	});

	['middle', 'bottom'].forEach(function (verticalAlignment) {
		[false, true].forEach(function (rowSpan) {
			[[15, 12], [20, 6], [20, 12]].forEach(function ([precedingLines, cellLines]) {
				it('restores ' + verticalAlignment + ' cell alignment after pageBreakBefore, rowspan=' + rowSpan + ', preceding=' + precedingLines + ', cell=' + cellLines, function () {
					function lines(count, prefix) {
						return Array.from({ length: count }, (_, index) => ({ text: prefix + index }));
					}

					function render(callback) {
						var cell = { text: 'Aligned cell', verticalAlignment: verticalAlignment };
						var body = [[cell, { stack: lines(cellLines, 'right-') }]];
						if (rowSpan) {
							cell.rowSpan = 2;
							body.push([{}, { stack: lines(3, 'last-') }]);
						}
						var table = { id: 'table', table: { widths: ['*', '*'], body: body } };
						if (!callback) {
							table.pageBreak = 'before';
						}
						return new integrationTestHelper().renderPages('A6', {
							content: lines(precedingLines, 'before-').concat([table]),
							pageBreakBefore: callback ? node => node.id === 'table' : undefined
						});
					}

					function snapshot(pages) {
						return pages.map(page => ({
							lines: page.items.filter(entry => entry.type === 'line').map(entry => ({
								x: entry.item.x,
								y: entry.item.y,
								text: entry.item.inlines.map(inline => inline.text).join('')
							})),
							alignment: page.items.filter(entry => entry.type === 'beginVerticalAlignment').map(entry => ({
								height: entry.item.getViewHeight(),
								nodeHeight: entry.item.getNodeHeight()
							}))
						}));
					}

					var expected = render(false);
					assert.equal(expected.length, 2);
					assert.equal(expected[1].items.filter(entry => entry.type === 'beginVerticalAlignment').length, 1);
					assert.deepStrictEqual(snapshot(render(true)), snapshot(expected));
				});
			});
		});
	});

	function getColumnText(lines, options) {
		return lines[options.cell].item.inlines.map(inline => inline.text).join('');
	}

	function getCells(pages, options) {
		return pages[options.pageNumber].items.filter(node => node.type === 'line');
	}

	var TABLE_PADDING_X = 4;
	var TABLE_PADDING_Y = 2;

	var TABLE_BORDER_STRENGTH = 1;
	var TABLE_LINE_HEIGHT = 2 * TABLE_PADDING_X + testHelper.LINE_HEIGHT;

	var startX = testHelper.MARGINS.left + TABLE_PADDING_X + TABLE_BORDER_STRENGTH;
	var startY = testHelper.MARGINS.top + TABLE_PADDING_Y + TABLE_BORDER_STRENGTH;

	['left', 'center', 'right'].forEach(function (alignment) {
		[false, true].forEach(function (dontBreakRows) {
			it('aligns a multipage table ' + alignment + ' with dontBreakRows=' + dontBreakRows, function () {
				var body = [['Header']];
				for (var i = 0; i < 40; i++) {
					body.push(['Row ' + i]);
				}
				var pages = testHelper.renderPages('A6', {
					content: [
						{ margin: [13, 0, 27, 0], tableAlignment: alignment, table: { widths: [80], headerRows: 1, dontBreakRows: dontBreakRows, body: body } },
						{ text: 'After' }
					]
				});
				var tableWidth = 80 + 2 * TABLE_PADDING_X + 2 * TABLE_BORDER_STRENGTH;
				var freeWidth = PAGE_SIZES.A6[0] - 80 - 13 - 27 - tableWidth;
				var offset = alignment === 'center' ? freeWidth / 2 : (alignment === 'right' ? freeWidth : 0);
				assert.ok(pages.length > 1);
				pages.forEach(function (page) {
					var lines = page.items.filter(node => node.type === 'line');
					lines.forEach(function (node) {
						var text = node.item.inlines.map(inline => inline.text).join('');
						assert.equal(node.item.x, text === 'After' ? 40 : startX + 13 + offset);
					});
					var borders = page.items.filter(node => node.type === 'vector' && node.item.type === 'line');
					borders.forEach(function (node) {
						assert.ok(node.item.x1 >= 40 + 13 + offset);
						assert.ok(node.item.x2 <= 40 + 13 + offset + tableWidth);
					});
				});
			});
		});
	});

	it('aligns a nested table within its cell without changing text alignment', function () {
		var pages = testHelper.renderPages('A6', {
			content: [
				{ table: { widths: [180], body: [[
					{ tableAlignment: 'center', table: { widths: [60], body: [['Nested']] } }
				]] } },
				{ text: 'After' }
			]
		});
		var lines = getCells(pages, { pageNumber: 0 });
		assert.equal(lines[0].item.x, startX + (180 - 70) / 2 + 5);
		assert.equal(lines[1].item.x, 40);
	});

	it('centers auto columns including custom padding, borders and fills', function () {
		function render(alignment) {
			return testHelper.renderPages('A6', {
				content: {
					layout: {
						paddingLeft: () => 7,
						paddingRight: () => 11,
						vLineWidth: () => 3,
						fillColor: () => 'yellow'
					},
					tableAlignment: alignment,
					table: { widths: ['auto', 'auto'], body: [['A', 'B']] }
				}
			})[0].items;
		}
		var left = render('left');
		var centered = render('center');
		var borders = left.filter(node => node.type === 'vector' && node.item.type === 'line');
		var rightEdge = Math.max(...borders.map(node => Math.max(node.item.x1, node.item.x2))) + 1.5;
		var offset = (PAGE_SIZES.A6[0] - 40 - rightEdge) / 2;
		assert.equal(left.length, centered.length);
		left.forEach(function (node, index) {
			var item = centered[index].item;
			if (node.type === 'line' || node.item.type === 'rect') {
				assert.ok(Math.abs(item.x - node.item.x - offset) < 0.000001);
			} else {
				assert.ok(Math.abs(item.x1 - node.item.x1 - offset) < 0.000001);
				assert.ok(Math.abs(item.x2 - node.item.x2 - offset) < 0.000001);
			}
		});
	});

	['*', 300].forEach(function (width) {
		it('keeps full-width and overflowing tables at the left origin (width=' + width + ')', function () {
			var pages = testHelper.renderPages('A6', {
				content: { tableAlignment: 'center', table: { widths: [width], body: [['A']] } }
			});
			assert.equal(getCells(pages, { pageNumber: 0 })[0].item.x, startX);
		});
	});

	it('keeps a centered table aligned when flowing to the next snaking column', function () {
		var body = [['Header']];
		for (var i = 0; i < 40; i++) {
			body.push(['Row']);
		}
		var pages = testHelper.renderPages('A6', {
			content: {
				columns: [{ stack: [
					{ tableAlignment: 'center', table: { widths: [40], headerRows: 1, body: body } },
					{ text: 'After' }
				] }, {}],
				columnGap: 10,
				snakingColumns: true
			}
		});
		var columnWidth = (PAGE_SIZES.A6[0] - 80 - 10) / 2;
		var offset = (columnWidth - 50) / 2;
		var origins = [40, 40 + columnWidth + 10];
		var foundSecondColumn = false;
		pages.forEach(function (page) {
			page.items.filter(node => node.type === 'line').forEach(function (node) {
				var isAfter = node.item.inlines[0].text === 'After';
				var expected = origins.map(x => x + (isAfter ? 0 : offset + 5));
				assert.ok(expected.some(x => Math.abs(x - node.item.x) < 0.000001), 'Unexpected x: ' + node.item.x);
				if (node.item.x > origins[1]) {
					foundSecondColumn = true;
				}
			});
		});
		assert.ok(foundSecondColumn);
	});

	it('renders a simple table', function () {
		var dd = {
			content: {
				table: {
					body: [
						['Column 1', 'Column 2'],
						['Value 1', 'Value 2']
					]
				}
			}
		};

		var pages = testHelper.renderPages('A6', dd);
		var lines = getCells(pages, { pageNumber: 0 });

		assert.equal(pages.length, 1);
		assert.equal(lines.length, 4);

		var firstColumnSpacing = startX + (TABLE_PADDING_X) * 2 + TABLE_BORDER_STRENGTH * 1 + lines[0].item.maxWidth;

		assert.deepEqual(lines.map(node => node.item).map(item => item.x), [
			startX, firstColumnSpacing,
			startX, firstColumnSpacing]);

		assert.deepEqual(lines.map(node => node.item).map(item => item.y), [
			startY, startY,
			testHelper.MARGINS.top + TABLE_LINE_HEIGHT, testHelper.MARGINS.top + TABLE_LINE_HEIGHT
		]);

		assert.deepEqual(getColumnText(lines, { cell: 0 }), 'Column 1');
		assert.deepEqual(getColumnText(lines, { cell: 1 }), 'Column 2');

		assert.deepEqual(getColumnText(lines, { cell: 2 }), 'Value 1');
		assert.deepEqual(getColumnText(lines, { cell: 3 }), 'Value 2');
	});

	it('renders a table with nested list', function () {
		var dd = {
			content: {
				table: {
					body: [
						['Column 1'],
						[
							{ ul: ['item 1', 'item 2'] }
						]
					]
				}
			}
		};

		var pages = testHelper.renderPages('A6', dd);
		var lines = getCells(pages, { pageNumber: 0 });

		assert.equal(pages.length, 1);
		assert.equal(lines.length, 3);

		var bulletSpacing = testHelper.getWidthOfString(testHelper.DEFAULT_BULLET_SPACER);

		assert.deepEqual(lines.map(node => node.item).map(item => item.x), [
			startX,
			startX + bulletSpacing,
			startX + bulletSpacing
		]);

		assert.deepEqual(lines.map(node => node.item).map(item => item.y), [
			startY,
			testHelper.MARGINS.top + TABLE_LINE_HEIGHT,
			testHelper.MARGINS.top + TABLE_LINE_HEIGHT + testHelper.LINE_HEIGHT
		]);

		assert.deepEqual(getColumnText(lines, { cell: 0 }), 'Column 1');
		assert.deepEqual(getColumnText(lines, { cell: 1 }), 'item 1');
		assert.deepEqual(getColumnText(lines, { cell: 2 }), 'item 2');
	});

	it('renders a table with nested table', function () {
		var dd = {
			content: {
				table: {
					body: [
						['Column 1', 'Column 2'],
						[
							{
								table: {
									body: [
										['C1', 'C2']
									]
								}
							},
							'Some Value'
						]
					]
				}
			}
		};

		var pages = testHelper.renderPages('A6', dd);
		var lines = getCells(pages, { pageNumber: 0 });

		assert.equal(pages.length, 1);
		assert.equal(lines.length, 5);

		var firstColumnSpacing = startX + TABLE_PADDING_X * 2 + TABLE_BORDER_STRENGTH + lines[0].item.maxWidth;

		var startSubTableX = (startX + TABLE_PADDING_X + TABLE_BORDER_STRENGTH);
		var firstSubColumnSpacing = startSubTableX + (TABLE_PADDING_X) * 2 + TABLE_BORDER_STRENGTH + lines[3].item.maxWidth;

		assert.deepEqual(lines.map(node => node.item).map(item => item.x), [
			startX,
			firstColumnSpacing,

			startSubTableX,
			firstSubColumnSpacing,

			firstColumnSpacing
		]);

		assert.deepEqual(lines.map(node => node.item).map(item => item.y), [
			startY,
			startY,

			testHelper.MARGINS.top + TABLE_LINE_HEIGHT + TABLE_PADDING_Y + TABLE_BORDER_STRENGTH,
			testHelper.MARGINS.top + TABLE_LINE_HEIGHT + TABLE_PADDING_Y + TABLE_BORDER_STRENGTH,

			testHelper.MARGINS.top + TABLE_LINE_HEIGHT
		]);

		assert.deepEqual(getColumnText(lines, { cell: 0 }), 'Column 1');
		assert.deepEqual(getColumnText(lines, { cell: 1 }), 'Column 2');

		assert.deepEqual(getColumnText(lines, { cell: 2 }), 'C1');
		assert.deepEqual(getColumnText(lines, { cell: 3 }), 'C2');

		assert.deepEqual(getColumnText(lines, { cell: 4 }), 'Some Value');
	});

	[0, 1].forEach(function (outerHeaderRows) {
		[1, 2].forEach(function (innerHeaderRows) {
			[1, 2].forEach(function (depth) {
				it('encloses repeated nested headers (#2090), outer headers=' + outerHeaderRows + ', inner headers=' + innerHeaderRows + ', depth=' + depth, function () {
					var body = Array.from({ length: innerHeaderRows }, (_, i) => ['Inner ' + i, 'Header']);
					for (var i = 0; i < 40; i++) body.push(['Row ' + i, 'Value']);
					var nested = { table: { widths: ['*', '*'], headerRows: innerHeaderRows, body: body } };
					var colors = ['red', 'blue'];
					for (var level = 0; level < depth; level++) {
						let color = colors[level];
						nested.fillColor = color;
						nested = {
							layout: { hLineColor: () => color, vLineColor: () => color },
							table: { widths: ['*'], headerRows: outerHeaderRows, body: [['Outer ' + level], [nested]] }
						};
					}
					var pages = testHelper.renderPages('A6', { content: [nested] });
					assert.ok(pages.length > 2);
					pages.forEach(function (page) {
						var lines = page.items.filter(node => node.type === 'line');
						var headers = lines.filter(node => /^Inner /.test(node.item.inlines.map(inline => inline.text).join('')));
						assert.equal(headers.length, innerHeaderRows);
						colors.slice(0, depth).forEach(function (color) {
							var borders = page.items.filter(node => node.type === 'vector' && node.item.type === 'line' &&
								node.item.lineColor === color && node.item.x1 === node.item.x2);
							var fills = page.items.filter(node => node.type === 'vector' && node.item.type === 'rect' && node.item.color === color);
							headers.forEach(function (header) {
								assert.equal(borders.filter(node => node.item.y1 <= header.item.y &&
									node.item.y2 >= header.item.y + header.item.getHeight()).length, 2);
								assert.ok(fills.some(node => node.item.y <= header.item.y &&
									node.item.y + node.item.h >= header.item.y + header.item.getHeight()));
							});
						});
					});
					var rowTexts = pages.flatMap(page => page.items.filter(node => node.type === 'line'))
						.map(node => node.item.inlines.map(inline => inline.text).join('')).filter(text => /^Row /.test(text));
					assert.deepEqual(rowTexts, Array.from({ length: 40 }, (_, i) => 'Row ' + i));
				});
			});
		});
	});

	it('renders a simple table with star width', function () {
		var definedWidth = 25;
		var dd = {
			content: {
				table: {
					widths: [definedWidth, '*'],
					body: [
						['C1', 'C2']
					]
				}
			}
		};

		var pages = testHelper.renderPages('A6', dd);
		var lines = getCells(pages, { pageNumber: 0 });

		assert.equal(pages.length, 1);
		assert.equal(lines.length, 2);

		var firstColumnSpacing = startX + TABLE_PADDING_X * 2 + TABLE_BORDER_STRENGTH + definedWidth;

		assert.deepEqual(lines.map(node => node.item).map(item => item.x), [
			startX,
			firstColumnSpacing
		]);

		assert.deepEqual(lines.map(node => node.item).map(item => item.y), [
			startY,
			startY
		]);

		assert.deepEqual(getColumnText(lines, { cell: 0 }), 'C1');
		assert.deepEqual(getColumnText(lines, { cell: 1 }), 'C2');

		var starWidth = PAGE_SIZES.A6[0] - (testHelper.MARGINS.left + testHelper.MARGINS.right) - definedWidth - 4 * TABLE_PADDING_X - 3 * TABLE_BORDER_STRENGTH;
		assert.equal(lines[1].item.maxWidth, starWidth);
	});

	it('renders a simple table with auto width', function () {
		var definedWidth = 25;
		var dd = {
			content: {
				table: {
					widths: [definedWidth, 'auto'],
					body: [
						['C1', 'Column 2']
					]
				}
			}
		};

		var pages = testHelper.renderPages('A6', dd);
		var lines = getCells(pages, { pageNumber: 0 });

		assert.equal(pages.length, 1);
		assert.equal(lines.length, 2);

		var firstColumnSpacing = startX + TABLE_PADDING_X * 2 + TABLE_BORDER_STRENGTH + definedWidth;

		assert.deepEqual(lines.map(node => node.item).map(item => item.x), [
			startX,
			firstColumnSpacing
		]);

		assert.deepEqual(lines.map(node => node.item).map(item => item.y), [
			startY,
			startY
		]);

		assert.deepEqual(getColumnText(lines, { cell: 0 }), 'C1');
		assert.deepEqual(getColumnText(lines, { cell: 1 }), 'Column 2');

		var autoWidth = testHelper.getWidthOfString('Column 2');
		assert.equal(lines[1].item.maxWidth, autoWidth);
	});

	it('renders a simple table with colspan', function () {
		var dd = {
			content: {
				table: {
					body: [
						[{ text: 'Column 1 with colspan 2', colSpan: 2 }, { text: 'is not rendered at all' }, { text: 'Column 2' }]
					]
				}
			}
		};

		var pages = testHelper.renderPages('A6', dd);
		var lines = getCells(pages, { pageNumber: 0 });

		assert.equal(pages.length, 1);
		assert.equal(lines.length, 2);

		assert.deepEqual(lines.map(node => node.item).map(item => item.x)[0], startX);
		assert.deepEqual(lines.map(node => node.item).map(item => item.y)[0], startY);

		assert.deepEqual(getColumnText(lines, { cell: 0 }), 'Column 1 with colspan 2');
		assert.deepEqual(getColumnText(lines, { cell: 1 }), 'Column 2');
	});

	it('keeps the auto column width when a full-width colspan wraps (#1388)', function () {
		var comment = 'Long comment '.repeat(20).trim();

		function render(withComment) {
			var body = [['Provider', 'Units'], ['Bar', '2.5']];
			if (withComment) {
				body.push([{ text: comment, colSpan: 2 }, '']);
			}

			var pages = testHelper.renderPages('A4', {
				content: { table: { widths: ['*', 'auto'], body: body } }
			});
			assert.equal(pages.length, 1);
			return getCells(pages, { pageNumber: 0 });
		}

		var baseline = render(false);
		var lines = render(true);
		assert.equal(lines[1].item.x, baseline[1].item.x);
		assert.equal(lines[1].item.maxWidth, baseline[1].item.maxWidth);
		assert.ok(lines.length > baseline.length + 1);
		assert.equal(lines.slice(baseline.length).map(line => line.item.inlines.map(inline => inline.text).join('')).join(''), comment);
	});

	it('fits percentage cells in an auto-sized nested table with a full-width colspan (#1388)', function () {
		var pages = testHelper.renderPages('A4', {
			content: {
				columnGap: 6,
				columns: [
					{
						width: 'auto',
						table: {
							widths: ['*', '*', 'auto', '17%'],
							body: [
								['Several words Several words', 'B', 'N', { text: 'Percent data', noWrap: true }],
								[{ text: 'Comment wraps here '.repeat(3).trim(), colSpan: 4 }, '', '', '']
							]
						}
					},
					{ width: 30, text: 'Peer' }
				]
			}
		});

		var lines = getCells(pages, { pageNumber: 0 });
		var percentageCell = lines.find(line => line.item.inlines.map(inline => inline.text).join('') === 'Percent data');
		assert.ok(percentageCell);
		assert.ok(percentageCell.item.getWidth() <= percentageCell.item.maxWidth);
	});

	it('renders a simple table with rowspan', function () {
		var dd = {
			content: {
				table: {
					body: [
						[{ text: 'Row 1 with rowspan 2', rowSpan: 2 }],
						[{ text: 'is not rendered at all' }],
						[{ text: 'Row 2' }]
					]
				}
			}
		};

		var pages = testHelper.renderPages('A6', dd);
		var lines = getCells(pages, { pageNumber: 0 });

		assert.equal(pages.length, 1);
		assert.equal(lines.length, 2);

		assert.deepEqual(lines.map(node => node.item).map(item => item.x)[0], startX);
		assert.deepEqual(lines.map(node => node.item).map(item => item.y)[0], startY);

		assert.deepEqual(getColumnText(lines, { cell: 0 }), 'Row 1 with rowspan 2');
		assert.deepEqual(getColumnText(lines, { cell: 1 }), 'Row 2');
	});

	[false, true].forEach(function (dontBreakRows) {
		[0, 1].forEach(function (headerRows) {
			it('keeps table borders around content after pageBreakBefore (#2826), dontBreakRows=' + dontBreakRows + ', headerRows=' + headerRows, function () {
				function createDefinition() {
					return {
						content: [{
							table: {
								dontBreakRows: dontBreakRows,
								headerRows: headerRows,
								body: Array.from({ length: 50 }, (_, i) => [{
									id: 'row_' + i,
									text: 'line ' + i + '\nMultiline: true\npreserveLeadingSpaces: true',
									preserveLeadingSpaces: true
								}])
							}
						}]
					};
					}

				function getPageItems(pages) {
					return pages.map(page => page.items.map(node => {
						if (node.type === 'line') {
							return { text: node.item.inlines.map(inline => inline.text).join(''), x: node.item.x, y: node.item.y };
						}
						return node.item;
					}));
				}

				var dd = createDefinition();
				dd.pageBreakBefore = node => node.startPosition.top >= 430;
				var pages = testHelper.renderPages('A4', dd);
				var explicit = createDefinition();
				dd.content[0].table.body.forEach(function (row, index) {
					if (row[0].pageBreak === 'before') {
						explicit.content[0].table.body[index][0].pageBreak = 'before';
					}
				});

				assert.ok(pages.length > 1);
				assert.deepEqual(getPageItems(pages), getPageItems(testHelper.renderPages('A4', explicit)));
				var texts = pages.flatMap(page => page.items.filter(node => node.type === 'line'))
					.map(node => node.item.inlines.map(inline => inline.text).join(''));
				assert.deepEqual(texts.filter(text => /^line /.test(text) && text !== 'line 0'),
					Array.from({ length: 49 }, (_, i) => 'line ' + (i + 1)));
				pages.forEach(function (page) {
					var lines = page.items.filter(node => node.type === 'line');
					var bottom = Math.max(...lines.map(node => node.item.y + node.item.getHeight()));
					page.items.filter(node => node.type === 'vector' && node.item.type === 'line').forEach(function (node) {
						assert.ok(Math.max(node.item.y1, node.item.y2) <= bottom + TABLE_PADDING_Y + TABLE_BORDER_STRENGTH);
					});
				});
			});
		});
	});

	it('recalculates rowSpan page breaks when pageBreakBefore changes the table layout', function () {
		function render(useCallback) {
			var dd = {
				content: [{
					table: {
						widths: [100, 100],
						body: Array.from({ length: 20 }, (_, i) => [
							i % 2 === 0 ? { text: 'Span ' + i, rowSpan: 2 } : {},
							{ id: 'row_' + i, text: 'line ' + i + '\nSecond line', pageBreak: !useCallback && i === 6 ? 'before' : undefined }
						])
					}
				}]
			};
			if (useCallback) {
				dd.pageBreakBefore = node => node.id === 'row_6';
			}
			return testHelper.renderPages('A6', dd).map(page => page.items.map(node => {
				if (node.type === 'line') {
					return { text: node.item.inlines.map(inline => inline.text).join(''), x: node.item.x, y: node.item.y };
				}
				return node.item;
			}));
		}

		assert.deepEqual(render(true), render(false));
	});

	it('does not insert an extra page when combining headerRows, dontBreakRows and cell pageBreak', function () {
		var dd = {
			content: {
				table: {
					dontBreakRows: true,
					headerRows: 1,
					body: [
						['row Header', 'column B'],
						['row 1', 'column B'],
						['row 2', 'column B'],
						['row 3', 'column B'],
						[{ text: '', pageBreak: 'after' }, ''],
						['row 4', 'column B'],
						['row 5', 'column B']
					]
				}
			}
		};

		var pages = testHelper.renderPages('A6', dd);
		var page1Texts = getCells(pages, { pageNumber: 0 }).map(node => node.item.inlines.map(inline => inline.text).join(''));
		var page2Texts = getCells(pages, { pageNumber: 1 }).map(node => node.item.inlines.map(inline => inline.text).join(''));

		assert.equal(pages.length, 2);
		assert.deepEqual(page1Texts, ['row Header', 'column B', 'row 1', 'column B', 'row 2', 'column B', 'row 3', 'column B', '', '']);
		assert.deepEqual(page2Texts, ['row Header', 'column B', 'row 4', 'column B', 'row 5', 'column B']);
	});

	it('keeps finite page dimensions with dontBreakRows tables without headers', function () {
		var dd = {
			content: {
				table: {
					dontBreakRows: true,
					body: [
						['row 1', 'column B'],
						['row 2', 'column B'],
						['row 3', 'column B']
					]
				}
			}
		};

		var pages = testHelper.renderPages('A6', dd);

		pages.forEach(page => {
			assert.equal(Number.isFinite(page.pageSize.width), true);
			assert.equal(Number.isFinite(page.pageSize.height), true);
		});
	});

	[false, true].forEach(function (dontBreakRows) {
		it('keeps rowSpan text within the table at a page break, dontBreakRows=' + dontBreakRows + ' (#1597)', function () {
			var pages = testHelper.renderPages('A6', {
				content: [
					{ text: 'Intro', margin: [0, 0, 0, 240] },
					{ table: {
						widths: [75, 75], headerRows: 1, keepWithHeaderRows: 1, dontBreakRows,
						body: [
							['Name', 'Contact'], ['First', 'First contact'],
							[{ rowSpan: 2, stack: ['Student', 'DOB', 'Note'] }, 'Contact A'],
							['', 'Contact B']
						]
					} }
				]
			});
			var pageTexts = pages.map(page => page.items.filter(item => item.type === 'line')
				.map(item => item.item.inlines.map(inline => inline.text).join('')));
			assert.deepEqual(pageTexts, dontBreakRows ? [
				['Intro', 'Name', 'Contact', 'First', 'First contact'],
				['Name', 'Contact', 'Student', 'DOB', 'Note', 'Contact A', 'Contact B']
			] : [
				['Intro', 'Name', 'Contact', 'First', 'First contact', 'Student', 'DOB', 'Contact A', 'Contact B'],
				['Name', 'Contact', 'Note']
			]);
			var items = pages[1].items;
			var note = items.find(item => item.type === 'line' && item.item.inlines[0].text === 'Note').item;
			var leftBorders = items.filter(item => item.type === 'vector' && item.item.type === 'line' &&
				item.item.x1 === testHelper.MARGINS.left + 0.5 && item.item.x1 === item.item.x2);
			assert.ok(leftBorders.some(({ item }) => item.y2 >= note.y + note.getHeight()));
		});
	});

	it('moves overlapping row spans together when they start the table (#1597)', function () {
		var pages = testHelper.renderPages('A6', {
			content: [
				{ text: 'Intro', margin: [0, 0, 0, 280] },
				{ table: {
					widths: [50, 50, 50], dontBreakRows: true,
					body: [
						[{ text: 'Span 1', rowSpan: 2 }, 'Top', 'A'],
						['', { text: 'Span 2', rowSpan: 2 }, 'B'],
						['Bottom', '', 'C']
					]
				} }
			]
		});
		var pageTexts = pages.map(page => page.items.filter(item => item.type === 'line')
			.map(item => item.item.inlines.map(inline => inline.text).join('')));
		assert.deepEqual(pageTexts, [['Intro'], ['Span 1', 'Top', 'A', 'Span 2', 'B', 'Bottom', 'C']]);
	});

	it('keeps the next section on its own page size after an oversized rowSpan group (#1597)', function () {
		var pages = testHelper.renderPages('A6', {
			content: [
				{
					pageSize: { width: 240, height: 210 }, pageMargins: 20,
						section: ['SMALL', { table: {
							widths: [70, 70], dontBreakRows: true, heights: [100, 110],
							body: [[{ text: 'Small span', rowSpan: 2 }, 'Small A'], ['', 'Small B']]
						} }]
				},
				{
					pageSize: { width: 240, height: 330 }, pageMargins: 20,
					section: ['LARGE', { table: {
						widths: [70, 70], dontBreakRows: true, heights: [20, 170],
						body: [[{ stack: ['Line 1', 'Line 2', 'Line 3', 'Line 4', 'Line 5'], rowSpan: 2 }, 'Large A'], ['', 'Large B']]
					} }]
				}
			]
		});
		assert.deepEqual(pages.map(page => page.pageSize.height), [210, 210, 330]);
		var lastPage = pages[2].items.filter(item => item.type === 'line')
			.map(item => item.item.inlines.map(inline => inline.text).join(''));
		assert.deepEqual(lastPage, ['LARGE', 'Line 1', 'Line 2', 'Line 3', 'Line 4', 'Line 5', 'Large A', 'Large B']);
	});

	it('preserves borders and following content after a height break in an oversized rowSpan group (#1597)', function () {
		var pages = testHelper.renderPages('A6', {
			content: [{
				pageSize: { width: 240, height: 300 }, pageMargins: 20,
				section: [{ table: {
					widths: [50, 50, 50], headerRows: 1, dontBreakRows: true,
					heights: [25, 50, 75, 25, 50, 75],
					body: [
						['H', { stack: ['J0', 'J1', 'J2'] }, 'K'],
						[{ rowSpan: 3, stack: ['A0', 'A1', 'A2', 'A3', 'A4'] }, 'B', 'C'],
						['', { rowSpan: 4, stack: ['D0', 'D1'] }, 'P'],
						['', '', 'E'],
						[{ stack: ['G0', 'G1'] }, '', 'Q'],
						['I', '', 'L']
					]
				} }, { text: 'After', margin: [0, 62, 0, 0] }]
			}]
		});
		var page = pages.find(page => page.items.some(item => item.type === 'line' && item.item.inlines[0].text === 'G0'));
		assert.ok(page, 'the affected cell must be rendered');
		var lines = page.items.filter(item => item.type === 'line' && /^G[01]$/.test(item.item.inlines[0].text))
			.map(item => item.item);
		assert.equal(lines.length, 2);
		var leftBorders = page.items.filter(item => item.type === 'vector' && item.item.type === 'line' &&
			item.item.x1 === 20.5 && item.item.x1 === item.item.x2);
		assert.ok(leftBorders.some(({ item }) => item.y1 <= lines[0].y && item.y2 >= lines[1].y + lines[1].getHeight()),
			'the vertical border must cover both lines of the affected cell');
		assert.equal(pages.length, 2);
		assert.ok(pages[1].items.some(item => item.type === 'line' && item.item.inlines[0].text === 'After'));
	});

	it('preserves room below a height break in a table without a header (#1597)', function () {
		function cell(prefix, count, rowSpan = 1) {
			return { stack: Array.from({ length: count }, (_, i) => prefix + i), rowSpan };
		}
		var pages = testHelper.renderPages('A6', {
			content: [{
				pageSize: { width: 240, height: 300 }, pageMargins: 20,
				section: [{ table: {
					widths: [50, 50, 50], dontBreakRows: true,
					heights: [10, 75, 75, 0, 10, 75, 75],
					body: [
						[cell('A', 8), cell('B', 8), cell('C', 8, 4)],
						[cell('D', 5, 4), cell('E', 5, 2), ''],
						['', '', ''],
						['', cell('F', 8), ''],
						['', cell('G', 5, 3), 'g'],
						[cell('H', 2), '', cell('I', 2)],
						[cell('J', 2), '', cell('K', 8)]
					]
				} }]
			}]
		});
		var linesByPage = pages.map(page => page.items.filter(item => item.type === 'line')
			.map(item => item.item.inlines[0].text).filter(text => /^G[0-4]$/.test(text)));
		assert.deepEqual(linesByPage, [[], ['G0', 'G1', 'G2', 'G3'], ['G4']]);
	});

	[[30, 0], [12, 1]].forEach(function ([height, headerRows]) {
		it('does not add the content height to a row moved to the next page with headerRows=' + headerRows + ' (#1369)', function () {
			var pages = testHelper.renderPages('A4', {
				content: ['With same height:', {
					table: {
						headerRows: headerRows,
						heights: height,
						body: Array.from({ length: 45 }, (_, i) => ['Row ' + (i + 1), 'Column B'])
					}
				}]
			});
			var rows = getCells(pages, { pageNumber: 1 }).filter(line => line.item.x === startX);
			var spacing = rows[headerRows + 1].item.y - rows[headerRows].item.y;
			assert.equal(spacing, Math.max(height, testHelper.LINE_HEIGHT) + 2 * TABLE_PADDING_Y + TABLE_BORDER_STRENGTH);
		});
	});

	it('keeps the same spacing when only one cell fits before a page break, in either column (#1369)', function () {
		function spacing(firstRow) {
			var pages = testHelper.renderPages('A4', {
				content: [{ margin: [0, 745, 0, 0], table: { heights: 30, body: [firstRow, ['C', 'D']] } }]
			});
			var lines = getCells(pages, { pageNumber: 1 });
			assert.equal(lines.length, 3);
			return lines[1].item.y - lines[0].item.y;
		}

		assert.equal(spacing([{ text: 'A', fontSize: 6 }, 'B']), spacing(['B', { text: 'A', fontSize: 6 }]));
	});

	it('keeps row heights stable when rowSpan crosses pages with dontBreakRows (#2895)', function () {
		var dd = {
			content: {
				table: {
					dontBreakRows: true,
					heights: 45,
					widths: [50, 100, 200, 50],
					body: [
						['1', '2', '3', '4'],
						[{ rowSpan: 4, text: '4span' }, null, null, null],
						[null, null, null, null],
						[{ rowSpan: 2, text: '2span' }, null, null, null],
						[null, null, null, null],
						[{ rowSpan: 2, text: null }, null, null, null],
						[null, null, null, null],
						[{ rowSpan: 2, text: null }, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[{ rowSpan: 15, text: 'span 15', maxHeight: 50 }, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[null, null, null, null],
						[{ rowSpan: 5, text: 'span 5' }, null, null, null],
						[null, null, null, null],
						[{ rowSpan: 2, text: null }, null, null, null],
						[null, null, null, null],
						[null, null, null, null]
					]
				}
			}
		};

		var pages = testHelper.renderPages('A4', dd);
		var lastPage = pages[pages.length - 1];
		var horizontalLineYs = [...new Set(
			lastPage.items
				.filter(node => node.type === 'vector' && node.item.type === 'line' && Math.abs(node.item.y1 - node.item.y2) < 0.001)
				.map(node => Number(node.item.y1.toFixed(3)))
		)].sort((a, b) => a - b);

		var maxGap = 0;
		for (var i = 1; i < horizontalLineYs.length; i++) {
			maxGap = Math.max(maxGap, horizontalLineYs[i] - horizontalLineYs[i - 1]);
		}

		// Each row is 45pt tall. A gap above ~90pt would indicate a blown-out row caused
		// by a negative discountY when a rowspan started on a previous page. Allow up to
		// 2x row height (90pt) as a safe upper bound; anything beyond that is the bug.
		assert.ok(maxGap < 90, 'max gap between horizontal lines was ' + maxGap + 'pt, expected < 90pt');
	});

	it('keeps rowSpan header verticalAlignment stable on repeated tables (#2925)', function () {
		function createReportTable() {
			var rows = [
				['D-001', '500', '480', '-20', 'In Progress'],
				['D-002', '300', '350', '+50', 'Exceeded'],
				['D-003', '750', '750', '0', 'Achieved'],
				['D-004', '200', '180', '-20', 'Under Review'],
				['D-005', '400', '410', '+10', 'Achieved']
			];

			return {
				margin: [0, 5, 0, 15],
				table: {
					headerRows: 2,
					widths: ['auto', '*', '*', '*', 'auto'],
					body: [
						[
							{ text: 'Dept ID', style: 'tableHeader', rowSpan: 2, verticalAlignment: 'middle' },
							{ text: 'Performance Indicators', style: 'tableHeader', colSpan: 3 },
							{},
							{},
							{ text: 'Status', style: 'tableHeader', rowSpan: 2 }
						],
						[{}, { text: 'Target', style: 'tableHeader' }, { text: 'Actual', style: 'tableHeader' }, { text: 'Gap', style: 'tableHeader' }, {}],
						...rows,
						...rows,
						...rows
					]
				}
			};
		}

		var content = [];
		for (var i = 1; i <= 3; i++) {
			content.push({ text: 'Statistical Report - Page ' + i, style: 'header' });
			content.push(createReportTable());
			if (i < 3) {
				content.push({ text: '', pageBreak: 'after' });
			}
		}

		var pages = testHelper.renderPages('A4', {
			content,
			styles: {
				header: { fontSize: 18, bold: true, alignment: 'center' },
				tableHeader: { bold: true, fillColor: '#eeeeee' }
			}
		});

		var viewHeights = pages.map(page => {
			var verticalAlignmentMarker = page.items.find(node => node.type === 'beginVerticalAlignment');

			return verticalAlignmentMarker.item.getViewHeight();
		});

		assert.equal(pages.length, 3);
		assert.deepEqual(viewHeights, [viewHeights[0], viewHeights[0], viewHeights[0]]);
		assert.ok(viewHeights[0] > 0, 'rowSpan header view height must remain positive');
	});

	function findFillIndex(items, color) {
		return items.findIndex(node => node.type === 'vector' && node.item.color === color);
	}

	function findLineIndex(items, text) {
		return items.findIndex(node => node.type === 'line' && node.item.inlines.map(inline => inline.text).join('') === text);
	}

	['middle', 'bottom'].forEach(function (verticalAlignment) {
		[[false, false], [true, false], [false, true]].forEach(function ([outerDontBreakRows, innerDontBreakRows]) {
			it('moves nested table backgrounds with ' + verticalAlignment + ' aligned cell content, outer dontBreakRows=' + outerDontBreakRows + ', inner dontBreakRows=' + innerDontBreakRows + ' (#2965)', function () {
				var pages = testHelper.renderPages('A6', {
					content: [{
						table: {
							dontBreakRows: outerDontBreakRows,
							widths: ['*', '*'],
							heights: [150],
							body: [[
								{ text: 'Sibling', fillColor: '#ff0000' },
								{
									verticalAlignment: verticalAlignment,
									fillColor: '#00ff00',
									stack: [
										{ text: 'Before nested' },
										{
											table: {
												dontBreakRows: innerDontBreakRows,
												body: [[{ text: 'Nested', fillColor: '#0000ff' }]]
											}
										}
									]
								}
							]]
						}
					}]
				});

				var items = pages[0].items;
				var beginIndex = items.findIndex(node => node.type === 'beginVerticalAlignment');
				var endIndex = items.findIndex(node => node.type === 'endVerticalAlignment');
				var nestedFillIndex = findFillIndex(items, '#0000ff');

				assert.equal(pages.length, 1);
				assert.ok(beginIndex >= 0 && beginIndex < endIndex);

				// background of the nested table is shifted together with the aligned content
				assert.ok(nestedFillIndex > beginIndex, 'nested fill (' + nestedFillIndex + ') must follow the vertical alignment begin (' + beginIndex + ')');
				assert.ok(nestedFillIndex < findLineIndex(items, 'Before nested'), 'nested fill must be drawn before the aligned text');
				assert.ok(nestedFillIndex < findLineIndex(items, 'Nested'), 'nested fill must be drawn before the nested text');

				// backgrounds of the aligned cell and its siblings fill the whole row and are not shifted
				assert.ok(findFillIndex(items, '#00ff00') < beginIndex);
				assert.ok(findFillIndex(items, '#ff0000') < findLineIndex(items, 'Sibling'));
			});
		});
	});

	it('keeps sibling cell backgrounds below their text when a vertically aligned cell breaks across pages', function () {
		var lines = Array.from({ length: 40 }, (_, index) => ({ text: 'Line ' + index }));
		var pages = testHelper.renderPages('A6', {
			content: [{
				table: {
					widths: ['*', '*'],
					body: [[
						{ text: 'Sibling', fillColor: '#ff0000' },
						{
							verticalAlignment: 'bottom',
							stack: lines.concat([{ table: { body: [[{ text: 'Nested', fillColor: '#0000ff' }]] } }])
						}
					]]
				}
			}]
		});

		assert.ok(pages.length > 1);
		var items = pages[0].items;
		assert.ok(findFillIndex(items, '#ff0000') < findLineIndex(items, 'Sibling'));
		assert.ok(findFillIndex(items, '#ff0000') < findLineIndex(items, 'Line 0'));

		var lastItems = pages[pages.length - 1].items;
		assert.ok(findFillIndex(lastItems, '#0000ff') < findLineIndex(lastItems, 'Nested'));
	});

	it('does not draw default borders on spanned cells when the span cell border array leaves sides out (#2817)', function () {
		var borderLines = function (spanCell, rowSpan) {
			var body = rowSpan
				? [[{}, spanCell, 'B'], [{}, {}, 'C']]
				: [[{}, { text: '', border: [] }], [spanCell, {}]];
			var pages = testHelper.renderPages('A6', { content: [{ table: { widths: rowSpan ? ['30%', '30%', '30%'] : ['50%', '50%'], body } }] });
			return pages[0].items.filter(entry => entry.type === 'vector' && entry.item.type === 'line')
				.map(entry => [entry.item.x1, entry.item.y1, entry.item.x2, entry.item.y2].join(','))
				.sort();
		};

		[false, true].forEach(function (rowSpan) {
			var span = rowSpan ? { rowSpan: 2 } : { colSpan: 2 };
			assert.deepStrictEqual(
				borderLines({ text: '', border: [], ...span }, rowSpan),
				borderLines({ text: '', border: [false, false, false, false], ...span }, rowSpan)
			);
			assert.deepStrictEqual(
				borderLines({ text: '', border: [true, true], ...span }, rowSpan),
				borderLines({ text: '', border: [true, true, false, false], ...span }, rowSpan)
			);
		});
	});

	it('preserves the bottom border of a cell spanning rows and columns in a custom layout', function () {
		var pages = testHelper.renderPages('A6', { content: [{
			layout: {
				hLineWidth: function (index, node) {
					if (index === node.table.body.length) {
						return node.table.body[index - 1][1].border[3] ? 1 : 0;
					}
					return 1;
				}
			},
			table: {
				body: [
					[{ text: 'Spanning cell', colSpan: 2, rowSpan: 2, border: [true, true, true, true] }, {}],
					[{}, {}]
				]
			}
		}] });
		var horizontalBorders = pages[0].items.filter(entry => entry.type === 'vector' && entry.item.type === 'line' && entry.item.y1 === entry.item.y2);
		assert.strictEqual(horizontalBorders.length, 2);
	});

	describe('line below the last row on a page (#2869)', function () {
		var noBorder = text => ({ text: text || '', border: [false, false, false, false] });
		var big = (text, options) => Object.assign({ text: text, fontSize: 28 }, options);
		var rows = (count, row) => Array.from({ length: count }, (_, index) => row(index));
		// rows alternate between cells with borders and a row ending with a cell without borders
		var alternatingRows = count => rows(count, index => index % 2 ? [big('a' + index), noBorder()] : [big('b' + index), big('c' + index)]);

		function horizontalLines(page) {
			return page.items.filter(entry => entry.type === 'vector' && entry.item.type === 'line' && entry.item.y1 === entry.item.y2)
				.map(entry => entry.item);
		}

		function lineYs(page) {
			return [...new Set(horizontalLines(page).map(line => line.y1))].sort((a, b) => a - b);
		}

		function hasLine(page, y, x) {
			return horizontalLines(page).some(line => line.y1 === y && line.x1 < x && line.x2 > x);
		}

		function textYs(page, x) {
			return page.items.filter(entry => entry.type === 'line' && entry.item.x < x).map(entry => entry.item.y);
		}

		// centers of the two '*' columns of a table on an A6 page
		var leftColumn = 90;
		var rightColumn = 200;

		[{ headerRows: 0 }, { headerRows: 1 }, { dontBreakRows: true }].forEach(function (options) {
			it('does not draw the bottom border of a cell without borders when the next row starts on the next page, ' + JSON.stringify(options), function () {
				var fullRow = () => ['ABC', 'DEF', 'GHI', 'JKL'];
				var spanRow = () => ['ABC', { text: 'XYZ', colSpan: 2 }, '', { text: '', border: [false, false, false, false] }];
				var pages = testHelper.renderPages('A4', {
					content: [
						{ text: ' ', fontSize: 360 },
						{
							table: Object.assign({
								widths: ['*', '*', '*', '*'],
								heights: 50,
								body: [fullRow(), spanRow(), fullRow(), spanRow(), fullRow(), spanRow(), fullRow(), spanRow()]
							}, options)
						}
					]
				});

				var columnWidth = (PAGE_SIZES.A4[0] - testHelper.MARGINS.left - testHelper.MARGINS.right) / 4;
				var columnCenter = column => testHelper.MARGINS.left + columnWidth * (column + 0.5);

				assert.equal(pages.length, 2);

				// rows 0 to 5 fit on the first page, row 6 starts on the next page
				var firstPageYs = lineYs(pages[0]);
				assert.equal(firstPageYs.length, 7);

				// the next row on the same page still draws its top border below the cell without borders
				assert.equal(hasLine(pages[0], firstPageYs[2], columnCenter(3)), true);

				// at the bottom of the page, only the last row on the page decides the line
				var bottomY = firstPageYs[6];
				assert.equal(hasLine(pages[0], bottomY, columnCenter(0)), true);
				assert.equal(hasLine(pages[0], bottomY, columnCenter(1)), true);
				assert.equal(hasLine(pages[0], bottomY, columnCenter(3)), false);

				// the line above the moved row on the next page, below the repeated header if there is one
				var secondPageYs = lineYs(pages[1]);
				assert.equal(hasLine(pages[1], secondPageYs[options.headerRows || 0], columnCenter(3)), true);
			});
		});

		it('does not draw the bottom border of a cell without borders for the last row kept with the header', function () {
			var pages = testHelper.renderPages('A6', {
				content: [
					{ text: 'x', margin: [0, 250, 0, 0] },
					{
						table: {
							widths: ['*', '*'],
							headerRows: 1,
							keepWithHeaderRows: 1,
							body: [['H1', 'H2'], [big('k0'), noBorder()], [big('b1'), big('c1')], [big('b2'), big('c2')]]
						}
					}
				]
			});

			assert.equal(pages.length, 2);
			var bottomY = lineYs(pages[0]).pop();
			assert.ok(bottomY > Math.max(...textYs(pages[0], rightColumn)));
			assert.equal(hasLine(pages[0], bottomY, leftColumn), true);
			assert.equal(hasLine(pages[0], bottomY, rightColumn), false);
		});

		it('does not draw the line below a header without a bottom border when the next row starts on the next page', function () {
			var pages = testHelper.renderPages('A6', {
				content: [
					{ text: 'x', margin: [0, 290, 0, 0] },
					{
						table: {
							widths: ['*', '*'],
							headerRows: 1,
							body: [[{ text: 'H1', border: [true, true, true, false] }, { text: 'H2', border: [true, true, true, false] }], [big('b0'), big('c0')], [big('b1'), big('c1')]]
						}
					}
				]
			});

			assert.equal(pages.length, 2);
			// the header stays at the bottom of the first page without a line below it
			var headerY = Math.max(...textYs(pages[0], rightColumn));
			assert.equal(lineYs(pages[0]).filter(y => y > headerY).length, 0);
			// the repeated header keeps the line above the first row on the next page
			var secondPageYs = lineYs(pages[1]);
			assert.equal(hasLine(pages[1], secondPageYs[1], leftColumn), true);
			assert.equal(hasLine(pages[1], secondPageYs[1], rightColumn), true);
		});

		it('does not draw the bottom border of a cell without borders when a row too tall for a page starts on the next page', function () {
			var pages = testHelper.renderPages('A6', {
				content: [{
					table: {
						widths: ['*', '*'],
						dontBreakRows: true,
						body: [[big('b0'), noBorder()], [big('b1'), noBorder()], [{ text: 'line\n'.repeat(60) }, 'z']]
					}
				}]
			});

			assert.ok(pages.length > 2);
			var bottomY = lineYs(pages[0]).pop();
			assert.equal(hasLine(pages[0], bottomY, leftColumn), true);
			assert.equal(hasLine(pages[0], bottomY, rightColumn), false);
		});

		it('draws the line below a row in its own column when the next row moves from a snaking column to the next page', function () {
			var pages = testHelper.renderPages('A5', {
				content: [
					{ text: ' ', fontSize: 58 },
					{
						snakingColumns: true,
						columnGap: 10,
						columns: [{
							table: {
								widths: ['*'],
								dontBreakRows: true,
								body: [[{ text: 'a', border: [true, true, true, false] }], [{ text: 'lorem ipsum '.repeat(70), rowSpan: 3 }], [{}], [{}], ['b']]
							}
						}, {}]
					}
				]
			});

			assert.equal(pages.length, 2);
			var left = testHelper.MARGINS.left;
			var columnWidth = (PAGE_SIZES.A5[0] - left - testHelper.MARGINS.right - 10) / 2;
			// the row span fills the first column of the second page, the last row moves to the second column
			var lines = horizontalLines(pages[1]);
			var spanBottom = Math.max(...lines.filter(line => line.x1 < left + columnWidth).map(line => line.y1));
			assert.ok(spanBottom > Math.max(...textYs(pages[1], left + columnWidth)));
			assert.equal(lines.filter(line => line.y1 === spanBottom && line.x1 > left + columnWidth).length, 0);
		});

		it('does not draw the bottom border of a cell without borders at the end of a snaking column', function () {
			var pages = testHelper.renderPages('A6', {
				content: [{
					snakingColumns: true,
					columnGap: 10,
					columns: [{ table: { widths: [50, 50], body: alternatingRows(24) } }, {}]
				}]
			});

			var left = testHelper.MARGINS.left;
			// the lowest line in the first column is below its last row, a row ending with a cell without borders
			var firstColumnLines = horizontalLines(pages[0]).filter(line => line.x1 < left + 100);
			var bottomY = Math.max(...firstColumnLines.map(line => line.y1));
			assert.equal(hasLine(pages[0], bottomY, left + 25), true);
			assert.equal(hasLine(pages[0], bottomY, left + 75), false);
		});

		it('draws the line between rows in its own column when a table flows into the next snaking column', function () {
			var pages = testHelper.renderPages('A6', {
				content: [{
					snakingColumns: true,
					columnGap: 10,
					columns: [{ table: { widths: [60], body: rows(20, index => ['R' + index]) } }, {}]
				}]
			});

			assert.equal(pages.length, 1);
			var left = testHelper.MARGINS.left;
			var lines = horizontalLines(pages[0]);
			var texts = pages[0].items.filter(entry => entry.type === 'line').map(entry => entry.item);
			var firstColumnBottom = Math.max(...lines.filter(line => line.x1 === left).map(line => line.y1));
			var secondColumnBottom = Math.max(...lines.filter(line => line.x1 > left).map(line => line.y1));
			var lastTextInFirstColumn = Math.max(...texts.filter(line => line.x < left + 60).map(line => line.y));
			var lastTextInSecondColumn = Math.max(...texts.filter(line => line.x > left + 60).map(line => line.y));

			assert.ok(firstColumnBottom > lastTextInFirstColumn, 'the last row in the first column keeps its bottom border');
			assert.ok(secondColumnBottom > lastTextInSecondColumn);
			assert.ok(secondColumnBottom < firstColumnBottom, 'the second column has no line at the bottom of the first column');
		});

		[false, true].forEach(function (rowSpan) {
			it('does not draw the bottom border of a cell without borders when its row breaks across pages, rowSpan=' + rowSpan, function () {
				// with rowSpan, the long cell spans the breaking row and the row below it
				var longCell = { text: 'line\n'.repeat(23), rowSpan: rowSpan ? 2 : 1 };
				var body = rowSpan
					? [['a', 'b'], [longCell, noBorder()], [{}, noBorder()], ['x', 'y']]
					: [['a', 'b'], [longCell, noBorder()], ['x', 'y']];
				var pages = testHelper.renderPages('A6', { content: [{ table: { widths: ['*', '*'], body: body } }] });

				assert.ok(pages.length > 1);
				// below the line under the first row, the cells without borders get no line on the first page
				var rightColumnYs = horizontalLines(pages[0]).filter(line => line.x1 < rightColumn && line.x2 > rightColumn).map(line => line.y1);
				assert.equal(Math.max(...rightColumnYs), lineYs(pages[0])[1]);
				if (!rowSpan) {
					// the breaking row still closes its own cell with a border at the bottom of the page
					assert.equal(hasLine(pages[0], lineYs(pages[0]).pop(), leftColumn), true);
				}
			});
		});

		it('draws the top border of the next row when it starts on the page and breaks across pages', function () {
			var pages = testHelper.renderPages('A6', {
				content: [{ table: { widths: ['*', '*'], body: [['a', noBorder()], ['long', { text: 'line\n'.repeat(30) }], ['x', 'y']] } }]
			});

			assert.ok(pages.length > 1);
			// the line between the first row and the second row, which starts on the first page
			var lineY = lineYs(pages[0])[1];
			assert.equal(hasLine(pages[0], lineY, rightColumn), true);
		});

		it('draws the top border of an empty row below a cell without a bottom border', function () {
			var pages = testHelper.renderPages('A6', {
				content: [{
					table: {
						widths: [50, 50],
						body: [
							[{ text: 'A', border: [true, true, true, false] }, 'B'],
							[{ stack: [] }, { stack: [] }],
							['C', 'D']
						]
					},
					// without bottom padding the empty row is only as tall as its top padding
					layout: { paddingBottom: () => 0 }
				}]
			});

			var ys = lineYs(pages[0]);
			assert.equal(ys.length, 4);
			// the empty row stays on the page, so its top border is drawn below 'A'
			assert.equal(hasLine(pages[0], ys[1], testHelper.MARGINS.left + 25), true);
		});

		// The second row moves after it is laid out or, below a taller row, before that.
		// Only then the second column starts with the top border of the row.
		[{ heights: [100, 250, 250], linesInSecondColumn: 1 }, { heights: [250, 250], linesInSecondColumn: 2 }].forEach(function (options) {
			it('draws each line once when the rows move to the next snaking columns, heights=' + options.heights, function () {
				var pages = testHelper.renderPages('A6', {
					content: [{
						snakingColumns: true,
						columnGap: 10,
						columns: [{ table: { widths: [60], dontBreakRows: true, heights: options.heights, body: rows(options.heights.length, index => ['R' + index]) } }, {}]
					}]
				});

				var isInFirstColumn = line => line.x1 === testHelper.MARGINS.left;
				var secondColumnLines = horizontalLines(pages[0]).filter(line => !isInFirstColumn(line));
				assert.equal(horizontalLines(pages[0]).filter(isInFirstColumn).length, 2);
				assert.equal(secondColumnLines.length, options.linesInSecondColumn);
				// the line below the second row
				assert.ok(Math.max(...secondColumnLines.map(line => line.y1)) > testHelper.MARGINS.top + 250);
			});
		});

		it('moves an image that does not fit below the line to the next page', function () {
			var bottomBorder = [false, false, false, true];
			var cell = content => Object.assign({ border: bottomBorder }, content);
			var pages = testHelper.renderPages('A4', {
				content: [{
					table: {
						widths: ['*', '*'],
						heights: index => index < 3 ? 300 : 'auto',
						body: [
							[cell({ text: 'a', rowSpan: 3 }), cell({ text: 'b', rowSpan: 3 })],
							[{}, {}],
							[{}, {}],
							[cell({ image: 'examples/images/sampleImage.jpg', width: 200, height: 700 }), cell({ text: 'x' })],
							[cell({ text: 'e' }), cell({ text: 'f' })]
						]
					}
				}]
			});

			// the line is the only item on the second page when the image is placed
			var imagePage = pages.findIndex(page => page.items.some(entry => entry.type === 'image'));
			var image = pages[imagePage].items.find(entry => entry.type === 'image').item;
			assert.equal(imagePage, 2);
			assert.ok(image.y + image._height <= PAGE_SIZES.A4[1] - testHelper.MARGINS.bottom);
			assert.ok(horizontalLines(pages[1]).length > 0);
		});

		[undefined, () => ({ canvas: [{ type: 'rect', x: 0, y: 0, w: 10, h: 10 }] })].forEach(function (background) {
			it('keeps the line when it is the only content of a page, background=' + !!background, function () {
				var pages = testHelper.renderPages('A6', {
					background: background,
					content: [{
						margin: [0, 50, 0, 0],
						snakingColumns: true,
						columnGap: 10,
						columns: [{
							table: {
								widths: [60],
								heights: [200, 20, 'auto'],
								dontBreakRows: true,
								body: [
									[{ stack: [], border: [false, false, false, false] }],
									[{ stack: [], border: [false, true, false, false] }],
									[{ text: 'line\n'.repeat(30), border: [false, false, false, false] }]
								]
							},
							layout: { hLineWhenBroken: false }
						}, {}]
					}]
				});

				// the second row moves to the next column, the row too tall for a page still moves to the next page
				assert.equal(horizontalLines(pages[0]).length, 1);
				assert.equal(textYs(pages[0], PAGE_SIZES.A6[0]).length, 0);
				assert.ok(textYs(pages[1], PAGE_SIZES.A6[0]).length > 0);
			});
		});

		it('does not draw the bottom border of a cell without borders when a group of rows with a row span starts on the next page', function () {
			var pages = testHelper.renderPages('A6', {
				content: [{
					table: {
						widths: ['*', '*'],
						dontBreakRows: true,
						heights: [250, 60, 60],
						body: [['a', noBorder()], [{ text: 'b', rowSpan: 2 }, 'c'], ['', 'd']]
					}
				}]
			});

			assert.equal(pages.length, 2);
			var bottomY = lineYs(pages[0]).pop();
			assert.equal(hasLine(pages[0], bottomY, leftColumn), true);
			assert.equal(hasLine(pages[0], bottomY, rightColumn), false);
		});

		it('moves a row too tall for a page to the next page when only the line is above it', function () {
			var pages = testHelper.renderPages('A6', {
				content: [{
					table: {
						widths: ['*', '*'],
						dontBreakRows: true,
						body: [['a', 'b'], [{ text: 'c', pageBreak: 'after' }, 'd'], [{ text: 'line\n'.repeat(30) }, 'x'], ['e', 'f']]
					},
					layout: { vLineWidth: () => 0, hLineWhenBroken: false }
				}]
			});

			var pageOfText = text => pages.findIndex(page => page.items.some(entry => entry.type === 'line' && entry.item.inlines[0].text.trim() === text));
			// the row with the page break ends on the second page, the tall row starts on the third page
			assert.equal(pageOfText('line'), 2);
			assert.equal(lineYs(pages[1]).length, 1);
		});
	});

	[{ headerRows: 1 }, { dontBreakRows: true }].forEach(function (options) {
		it('omits the disabled top border of a spanning cell with ' + Object.keys(options)[0] + ' (#2817)', function () {
			var pages = testHelper.renderPages('A6', { content: [{ table: {
				...options,
				body: [[{ text: 'Header', colSpan: 3, border: [false, false, false, true] }, {}, {}]]
			} }] });
			var items = pages[0].items;
			var header = items.find(entry => entry.type === 'line');
			var horizontalBorders = items.filter(entry => entry.type === 'vector' && entry.item.type === 'line' && entry.item.y1 === entry.item.y2);
			assert.strictEqual(horizontalBorders.length, 1);
			assert.ok(horizontalBorders[0].item.y1 > header.item.y);
		});
	});

});
