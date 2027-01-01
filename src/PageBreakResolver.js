const NODE_INFO_KEYS = [
	'id', 'text', 'ul', 'ol', 'table', 'image', 'qr', 'canvas', 'svg', 'columns',
	'headlineLevel', 'style', 'pageBreak', 'pageOrientation',
	'width', 'height'
];

const getPageNumbers = node => Array.from(new Set(node.positions.map(position => position.pageNumber)));

const hasRenderableContent = node => node.positions.length > 0 && (node.text !== '' || !!node.listMarker);

/**
 * Asks the pageBreakBefore function about every node and adds the requested page breaks.
 * After a page break, blocks are laid out again only as far as the next decision needs them.
 */
class PageBreakResolver {

	/**
	 * @param {object} builder object is instance of LayoutBuilder
	 * @param {Function} pageBreakBefore
	 */
	constructor(builder, pageBreakBefore) {
		this.builder = builder;
		this.pageBreakBefore = pageBreakBefore;
		this.nodes = builder.contentNodes;
		this.entries = [];
		this.nodesByPage = [];
		this.rootPositionCount = 0;
		this.collectNodes();
	}

	/**
	 * @returns {boolean} false if the whole document has to be laid out again
	 */
	resolve() {
		let index = 0;

		while (index < this.nodes.length || this.layoutNextBlock()) {
			const node = this.nodes[index];
			const entry = this.entries[index];
			index++;

			if (!entry || node.pageBreak === 'before' || node.pageBreakCalculated) {
				continue;
			}

			// The function can ask for all nodes on the page of the node and on the next page.
			const pageNumber = node.positions[0].pageNumber;
			while (this.builder.writer.context().page <= pageNumber && this.layoutNextBlock());

			const isPageBreak = !this.builder.hasNewBreakableBlocks() && this.isPageBreakBefore(entry, pageNumber);
			if (this.builder.hasNewBreakableBlocks()) {
				return false;
			}

			node.pageBreakCalculated = true;
			if (isPageBreak) {
				node.pageBreak = 'before';
				if (!this.builder.returnToBlockBefore(entry.index)) {
					return false;
				}
				this.removeNodes();
				index = this.nodes.length;
			}
		}

		return !this.builder.hasNewBreakableBlocks();
	}

	isPageBreakBefore({ index, nodeInfo }, pageNumber) {
		const getNodeInfos = (page, isIncluded) => (this.nodesByPage[page] || []).filter(isIncluded).map(entry => entry.nodeInfo);

		return this.pageBreakBefore(nodeInfo, {
			getFollowingNodesOnPage: () => getNodeInfos(pageNumber, entry => entry.index > index),
			getNodesOnNextPage: () => getNodeInfos(pageNumber + 1, entry => entry.index > index),
			getPreviousNodesOnPage: () => getNodeInfos(pageNumber, entry => entry.index < index)
		});
	}

	layoutNextBlock() {
		const isLaidOut = this.builder.layoutNextBlock();
		if (isLaidOut) {
			this.collectNodes();
		}
		return isLaidOut;
	}

	layoutRemainingBlocks() {
		while (this.layoutNextBlock());
	}

	collectNodes() {
		for (let index = this.entries.length; index < this.nodes.length; index++) {
			const node = this.nodes[index];
			const entry = hasRenderableContent(node) ? { index, nodeInfo: this.createNodeInfo(node) } : null;
			this.entries.push(entry);

			if (entry && index > 0) {
				getPageNumbers(node).forEach(pageNumber => this.getNodesOnPage(pageNumber).push(entry));
			}
		}

		// The root node contains all blocks, so it reaches new pages with them.
		const root = this.nodes[0];
		for (; this.entries[0] && this.rootPositionCount < root.positions.length; this.rootPositionCount++) {
			const nodes = this.getNodesOnPage(root.positions[this.rootPositionCount].pageNumber);
			if (nodes[0] !== this.entries[0]) {
				nodes.unshift(this.entries[0]);
			}
		}
	}

	removeNodes() {
		this.entries.length = this.nodes.length;
		for (let page = this.builder.writer.context().page + 1; page < this.nodesByPage.length; page++) {
			this.nodesByPage[page] = this.getNodesOnPage(page).filter(entry => entry.index > 0 && entry.index < this.nodes.length);
		}
		this.rootPositionCount = 0;
		this.collectNodes();
	}

	getNodesOnPage(pageNumber) {
		this.nodesByPage[pageNumber] = this.nodesByPage[pageNumber] || [];
		return this.nodesByPage[pageNumber];
	}

	createNodeInfo(node) {
		const resolver = this;
		const nodeInfo = {};
		NODE_INFO_KEYS.forEach(key => {
			if (node[key] !== undefined) {
				nodeInfo[key] = node[key];
			}
		});
		nodeInfo.startPosition = node.positions[0];

		// These values need the whole document, which is laid out only if the function reads them.
		const lazyValue = getValue => ({
			enumerable: true,
			get() {
				resolver.layoutRemainingBlocks();
				return getValue();
			}
		});
		if (node === this.nodes[0]) {
			Object.defineProperty(nodeInfo, 'pageNumbers', lazyValue(() => getPageNumbers(node)));
		} else {
			nodeInfo.pageNumbers = getPageNumbers(node);
		}
		Object.defineProperty(nodeInfo, 'pages', lazyValue(() => this.builder.writer.context().pages.length));
		nodeInfo.stack = Array.isArray(node.stack);
		node.nodeInfo = nodeInfo;

		return nodeInfo;
	}
}

export default PageBreakResolver;
