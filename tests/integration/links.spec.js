import assert from 'node:assert';
import pdfmakeInstance from '../../src/pdfmake.js';

describe('Integration test: external links', function () {
	it('covers each line of a multi-word link with one annotation', async function () {
		var pdfmake = new pdfmakeInstance.constructor();
		pdfmake.addFonts({ Roboto: { normal: 'fonts/Roboto/Roboto-Regular.ttf' } });
		pdfmake.setLocalAccessPolicy(() => true);
		pdfmake.setUrlAccessPolicy(() => false);

		var link = 'https://example.com/';
		var content = [
			{ text: 'Some text with words', link },
			{ text: 'Some text\nwith words', link },
			{ text: 'Some text with words', link, noWrap: true }
		];
		var pdf = (await pdfmake.createPdf({ content }).getBuffer()).toString('latin1');
		var rects = Array.from(pdf.matchAll(/\/Rect \[([^\]]+)\]/g), match => match[1].split(' ').map(Number));

		assert.strictEqual(rects.length, 4);
		// The first link should span the same width as its unsplit noWrap counterpart.
		assert.strictEqual(rects[0][0], rects[3][0]);
		assert.strictEqual(rects[0][2], rects[3][2]);
		assert.ok(rects[1][1] > rects[2][1]);
	});

	it('keeps separate links across unrelated text, different targets and shifted baselines', async function () {
		var pdfmake = new pdfmakeInstance.constructor();
		pdfmake.addFonts({ Roboto: { normal: 'fonts/Roboto/Roboto-Regular.ttf' } });
		pdfmake.setLocalAccessPolicy(() => true);
		pdfmake.setUrlAccessPolicy(() => false);

		var link = 'https://example.com/';
		var other = 'https://example.org/';
		var text = [
			{ text: 'one', link }, ' gap ', { text: 'two', link },
			{ text: 'three', link: other }, { text: 'four', link: other, sup: true }
		];
		var pdf = (await pdfmake.createPdf({ content: [{ text }] }).getBuffer()).toString('latin1');
		var targets = Array.from(pdf.matchAll(/\/URI \(([^)]*)\)/g), match => match[1]);
		assert.deepStrictEqual(targets, [link, link, other, other]);
	});

	it('normalizes absolute links and percent-encodes relative links while preserving existing escapes', async function () {
		var pdfmake = new pdfmakeInstance.constructor();
		pdfmake.addFonts({ Roboto: { normal: 'fonts/Roboto/Roboto-Regular.ttf' } });
		pdfmake.setLocalAccessPolicy(() => true);
		pdfmake.setUrlAccessPolicy(() => false);

		var link = 'https://č.example.com/ΕΛΛΗΝΙΚΑ%20?search=č+字#😀';
		var expected = 'https://xn--bea.example.com/%CE%95%CE%9B%CE%9B%CE%97%CE%9D%CE%99%CE%9A%CE%91%20?search=%C4%8D+%E5%AD%97#%F0%9F%98%80';
		var definition = {
			content: [
				{ text: 'Κείμενο', link },
				{ image: 'examples/images/sampleImage.jpg', width: 20, link },
				{ svg: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20"/></svg>', link },
				{ text: 'ASCII', link: 'https://example.com' },
				{ text: 'Relative', link: '/α%20.pdf#😀' }
			]
		};

		var pdf = (await pdfmake.createPdf(definition).getBuffer()).toString('latin1');
		var targets = Array.from(pdf.matchAll(/\/URI \(([^)]*)\)/g), match => match[1]);
		assert.deepStrictEqual(targets, [expected, expected, expected, 'https://example.com/', '/%CE%B1%20.pdf#%F0%9F%98%80']);
	});
});
