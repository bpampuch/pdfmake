import OutputDocument from '../OutputDocument.js';

/**
 * @returns {Window}
 */
const openWindow = () => {
	// we have to open the window immediately and store the reference
	// otherwise popup blockers will stop us
	let win = window.open('', '_blank');
	if (win === null) {
		throw new Error('Open PDF in new window blocked by browser');
	}

	return win;
};

class OutputDocumentBrowser extends OutputDocument {

	/**
	 * @returns {Promise<Blob>}
	 */
	async getBlob() {
		const buffer = await this.getBuffer();
		return new Blob([buffer], { type: 'application/pdf' });
	}

	/**
	 * @param {string} filename
	 * @returns {Promise}
	 */
	async download(filename = 'file.pdf') {
		const blob = await this.getBlob();

		const link = document.createElement('a');
		const url = URL.createObjectURL(blob);
		link.href = url;
		link.download = filename || 'file.pdf';

		try {
			link.click();
		} finally {
			// give the browser time to start reading the download before releasing the URL
			setTimeout(() => URL.revokeObjectURL(url), 40000);
		}
	}

	/**
	 * @param {Window} win
	 * @returns {Promise}
	 */
	async open(win = null) {
		if (!win) {
			win = openWindow();
		}
		const blob = await this.getBlob();
		try {
			win.location.href = URL.createObjectURL(blob);
		} catch (e) {
			win.close();
			throw e;
		}
	}

	/**
	 * @param {Window} win
	 * @returns {Promise}
	 */
	async print(win = null) {
		const stream = await this.getStream();
		stream.setOpenActionAsPrint();
		await this.open(win);
	}
}

export default OutputDocumentBrowser;
