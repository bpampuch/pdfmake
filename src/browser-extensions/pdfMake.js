const pdfmake = require('./index').default;

if (typeof globalThis.pdfMake === 'undefined') {
	globalThis.pdfMake = pdfmake;
}

module.exports = pdfmake;
