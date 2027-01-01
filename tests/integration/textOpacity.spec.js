import assert from 'node:assert';
import integrationTestHelper from './integrationTestHelper.js';
import Renderer from '../../src/Renderer.js';

describe('Integration test: opacity of text backgrounds and decorations', function () {

	var testHelper = new integrationTestHelper();
	var image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

	// Returns the opacities used to paint shapes of the given color, in drawing order.
	function paintOpacities(content, color) {
		var pages = testHelper.renderPages('A6', { content: content });
		var doc = testHelper.pdfDocument;
		var state = { fillOpacity: 1, strokeOpacity: 1 };
		var stack = [];
		var result = [];

		function spy(name, callback) {
			var original = doc[name];
			vi.spyOn(doc, name).mockImplementation(function (...args) {
				callback(...args);
				return original.apply(this, args);
			});
		}

		spy('save', () => stack.push({ ...state }));
		spy('restore', () => {
			state = stack.pop();
		});
		spy('_doOpacity', (fillOpacity, strokeOpacity) => {
			state.fillOpacity = fillOpacity ?? state.fillOpacity;
			state.strokeOpacity = strokeOpacity ?? state.strokeOpacity;
		});
		spy('fillColor', value => {
			state.fillColor = value;
		});
		spy('fill', value => {
			if (value === undefined && state.fillColor === color) {
				result.push(state.fillOpacity);
			}
		});
		spy('stroke', value => {
			if (value === color) {
				result.push(state.strokeOpacity);
			}
		});

		try {
			new Renderer(doc).renderPages(pages);
		} finally {
			vi.restoreAllMocks();
		}
		return result;
	}

	var highlight = { text: 'highlight', background: 'red' };

	[
		{ name: 'faded text', content: [{ text: 'faded', opacity: 0.2 }, highlight] },
		{ name: 'a faded image', content: [{ image: image, width: 20, opacity: 0.2 }, highlight] },
		{ name: 'a faded vector', content: [{ canvas: [{ type: 'rect', x: 0, y: 0, w: 50, h: 20, color: 'blue', fillOpacity: 0.2 }] }, highlight] },
		{ name: 'a faded fill of its table cell', content: [{ table: { body: [[{ ...highlight, fillColor: 'blue', fillOpacity: 0.2 }]] } }] }
	].forEach(function (testCase) {
		it('draws a background fully opaque after ' + testCase.name, function () {
			assert.deepEqual(paintOpacities(testCase.content, 'red'), [1]);
		});
	});

	it('draws the same background for identical lines with opacity', function () {
		var line = { text: 'highlight', opacity: 0.2, background: 'red' };
		assert.deepEqual(paintOpacities([{ ...line }, { ...line }], 'red'), [1, 1]);
	});

	['solid', 'double', 'dashed', 'dotted', 'wavy'].forEach(function (decorationStyle) {
		it('draws a ' + decorationStyle + ' decoration with the opacity of its text when the line ends with faded text', function () {
			var decorated = { text: 'a', decoration: 'underline', decorationStyle: decorationStyle, decorationColor: 'red' };

			var opaque = paintOpacities([{ text: [decorated, { text: ' faded', opacity: 0.2 }] }], 'red');
			assert.ok(opaque.length > 0);
			assert.ok(opaque.every(opacity => opacity === 1), 'received ' + opaque);

			var faded = paintOpacities([{ text: [{ ...decorated, opacity: 0.2 }, { text: ' opaque' }] }], 'red');
			assert.ok(faded.length > 0);
			assert.ok(faded.every(opacity => opacity === 0.2), 'received ' + faded);
		});
	});

	it('splits a decoration shared by texts with different opacities', function () {
		var content = [{
			text: [
				{ text: 'opaque' },
				{ text: 'faded', opacity: 0.2 }
			],
			decoration: 'underline',
			decorationColor: 'red'
		}];
		assert.deepEqual(paintOpacities(content, 'red'), [1, 0.2]);
	});
});
