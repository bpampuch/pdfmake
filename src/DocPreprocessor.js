import { isString, isNumber, isValue, isEmptyObject } from './helpers/variableType.js';
import { stringifyNode } from './helpers/node.js';

const convertValueToString = value => {
	if (isString(value)) {
		return value.replace(/\t/g, '    '); // expand tab as spaces
	} else if (isNumber(value) || typeof value === 'boolean') {
		return value.toString();
	} else if (!isValue(value) || isEmptyObject(value)) {
		return '';
	}

	// TODO: throw exception ?

	return value;
};

function isPlainObject(value) {
	if (value === null || typeof value !== 'object') {
		return false;
	}
	let prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}

// Copy a node that is used more than once in a document. Measuring and
// layout mutate nodes (for example, text inlines are consumed while a
// paragraph is laid out), so a second occurrence of the same object would
// otherwise render as empty. Internal properties and ids from the first
// occurrence are not carried over to the copy.
function cloneNode(node, seen = new WeakMap()) {
	if (Array.isArray(node)) {
		if (seen.has(node)) {
			return seen.get(node);
		}
		let copy = [];
		seen.set(node, copy);
		for (let item of node) {
			copy.push(cloneNode(item, seen));
		}
		return copy;
	}

	if (!isPlainObject(node)) {
		return node;
	}

	if (seen.has(node)) {
		return seen.get(node);
	}

	let copy = {};
	seen.set(node, copy);
	for (let key of Object.keys(node)) {
		if (key === 'id' || key.startsWith('_')) {
			continue;
		}
		copy[key] = cloneNode(node[key], seen);
	}
	return copy;
}

class DocPreprocessor {
	constructor() {
		this.seenNodes = new WeakSet();
	}

	preprocessDocument(docStructure) {
		this.parentNode = null;
		this.tocs = [];
		this.nodeReferences = [];
		this.seenNodes = new WeakSet();
		return this.preprocessNode(docStructure, true);
	}

	preprocessBlock(node) {
		this.parentNode = null;
		this.tocs = [];
		this.nodeReferences = [];
		this.seenNodes = new WeakSet();
		return this.preprocessNode(node);
	}

	// Return a copy of a container array that has already been processed,
	// so that replacing its items does not also change the first container.
	_copySeenArray(array) {
		if (this.seenNodes.has(array)) {
			return array.slice();
		}
		this.seenNodes.add(array);
		return array;
	}

	preprocessNode(node, isSectionAllowed = false) {
		if (node !== null && typeof node === 'object') {
			if (this.seenNodes.has(node)) {
				node = cloneNode(node);
			}
			this.seenNodes.add(node);
		}

		// expand shortcuts and casting values
		if (Array.isArray(node)) {
			node = { stack: node };
		} else if (isString(node) || isNumber(node) || typeof node === 'boolean' || !isValue(node) || isEmptyObject(node)) { // text node defined as value
			node = { text: convertValueToString(node) };
		} else if ('text' in node) { // cast value in text property
			node.text = convertValueToString(node.text);
		}

		if (node.section) {
			if (!isSectionAllowed) {
				throw new Error(`Incorrect document structure, section node is only allowed at the root level of document structure: ${stringifyNode(node)}`);
			}

			return this.preprocessSection(node);
		} else if (node.columns) {
			return this.preprocessColumns(node);
		} else if (node.stack) {
			return this.preprocessVerticalContainer(node, isSectionAllowed);
		} else if (node.ul) {
			return this.preprocessList(node);
		} else if (node.ol) {
			return this.preprocessList(node);
		} else if (node.table) {
			return this.preprocessTable(node);
		} else if (node.text !== undefined) {
			return this.preprocessText(node);
		} else if (node.toc) {
			return this.preprocessToc(node);
		} else if (node.image) {
			return this.preprocessImage(node);
		} else if (node.svg) {
			return this.preprocessSVG(node);
		} else if (node.canvas) {
			return this.preprocessCanvas(node);
		} else if (node.qr) {
			return this.preprocessQr(node);
		} else if (node.attachment) {
			return this.preprocessAttachment(node);
		} else if (node.pageReference || node.textReference) {
			return this.preprocessText(node);
		} else {
			throw new Error(`Unrecognized document structure: ${stringifyNode(node)}`);
		}
	}

	preprocessSection(node) {
		node.section = this.preprocessNode(node.section);

		return node;
	}

	preprocessColumns(node) {
		node.columns = this._copySeenArray(node.columns);
		let columns = node.columns;

		for (let i = 0, l = columns.length; i < l; i++) {
			columns[i] = this.preprocessNode(columns[i]);
		}

		return node;
	}

	preprocessVerticalContainer(node, isSectionAllowed) {
		node.stack = this._copySeenArray(node.stack);
		let items = node.stack;

		for (let i = 0, l = items.length; i < l; i++) {
			items[i] = this.preprocessNode(items[i], isSectionAllowed);
		}

		return node;
	}

	preprocessList(node) {
		if (node.ul) {
			node.ul = this._copySeenArray(node.ul);
		} else {
			node.ol = this._copySeenArray(node.ol);
		}
		let items = node.ul || node.ol;

		for (let i = 0, l = items.length; i < l; i++) {
			items[i] = this.preprocessNode(items[i]);
		}

		return node;
	}

	preprocessTable(node) {
		if (this.seenNodes.has(node.table)) {
			node.table = { ...node.table };
		}
		this.seenNodes.add(node.table);
		node.table.body = this._copySeenArray(node.table.body);
		for (let i = 0, l = node.table.body.length; i < l; i++) {
			node.table.body[i] = this._copySeenArray(node.table.body[i]);
		}

		let col;
		let row;
		let cols;
		let rows;

		for (col = 0, cols = node.table.body[0].length; col < cols; col++) {
			for (row = 0, rows = node.table.body.length; row < rows; row++) {
				let rowData = node.table.body[row];
				let data = rowData[col];
				if (data !== undefined) {
					if (data === null) { // transform to object
						data = '';
					}
					if (!data._span) {
						rowData[col] = this.preprocessNode(data);
					}
				}
			}
		}

		return node;
	}

	preprocessText(node) {
		if (node.tocItem) {
			if (!Array.isArray(node.tocItem)) {
				node.tocItem = [node.tocItem];
			}

			for (let i = 0, l = node.tocItem.length; i < l; i++) {
				if (!isString(node.tocItem[i])) {
					node.tocItem[i] = '_default_';
				}

				let tocItemId = node.tocItem[i];

				if (!this.tocs[tocItemId]) {
					this.tocs[tocItemId] = { toc: { _items: [], _pseudo: true } };
				}

				if (!node.id) {
					node.id = `toc-${tocItemId}-${this.tocs[tocItemId].toc._items.length}`;
				}

				let tocItemRef = {
					_nodeRef: this._getNodeForNodeRef(node),
					_textNodeRef: node
				};
				this.tocs[tocItemId].toc._items.push(tocItemRef);
			}
		}

		if (node.id) {
			if (this.nodeReferences[node.id]) {
				if (!this.nodeReferences[node.id]._pseudo) {
					throw new Error(`Node id '${node.id}' already exists`);
				}

				this.nodeReferences[node.id]._nodeRef = this._getNodeForNodeRef(node);
				this.nodeReferences[node.id]._textNodeRef = node;
				this.nodeReferences[node.id]._pseudo = false;
			} else {
				this.nodeReferences[node.id] = {
					_nodeRef: this._getNodeForNodeRef(node),
					_textNodeRef: node
				};
			}
		}

		if (node.pageReference) {
			if (!this.nodeReferences[node.pageReference]) {
				this.nodeReferences[node.pageReference] = {
					_nodeRef: {},
					_textNodeRef: {},
					_pseudo: true
				};
			}
			node.text = '00000';
			node.linkToDestination = node.pageReference;
			node._pageRef = this.nodeReferences[node.pageReference];
		}

		if (node.textReference) {
			if (!this.nodeReferences[node.textReference]) {
				this.nodeReferences[node.textReference] = { _nodeRef: {}, _pseudo: true };
			}

			node.text = '';
			node.linkToDestination = node.textReference;
			node._textRef = this.nodeReferences[node.textReference];
		}

		if (node.text && node.text.text) {
			node.text = [this.preprocessNode(node.text)];
		} else if (Array.isArray(node.text)) {
			node.text = this._copySeenArray(node.text);
			let isSetParentNode = false;
			if (this.parentNode === null) {
				this.parentNode = node;
				isSetParentNode = true;
			}

			for (let i = 0, l = node.text.length; i < l; i++) {
				node.text[i] = this.preprocessNode(node.text[i]);
			}

			if (isSetParentNode) {
				this.parentNode = null;
			}
		}

		return node;
	}

	preprocessToc(node) {
		if (!node.toc.id) {
			node.toc.id = '_default_';
		}

		node.toc.title = node.toc.title ? this.preprocessNode(node.toc.title) : null;
		node.toc._items = [];

		if (this.tocs[node.toc.id]) {
			if (!this.tocs[node.toc.id].toc._pseudo) {
				throw new Error(`TOC '${node.toc.id}' already exists`);
			}

			node.toc._items = this.tocs[node.toc.id].toc._items;
		}

		this.tocs[node.toc.id] = node;

		return node;
	}

	preprocessImage(node) {
		if ((node.image.type !== undefined) && (node.image.data !== undefined) && (node.image.type === 'Buffer') && Array.isArray(node.image.data)) {
			node.image = Buffer.from(node.image.data);
		}
		return node;
	}

	preprocessCanvas(node) {
		return node;
	}

	preprocessSVG(node) {
		return node;
	}

	preprocessQr(node) {
		return node;
	}

	preprocessAttachment(node) {
		let src = node.attachment.src;
		if (src && src.type === 'Buffer' && Array.isArray(src.data)) {
			node.attachment.src = Buffer.from(src.data);
		}
		return node;
	}

	_getNodeForNodeRef(node) {
		if (this.parentNode) {
			return this.parentNode;
		}

		return node;
	}
}

export default DocPreprocessor;
