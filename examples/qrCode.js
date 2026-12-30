var pdfmake = require('pdfmake');

var Roboto = require('../fonts/Roboto');
pdfmake.addFonts(Roboto);

pdfmake.setUrlAccessPolicy((url) => {
	// this can be used to restrict allowed domains
	return url.startsWith('https://');
});

// eslint-disable-next-line no-unused-vars
pdfmake.setLocalAccessPolicy((path) => {
	// this can be used to restrict access to local file system
	return true;
});


var greeting = 'Can you see me';
var url = 'https://pdfmake.github.io/';
var longText = 'The amount of data that can be stored in the QR code symbol depends on the datatype (mode, or input character set), version (1, …, 40, indicating the overall dimensions of the symbol), and error correction level. The maximum storage capacities occur for 40-L symbols (version 40, error correction level L):';

function header(text) {
	return { text: text, margins: [0, 0, 0, 8] };
}

var docDefinition = {
	pageMargins: [10, 10, 10, 10],
	content: [
		header(greeting),
		{ qr: greeting },
		'\n',

		header('Colored QR'),
		{ qr: greeting, foreground: 'red', background: 'yellow' },
		'\n',

		header(url),
		{ qr: url },
		'\n',

		header('A very long text (' + longText.length + ' chars)'),
		{ qr: longText },
		'\n',

		header('same long text with fit = 100 and alignment = right'),
		{ qr: longText, fit: 150, alignment: 'right' },
		'\n',

		header('same long text with fit = 100 and padding = 1 modules in pixel'),
		{ qr: longText, fit: 150, padding: 1 },
	]
};

var now = new Date();

var pdf = pdfmake.createPdf(docDefinition);
pdf.write('pdfs/qrCode.pdf').then(() => {
	console.log(new Date() - now);
}, err => {
	console.error(err);
});
