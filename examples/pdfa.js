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


var docDefinition = {
	version: '1.5', // PDF version
	subset: 'PDF/A-3a', // Subset types: // PDF/A-1, PDF/A-1a, PDF/A-1b, PDF/A-2, PDF/A-2a, PDF/A-2b, PDF/A-3, PDF/A-3a, PDF/A-3b, PDF/UA
	tagged: true, // Mark document as Tagged PDF
	displayTitle: true, // Display of document title in window title
	info: {
		title: 'Awesome PDF document from pdfmake'
	},
	content: [
		'PDF/A document for archive'
	]
};

var now = new Date();

var pdf = pdfmake.createPdf(docDefinition);
pdf.write('pdfs/pdfa.pdf').then(() => {
	console.log(new Date() - now);
}, err => {
	console.error(err);
});
