import assert from 'node:assert';
import PdfMake from '../../src/base.js';
import { VirtualFileSystem } from '../../src/virtual-fs.js';

describe('URL protocol registration', function () {
	var pdfmake, fetchStub;
	var url = 'https://example.com/image';
	var buffer = new Uint8Array([1, 2, 3]).buffer;

	beforeEach(function () {
		pdfmake = new PdfMake();
		pdfmake.sharedVirtualfs = new VirtualFileSystem();
		pdfmake.setUrlAccessPolicy(() => true);
		pdfmake.localAccessPolicy = () => true;
		fetchStub = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
			ok: true, status: 200, arrayBuffer: async () => buffer
		});
	});

	afterEach(function () {
		vi.restoreAllMocks();
	});

	function createDocument(resource = url) {
		return pdfmake.createPdf({ content: [], images: { image: resource } });
	}

	it('should replace HTTPS downloads and pass headers and a URL validator', async function () {
		var headers = { Authorization: 'Bearer token' };
		var handler = vi.fn().mockResolvedValue({ buffer: buffer, url: url });
		pdfmake.registerUrlProtocol('HTTPS:', handler);
		var document = await createDocument({ url: url, headers: headers });
		expect(handler).toHaveBeenCalledExactlyOnceWith(url, headers, expect.any(Function));
		var validateUrlAccessPolicy = handler.mock.calls[0][2];
		assert.strictEqual(validateUrlAccessPolicy(url), undefined);
		expect(fetchStub).not.toHaveBeenCalled();
		assert.strictEqual(document.virtualfs.readFileSync(url), buffer);

		await createDocument('http://example.com/image');
		expect(fetchStub).toHaveBeenCalledTimes(1);
	});

	it('should provide a callable URL validator when no policy is configured', async function () {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		pdfmake.setUrlAccessPolicy(undefined);
		var handler = vi.fn().mockResolvedValue({ buffer: buffer, url: url });
		pdfmake.registerUrlProtocol('https', handler);
		await createDocument();
		assert.strictEqual(handler.mock.calls[0][2](url), undefined);
	});

	it('should throw from the handler validator unless the policy explicitly allows access', async function () {
		var target = 'https://forbidden.example/image';
		var decision;
		pdfmake.setUrlAccessPolicy(resource => resource === url ? true : decision);
		var handler = vi.fn().mockResolvedValue({ buffer: buffer, url: url });
		pdfmake.registerUrlProtocol('https', handler);
		await createDocument();
		var validateUrlAccessPolicy = handler.mock.calls[0][2];
		[false, undefined, 1].forEach(value => {
			decision = value;
			assert.throws(() => validateUrlAccessPolicy(target), {
				message: 'Access to URL denied by resource access policy: ' + target
			});
		});
	});

	it('should validate an allowed redirect inside a custom handler', async function () {
		var target = 'https://example.com/redirected';
		var policy = vi.fn(resource => resource === url || resource === target);
		pdfmake.setUrlAccessPolicy(policy);
		pdfmake.registerUrlProtocol('https', async (resource, headers, validateUrlAccessPolicy) => {
			assert.strictEqual(resource, url);
			assert.strictEqual(validateUrlAccessPolicy(target), undefined);
			expect(policy).toHaveBeenCalledWith(target);
			return { buffer: buffer, url: target };
		});
		var document = await createDocument();
		assert.strictEqual(document.virtualfs.readFileSync(url), buffer);
	});

	it('should support custom protocols, deduplicate downloads and clear shared cache', async function () {
		var resource = 'asset://images/logo';
		var handler = vi.fn().mockResolvedValue({ buffer: buffer, url: resource });
		pdfmake.registerUrlProtocol('asset', handler);
		pdfmake.setUrlResourceCaching(true);
		await pdfmake.createPdf({ content: [], images: { first: resource, second: resource } });
		await createDocument(resource);
		expect(handler).toHaveBeenCalledTimes(1);
		assert.strictEqual(pdfmake.sharedVirtualfs.readFileSync(resource), buffer);
		pdfmake.clearUrlResourceCache();
		await createDocument(resource);
		expect(handler).toHaveBeenCalledTimes(2);
		expect(fetchStub).not.toHaveBeenCalled();
	});

	it('should validate the initial URL before calling a custom handler', async function () {
		var handler = vi.fn();
		pdfmake.registerUrlProtocol('https', handler);
		pdfmake.setUrlAccessPolicy(() => false);
		await assert.rejects(createDocument(), /Access to URL denied/);
		expect(handler).not.toHaveBeenCalled();
	});

	it('should reject a forbidden final URL without caching its data', async function () {
		pdfmake.registerUrlProtocol('https', async () => ({ buffer: buffer, url: 'https://forbidden.example/image' }));
		pdfmake.setUrlAccessPolicy(resource => resource === url);
		pdfmake.setUrlResourceCaching(true);
		await assert.rejects(createDocument(), /Access to URL denied.*forbidden/);
		assert.strictEqual(pdfmake.sharedVirtualfs.existsSync(url), false);
	});

	['replaced', 'unregistered'].forEach(function (change) {
		it('should keep queued document handlers when the protocol is ' + change, async function () {
			pdfmake.setUrlResourceConcurrency(1);
			var finish;
			var handler = vi.fn().mockImplementationOnce(() => new Promise(resolve => {
				finish = () => resolve({ buffer: buffer, url: url });
			})).mockResolvedValueOnce({ buffer: buffer, url: url + '/next' });
			var replacement = vi.fn().mockResolvedValue({ buffer: buffer, url: url });
			pdfmake.registerUrlProtocol('https', handler);
			var pending = pdfmake.createPdf({ content: [], images: { first: url, second: url + '/next' } });
			if (change === 'replaced') {
				pdfmake.registerUrlProtocol('https', replacement);
			} else {
				pdfmake.unregisterUrlProtocol('https');
			}
			finish();
			var document = await pending;
			expect(handler).toHaveBeenCalledTimes(2);
			assert.strictEqual(document.virtualfs.readFileSync(url + '/next'), buffer);
			expect(replacement).not.toHaveBeenCalled();
			await createDocument();
			expect(handler).toHaveBeenCalledTimes(2);
			assert.strictEqual(replacement.mock.calls.length, change === 'replaced' ? 1 : 0);
			expect(fetchStub).not.toHaveBeenCalled();
		});
	});

	it('should use the default handler for manual redirects', async function () {
		fetchStub.mockResolvedValueOnce({ status: 302, headers: { get: () => '/redirected' } });
		var policy = vi.fn(() => true);
		pdfmake.setUrlAccessPolicy(policy);
		var document = await createDocument();
		expect(fetchStub).toHaveBeenCalledWith('https://example.com/redirected', { headers: {}, redirect: 'manual' });
		expect(policy).toHaveBeenCalledWith('https://example.com/redirected');
		assert.strictEqual(document.virtualfs.readFileSync(url), buffer);
	});

	it('should validate manual redirect targets before requesting them', async function () {
		fetchStub.mockResolvedValueOnce({ status: 302, headers: { get: () => 'https://forbidden.example/image' } });
		pdfmake.setUrlAccessPolicy(resource => resource === url);
		await assert.rejects(createDocument(), /Access to URL denied/);
		expect(fetchStub).toHaveBeenCalledTimes(1);
	});

	it.each([
		'https://other.example/image',
		'https://example.com:8443/image',
		'http://example.com/image'
	])('should send Authorization and Cookie only to the initial origin when redirected through %s', async function (target) {
		const headers = Object.freeze({ aUtHoRiZaTiOn: 'Bearer test', cOoKiE: 'session=test', 'X-Api-Key': 'test-key' });
		const finalUrl = 'https://example.com/final';
		fetchStub.mockResolvedValueOnce({ status: 302, headers: new Headers({ Location: '/same-origin' }) });
		fetchStub.mockResolvedValueOnce({ status: 302, headers: new Headers({ Location: target }) });
		fetchStub.mockResolvedValueOnce({ status: 302, headers: new Headers({ Location: finalUrl }) });

		await createDocument({ url, headers });

		expect(fetchStub).toHaveBeenCalledTimes(4);
		expect(fetchStub).toHaveBeenNthCalledWith(1, url, { headers, redirect: 'manual' });
		expect(fetchStub).toHaveBeenNthCalledWith(2, 'https://example.com/same-origin', { headers, redirect: 'manual' });
		const [redirectUrl, options] = fetchStub.mock.calls[2];
		assert.strictEqual(redirectUrl, target);
		assert.deepStrictEqual([...new Headers(options.headers)], [['x-api-key', 'test-key']]);
		expect(fetchStub).toHaveBeenNthCalledWith(4, finalUrl, { headers, redirect: 'manual' });
	});

	it('should validate browser redirect targets before reading their bodies', async function () {
		var readBody = vi.fn().mockResolvedValue(buffer);
		fetchStub.mockResolvedValueOnce({ type: 'opaqueredirect' });
		fetchStub.mockResolvedValueOnce({ ok: true, redirected: true, url: 'https://forbidden.example/image', arrayBuffer: readBody });
		pdfmake.setUrlAccessPolicy(resource => resource === url);
		await assert.rejects(createDocument(), /Access to URL denied/);
		expect(fetchStub).toHaveBeenCalledTimes(2);
		expect(readBody).not.toHaveBeenCalled();
	});

	it('should remove an overridden default protocol without restoring fetch', async function () {
		var handler = vi.fn();
		pdfmake.registerUrlProtocol('https', handler);
		pdfmake.unregisterUrlProtocol('https');
		await createDocument();
		expect(handler).not.toHaveBeenCalled();
		expect(fetchStub).not.toHaveBeenCalled();
		await createDocument('http://example.com/image');
		expect(fetchStub).toHaveBeenCalledTimes(1);
	});

	['https', 'asset'].forEach(function (protocol) {
		it('should clear only shared cache for ' + protocol + ' when unregistering', async function () {
			var resource = protocol + '://images/logo';
			var handler = vi.fn().mockResolvedValue({ buffer: buffer, url: resource });
			pdfmake.registerUrlProtocol(protocol, handler);
			pdfmake.setUrlResourceCaching(true);
			await createDocument(resource);
			var uppercase = protocol.toUpperCase() + '://images/uppercase';
			pdfmake.sharedVirtualfs.writeFileSync(uppercase, buffer);
			var preserved = ['http://example.com/image', 'Roboto-Regular.ttf', protocol + '-other://logo', protocol + '-logo.png'];
			preserved.forEach(filename => pdfmake.sharedVirtualfs.writeFileSync(filename, buffer));
			pdfmake.unregisterUrlProtocol(protocol.toUpperCase() + ':');
			assert.deepStrictEqual(Object.keys(pdfmake.sharedVirtualfs.storage), preserved);
			var document = await createDocument(resource);
			assert.strictEqual(document.virtualfs.existsSync(resource), false);
			expect(handler).toHaveBeenCalledTimes(1);
			expect(fetchStub).not.toHaveBeenCalled();

			pdfmake.sharedVirtualfs.writeFileSync(resource, buffer);
			pdfmake.unregisterUrlProtocol(protocol);
			assert.strictEqual(pdfmake.sharedVirtualfs.existsSync(resource), false);
		});
	});

	it('should restore the default downloader with an omitted or undefined handler', async function () {
		pdfmake.setUrlResourceCaching(true);
		var handler = vi.fn();
		pdfmake.registerUrlProtocol('https', handler);
		for (const args of [[], [undefined]]) {
			pdfmake.registerUrlProtocol('HTTPS:', ...args);
			var document = await createDocument();
			assert.strictEqual(document.virtualfs.readFileSync(url), buffer);
			pdfmake.unregisterUrlProtocol('https');
			assert.strictEqual(pdfmake.sharedVirtualfs.existsSync(url), false);
		}
		expect(handler).not.toHaveBeenCalled();
		expect(fetchStub).toHaveBeenCalledTimes(2);
	});

	it('should use the default downloader for a new protocol when the handler is omitted', async function () {
		var resource = 'asset://images/logo';
		pdfmake.registerUrlProtocol('asset');
		var document = await createDocument(resource);
		expect(fetchStub).toHaveBeenCalledExactlyOnceWith(resource, { headers: {}, redirect: 'manual' });
		assert.strictEqual(document.virtualfs.readFileSync(resource), buffer);
	});

	it('should reject malformed handler responses before writing to either VFS', async function () {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		pdfmake.setUrlAccessPolicy(undefined);
		var write = vi.spyOn(VirtualFileSystem.prototype, 'writeFileSync');
		var responses = [
			undefined, null, 'invalid',
			{ url: url }, { buffer: null, url: url }, { buffer: 'invalid', url: url }, { buffer: {}, url: url },
			{ buffer: buffer }, { buffer: buffer, url: 123 }, { buffer: buffer, url: '' }, { buffer: buffer, url: ' \t\n' }
		];
		for (const response of responses) {
			pdfmake.registerUrlProtocol('https', async () => response);
			await assert.rejects(createDocument({ url: url, cache: true }), error =>
				error.message.startsWith('Invalid protocol handler response') && error.message.includes(url),
				'Invalid response: ' + JSON.stringify(response));
		}
		expect(write).not.toHaveBeenCalled();
	});

	it('should release the queue after validation fails before checking the final URL policy', async function () {
		pdfmake.setUrlResourceConcurrency(1);
		pdfmake.setUrlResourceCaching(true);
		pdfmake.setUrlAccessPolicy(resource => {
			assert.strictEqual(typeof resource, 'string');
			return true;
		});
		var handler = vi.fn();
		handler.mockResolvedValueOnce({ buffer: buffer });
		handler.mockResolvedValueOnce({ buffer: buffer, url: url + '/next' });
		pdfmake.registerUrlProtocol('https', handler);
		await assert.rejects(pdfmake.createPdf({ content: [], images: { first: url, second: url + '/next' } }), /Invalid protocol handler response/);
		await new Promise(resolve => setImmediate(resolve));
		assert.strictEqual(pdfmake.sharedVirtualfs.existsSync(url), false);
		assert.strictEqual(pdfmake.sharedVirtualfs.readFileSync(url + '/next'), buffer);
	});

	it('should accept empty ArrayBuffers and binary views including Node buffers', async function () {
		for (var data of [new ArrayBuffer(0), new Uint8Array([1, 2]), Buffer.from('image')]) {
			pdfmake.registerUrlProtocol('https', async () => ({ buffer: data, url: url }));
			var document = await createDocument();
			assert.strictEqual(document.virtualfs.readFileSync(url), data);
		}
	});

	it('should reject invalid registrations', function () {
		[undefined, null, 42, {}, '', '1https', 'https://', 'https path'].forEach(protocol => {
			assert.throws(() => pdfmake.registerUrlProtocol(protocol, async () => {}), /URL scheme expected/);
			assert.throws(() => pdfmake.unregisterUrlProtocol(protocol), /URL scheme expected/);
		});
		[null, {}, 'fetch'].forEach(handler => {
			assert.throws(() => pdfmake.registerUrlProtocol('https', handler), /Function expected/);
		});
		assert.strictEqual(pdfmake.urlProtocols.size, 2);
	});
});
