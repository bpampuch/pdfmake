import pdfmakeBase from './base.js';
import OutputDocumentServer from './OutputDocumentServer.js';

class pdfmake extends pdfmakeBase {
	/**
	 * @param {(path: string) => boolean} callback
	 */
	setLocalAccessPolicy(callback) {
		if (callback !== undefined && typeof callback !== 'function') {
			throw new Error("Parameter 'callback' has an invalid type. Function or undefined expected.");
		}

		this.localAccessPolicy = callback;
	}

	_transformToDocument(doc) {
		return new OutputDocumentServer(doc);
	}
}

export default new pdfmake();
