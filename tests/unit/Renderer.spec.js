import assert from 'node:assert';
import Renderer from '../../src/Renderer.js';
import TextInlines from '../../src/TextInlines.js';
import StyleContextStack from '../../src/StyleContextStack.js';
import Line from '../../src/Line.js';
import LayoutBuilder from '../../src/LayoutBuilder.js';

describe('Renderer', function () {
	var pdfDocument, renderer;

	beforeEach(function () {
		pdfDocument = {};
		[
			'lineWidth', 'dash', 'undash', 'lineJoin', 'lineCap', 'moveTo', 'lineTo',
			'rect', 'roundedRect', 'path', 'closePath', 'fillColor', 'strokeColor',
			'fill', 'stroke', 'fillAndStroke', 'save', 'restore', 'addContent', 'clip',
			'opacity', 'fontSize', 'text', 'translate'
		].forEach(function (method) {
			pdfDocument[method] = vi.fn().mockReturnThis();
		});
		pdfDocument.providePattern = () => null;
		pdfDocument.resolveColor = (color, fallback) => color || fallback;
		pdfDocument.provideFont = () => ({
			widthOfString: (text, size) => text.length * size,
			lineHeight: size => size,
			ascender: 800
		});
		renderer = new Renderer(pdfDocument);
	});

	describe('renderVector', function () {
		it('should keep path translation active through filling and stroking and then restore it', function () {
			renderer.renderVector({ type: 'path', d: 'M 0 0 L 30 0 L 30 40 Z', x: 15, y: 25, color: 'red', lineColor: 'blue' });
			expect(pdfDocument.translate).toHaveBeenCalledExactlyOnceWith(15, 25);
			expect(pdfDocument.save).toHaveBeenCalledBefore(pdfDocument.translate);
			expect(pdfDocument.translate).toHaveBeenCalledBefore(pdfDocument.path);
			expect(pdfDocument.path).toHaveBeenCalledBefore(pdfDocument.fillAndStroke);
			expect(pdfDocument.fillAndStroke).toHaveBeenCalledBefore(pdfDocument.restore);
			expect(pdfDocument.save).toHaveBeenCalledTimes(1);
			expect(pdfDocument.restore).toHaveBeenCalledTimes(1);
		});

		[
			{ name: 'lines', vector: { type: 'line', x1: 1, y1: 2, x2: 30, y2: 40 }, calls: [['moveTo', [1, 2]], ['lineTo', [30, 40]]] },
			{ name: 'paths', vector: { type: 'path', d: 'M 1 2 L 30 40' }, calls: [['path', ['M 1 2 L 30 40']]] },
			{ name: 'rectangles', vector: { type: 'rect', x: 1, y: 2, w: 30, h: 40 }, calls: [['rect', [1, 2, 30, 40]]] },
			{ name: 'rounded rectangles', vector: { type: 'rect', x: 1, y: 2, w: 30, h: 40, r: 5 }, calls: [['roundedRect', [1, 2, 30, 40, 5]]] }
		].forEach(function (testCase) {
			it('should render vector ' + testCase.name, function () {
				renderer.renderVector(testCase.vector);
				testCase.calls.forEach(function (call) {
					expect(pdfDocument[call[0]]).toHaveBeenCalledExactlyOnceWith(...call[1]);
				});
				expect(pdfDocument.stroke).toHaveBeenCalledTimes(1);
			});
		});

		it('should close polygons after drawing every edge', function () {
			renderer.renderVector({ type: 'polyline', points: [{ x: 1, y: 2 }, { x: 30, y: 2 }, { x: 15, y: 40 }], closePath: true });
			expect(pdfDocument.moveTo).toHaveBeenCalledExactlyOnceWith(1, 2);
			assert.deepEqual(pdfDocument.lineTo.mock.calls, [[30, 2], [15, 40]]);
			expect(pdfDocument.closePath).toHaveBeenCalledTimes(1);
			expect(pdfDocument.moveTo).toHaveBeenCalledBefore(pdfDocument.lineTo);
			expect(pdfDocument.lineTo).toHaveBeenCalledBefore(pdfDocument.closePath);
			expect(pdfDocument.closePath).toHaveBeenCalledBefore(pdfDocument.stroke);
		});

		it('should apply dash settings and reset them for the next solid line', function () {
			renderer.renderVector({ type: 'line', x1: 0, y1: 0, x2: 30, y2: 0, dash: { length: 4, space: 2, phase: 1 } });
			expect(pdfDocument.dash).toHaveBeenCalledExactlyOnceWith(4, { space: 2, phase: 1 });
			renderer.renderVector({ type: 'line', x1: 0, y1: 5, x2: 30, y2: 5 });
			expect(pdfDocument.undash).toHaveBeenCalledTimes(1);
		});

		['miter', 'round', 'bevel'].forEach(function (join) {
			it('should support the ' + join + ' line join style', function () {
				renderer.renderVector({ type: 'polyline', points: [{ x: 0, y: 0 }, { x: 10, y: 20 }], lineJoin: join });
				expect(pdfDocument.lineJoin).toHaveBeenCalledExactlyOnceWith(join);
			});
		});

		it('should apply fill and stroke colors, opacity and line width', function () {
			renderer.renderVector({ type: 'rect', x: 0, y: 0, w: 30, h: 40, color: 'red', lineColor: 'blue', fillOpacity: 0.5, strokeOpacity: 0.75, lineWidth: 2 });
			expect(pdfDocument.fillColor).toHaveBeenCalledExactlyOnceWith('red', 0.5);
			expect(pdfDocument.strokeColor).toHaveBeenCalledExactlyOnceWith('blue', 0.75);
			expect(pdfDocument.lineWidth).toHaveBeenCalledExactlyOnceWith(2);
			expect(pdfDocument.fillAndStroke).toHaveBeenCalledTimes(1);
			expect(pdfDocument.fill).not.toHaveBeenCalled();
			expect(pdfDocument.stroke).not.toHaveBeenCalled();
		});
	});

	it('should save and restore the graphics state around a clipping rectangle', function () {
		renderer.beginClip({ x: 10, y: 20, width: 30, height: 40 });
		renderer.endClip();
		expect(pdfDocument.addContent).toHaveBeenCalledExactlyOnceWith('10 20 30 40 re');
		expect(pdfDocument.save).toHaveBeenCalledBefore(pdfDocument.addContent);
		expect(pdfDocument.addContent).toHaveBeenCalledBefore(pdfDocument.clip);
		expect(pdfDocument.clip).toHaveBeenCalledBefore(pdfDocument.restore);
	});

	it('should resolve forward page and text references and link them to their destination', function () {
		var builder = new LayoutBuilder({ width: 400, height: 800 }, { left: 40, right: 40, top: 40, bottom: 40 });
		var pages = builder.layoutDocument([
			{ pageReference: 'target' },
			{ textReference: 'target' },
			{ text: 'target text', id: 'target', pageBreak: 'before' }
		], pdfDocument, {}, { fontSize: 12 });
		assert.equal(pages.length, 2);
		pages[0].items.forEach(item => renderer.renderLine(item.item, item.item.x, item.item.y));
		assert.equal(pdfDocument.text.mock.calls[0][0], '2');
		assert.equal(pdfDocument.text.mock.calls.slice(1).map(args => args[0]).join(''), 'target text');
		pdfDocument.text.mock.calls.forEach(function (args) {
			assert.equal(args[3].goTo, 'target');
		});
		renderer.renderLine(pages[1].items[0].item, 40, 40);
		assert.equal(pdfDocument.text.mock.calls[3][3].destination, 'target');
	});

	[false, true].forEach(function (useTable) {
		it('should render the TOC page of a heading moved with an image in ' + (useTable ? 'an unbreakable row' : 'an unbreakable stack') + ' (#1288)', function () {
			pdfDocument.provideImage = () => ({ width: 100, height: 100 });
			var builder = new LayoutBuilder({ width: 400, height: 800 }, { left: 40, right: 40, top: 40, bottom: 40 });
			var heading = { text: 'Image heading', tocItem: true };
			var group = [heading, { image: 'test.jpg', width: 80, height: 80 }];
			var block = useTable ? {
				table: { dontBreakRows: true, body: [[group]] }
			} : { unbreakable: true, stack: group };
			var pages = builder.layoutDocument([
				{ toc: {} }, { text: 'Filler', margin: [0, 650, 0, 0] }, block
			], pdfDocument, {}, { fontSize: 12 });

			assert.equal(pages.length, 2);
			assert.ok(pages[1].items.some(item => item.type === 'line' && item.item._node === heading));
			assert.ok(pages[1].items.some(item => item.type === 'image'));
			var tocLine = pages[0].items.find(item => item.type === 'line' && item.item._pageNodeRef === heading).item;
			renderer.renderLine(tocLine, tocLine.x, tocLine.y);
			assert.equal(pdfDocument.text.mock.calls[0][0], '2');
		});
	});

	['sub', 'sup'].forEach(function (position) {
		it('should reduce font size and shift the baseline for ' + (position === 'sub' ? 'subscript' : 'superscript'), function () {
			var inlines = new TextInlines(pdfDocument).buildInlines([
				{ text: 'x' }, { text: '2', [position]: true }
			], new StyleContextStack({}, { fontSize: 20 })).items;
			var line = new Line(100);
			inlines.forEach(inline => line.addInline(inline));
			renderer.renderLine(line, 10, 50);
			assert.equal(inlines[1].fontSize, 20 * 0.58);
			assert.equal(pdfDocument.text.mock.calls[1][0], '2');
			assert.equal(pdfDocument.text.mock.calls[1][1], 30);
			var baselineY = 50 + (20 - inlines[1].fontSize) * 0.8;
			var shift = inlines[1].fontSize * (position === 'sub' ? 0.35 : -0.75);
			assert.ok(Math.abs(pdfDocument.text.mock.calls[1][2] - (baselineY + shift)) < 1e-10);
		});
	});
});
