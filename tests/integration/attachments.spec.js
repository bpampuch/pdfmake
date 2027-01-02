import assert from 'node:assert';
import IntegrationTestHelper from './integrationTestHelper.js';

describe('Integration test: attachments in unbreakable blocks', function () {
	var testHelper = new IntegrationTestHelper();

	[false, true].forEach(function (nested) {
		it('preserves the attachment and its position in ' + (nested ? 'nested blocks' : 'a block moved to the next page'), function () {
			var file = { src: Buffer.from('Attachment contents'), name: 'example.txt' };
			var attachment = { attachment: file, icon: 'Paperclip', width: 12, height: 18 };
			var block = { unbreakable: true, stack: [attachment, { text: 'Attachment label' }] };
			var content;
			if (nested) {
				block.margin = [7, 3, 0, 0];
				content = [{ unbreakable: true, margin: [10, 5, 0, 0], stack: [block] }];
			} else {
				content = Array.from({ length: 22 }, (_, index) => ({ text: 'before-' + index })).concat([block]);
			}

			var pages = testHelper.renderPages('A6', { content: content });
			var attachments = pages.flatMap((page, pageIndex) => page.items.filter(item => item.type === 'attachment').map(item => ({ page: pageIndex, item: item.item })));
			assert.equal(attachments.length, 1);
			assert.equal(attachments[0].page, nested ? 0 : 1);
			assert.equal(attachments[0].item.x, testHelper.MARGINS.left + (nested ? 17 : 0));
			assert.equal(attachments[0].item.y, testHelper.MARGINS.top + (nested ? 8 : 0));
			assert.equal(attachments[0].item._width, 12);
			assert.equal(attachments[0].item._height, 18);
			assert.equal(attachments[0].item.icon, 'Paperclip');
			assert.deepEqual(attachments[0].item.attachment, file);
		});
	});
});

describe('Integration test: attachments in cells and columns', function () {
	var testHelper = new IntegrationTestHelper();

	function positions(content) {
		var pages = testHelper.renderPages('A6', { content: content });
		return pages[0].items.filter(item => item.type !== 'vector').map(item => item.item.x);
	}

	function createAttachment() {
		return { attachment: { src: Buffer.from('Attachment contents'), name: 'example.txt' }, width: 12 };
	}

	it('sizes an auto width table column to the attachment', function () {
		var body = [[createAttachment(), 'Label']];
		// a border of 1 and a padding of 4 on each side
		assert.deepEqual(positions([{ table: { body: body } }]), [45, 45 + 12 + 4 + 1 + 4]);
	});

	it('sizes an auto width column to the attachment and its margin', function () {
		var attachment = Object.assign(createAttachment(), { margin: [3, 0, 5, 0] });
		assert.deepEqual(positions([{ columns: [
			{ width: 'auto', stack: [attachment] },
			{ width: 'auto', text: 'Label' }
		] }]), [43, 40 + 3 + 12 + 5]);
	});

	['auto', '*', '50%'].forEach(function (width) {
		it('uses the default size for an attachment with the column width ' + width, function () {
			var attachment = Object.assign(createAttachment(), { width: width });
			assert.deepEqual(positions([{ columns: [attachment, { width: 'auto', text: 'Label' }] }])[0], 40);
			assert.equal(attachment._width, 7);
		});
	});
});
