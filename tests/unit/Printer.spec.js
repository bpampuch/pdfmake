import assert from 'node:assert';
import PDFDocument from '../../src/PDFDocument.js';
import Printer from '../../src/Printer.js';
import virtualfs, { VirtualFileSystem } from '../../src/virtual-fs.js';
import URLResolver, { defaultUrlProtocols } from '../../src/URLResolver.js';

describe('Printer', function () {

	var SHORT_SIDE = 1000, LONG_SIDE = 2000;
	var fontDescriptors, printer;

	beforeEach(function () {
		fontDescriptors = {
			Roboto: {
				normal: 'fonts/Roboto/Roboto-Regular.ttf'
			}
		};
		vi.spyOn(PDFDocument.prototype, 'addPage');

	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe('resolveUrls', function () {
		it('should preserve resource URLs and headers on repeated resolution', async function () {
			var source = { url: 'https://example.com/resource', headers: { Authorization: 'Bearer token' }, cache: true };
			var plain = 'https://example.com/plain';
			var fonts = { Remote: {}, Collection: {} };
			['normal', 'bold', 'italics', 'bolditalics'].forEach(function (style) {
				fonts.Remote[style] = source;
				fonts.Collection[style] = [source, 'CollectionFont'];
			});
			var docDefinition = {
				images: { logo: source, plain: plain },
				attachments: { report: { src: source }, plain: { src: plain } },
				files: { report: { src: source }, plain: { src: plain } }
			};
			var original = JSON.parse(JSON.stringify({ fonts: fonts, doc: docDefinition }));
			var resolver = { resolve: vi.fn(), resolved: vi.fn().mockResolvedValue() };
			printer = new Printer(fonts, virtualfs, resolver);
			var expected = Array(8).fill([source.url, source.headers, true]).concat([
				[source.url, source.headers, true], [plain, {}, false],
				[source.url, source.headers, true], [plain, {}, false],
				[source.url, source.headers, true], [plain, {}, false]
			]);

			await printer.resolveUrls(docDefinition);
			await printer.resolveUrls(docDefinition);

			assert.deepStrictEqual({ fonts: fonts, doc: docDefinition }, original);
			assert.deepStrictEqual(resolver.resolve.mock.calls, expected.concat(expected));
		});
	});

	describe('embedFiles', function () {
		var resolver;

		beforeEach(() => {
			resolver = { resolve: vi.fn(), resolved: vi.fn().mockResolvedValue() };
		});

		it('should preserve file definitions when embedding from each document virtual file system', async function () {
			var url = 'https://example.com/report.txt';
			var source = { url: url, headers: { Authorization: 'Bearer token' } };
			var docDefinition = {
				content: [],
				files: {
					report: { src: source, description: 'Report description' },
					named: { src: url, name: 'custom.txt' }
				}
			};
			var originalFiles = JSON.parse(JSON.stringify(docDefinition.files));
			var content = Buffer.from('File contents');
			var embed = vi.spyOn(PDFDocument.prototype, 'file').mockImplementation(() => {});

			for (var i = 0; i < 2; i++) {
				var documentVfs = new VirtualFileSystem();
				documentVfs.writeFileSync(url, content);
				var read = vi.spyOn(documentVfs, 'readFileSync');
				printer = new Printer({}, documentVfs, resolver);
				embed.mockClear();

				var doc = await printer.createPdfKitDocument(docDefinition);
				assert.deepStrictEqual(embed.mock.calls, [
					[content, { src: content, description: 'Report description', name: 'report' }],
					[content, { src: content, name: 'custom.txt' }]
				]);
				assert.deepStrictEqual(read.mock.calls, [[url], [url]]);
				assert.deepStrictEqual(docDefinition.files, originalFiles);
				doc.end();
			}
		});

		it('should resolve file sources with headers without a virtual file system', async function () {
			var source = { url: 'report.txt', headers: {} };
			var docDefinition = { content: [], files: { report: { src: source } } };
			var embed = vi.spyOn(PDFDocument.prototype, 'file').mockImplementation(() => {});
			printer = new Printer({}, null, resolver);

			var doc = await printer.createPdfKitDocument(docDefinition);
			expect(embed).toHaveBeenCalledExactlyOnceWith('report.txt', { src: 'report.txt', name: 'report' });
			assert.deepStrictEqual(docDefinition.files.report, { src: source });
			doc.end();
		});

		it('should enforce the local access policy for file sources with headers', async function () {
			printer = new Printer({}, null, resolver, () => false);
			await assert.rejects(printer.createPdfKitDocument({
				content: [],
				files: { report: { src: { url: 'private.txt', headers: {} } } }
			}), /Access to local file denied.*private\.txt/);
		});
	});

	it('should pass switched width and height to pdfkit if page orientation changes from default portrait to landscape', async function () {
		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));
		var docDefinition = {
			pageSize: { width: SHORT_SIDE, height: LONG_SIDE },
			content: [
				{
					text: 'Page 1'
				},
				{
					text: 'Page 2',
					pageBreak: 'before',
					pageOrientation: 'landscape'
				}
			]
		};
		await printer.createPdfKitDocument(docDefinition);

		assert.ok(PDFDocument.prototype.addPage.mock.calls.length === 2);

		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[0][0].size, [SHORT_SIDE, LONG_SIDE]);
		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[1][0].size, [LONG_SIDE, SHORT_SIDE]);
	});

	it('should pass switched width and height to pdfkit if page orientation changes from portrait to landscape', async function () {
		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));
		var docDefinition = {
			pageOrientation: 'portrait',
			pageSize: { width: SHORT_SIDE, height: LONG_SIDE },
			content: [
				{
					text: 'Page 1'
				},
				{
					text: 'Page 2',
					pageBreak: 'before',
					pageOrientation: 'landscape'
				}
			]
		};
		await printer.createPdfKitDocument(docDefinition);

		assert.ok(PDFDocument.prototype.addPage.mock.calls.length === 2);

		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[0][0].size, [SHORT_SIDE, LONG_SIDE]);
		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[1][0].size, [LONG_SIDE, SHORT_SIDE]);
	});

	it('should pass switched width and height to pdfkit if page orientation changes from landscape to portrait', async function () {
		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));

		var docDefinition = {
			pageOrientation: 'landscape',
			pageSize: { width: SHORT_SIDE, height: LONG_SIDE },
			content: [
				{
					text: 'Page 1'
				},
				{
					text: 'Page 2',
					pageBreak: 'before',
					pageOrientation: 'portrait'
				},
				{
					text: 'Page 3 still portrait',
					pageBreak: 'before'
				}
			]
		};
		await printer.createPdfKitDocument(docDefinition);

		assert.ok(PDFDocument.prototype.addPage.mock.calls.length === 3);

		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[0][0].size, [LONG_SIDE, SHORT_SIDE]);
		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[1][0].size, [SHORT_SIDE, LONG_SIDE]);
		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[2][0].size, [SHORT_SIDE, LONG_SIDE]);
	});


	it('should not switch width and height for pdfkit if page orientation changes from landscape to landscape', async function () {
		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));
		var docDefinition = {
			pageOrientation: 'portrait',
			pageSize: { width: SHORT_SIDE, height: LONG_SIDE },
			content: [
				{
					text: 'Page 1'
				},
				{
					text: 'Page 2',
					pageBreak: 'before',
					pageOrientation: 'landscape'
				},
				{
					text: 'Page 3 landscape again',
					pageOrientation: 'landscape',
					pageBreak: 'after'
				}
			]
		};
		await printer.createPdfKitDocument(docDefinition);

		assert.equal(PDFDocument.prototype.addPage.mock.calls.length, 3);


		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[0][0].size, [SHORT_SIDE, LONG_SIDE]);
		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[1][0].size, [LONG_SIDE, SHORT_SIDE]);
		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[2][0].size, [LONG_SIDE, SHORT_SIDE]);
	});

	it('should print bullet vectors as ellipses', async function () {
		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));
		var docDefinition = {
			pageOrientation: 'portrait',
			pageSize: { width: SHORT_SIDE, height: LONG_SIDE },
			content: [
				{
					"stack": [
						{
							"ul": [
								{ "text": "item1" },
								{ "text": "item2" }
							]
						}
					]
				}
			]
		};
		vi.spyOn(PDFDocument.prototype, 'ellipse');

		await printer.createPdfKitDocument(docDefinition);

		function assertEllipse(ellipseCallArgs) {
			var firstEllipse = {
				x: ellipseCallArgs[0],
				y: ellipseCallArgs[1],
				r1: ellipseCallArgs[2],
				r2: ellipseCallArgs[3]
			};
			assert.ok(firstEllipse.x !== undefined);
			assert.ok(!isNaN(firstEllipse.x));
			assert.ok(firstEllipse.y !== undefined);
			assert.ok(!isNaN(firstEllipse.y));
			assert.ok(firstEllipse.r1 !== undefined);
			assert.ok(!isNaN(firstEllipse.r1));
			assert.ok(firstEllipse.r2 !== undefined);
			assert.ok(!isNaN(firstEllipse.r2));
		}

		assert.equal(PDFDocument.prototype.ellipse.mock.calls.length, 2);

		assertEllipse(PDFDocument.prototype.ellipse.mock.calls[0]);
		assertEllipse(PDFDocument.prototype.ellipse.mock.calls[1]);

	});

	it('should calculate automatic height independently for each section', async function () {
		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));
		var docDefinition = {
			pageSize: { width: 300, height: 'auto' },
			pageMargins: 40,
			content: [
				{ section: [{ canvas: [{ type: 'rect', x: 0, y: 0, w: 100, h: 30 }] }] },
				{ section: [{ canvas: [{ type: 'rect', x: 0, y: 0, w: 100, h: 150 }] }] }
			]
		};

		await printer.createPdfKitDocument(docDefinition);

		assert.equal(PDFDocument.prototype.addPage.mock.calls.length, 2);
		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[0][0].size, [300, 110]);
		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[1][0].size, [300, 230]);
	});

	it('should print an auto-height page with a multi-column footer', async function () {
		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));
		await printer.createPdfKitDocument({
			pageSize: { width: 300, height: 'auto' },
			content: [{ canvas: [{ type: 'rect', x: 0, y: 0, w: 100, h: 30 }] }],
			footer: { columns: ['Left', { text: 'Right', alignment: 'right' }] }
		});

		assert.deepEqual(PDFDocument.prototype.addPage.mock.calls[0][0].size, [300, 110]);
	});

	it('should print only the require number of pages', async function () {
		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));

		var docDefinition = {
			pageSize: 'A4',
			maxPagesNumber: 1,
			content: [
				{
					text: 'Page 1'
				},
				{
					text: 'Page 2',
					pageBreak: 'before',
					pageOrientation: 'landscape'
				}]
		};

		await printer.createPdfKitDocument(docDefinition);

		assert.ok(PDFDocument.prototype.addPage.mock.calls.length === 1);
	});

	it('should print all pages when maxPagesNumber is undefined', async function () {
		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));

		var docDefinition = {
			pageSize: 'A4',
			content: [
				{
					text: 'Page 1'
				},
				{
					text: 'Page 2',
					pageBreak: 'before',
					pageOrientation: 'landscape'
				},
				{
					text: 'Page 3',
					pageBreak: 'before',
				}]
		};

		await printer.createPdfKitDocument(docDefinition);

		assert.ok(PDFDocument.prototype.addPage.mock.calls.length === 3);
	});

	it('should report progress on each rendered item when a progressCallback is passed', async function () {

		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));

		var progressCallback = vi.fn(function () { });

		var docDefinition = {
			pageSize: 'A4',
			content: [
				{
					text: 'Text item 1'
				},
				{
					image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAwAAAAGAQMAAADNIO3CAAAAA1BMVEUAAN7GEcIJAAAAAWJLR0QAiAUdSAAAAAlwSFlzAAALEwAACxMBAJqcGAAAAAd0SU1FB98DBREbA3IZ3d8AAAALSURBVAjXY2BABwAAEgAB74lUpAAAAABJRU5ErkJggg=='
				},
				{
					text: 'Text item 2'
				},
				{
					canvas: [{
						type: 'rect',
						x: 0,
						y: 0,
						w: 310,
						h: 260
					}]
				}]
		};

		await printer.createPdfKitDocument(docDefinition, { progressCallback: progressCallback });

		assert.equal(progressCallback.mock.calls.filter(([progress]) => progress === 0.25).length, 1);
		assert.equal(progressCallback.mock.calls.filter(([progress]) => progress === 0.5).length, 1);
		assert.equal(progressCallback.mock.calls.filter(([progress]) => progress === 0.75).length, 1);
		assert.equal(progressCallback.mock.calls.filter(([progress]) => progress === 1).length, 1);
	});

	it('should work without a progressCallback', async function () {
		printer = new Printer(fontDescriptors, virtualfs, new URLResolver(virtualfs, undefined, 5, defaultUrlProtocols));

		var docDefinition = {
			pageSize: 'A4',
			content: [{ text: 'Text item 1' }]
		};

		assert.doesNotThrow(async function () {
			await printer.createPdfKitDocument(docDefinition);
		});
	});

});
