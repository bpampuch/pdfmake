import assert from 'node:assert';
import DocPreprocessor from '../../src/DocPreprocessor.js';
import DocMeasure from '../../src/DocMeasure.js';

var sampleTestProvider = {
	provideFont: function (familyName, bold, italics) {
		return {
			widthOfString: function (text, size) {
				return text.length * size * (bold ? 1.5 : 1) * (italics ? 1.1 : 1);
			},
			lineHeight: function (size) {
				return size;
			}
		};
	}
};

var emptyTableLayout = {
	hLineWidth: function (i) { // eslint-disable-line no-unused-vars
		return 0;
	},
	vLineWidth: function (i) { // eslint-disable-line no-unused-vars
		return 0;
	},
	hLineColor: function (i) { // eslint-disable-line no-unused-vars
		return 'black';
	},
	vLineColor: function (i) { // eslint-disable-line no-unused-vars
		return 'black';
	},
	hLineStyle: function (i, node) { // eslint-disable-line no-unused-vars
		return null;
	},
	vLineStyle: function (i, node) { // eslint-disable-line no-unused-vars
		return null;
	},
	paddingLeft: function (i) { // eslint-disable-line no-unused-vars
		return 0;
	},
	paddingRight: function (i) { // eslint-disable-line no-unused-vars
		return 0;
	},
	paddingTop: function (i) { // eslint-disable-line no-unused-vars
		return 0;
	},
	paddingBottom: function (i) { // eslint-disable-line no-unused-vars
		return 0;
	}
};

var docMeasure = new DocMeasure(sampleTestProvider);
var docPreprocessor = new DocPreprocessor();

describe('DocMeasure', function () {
	describe('measureLeaf', function () {
		it('should call textInlines.buildInlines and set _inlines, _minWidth, _maxWidth and return node', function () {
			var dm = new DocMeasure(sampleTestProvider);
			var called = false;
			var node = { text: 'abc' };

			dm.textInlines = {
				buildInlines: function () {
					called = true;
					return { items: ['abc'], minWidth: 1, maxWidth: 10 };
				}
			};

			docPreprocessor.preprocessText(node);
			var result = dm.measureLeaf(node);
			assert.ok(called);
			assert.ok(node._inlines);
			assert.ok(node._minWidth);
			assert.ok(node._maxWidth);

			assert.equal(node._inlines.length, 1);
			assert.equal(node._minWidth, 1);
			assert.equal(node._maxWidth, 10);

			assert.equal(node, result);
		});
	});

	describe('measureColumns', function () {
		it('should extend document-definition-object if text columns are used', function () {
			var node = { columns: ['asdasd', 'bbbb'] };
			docPreprocessor.preprocessColumns(node);
			var result = docMeasure.measureColumns(node);

			assert.ok(result.columns[0]._minWidth);
			assert.ok(result.columns[0]._maxWidth);
		});

		it('should calculate _minWidth and _maxWidth of all columns', function () {
			var node = { columns: ['this is a test', 'another one'] };
			docPreprocessor.preprocessColumns(node);
			var result = docMeasure.measureColumns(node);

			assert.equal(result.columns[0]._minWidth, 4 * 12);
			assert.equal(result.columns[0]._maxWidth, 14 * 12);
			assert.equal(result.columns[1]._minWidth, 7 * 12);
			assert.equal(result.columns[1]._maxWidth, 11 * 12);
		});

		it('should set _minWidth and _maxWidth to the sum of inner min/max widths', function () {
			var node = { columns: [{ text: 'this is a test', width: 'auto' }, { text: 'another one', width: 'auto' }], columnGap: 0 };
			docPreprocessor.preprocessColumns(node);
			docMeasure.measureColumns(node);

			assert.equal(node._minWidth, 4 * 12 + 7 * 12);
			assert.equal(node._maxWidth, 14 * 12 + 11 * 12);
		});

		it('should set _minWidth and _maxWidth properly when star columns are defined', function () {
			var node = { columns: ['this is a test', 'another one'], columnGap: 0 };
			docPreprocessor.preprocessColumns(node);
			docMeasure.measureColumns(node);

			assert.equal(node._minWidth, 7 * 12 + 7 * 12);
			assert.equal(node._maxWidth, 14 * 12 + 14 * 12);
		});

	});

	describe('measureVerticalContainer', function () {
		it('should extend document-definition-object if text paragraphs are used', function () {
			var node = { stack: ['asdasd', 'bbbb'] };
			docPreprocessor.preprocessVerticalContainer(node);
			var result = docMeasure.measureVerticalContainer(node);

			assert.ok(result.stack[0]._minWidth);
			assert.ok(result.stack[0]._maxWidth);
		});

		it('should calculate _minWidth and _maxWidth of all elements', function () {
			var node = { stack: ['this is a test', 'another one'] };
			docPreprocessor.preprocessVerticalContainer(node);
			var result = docMeasure.measureVerticalContainer(node);

			assert.equal(result.stack[0]._minWidth, 4 * 12);
			assert.equal(result.stack[0]._maxWidth, 14 * 12);
			assert.equal(result.stack[1]._minWidth, 7 * 12);
			assert.equal(result.stack[1]._maxWidth, 11 * 12);
		});

		it('should set _minWidth and _maxWidth to the max of inner min/max widths', function () {
			var node = { stack: ['this is a test', 'another one'] };
			docPreprocessor.preprocessVerticalContainer(node);
			docMeasure.measureVerticalContainer(node);

			assert.equal(node._minWidth, 7 * 12);
			assert.equal(node._maxWidth, 14 * 12);
		});
	});

	describe('measureUnorderedList', function () {
		it('should extend document-definition-object if text items are used', function () {
			var node = { ul: ['asdasd', 'bbbb'] };
			docPreprocessor.preprocessList(node);
			var result = docMeasure.measureUnorderedList(node);

			assert.ok(result.ul[0]._minWidth);
			assert.ok(result.ul[0]._maxWidth);

			assert.ok(result._gapSize);
		});
	});

	describe('measureOrderedList', function () {
		it('should extend document-definition-object if text items are used', function () {
			var node = { ol: ['asdasd', 'bbbb'] };
			docPreprocessor.preprocessList(node);
			var result = docMeasure.measureOrderedList(node);

			assert.ok(result.ol[0]._minWidth);
			assert.ok(result.ol[0]._maxWidth);

			assert.ok(result._gapSize);
		});

		it('should not increase listMarker when list item is a nested list', function () {
			var node = { ol: ['parent item 1', { ol: ['nested item 1', 'nested item 2'] }, 'parent item 2'] };
			docPreprocessor.preprocessList(node);
			var result = docMeasure.measureOrderedList(node);

			assert.equal(result.ol[2].listMarker._inlines[0].text, '2. ');
		});

		it('should not count nested lists when calculating the start of a reversed list', function () {
			var node = { reversed: true, ol: ['parent item 1', { ol: ['nested item 1', 'nested item 2'] }, 'parent item 2'] };
			docPreprocessor.preprocessList(node);
			var result = docMeasure.measureOrderedList(node);

			assert.equal(result.start, 2);
			assert.equal(result.ol[0].listMarker._inlines[0].text, '2. ');
			assert.equal(result.ol[2].listMarker._inlines[0].text, '1. ');
		});

		it('should calculate _minWidth and _maxWidth of all elements', function () {
			var node = { ol: ['this is a test', 'another one'] };
			docPreprocessor.preprocessList(node);
			var result = docMeasure.measureOrderedList(node);

			assert.equal(result.ol[0]._minWidth, 4 * 12);
			assert.equal(result.ol[0]._maxWidth, 14 * 12);
			assert.equal(result.ol[1]._minWidth, 7 * 12);
			assert.equal(result.ol[1]._maxWidth, 11 * 12);
		});

		it('should set _minWidth and _maxWidth to the max of inner min/max widths + gapSize', function () {
			var node = { ol: ['this is a test', 'another one'] };
			docPreprocessor.preprocessList(node);
			var result = docMeasure.measureOrderedList(node);

			assert.ok(node, result);
			assert.ok(node._gapSize.width > 0);
			assert.equal(node._minWidth, 7 * 12 + node._gapSize.width);
			assert.equal(node._maxWidth, 14 * 12 + node._gapSize.width);
		});
	});

	describe('measureTable', function () {
		var tableNode;

		beforeEach(function () {
			tableNode = {
				table: {
					headerLines: 1,
					widths: ['*', 150, 'auto', 'auto'],
					body:
						[
							['Header 1', 'H2', 'Header\nwith\nlines', { text: 'last', fontSize: 20 }],
							['Column 1', 'Column 2', 'Column 3', 'Column 4'],
							['A text in the first column', 'Text in the second one', 'Other things go here', 'or here']
						]
				},
				layout: {
					vLineWidth: function () {
						return 0;
					},
					hLineWidth: function () {
						return 0;
					},
					paddingLeft: function () {
						return 0;
					},
					paddingRight: function () {
						return 0;
					}
				}
			};
		});

		it('should extend document-definition-object', function () {
			docPreprocessor.preprocessTable(tableNode);
			var result = docMeasure.measureTable(tableNode);

			assert.ok(result.table.body[0][0]._minWidth);
			assert.ok(result.table.body[0][0]._maxWidth);
			assert.ok(result.table.body[0][3]._minWidth);
			assert.ok(result.table.body[0][3]._maxWidth);
			assert.ok(result.table.widths[0]._maxWidth);
			assert.ok(result.table.widths[0]._minWidth);
			assert.ok(result.table.widths[0].width);
		});

		it('should not spoil widths if measureTable has been called before', function () {
			docPreprocessor.preprocessTable(tableNode);
			var result = docMeasure.measureTable(tableNode);
			result = docMeasure.measureTable(result);

			assert.ok(result.table.widths[0]._maxWidth);
			assert.ok(result.table.widths[0]._minWidth);
			assert.ok(result.table.widths[0].width);
			assert.equal(result.table.widths[0].width, '*');
		});

		it('should calculate _minWidth and _maxWidth for all columns', function () {
			docPreprocessor.preprocessTable(tableNode);
			var result = docMeasure.measureTable(tableNode);

			result.table.widths.forEach(function (width) {
				assert.ok(width._maxWidth);
				assert.ok(width._minWidth);
				assert.ok(width.width);
			});
		});

		it('should set _minWidth and _maxWidth of each column to min/max width or the largest cell', function () {
			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);

			assert.equal(tableNode.table.widths[0]._minWidth, 6 * 12);
			assert.equal(tableNode.table.widths[0]._maxWidth, 26 * 12);
		});

		it('should support single-width-definition and extend it to an array of widths', function () {
			var node = {
				table: {
					headerLines: 1,
					widths: 'auto',
					body:
						[
							['Header 1', 'H2', 'Header\nwith\nlines', { text: 'last', fontSize: 20 }],
							['Column 1', 'Column 2', 'Column 3', 'Column 4'],
							['A text in the first column', 'Text in the second one', 'Other things go here', 'or here']
						]
				}
			};

			docPreprocessor.preprocessTable(node);
			docMeasure.measureTable(node);

			assert.ok(node.table.widths instanceof Array);
			assert.equal(node.table.widths.length, 4);
			node.table.widths.forEach(function (w) {
				assert.equal(w.width, 'auto');
			});
		});

		it('should combine star, fixed and auto column widths when measuring a table', function () {
			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);

			// Star and auto columns use their measured widths; the fixed column uses 150.
			assert.equal(tableNode._minWidth, 72 + 150 + 72 + 80);
			assert.equal(tableNode._maxWidth, 312 + 150 + 240 + 96);
		});

		it('should support column spans', function () {
			tableNode.table.body.push([{ text: 'Column 1', colSpan: 2 }, {}, 'Column 3', 'Column 4']);

			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);
		});

		it('should mark cells directly following colSpan-cell with _span property and set min/maxWidth to 0', function () {
			tableNode.table.body.push([{ text: 'Col 1', colSpan: 3 }, {}, {}, 'Col 4']);
			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);

			var rows = tableNode.table.body.length;
			assert.ok(tableNode.table.body[rows - 1][1]._span !== undefined);
			assert.ok(tableNode.table.body[rows - 1][2]._span !== undefined);
			assert.ok(tableNode.table.body[rows - 1][3]._span === undefined);
			assert.equal(tableNode.table.body[rows - 1][1]._minWidth, 0);
			assert.equal(tableNode.table.body[rows - 1][1]._maxWidth, 0);
			assert.equal(tableNode.table.body[rows - 1][2]._minWidth, 0);
			assert.equal(tableNode.table.body[rows - 1][2]._maxWidth, 0);
		});

		it('spanning cells should not influence min/max column widths if their min/max widths are lower or equal', function () {
			tableNode.layout = emptyTableLayout;

			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);
			var col0min = tableNode.table.widths[0]._minWidth;
			var col0max = tableNode.table.widths[0]._maxWidth;
			var col1min = tableNode.table.widths[1]._minWidth;
			var col1max = tableNode.table.widths[1]._maxWidth;

			tableNode.table.body.push([{ text: 'Co1', colSpan: 2 }, {}, 'Column 3', 'Column 4']);
			tableNode.table.body.push([{ text: '123456789012', colSpan: 2 }, {}, 'Column 3', 'Column 4']);
			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);

			assert.equal(tableNode.table.widths[0]._minWidth, col0min);
			assert.equal(tableNode.table.widths[0]._maxWidth, col0max);
			assert.equal(tableNode.table.widths[1]._minWidth, col1min);
			assert.equal(tableNode.table.widths[1]._maxWidth, col1max);
		});

		it('spanning cells, having min-width larger than the sum of min-widths of the columns they span over, should update column min-widths equally', function () {
			tableNode.layout = emptyTableLayout;
			tableNode.table.widths = ['*', 'auto', 'auto', 'auto'];

			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);
			var col0min = tableNode.table.widths[0]._minWidth;
			var col1min = tableNode.table.widths[1]._minWidth;

			assert.equal(col0min, 6 * 12);
			assert.equal(col1min, 6 * 12);

			// make sure we know default values for

			tableNode.table.body.push([{ text: 'thisislongera', colSpan: 2 }, {}, 'Column 3', 'Column 4']);
			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);

			assert.ok(tableNode.table.widths[0]._minWidth > col0min);
			assert.ok(tableNode.table.widths[1]._minWidth > col1min);

			assert.equal(tableNode.table.widths[0]._minWidth, col1min + 1 * 12 / 2);
			assert.equal(tableNode.table.widths[1]._minWidth, col1min + 1 * 12 / 2);
		});

		it('spanning cells, having max-width larger than the sum of max-widths of the columns they span over, should update column max-widths equally', function () {
			tableNode.layout = emptyTableLayout;
			tableNode.table.widths = ['*', 'auto', 'auto', 'auto'];

			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);
			var col0max = tableNode.table.widths[0]._maxWidth;
			var col1max = tableNode.table.widths[1]._maxWidth;

			assert.equal(col0max, 26 * 12);
			assert.equal(col1max, 22 * 12);

			tableNode.table.body.push([{ text: '1234 6789 1234 6789 1234 6789 1234 6789 1234 6789', colSpan: 2 }, {}, 'Column 3', 'Column 4']);
			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);

			assert.equal(tableNode.table.widths[0]._maxWidth, col0max + 1 * 12 / 2);
			assert.equal(tableNode.table.widths[1]._maxWidth, col1max + 1 * 12 / 2);
		});

		['auto', '*', 150].forEach(function (width) {
			it('spanning cells over a fixed and a percentage column should update min-widths and max-widths of all columns equally, third column width=' + width, function () {
				tableNode.layout = emptyTableLayout;
				tableNode.table.widths = [150, '10%', width, 'auto'];

				// the longest word has 30 characters and the whole text 80, both are 12 characters more than the columns have
				tableNode.table.body.push([{ text: 'x'.repeat(30) + ' word'.repeat(10), colSpan: 3 }, {}, {}, 'Column 4']);
				docPreprocessor.preprocessTable(tableNode);
				docMeasure.measureTable(tableNode);

				var columns = tableNode.table.widths.slice(0, 3);
				assert.deepEqual(columns.map(column => column._minWidth), [6 + 4, 6 + 4, 6 + 4].map(length => length * 12));
				assert.deepEqual(columns.map(column => column._maxWidth), [26 + 4, 22 + 4, 20 + 4].map(length => length * 12));
			});
		});

		it('calculating widths (when colSpan are used) should take into account cell padding and borders', function () {
			// 5 + 3 + 4 == 12 --- the exact width of the overflowing letter in thisislongera
			// it means we have enough space and there's no need to change column widths
			tableNode.layout = {
				vLineWidth: function () {
					return 5;
				},
				paddingLeft: function () {
					return 3;
				},
				paddingRight: function () {
					return 4;
				}
			};

			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);
			var col0min = tableNode.table.widths[0]._minWidth;
			var col1min = tableNode.table.widths[1]._minWidth;

			assert.equal(col0min, 6 * 12);
			assert.equal(col1min, 6 * 12);

			tableNode.table.body.push([{ text: 'thisislongera', colSpan: 2 }, {}, 'Column 3', 'Column 4']);
			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);

			assert.equal(tableNode.table.widths[0]._minWidth, col0min);
			assert.equal(tableNode.table.widths[1]._minWidth, col1min);
		});

		it('should mark cells directly below rowSpan-cell with _span property and set min/maxWidth to 0', function () {
			tableNode.table.body.push([{ text: 'Col 1', rowSpan: 3 }, 'Col2', 'Col 3', 'Col 4']);
			tableNode.table.body.push([{}, 'Col2', 'Col 3', 'Col 4']);
			tableNode.table.body.push([{}, 'Col2', 'Col 3', 'Col 4']);
			tableNode.table.body.push(['Another', 'Col2', 'Col 3', 'Col 4']);
			docPreprocessor.preprocessTable(tableNode);
			docMeasure.measureTable(tableNode);

			var rows = tableNode.table.body.length;
			assert.ok(tableNode.table.body[rows - 3][0]._span !== undefined);
			assert.ok(tableNode.table.body[rows - 2][0]._span !== undefined);
			assert.ok(tableNode.table.body[rows - 1][0]._span === undefined);

			assert.equal(tableNode.table.body[rows - 3][0]._minWidth, 0);
			assert.equal(tableNode.table.body[rows - 3][0]._maxWidth, 0);
			assert.equal(tableNode.table.body[rows - 2][0]._minWidth, 0);
			assert.equal(tableNode.table.body[rows - 2][0]._maxWidth, 0);
			assert.ok(tableNode.table.body[rows - 1][0]._minWidth !== 0);
			assert.ok(tableNode.table.body[rows - 1][0]._maxWidth !== 0);
		});
	});

	describe('measureImage', function () {
		it('should measure images with invalid width', function () {
			var imageNode = {
				image: '...',
				width: 'auto',
			};
			docMeasure.measureImageWithDimensions(imageNode, { width: 42, height: 42 });

			assert.equal(imageNode._height, 42);
			assert.equal(imageNode._width, 42);
		});

		it('should measure images with invalid height', function () {
			var imageNode = {
				image: '...',
				height: 'auto',
			};
			docMeasure.measureImageWithDimensions(imageNode, { width: 42, height: 42 });

			assert.equal(imageNode._height, 42);
			assert.equal(imageNode._width, 42);
		});

		it('should scale height proportionally if only image width is provided', function () {
			var node = { width: 100 };
			docMeasure.measureImageWithDimensions(node, { width: 200, height: 80 });
			assert.equal(node._width, 100);
			assert.equal(node._height, 40);
			assert.equal(node._minWidth, 100);
			assert.equal(node._maxWidth, 100);
		});

		it('should stretch image if both width and height are specified', function () {
			var node = { width: 100, height: 30 };
			docMeasure.measureImageWithDimensions(node, { width: 200, height: 80 });
			assert.equal(node._width, 100);
			assert.equal(node._height, 30);
		});

		it('should scale images to fit within either dimension of a rectangle', function () {
			[{ width: 200, height: 80 }, { width: 80, height: 200 }].forEach(function (dimensions) {
				var node = { fit: [100, 60] };
				docMeasure.measureImageWithDimensions(node, dimensions);
				assert.ok(node._width <= 100);
				assert.ok(node._height <= 60);
				assert.ok(node._width === 100 || node._height === 60);
				assert.equal(node._width / node._height, dimensions.width / dimensions.height);
			});
		});

		it('should copy alignment from styleStack into image definition object', function () {
			var measure = new DocMeasure(sampleTestProvider);
			measure.styleStack.push({ alignment: 'right' });
			var node = {};
			measure.measureImageWithDimensions(node, { width: 20, height: 10 });
			assert.equal(node._alignment, 'right');
		});

		it('should support dataUri images', function () {
			var dataUri = 'data:image/png;base64,iVBORw0KGgo=';
			var provider = {
				images: {},
				provideImage: function (src) {
					assert.equal(src, dataUri);
					return { width: 20, height: 10 };
				}
			};
			var measure = new DocMeasure(provider);
			var node = { image: dataUri, width: 40 };
			assert.strictEqual(measure.measureImage(node), node);
			assert.equal(node.image, dataUri);
			assert.deepStrictEqual(provider.images, {});
			assert.equal(node._width, 40);
			assert.equal(node._height, 20);
		});
	});

	describe('measureDocument', function () {
		it('should treat margin in styling properties with higher priority', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { 'marginStyle': { margin: 10 } }, {});
			var node = { text: 'test', style: 'marginStyle', margin: [5, 5, 5, 5] };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [5, 5, 5, 5]);
		});

		it('should apply margins defined in the styles', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { 'topLevel': { margin: [123, 3, 5, 6] } }, {});
			var node = { text: 'test', style: 'topLevel' };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [123, 3, 5, 6]);
		});

		it('should apply marginLeft: 10, margin: 20', function () {
			docMeasure = new DocMeasure(sampleTestProvider, {}, {});
			var node = { text: 'test', marginLeft: 10, margin: 20 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [20, 20, 20, 20]);
		});

		it('should apply marginLeft: 10, margin: 0', function () {
			docMeasure = new DocMeasure(sampleTestProvider, {}, {});
			var node = { text: 'test', marginLeft: 10, margin: 0 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [0, 0, 0, 0]);
		});

		it('should apply margin: 20 from style - overridden with margin: 10', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { margin: { margin: 20 } }, {});
			var node = { text: 'test', style: 'margin', margin: 10 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [10, 10, 10, 10]);
		});

		it('should apply margin: 20 from style - marginLeft: 10, margin: 0', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { margin: { margin: 20 } }, {});
			var node = { text: 'test', style: 'margin', margin: 0 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [0, 0, 0, 0]);
		});

		it('should apply margin: 20 from style - overridden with marginLeft: 10', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { margin: { margin: 20 } }, {});
			var node = { text: 'test', style: 'margin', marginLeft: 10 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [10, 20, 20, 20]);
		});

		it('should apply margin: 20 from style - overridden with marginLeft: 0', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { margin: { margin: 20 } }, {});
			var node = { text: 'test', style: 'margin', marginLeft: 0 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [0, 20, 20, 20]);
		});

		it('should apply marginLeft: 20 from style - overridden with 10', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { marginLeft: { marginLeft: 20 } }, {});
			var node = { text: 'test', style: 'marginLeft', marginLeft: 10 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [10, 0, 0, 0]);
		});

		it('should apply marginLeft: 20 from style - overridden with 0', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { marginLeft: { marginLeft: 20 } }, {});
			var node = { text: 'test', style: 'marginLeft', marginLeft: 0 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [0, 0, 0, 0]);
		});

		it('should apply marginLeft: 20 from style - overridden with margin: 10', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { marginLeft: { marginLeft: 20 } }, {});
			var node = { text: 'test', style: 'marginLeft', margin: 10 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [10, 10, 10, 10]);
		});

		it('should apply marginLeft: 20 from style - overridden with margin: 0', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { marginLeft: { marginLeft: 20 } }, {});
			var node = { text: 'test', style: 'marginLeft', margin: 0 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [0, 0, 0, 0]);
		});

		it('should apply margin override from multiple styles', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { quote: { margin: [20, 0, 20, 0] }, small: { margin: [0, 0, 0, 5] } }, {});
			var node = { text: 'test', style: ['quote', 'small'] };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [0, 0, 0, 5]);
		});

		it('should apply sublevel styles not to parent', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { 'topLevel': { margin: [123, 3, 5, 6] }, 'subLevel': { margin: 5 } }, {});
			var node = { ul: ['one', 'two', { text: 'three', style: 'subLevel' }], style: 'topLevel' };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [123, 3, 5, 6]);
			assert.equal(result.ul[0]._margin, null);
			assert.equal(result.ul[1]._margin, null);
			assert.deepEqual(result.ul[2]._margin, [5, 5, 5, 5]);
		});

		it('should apply subsublevel styles not to parent', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { 'topLevel': { margin: [123, 3, 5, 6] }, 'subLevel': { margin: 5 }, 'subsubLevel': { margin: 25 } }, {});
			var node = { ul: ['one', 'two', { text: 'three', style: 'subLevel' }, { ol: [{ text: 'three A', style: 'subsubLevel' }] }], style: 'topLevel' };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [123, 3, 5, 6]);
			assert.equal(result.ul[0]._margin, null);
			assert.equal(result.ul[1]._margin, null);
			assert.deepEqual(result.ul[2]._margin, [5, 5, 5, 5]);
			assert.deepEqual(result.ul[3].ol[0]._margin, [25, 25, 25, 25]);
		});

		it('should process marginLeft property if defined', function () {
			var node = { text: 'some text', marginLeft: 5 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [5, 0, 0, 0]);
		});

		it('should process marginRight property if defined', function () {
			var node = { text: 'some text', marginRight: 5 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [0, 0, 5, 0]);
		});

		it('should process multiple single margin properties if defined', function () {
			var node = { text: 'some text', marginRight: 5, marginTop: 10, marginBottom: 2 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [0, 10, 5, 2]);
		});

		it('should treat margin property with higher priority than single margin properties', function () {
			var node = { text: 'some text', marginRight: 5, marginTop: 10, marginBottom: 2, margin: 12 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [12, 12, 12, 12]);
		});

		it('should combine all single margins defined in style dict ', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { 'style1': { marginLeft: 5 }, 'style2': { marginTop: 10 } }, {});
			var node = { text: 'some text', style: ['style1', 'style2'] };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [5, 10, 0, 0]);
		});

		it('should combine the single margin defined in style dict and the object itself', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { 'style1': { marginLeft: 5 } }, {});
			var node = { text: 'some text', style: ['style1'], marginRight: 15 };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [5, 0, 15, 0]);
		});

		it('should override only left margin if marginLeft is defined', function () {
			docMeasure = new DocMeasure(sampleTestProvider, { 'topLevel': { margin: [123, 3, 5, 6] }, 'subLevel': { marginLeft: 5 } }, {});
			var node = { ul: ['one', 'two', { text: 'three', style: 'subLevel' }], style: 'topLevel' };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [123, 3, 5, 6]);
			assert.deepEqual(result.ul[2]._margin, [5, 0, 0, 0]);
		});

		it('should process margin in extends styles', function () {
			docMeasure = new DocMeasure(sampleTestProvider, {
				header: {
					margin: [1, 1, 1, 1],
				},
				subheader: {
					marginLeft: 2,
					extends: 'header',
				}
			}, {});
			var node = { text: 'test', style: 'subheader' };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [2, 1, 1, 1]);
		});

		it('should process margin in multiple extends styles', function () {
			docMeasure = new DocMeasure(sampleTestProvider, {
				styleTop: {
					marginTop: 1,
				},
				styleBottom: {
					marginBottom: 2,
				},
				subheader: {
					marginLeft: 3,
					extends: ['styleTop', 'styleBottom'],
				}
			}, {});
			var node = { text: 'test', style: 'subheader' };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [3, 1, 0, 2]);
		});

		it('should process margin in multiple extends styles from styles 1', function () {
			docMeasure = new DocMeasure(sampleTestProvider, {
				marginLeft: {
					marginLeft: 50,
					color: 'red',
				},
				margin: {
					margin: [20, 20, 20, 20],
					color: 'green',
				},
				marginExtends1: {
					extends: ['margin', 'marginLeft']
				},
				marginExtends2: {
					extends: ['marginLeft', 'margin']
				},
				marginExtends3: {
					extends: ['marginExtends1', 'marginExtends2'],
				},
				marginExtends4: {
					extends: ['marginExtends2', 'marginExtends1'],
				},
			}, {});
			var node = { text: 'test', style: 'marginExtends3' };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [20, 20, 20, 20]);
		});

		it('should process margin in multiple extends styles from styles 2', function () {
			docMeasure = new DocMeasure(sampleTestProvider, {
				marginLeft: {
					marginLeft: 50,
					color: 'red',
				},
				margin: {
					margin: [20, 20, 20, 20],
					color: 'green',
				},
				marginExtends1: {
					extends: ['margin', 'marginLeft']
				},
				marginExtends2: {
					extends: ['marginLeft', 'margin']
				},
				marginExtends3: {
					extends: ['marginExtends1', 'marginExtends2'],
				},
				marginExtends4: {
					extends: ['marginExtends2', 'marginExtends1'],
				},
			}, {});
			var node = { text: 'test', style: 'marginExtends4' };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [50, 20, 20, 20]);
		});

		it('should process margin in multiple extends styles from styles 3', function () {
			docMeasure = new DocMeasure(sampleTestProvider, {
				marginLeft: {
					marginLeft: 50,
					color: 'red',
				},
				margin: {
					margin: [20, 20, 20, 20],
					color: 'green',
				},
				marginExtends1: {
					extends: ['margin', 'marginLeft']
				},
				marginExtends2: {
					extends: ['marginLeft', 'margin']
				},
				marginExtends3: {
					extends: ['marginExtends1', 'marginExtends2'],
				},
				marginExtends4: {
					extends: ['marginExtends2', 'marginExtends1'],
				},
			}, {});
			var node = { text: 'test', style: ['marginExtends1', 'marginExtends2'] };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [20, 20, 20, 20]);
		});

		it('should process margin in multiple extends styles from styles 4', function () {
			docMeasure = new DocMeasure(sampleTestProvider, {
				marginLeft: {
					marginLeft: 50,
					color: 'red',
				},
				margin: {
					margin: [20, 20, 20, 20],
					color: 'green',
				},
				marginExtends1: {
					extends: ['margin', 'marginLeft']
				},
				marginExtends2: {
					extends: ['marginLeft', 'margin']
				},
				marginExtends3: {
					extends: ['marginExtends1', 'marginExtends2'],
				},
				marginExtends4: {
					extends: ['marginExtends2', 'marginExtends1'],
				},
			}, {});
			var node = { text: 'test', style: ['marginExtends2', 'marginExtends1'] };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [50, 20, 20, 20]);
		});

		it('should process margin in extends styles with infinite loop 1', function () {
			docMeasure = new DocMeasure(sampleTestProvider, {
				header: {
					margin: [1, 1, 1, 1],
					extends: 'subheader',
				},
				subheader: {
					marginLeft: 2,
					extends: 'header',
				}
			}, {});
			var node = { text: 'test', style: 'subheader' };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [2, 1, 1, 1]);
		});

		it('should process margin in extends styles with infinite loop 2', function () {
			docMeasure = new DocMeasure(sampleTestProvider, {
				subheader: {
					marginLeft: 2,
					extends: 'subheader',
				}
			}, {});
			var node = { text: 'test', style: 'subheader' };
			docPreprocessor.preprocessDocument(node);
			var result = docMeasure.measureDocument(node);
			assert.deepEqual(result._margin, [2, 0, 0, 0]);
		});

	});
});
