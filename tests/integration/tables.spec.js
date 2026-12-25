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

	[true, false].forEach(function (dontBreakRows) {
		it('places repeated nested table headers inside outer cell padding after page break, dontBreakRows=' + dontBreakRows + ' (#1978)', function () {
			var innerRows = dontBreakRows
				? Array.from({ length: 18 }, (_, i) => ['R' + i, 'val'])
				: Array.from({ length: 18 }, (_, i) => [Array.from({ length: 4 }, (_, j) => 'R' + i + '-' + j).join('\n'), 'val']);
			var inner = {
				table: {
					headerRows: 1,
					dontBreakRows: dontBreakRows,
					widths: ['*', '*'],
					heights: dontBreakRows ? row => (row === 0 ? 15 : 60) : undefined,
					body: [['INNER_H1', 'INNER_H2']].concat(innerRows)
				},
				layout: { hLineColor: () => 'blue', vLineColor: () => 'blue' }
			};
			var pages = testHelper.renderPages('A4', {
				content: [{
					table: { widths: ['*'], body: [[inner]] },
					layout: {
						paddingLeft: () => 20,
						paddingRight: () => 20,
						paddingTop: () => 20,
						paddingBottom: () => 20,
						hLineColor: () => 'red',
						vLineColor: () => 'red'
					}
				}]
			});

			assert.ok(pages.length >= 2);
			var findLine = (page, text) => page.items.find(entry => entry.type === 'line' && entry.item.inlines.map(inline => inline.text).join('') === text);
			var firstInnerTopBorderY = page => Math.min(...page.items
				.filter(entry => entry.type === 'vector' && entry.item.type === 'line' && entry.item.lineColor === 'blue' && entry.item.y1 === entry.item.y2)
				.map(entry => entry.item.y1));
			var outerTopBorderY = page => Math.min(...page.items
				.filter(entry => entry.type === 'vector' && entry.item.type === 'line' && entry.item.lineColor === 'red' && entry.item.y1 === entry.item.y2)
				.map(entry => entry.item.y1));

			var p1Header = findLine(pages[0], 'INNER_H1');
			var p1FirstRow = findLine(pages[0], dontBreakRows ? 'R0' : 'R0-0');
			var p2Header = findLine(pages[1], 'INNER_H1');
			var p2FirstRow = pages[1].items.find(entry => entry.type === 'line' && /^R\d+/.test(entry.item.inlines.map(inline => inline.text).join('')));

			assert.ok(p1Header && p1FirstRow && p2Header && p2FirstRow);
			assert.strictEqual(outerTopBorderY(pages[1]), testHelper.MARGINS.top + 0.5);
			assert.strictEqual(firstInnerTopBorderY(pages[1]), firstInnerTopBorderY(pages[0]));
			assert.strictEqual(p2Header.item.y, p1Header.item.y);
			assert.strictEqual(p2FirstRow.item.y - p2Header.item.y, p1FirstRow.item.y - p1Header.item.y);
		});
	});

	it('places repeated nested table headers below outer header and outer row padding (#1978)', function () {
		var inner = {
			table: {
				headerRows: 1,
				dontBreakRows: true,
				widths: ['*'],
				body: [['INNER_H']].concat(Array.from({ length: 30 }, (_, i) => ['R' + i]))
			},
			layout: { hLineColor: () => 'blue', vLineColor: () => 'blue' }
		};
		var pages = testHelper.renderPages('A6', {
			content: [{
				table: {
					headerRows: 1,
					widths: ['*'],
					body: [['OUTER_H'], [inner]]
				},
				layout: {
					paddingTop: row => (row === 0 ? 2 : 20),
					paddingBottom: () => 2,
					paddingLeft: () => 4,
					paddingRight: () => 4,
					hLineColor: () => 'red',
					vLineColor: () => 'red'
				}
			}]
		});

		assert.ok(pages.length >= 2);
		var findLine = (page, text) => page.items.find(entry => entry.type === 'line' && entry.item.inlines.map(inline => inline.text).join('') === text);
		var p1Outer = findLine(pages[0], 'OUTER_H');
		var p1Inner = findLine(pages[0], 'INNER_H');
		var p1Row = findLine(pages[0], 'R0');
		var p2Outer = findLine(pages[1], 'OUTER_H');
		var p2Inner = findLine(pages[1], 'INNER_H');
		var p2Row = pages[1].items.find(entry => entry.type === 'line' && /^R\d+$/.test(entry.item.inlines.map(inline => inline.text).join('')));

		assert.strictEqual(p2Outer.item.y, p1Outer.item.y);
		assert.strictEqual(p2Inner.item.y, p1Inner.item.y);
		assert.strictEqual(p2Row.item.y, p1Row.item.y);
	});

	it('places continuation borders of a nested breakable table inside outer cell padding', function () {
		var inner = {
			table: {
				widths: ['*'],
				body: [[Array.from({ length: 70 }, (_, i) => 'line ' + i).join('\n')]]
			},
			layout: { hLineColor: () => 'blue', vLineColor: () => 'blue' }
		};
		var pages = testHelper.renderPages('A4', {
			content: [{
				table: { widths: ['*'], body: [[inner]] },
				layout: {
					paddingLeft: () => 20,
					paddingRight: () => 20,
					paddingTop: () => 20,
					paddingBottom: () => 20,
					hLineColor: () => 'red',
					vLineColor: () => 'red'
				}
			}]
		});

		assert.ok(pages.length >= 2);
		var outerTop = Math.min(...pages[1].items
			.filter(entry => entry.type === 'vector' && entry.item.type === 'line' && entry.item.lineColor === 'red' && entry.item.y1 === entry.item.y2)
			.map(entry => entry.item.y1));
		var innerTop = Math.min(...pages[1].items
			.filter(entry => entry.type === 'vector' && entry.item.type === 'line' && entry.item.lineColor === 'blue' && entry.item.y1 === entry.item.y2)
			.map(entry => entry.item.y1));
		var innerVTop = Math.min(...pages[1].items
			.filter(entry => entry.type === 'vector' && entry.item.type === 'line' && entry.item.lineColor === 'blue' && entry.item.x1 === entry.item.x2)
			.map(entry => entry.item.y1));

		assert.strictEqual(outerTop, testHelper.MARGINS.top + 0.5);
		assert.strictEqual(innerTop, testHelper.MARGINS.top + 1 + 20 + 0.5);
		assert.strictEqual(innerVTop, testHelper.MARGINS.top + 1 + 20);
	});

	it('aligns nested table header and sibling column content across page breaks and deep nesting (#1978)', function () {
		var inner = {
			table: {
				headerRows: 1,
				widths: ['*', '*'],
				body: [
					['H_A', 'H_B'],
					[
						Array.from({ length: 30 }, (_, i) => 'A' + i).join('\n'),
						Array.from({ length: 30 }, (_, i) => 'B' + i).join('\n')
					]
				]
			},
			layout: { hLineColor: () => 'green', vLineColor: () => 'green' }
		};
		var middle = {
			table: {
				headerRows: 1,
				widths: ['*'],
				body: [['MID_H'], [inner]]
			},
			layout: {
				paddingTop: () => 10,
				paddingBottom: () => 4,
				paddingLeft: () => 4,
				paddingRight: () => 4,
				hLineColor: () => 'blue',
				vLineColor: () => 'blue'
			}
		};
		var pages = testHelper.renderPages('A6', {
			content: [{
				table: {
					widths: ['*', 40],
					body: [[middle, Array.from({ length: 35 }, (_, i) => 'S' + i).join('\n')]]
				},
				layout: {
					paddingTop: () => 15,
					paddingBottom: () => 4,
					paddingLeft: () => 4,
					paddingRight: () => 4,
					hLineColor: () => 'red',
					vLineColor: () => 'red'
				}
			}]
		});

		assert.ok(pages.length >= 2);
		var findLines = (page, predicate) => page.items.filter(entry => entry.type === 'line' && predicate(entry.item.inlines.map(inline => inline.text).join('')));
		var p1Mid = findLines(pages[0], text => text === 'MID_H')[0];
		var p1HA = findLines(pages[0], text => text === 'H_A')[0];
		var p1A0 = findLines(pages[0], text => text === 'A0')[0];
		var p1B0 = findLines(pages[0], text => text === 'B0')[0];

		var p2Mid = findLines(pages[1], text => text === 'MID_H');
		var p2HA = findLines(pages[1], text => text === 'H_A');
		var p2FirstA = findLines(pages[1], text => /^A\d+$/.test(text))[0];
		var p2FirstB = findLines(pages[1], text => /^B\d+$/.test(text))[0];
		var p2FirstS = findLines(pages[1], text => /^S\d+$/.test(text))[0];

		assert.strictEqual(p2Mid.length, 1);
		assert.strictEqual(p2HA.length, 1);
		assert.strictEqual(p2Mid[0].item.y, p1Mid.item.y);
		assert.strictEqual(p2HA[0].item.y, p1HA.item.y);
		assert.strictEqual(p2FirstA.item.y, p1A0.item.y);
		assert.strictEqual(p2FirstB.item.y, p1B0.item.y);
		// Sibling column text starts at outer cell content top (MARGINS.top + outer hLineWidth 1 + outer paddingTop 15)
		assert.strictEqual(p2FirstS.item.y, testHelper.MARGINS.top + 1 + 15);
	});

	it('keeps snaking columns aligned inside a padded outer table across page breaks', function () {
		var body = Array.from({ length: 55 }, (_, i) => [i === 31 ? 'TALL\nTALL\nTALL\nTALL' : 'R' + i]);
		var pages = testHelper.renderPages('A6', {
			content: [{
				table: {
					widths: ['*'],
					body: [[{
						snakingColumns: true,
						columnGap: 10,
						columns: [{
							width: 80,
							stack: [{ table: { dontBreakRows: true, widths: ['*'], body } }]
						}, { width: 80, text: '' }]
					}]]
				},
				layout: {
					paddingLeft: () => 10,
					paddingRight: () => 10,
					paddingTop: () => 20,
					paddingBottom: () => 10
				}
			}]
		});

		assert.strictEqual(pages.length, 2);
		var firstLineYByColumn = page => {
			var lines = page.items.filter(entry => entry.type === 'line');
			var xs = Array.from(new Set(lines.map(entry => Math.round(entry.item.x * 10) / 10))).sort((a, b) => a - b);
			return xs.map(x => lines.find(entry => Math.round(entry.item.x * 10) / 10 === x).item.y);
		};
		assert.deepStrictEqual(firstLineYByColumn(pages[1]), firstLineYByColumn(pages[0]));
	});

});
