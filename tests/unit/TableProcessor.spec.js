import assert from 'node:assert';
import TableProcessor from '../../src/TableProcessor.js';

describe('TableProcessor', function () {

	describe('releaseRowSpans', function () {
		it('checks each cell only once when releasing independent rows', function () {
			var reads = 0;
			var body = Array.from({ length: 80 }, () => [{
				get rowSpan() {
					reads++;
					return undefined;
				}
			}]);
			var processor = new TableProcessor({ table: { body } });

			body.forEach((row, index) => processor.releaseRowSpans(index));

			assert.ok(reads <= body.length, 'rowSpan checks must grow linearly');
		});

		it('releases transitive overlaps starting before and ending after the requested row', function () {
			var body = [
				[{ rowSpan: 3 }, {}],
				[{}, {}],
				[{}, { rowSpan: 3 }],
				[{}, {}],
				[{}, {}],
				[{}, {}]
			];
			var processor = new TableProcessor({ table: { body } });

			processor.releaseRowSpans(3);

			assert.deepEqual(Array.from(processor.breakableBlocks), body.slice(0, 5));
		});

		it('does not release an adjacent independent span group', function () {
			var body = [[{ rowSpan: 2 }], [{}], [{ rowSpan: 2 }], [{}]];
			var processor = new TableProcessor({ table: { body } });

			processor.releaseRowSpans(1);

			assert.deepEqual(Array.from(processor.breakableBlocks), body.slice(0, 2));
		});

		it('preserves saved contexts outside the connected span group (#207-29)', function () {
			var body = [
				[{ rowSpan: 3 }, {}],
				[{}, {}],
				[{}, { rowSpan: 3 }],
				[{}, {}],
				[{}, {}],
				[{ rowSpan: 2 }, {}],
				[{}, {}]
			];
			var contexts = body.map((row, index) => row.map(() => ({ page: index })));
			body.forEach((row, i) => row.forEach((cell, j) => cell._columnEndingContext = contexts[i][j]));
			var processor = new TableProcessor({ table: { body } });

			processor.releaseRowSpans(3);

			body.forEach((row, i) => row.forEach((cell, j) => {
				assert.strictEqual(cell._columnEndingContext, i < 5 ? undefined : contexts[i][j]);
			}));
		});

		it('clears a context recreated after releasing the same span group (#207-29)', function () {
			var body = [[{ rowSpan: 2 }], [{}]];
			var processor = new TableProcessor({ table: { body } });
			processor.releaseRowSpans(0);
			body[1][0]._columnEndingContext = { page: 2 };

			processor.releaseRowSpans(1);

			assert.strictEqual(body[1][0]._columnEndingContext, undefined);
		});
	});

	var defaultLayout, addVectorCallCount, contextFake, writerFake;

	beforeEach(function () {
		defaultLayout = {
			hLineWidth: function (i, node) { // eslint-disable-line no-unused-vars
				return 1;
			},
			vLineWidth: function (i, node) { // eslint-disable-line no-unused-vars
				return 1;
			},
			hLineColor: function (i, node) { // eslint-disable-line no-unused-vars
				return 'black';
			},
			vLineColor: function (i, node) { // eslint-disable-line no-unused-vars
				return 'black';
			},
			hLineStyle: function (i, node) { // eslint-disable-line no-unused-vars
				return null;
			},
			vLineStyle: function (i, node) { // eslint-disable-line no-unused-vars
				return null;
			},
			paddingLeft: function (i, node) { // eslint-disable-line no-unused-vars
				return 4;
			},
			paddingRight: function (i, node) { // eslint-disable-line no-unused-vars
				return 4;
			},
			paddingTop: function (i, node) { // eslint-disable-line no-unused-vars
				return 2;
			},
			paddingBottom: function (i, node) { // eslint-disable-line no-unused-vars
				return 2;
			},
			fillColor: function (i, node) { // eslint-disable-line no-unused-vars
				return null;
			},
			fillOpacity: function (i, node) { // eslint-disable-line no-unused-vars
				return 1;
			},
			defaultBorder: true
		};

		addVectorCallCount = 0;

		contextFake = {
			moveDown: function () { },
			getCurrentPage: function () {
				return { items: [] };
			}
		};

		writerFake = {
			context: function () {
				return contextFake;
			},
			addVector: function (vector, ignoreContextX, ignoreContextY, index) { // eslint-disable-line no-unused-vars
				assert.equal(vector.lineColor, 'nice shiny color');
				addVectorCallCount++;
			},
			addListener: function () { },
			removeListener: function () { }
		};

	});


	it('should use the line colors function (regression #161)', function () {
		writerFake.addVector = function (vector) {
			assert.equal(vector.lineColor, 'nice shiny color');
			addVectorCallCount++;
		};


		var tableNode = {
			table: {
				body: [
					[{ text: 'A1' }, { text: 'A2' }],
					[{ text: 'B1' }, { text: 'B2' }]
				]
			}
		};

		var processor = new TableProcessor(tableNode);
		defaultLayout.vLineColor = function () {
			return 'nice shiny color';
		};
		defaultLayout.hLineColor = function () {
			return 'nice shiny color';
		};
		processor.layout = defaultLayout;
		processor.rowSpanData = [{ left: 0, rowSpan: 0 }, { left: 0, rowSpan: 0 }];

		processor.beginRow(0, writerFake);
		processor.endRow(0, writerFake, []);

		assert.equal(addVectorCallCount, 3);
	});

	it('should use the line colors constants (regression #161)', function () {
		writerFake.addVector = function (vector) {
			assert.equal(vector.lineColor, 'nice shiny color');
			addVectorCallCount++;
		};


		var tableNode = {
			table: {
				body: [
					[{ text: 'A1' }, { text: 'A2' }],
					[{ text: 'B1' }, { text: 'B2' }]
				]
			}
		};

		var processor = new TableProcessor(tableNode);
		defaultLayout.vLineColor = 'nice shiny color';
		defaultLayout.hLineColor = 'nice shiny color';
		processor.layout = defaultLayout;
		processor.rowSpanData = [{ left: 0, rowSpan: 0 }, { left: 0, rowSpan: 0 }];

		processor.beginRow(0, writerFake);
		processor.endRow(0, writerFake, []);

		assert.equal(addVectorCallCount, 3);
	});

	describe('line between rows at a page break (issue #2869)', function () {
		var context, writer, processor;

		beforeEach(function () {
			context = {
				page: 0,
				x: 0,
				y: 100,
				availableHeight: 500,
				moveDown: function (offset) {
					this.y += offset;
					this.availableHeight -= offset;
				},
				pages: [{ items: [] }, { items: [] }],
				backgroundLength: [0, 0],
				getCurrentPage: function () {
					return this.pages[this.page];
				}
			};
			writer = {
				transactionLevel: 0,
				context: function () {
					return context;
				},
				addVector: function (vector, ignoreContextX, ignoreContextY, index, forcePage) {
					context.pages[typeof forcePage === 'number' ? forcePage : context.page].items.push({
						vector: vector,
						x: ignoreContextX ? 0 : context.x,
						y: vector.y1 + (ignoreContextY ? 0 : context.y)
					});
				},
				addListener: function () { },
				removeListener: function () { },
				beginUnbreakableBlock: function () {
					this.transactionLevel++;
				},
				commitUnbreakableBlock: function () {
					this.transactionLevel--;
					return false;
				}
			};

			processor = new TableProcessor({
				table: {
					body: [
						[{ text: 'A1' }, { text: 'A2', border: [false, false, false, false] }],
						[{ text: 'B1' }, { text: 'B2' }]
					]
				}
			});
			processor.layout = defaultLayout;
			processor.rowSpanData = [{ left: 0, width: 50, rowSpan: 0 }, { left: 50, width: 50, rowSpan: 0 }, { left: 100, width: 0, rowSpan: 0 }];
			processor.headerRows = 0;
			processor.rowsWithoutPageBreak = 0;
		});

		function horizontalLinesOnPage(page, y) {
			return context.pages[page].items.filter(item => item.y === y && item.vector.y1 === item.vector.y2)
				.map(item => [item.x + item.vector.x1, item.x + item.vector.x2]);
		}

		function processFirstRow() {
			processor.beginRow(0, writer);
			context.moveDown(20);
			processor.endRow(0, writer, []);
			// the line below the first row is 1pt wide and ends at the current position
			return context.y - 0.5;
		}

		it('should draw the line from the row above only when the next row starts on the next page', function () {
			var lineY = processFirstRow();

			processor.beginRow(1, writer);
			var prevY = context.y;
			context.page = 1;
			context.y = 40;
			context.moveDown(20);
			processor.endRow(1, writer, [{ prevPage: 0, prevY: prevY, y: 40 }]);

			assert.deepStrictEqual(horizontalLinesOnPage(0, lineY), [[0, 50]]);
			// the top border of the moved row is drawn on the next page
			assert.deepStrictEqual(horizontalLinesOnPage(1, 40.5), [[0, 50], [50, 100]]);
		});

		it('should draw the line from both rows when the next row starts on the same page', function () {
			var lineY = processFirstRow();

			processor.beginRow(1, writer);
			context.moveDown(20);
			processor.endRow(1, writer, []);

			assert.deepStrictEqual(horizontalLinesOnPage(0, lineY), [[0, 50], [50, 100]]);
		});

		it('should draw the line from the row above only when an unbreakable row moves to the next column', function () {
			processor.tableNode.table.dontBreakRows = true;
			writer.transactionLevel = 1;
			var lineY = processFirstRow();

			processor.beginRow(1, writer);
			context.moveDown(20);
			// a row span that starts below the line does not hide it
			processor.rowSpanData[0].rowSpan = 2;
			writer.commitUnbreakableBlock = function () {
				// the block of the row does not fit and moves to the next column
				context.x = 200;
				context.y = 40;
				this.transactionLevel--;
				return false;
			};
			processor.endRow(1, writer, []);

			assert.deepStrictEqual(horizontalLinesOnPage(0, lineY), [[0, 50]]);
		});

		[{ headerRows: 0 }, { headerRows: 1 }].forEach(function (options) {
			it('should not draw a line on the page when the block of the row above did not fit, ' + JSON.stringify(options), function () {
				processor.tableNode.table.dontBreakRows = !options.headerRows;
				processor.headerRows = options.headerRows;
				processor.rowsWithoutPageBreak = options.headerRows * 2;
				processor.tableNode.table.body.push([{ text: 'C1' }, { text: 'C2' }]);
				writer.transactionLevel = 1;
				writer.currentBlockToRepeatable = () => ({});
				writer.pushToRepeatables = () => { };
				writer.commitUnbreakableBlock = function () {
					context.pages[0].items = [];
					this.transactionLevel--;
					return true;
				};
				processFirstRow();
				if (options.headerRows) {
					processor.beginRow(1, writer);
					processor.endRow(1, writer, []);
				}

				context.page = 1;
				processor.beginRow(options.headerRows + 1, writer);

				assert.deepStrictEqual(context.pages[0].items, []);
			});
		});
	});

	describe('header with nested table (issue #199)', function () {
		it('should not remove the repeatable of the outer table when nested table ends', function () {

			var fakeTableNode = function () {
				return {
					table: {
						// since extendTableWidths is not called from out tests
						// we can't use the doc-definition syntax for widths
						// so instead of '*' we
						widths: [{ width: '*' }]
					},
					_offsets: {
						total: 56472
					},
					_layout: {
						paddingLeft: function () { },
						paddingRight: function () { },
						paddingBottom: function () { },
						paddingTop: function () { },
						vLineWidth: function () { },
						hLineWidth: function () { },
						fillColor: function () { },
						fillOpacity: function () { }
					}
				};
			};

			var header = {};

			var nestedTableNode = fakeTableNode();
			nestedTableNode.table.body = [[{ text: 'nested table cell' }]];

			var tableNode = fakeTableNode();
			tableNode.table.body = [
				[{ text: 'Header' }],
				[nestedTableNode]
			];
			tableNode.table.headerRows = 1;

			var fakeWriter = {
				context: function () {
					return {
						availableWidth: 56473,
						moveDown: function () { },
						getCurrentPage: function () {
							return { items: [] };
						}
					};
				},
				repeatables: [],
				removeListener: function () { },
				addVector: function () { },
				popFromRepeatables: vi.fn(),
				pushToRepeatables: function (repeatable) {
					assert.equal(repeatable, header);
				},
				beginUnbreakableBlock: function () { },
				currentBlockToRepeatable: function () {
					return header;
				},
				commitUnbreakableBlock: function () { }
			};

			var pageBreaks = [];
			var tableProcessor = new TableProcessor(tableNode);
			tableProcessor.beginTable(fakeWriter);
			tableProcessor.endRow(0, fakeWriter, pageBreaks);

			var nestedTableProcessor = new TableProcessor(nestedTableNode);
			nestedTableProcessor.beginTable(fakeWriter);
			nestedTableProcessor.endRow(0, fakeWriter, pageBreaks);
			nestedTableProcessor.endTable(fakeWriter);
			assert.equal(fakeWriter.popFromRepeatables.mock.calls.length, 0);

			tableProcessor.endTable(fakeWriter);
			assert.equal(fakeWriter.popFromRepeatables.mock.calls.length, 1);
		});
	});

	describe('headerRows and keepWithHeaderRows (issue #2754)', function () {
		var fakeWriter = {
			context: function () {
				return {
					availableWidth: 56473,
				};
			},
			beginUnbreakableBlock: function () { },
		};

		const inputTable = {
			table: {
				widths: [{ width: 20 }, { width: 20 }],
				body: [['a', 'b'], ['c', 'd'], ['e', 'f']]
			},
			_offsets: {
				total: 9
			},
			_layout: {
				paddingLeft: function () { },
				paddingRight: function () { },
				paddingBottom: function () { },
				paddingTop: function () { },
				vLineWidth: function () { },
				hLineWidth: function () { },
				fillColor: function () { },
				fillOpacity: function () { }
			}
		};

		it('should ignore wrong values for headerRows - 1', function () {
			inputTable.table.headerRows = '2';
			inputTable.table.keepWithHeaderRows = 2;

			var tableProcessor = new TableProcessor(inputTable);
			tableProcessor.drawHorizontalLine = function () { };
			tableProcessor.beginTable(fakeWriter);
			assert.equal(tableProcessor.headerRows, 0);
			assert.equal(tableProcessor.rowsWithoutPageBreak, 0);
		});

		it('should ignore wrong values for headerRows - 2', function () {
			inputTable.table.headerRows = -5;
			inputTable.table.keepWithHeaderRows = 2;

			var tableProcessor = new TableProcessor(inputTable);
			tableProcessor.drawHorizontalLine = function () { };
			tableProcessor.beginTable(fakeWriter);
			assert.equal(tableProcessor.headerRows, 0);
			assert.equal(tableProcessor.rowsWithoutPageBreak, 0);
		});


		it('should ignore wrong values for headerRows - 3', function () {
			inputTable.table.headerRows = 2.5;
			inputTable.table.keepWithHeaderRows = 2;

			var tableProcessor = new TableProcessor(inputTable);
			tableProcessor.drawHorizontalLine = function () { };
			tableProcessor.beginTable(fakeWriter);
			assert.equal(tableProcessor.headerRows, 0);
			assert.equal(tableProcessor.rowsWithoutPageBreak, 0);
		});

		it('should ignore keepWithHeaderRows if headerRows is not bigger than 0', function () {
			inputTable.table.headerRows = 0;
			inputTable.table.keepWithHeaderRows = 2;

			var tableProcessor = new TableProcessor(inputTable);
			tableProcessor.drawHorizontalLine = function () { };
			tableProcessor.beginTable(fakeWriter);
			assert.equal(tableProcessor.headerRows, 0);
			assert.equal(tableProcessor.rowsWithoutPageBreak, 0);
		});

		it('should ignore wrong values for keepWithHeaderRows - 1', function () {
			inputTable.table.headerRows = 1;
			inputTable.table.keepWithHeaderRows = 1.5;

			var tableProcessor = new TableProcessor(inputTable);
			tableProcessor.drawHorizontalLine = function () { };
			tableProcessor.beginTable(fakeWriter);
			assert.equal(tableProcessor.headerRows, 1);
			assert.equal(tableProcessor.rowsWithoutPageBreak, 1);
		});

		it('should ignore wrong values for keepWithHeaderRows - 2', function () {
			inputTable.table.headerRows = 2;
			inputTable.table.keepWithHeaderRows = '1.5';

			var tableProcessor = new TableProcessor(inputTable);
			tableProcessor.drawHorizontalLine = function () { };
			tableProcessor.beginTable(fakeWriter);
			assert.equal(tableProcessor.headerRows, 2);
			assert.equal(tableProcessor.rowsWithoutPageBreak, 2);
		});

		it('should sum up headerRows and keepWithHeaderRows - 1', function () {
			inputTable.table.headerRows = 1;
			inputTable.table.keepWithHeaderRows = 2;

			var tableProcessor = new TableProcessor(inputTable);
			tableProcessor.drawHorizontalLine = function () { };
			tableProcessor.beginTable(fakeWriter);
			assert.equal(tableProcessor.rowsWithoutPageBreak, 3);
			assert.equal(tableProcessor.headerRows, 1);
		});

		it('should sum up headerRows and keepWithHeaderRows - 2', function () {
			inputTable.table.headerRows = 1;
			inputTable.table.keepWithHeaderRows = 0;

			var tableProcessor = new TableProcessor(inputTable);
			tableProcessor.drawHorizontalLine = function () { };
			tableProcessor.beginTable(fakeWriter);
			assert.equal(tableProcessor.rowsWithoutPageBreak, 1);
			assert.equal(tableProcessor.headerRows, 1);
		});

		it('should throw exception when headerRows > table rows', function () {
			inputTable.table.headerRows = 5;
			inputTable.table.keepWithHeaderRows = 0;

			var tableProcessor = new TableProcessor(inputTable);
			tableProcessor.drawHorizontalLine = function () { };
			assert.throws(() => tableProcessor.beginTable(fakeWriter), /Too few rows in the table/);
		});
	});
});
