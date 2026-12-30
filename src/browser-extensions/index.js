import pdfmakeBase from '../base.js';
import OutputDocumentBrowser from './OutputDocumentBrowser.js';
import fs from 'fs';
import { registerStdFonts } from 'pdfkit';

let defaultClientFonts = {
	Roboto: {
		normal: 'Roboto-Regular.ttf',
		bold: 'Roboto-Medium.ttf',
		italics: 'Roboto-Italic.ttf',
		bolditalics: 'Roboto-MediumItalic.ttf'
	}
};

class pdfmake extends pdfmakeBase {
	constructor() {
		super();
		this.fonts = defaultClientFonts;
	}

	addFontContainer(fontContainer) {
		if (fontContainer.standardFonts) {
			registerStdFonts(...fontContainer.standardFonts);
		}
		if (fontContainer.vfs) {
			this.addVirtualFileSystem(fontContainer.vfs);
		}
		this.addFonts(fontContainer.fonts);
	}

	addVirtualFileSystem(vfs) {
		if (vfs === null || vfs === undefined) {
			throw new Error("Parameter 'vfs' is required.");
		}

		for (const filename of Object.keys(vfs)) {
			const file = vfs[filename];
			let data;
			let encoding;
			if (typeof file === 'object') {
				data = file.data;
				encoding = file.encoding || 'base64';
			} else {
				data = file;
				encoding = 'base64';
			}
			fs.writeFileSync(filename, data, encoding);
		}
	}

	_transformToDocument(doc) {
		return new OutputDocumentBrowser(doc);
	}
}

export default new pdfmake();
