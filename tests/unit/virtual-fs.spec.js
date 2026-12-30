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

	it('should treat Object.prototype property names as ordinary filenames', function () {
		var parent = new VirtualFileSystem();
		var fs = new VirtualFileSystem(parent);
		var filenames = ['toString', 'constructor', 'hasOwnProperty', '__proto__'];

		for (const filename of filenames) {
			assert.strictEqual(fs.existsSync(filename), false);
			assert.throws(() => fs.readFileSync(filename), /not found/);
			assert.throws(() => fs.unlinkSync(filename), /not found/);
			fs.writeFileSync(filename, filename);
		}

		for (const filename of filenames) {
			assert.strictEqual(fs.existsSync(filename), true);
			assert.strictEqual(fs.readFileSync(filename, 'utf8'), filename);
			fs.unlinkSync(filename);
			assert.strictEqual(fs.existsSync(filename), false);
		}
	});

	it('should normalize a filename only once when reading a local file', function () {
		var parent = new VirtualFileSystem();
		var fs = new VirtualFileSystem(parent);
		parent.writeFileSync('file', 'shared');
		assert.throws(() => fs.readFileSync('//file', 'utf8'), /not found/);
		fs.writeFileSync('//file', 'local');
		assert.strictEqual(fs.readFileSync('//file', 'utf8'), 'local');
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
			assert.strictEqual(fs.readFileSync('file', 'utf8'), 'shared');

			fs.unlinkSync('file');

			assert.strictEqual(fs.storage.size, 0);
			assert.strictEqual(parent.readFileSync('file', 'utf8'), 'shared');
			assert.strictEqual(fs.readFileSync('file', 'utf8'), 'shared');
			assert.throws(() => fs.unlinkSync('file'), /not found/);
		});
	});
});
