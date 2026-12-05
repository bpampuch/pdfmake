import assert from 'node:assert';
import pdfmakeInstance from '../../src/pdfmake.js';

describe('Integration test: external links', function () {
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
