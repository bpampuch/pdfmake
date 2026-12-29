const normalizeFilename = filename => {
	if (filename.indexOf(import.meta.dirname) === 0) {
		filename = filename.substring(import.meta.dirname.length);
	}

	if (filename.indexOf('/') === 0) {
		filename = filename.substring(1);
	}

	return filename;
};

export class VirtualFileSystem {
	constructor(parent = null) {
		this.storage = {};
		this.parent = parent;
	}

	/**
	 * @param {string} filename
	 * @returns {boolean}
	 */
	existsSync(filename) {
		if (typeof filename !== 'string') {
			return false;
		}

		if (this.parent && this.parent.existsSync(filename)) {
			return true;
		}

		const normalizedFilename = normalizeFilename(filename);
		// Only own properties are files; inherited ones ('toString', 'constructor', ...) are not
		return Object.prototype.hasOwnProperty.call(this.storage, normalizedFilename);
	}

	/**
	 * @param {string} filename
	 * @param {?string|?object} options
	 * @returns {string|Buffer}
	 */
	readFileSync(filename, options) {
		if (this.parent && this.parent.existsSync(filename)) {
			return this.parent.readFileSync(filename, options);
		}

		const normalizedFilename = normalizeFilename(filename);
		const encoding = typeof options === 'object' ? options.encoding : options;

		if (!this.existsSync(normalizedFilename)) {
			throw new Error(`File '${normalizedFilename}' not found in virtual file system`);
		}

		const buffer = this.storage[normalizedFilename];
		if (encoding) {
			return buffer.toString(encoding);
		}

		return buffer;
	}

	/**
	 * @param {string} filename
	 * @param {string|Buffer} content
	 * @param {?string|?object} options
	 */
	writeFileSync(filename, content, options) {
		const normalizedFilename = normalizeFilename(filename);
		const encoding = typeof options === 'object' ? options.encoding : options;

		if (!content && !options) {
			throw new Error('No content');
		}

		const buffer = encoding || typeof content === 'string' ? Buffer.from(content, encoding) : content;
		// defineProperty, so a file named '__proto__' is stored as a file instead of
		// replacing the storage object's prototype
		Object.defineProperty(this.storage, normalizedFilename, {
			value: buffer,
			enumerable: true,
			writable: true,
			configurable: true
		});
	}

	/**
	 * @param {string} filename
	 */
	unlinkSync(filename) {
		const normalizedFilename = normalizeFilename(filename);

		if (!Object.prototype.hasOwnProperty.call(this.storage, normalizedFilename)) {
			throw new Error(`File '${normalizedFilename}' not found in virtual file system`);
		}

		delete this.storage[normalizedFilename];
	}

}

export default new VirtualFileSystem();
