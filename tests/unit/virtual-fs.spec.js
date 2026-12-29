import assert from 'node:assert';
import { VirtualFileSystem } from '../../src/virtual-fs.js';

describe('VirtualFileSystem', function () {
	describe('existsSync', function () {
		it('should return false for non-string filenames before consulting the parent', function () {
			var parent = { existsSync: () => { throw new Error('Unexpected parent lookup'); } };
			var fs = new VirtualFileSystem(parent);
			var inputs = [undefined, null, 42, false, {}, Buffer.from('file'), new Uint8Array([1, 2]), new ArrayBuffer(2)];

			for (const filename of inputs) {
				assert.strictEqual(fs.existsSync(filename), false);
			}
		});
	});

	it('should return false for filenames that only exist on Object.prototype', function () {
		var fs = new VirtualFileSystem();

		for (const filename of ['toString', 'constructor', 'hasOwnProperty', 'valueOf', '__proto__']) {
			assert.strictEqual(fs.existsSync(filename), false, filename);
			assert.throws(() => fs.readFileSync(filename), /not found/, filename);
			assert.throws(() => fs.unlinkSync(filename), /not found/, filename);
		}
	});

	it('should store, read and delete files named like Object.prototype properties', function () {
		var fs = new VirtualFileSystem();

		for (const filename of ['toString', 'constructor', '__proto__']) {
			fs.writeFileSync(filename, 'content of ' + filename);
			assert.strictEqual(fs.existsSync(filename), true, filename);
			assert.strictEqual(fs.readFileSync(filename, 'utf8'), 'content of ' + filename, filename);
		}

		assert.deepStrictEqual(Object.keys(fs.storage).sort(), ['__proto__', 'constructor', 'toString']);
		assert.strictEqual(Object.getPrototypeOf(fs.storage), Object.prototype);

		for (const filename of ['toString', 'constructor', '__proto__']) {
			fs.unlinkSync(filename);
			assert.strictEqual(fs.existsSync(filename), false, filename);
		}
	});

	describe('unlinkSync', function () {
		it('should delete the requested file and preserve other files', function () {
			var fs = new VirtualFileSystem();
			fs.writeFileSync('file', 'content');
			fs.writeFileSync('other', 'other content');

			assert.strictEqual(fs.unlinkSync('file'), undefined);
			assert.strictEqual(fs.existsSync('file'), false);
			assert.throws(() => fs.readFileSync('file'), /not found/);
			assert.strictEqual(fs.readFileSync('other', 'utf8'), 'other content');
		});

		it('should normalize filenames before deleting', function () {
			var fs = new VirtualFileSystem();
			fs.writeFileSync('file', 'content');

			fs.unlinkSync('/file');

			assert.strictEqual(fs.existsSync('file'), false);
		});

		it('should throw when the file does not exist', function () {
			var fs = new VirtualFileSystem();

			assert.throws(() => fs.unlinkSync('/missing'), {
				message: "File 'missing' not found in virtual file system"
			});
		});

		it('should delete local files without deleting shared files', function () {
			var parent = new VirtualFileSystem();
			var fs = new VirtualFileSystem(parent);
			parent.writeFileSync('file', 'shared');
			fs.writeFileSync('file', 'local');

			fs.unlinkSync('file');

			assert.deepStrictEqual(fs.storage, {});
			assert.strictEqual(parent.readFileSync('file', 'utf8'), 'shared');
			assert.strictEqual(fs.readFileSync('file', 'utf8'), 'shared');
			assert.throws(() => fs.unlinkSync('file'), /not found/);
		});
	});
});
