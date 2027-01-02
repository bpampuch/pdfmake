import ColumnCalculator from './columnCalculator.js';
import { isNumber, isPositiveInteger } from './helpers/variableType.js';

const PAGE_BREAK_VALUES = new Set(['before', 'beforeOdd', 'beforeEven', 'after', 'afterOdd', 'afterEven']);

const hasExplicitPageBreak = cell => {
	if (!cell || typeof cell !== 'object') {
		return false;
	}

	return PAGE_BREAK_VALUES.has(cell.pageBreak);
};

class TableProcessor {
	constructor(tableNode, breakableBlocks = new Set(), splitRowSpanGroups = new Set()) {
		this.tableNode = tableNode;
		this.breakableBlocks = breakableBlocks;
		this.splitRowSpanGroups = splitRowSpanGroups;
		this._isCurrentRowUnbreakable = false;
	}

	beginTable(writer) {
		const getTableInnerContentWidth = () => {
			let width = 0;

			tableNode.table.widths.forEach(w => {
				width += w._calcWidth;
			});

			return width;
		};

		const prepareRowSpanData = () => {
			let rsd = [];
			let x = 0;
			let lastWidth;

			rsd.push({ left: 0, rowSpan: 0 });

			for (let i = 0, l = this.tableNode.table.body[0].length; i < l; i++) {
				let paddings = this.layout.paddingLeft(i, this.tableNode) + this.layout.paddingRight(i, this.tableNode);
				let lBorder = this.layout.vLineWidth(i, this.tableNode);
				lastWidth = paddings + lBorder + this.tableNode.table.widths[i]._calcWidth;
				rsd[rsd.length - 1].width = lastWidth;
				x += lastWidth;
				rsd.push({ left: x, rowSpan: 0, width: 0 });
			}

			return rsd;
		};

		// Iterate through all cells. If the current cell is the start of a
		// rowSpan/colSpan, update the border property of the cells on its
		// bottom/right accordingly. This is needed since each iteration of the
		// line-drawing loops draws lines for a single cell, not for an entire
		// rowSpan/colSpan.
		const prepareCellBorders = body => {
			for (let rowIndex = 0; rowIndex < body.length; rowIndex++) {
				let row = body[rowIndex];

				for (let colIndex = 0; colIndex < row.length; colIndex++) {
					let cell = row[colIndex];

					if (!cell._span && cell.border) {
						let rowSpan = cell.rowSpan || 1;
						let colSpan = cell.colSpan || 1;
						// a side left out of the border array is not drawn for this cell,
						// so the spanned cells must not fall back to the default border either
						let border = [0, 1, 2, 3].map(i => cell.border[i] ?? false);

						for (let rowOffset = 0; rowOffset < rowSpan; rowOffset++) {
							// set left border
							if (rowOffset > 0) {
								setBorder(rowIndex + rowOffset, colIndex, 0, border[0]);
							}

							// set right border
							setBorder(rowIndex + rowOffset, colIndex + colSpan - 1, 2, border[2]);
						}

						for (let colOffset = 0; colOffset < colSpan; colOffset++) {
							// set top border
							if (colOffset > 0) {
								setBorder(rowIndex, colIndex + colOffset, 1, border[1]);
							}

							// set bottom border
							setBorder(rowIndex + rowSpan - 1, colIndex + colOffset, 3, border[3]);
						}
					}
				}
			}

			// helper function to set the border for a given cell
			function setBorder(rowIndex, colIndex, borderIndex, borderValue) {
				let cell = body[rowIndex][colIndex];
				cell.border = cell.border || {};
				cell.border[borderIndex] = borderValue;
			}
		};

		let tableNode;
		let availableWidth;

		tableNode = this.tableNode;
		this.offsets = tableNode._offsets;
		this.layout = tableNode._layout;

		availableWidth = writer.context().availableWidth - this.offsets.total;
		ColumnCalculator.buildColumnWidths(tableNode.table.widths, availableWidth, this.offsets.total, tableNode);

		this.tableWidth = tableNode._offsets.total + getTableInnerContentWidth();
		this.alignTable(writer.context());
		this.rowSpanData = prepareRowSpanData();
		this.cleanUpRepeatables = false;

		// headersRows and rowsWithoutPageBreak (headerRows + keepWithHeaderRows)
		this.headerRows = 0;
		this.rowsWithoutPageBreak = 0;

		const headerRows = tableNode.table.headerRows;

		if (isPositiveInteger(headerRows)) {
			this.headerRows = headerRows;

			if (this.headerRows > tableNode.table.body.length) {
				throw new Error(`Too few rows in the table. Property headerRows requires at least ${this.headerRows}, contains only ${tableNode.table.body.length}`);
			}

			this.rowsWithoutPageBreak = this.headerRows;

			const keepWithHeaderRows = tableNode.table.keepWithHeaderRows;

			if (isPositiveInteger(keepWithHeaderRows) && !this.breakableBlocks.has(tableNode.table)) {
				this.rowsWithoutPageBreak += keepWithHeaderRows;
			}
		}

		this.dontBreakRows = !!tableNode.table.dontBreakRows && !this.breakableBlocks.has(tableNode.table.body[0]);
		this.headerInUnbreakableBlock = writer.transactionLevel > 0;

		// update the border properties of all cells before drawing any lines
		prepareCellBorders(this.tableNode.table.body);

		if (this.rowsWithoutPageBreak || this.dontBreakRows) {
			writer.beginUnbreakableBlock();
			// Draw the top border of the table
			this.drawHorizontalLine(0, writer);
			if (this.rowsWithoutPageBreak && this.dontBreakRows) {
				// We just increase the value of transactionLevel
				writer.beginUnbreakableBlock();
			}
		}
	}

	alignTable(context) {
		const freeWidth = Math.max(0, context.availableWidth - this.tableWidth);
		this.alignmentOffset = this.tableNode.tableAlignment === 'center' ? freeWidth / 2 :
			(this.tableNode.tableAlignment === 'right' ? freeWidth : 0);
		if (this.alignmentOffset) {
			// Keep the container width intact: column widths have already been resolved.
			// Row snapshots preserve this origin across page breaks.
			context.addMargin(this.alignmentOffset, -this.alignmentOffset);
		}
	}

	onRowBreak(rowIndex, writer) {
		const detachedBlock = writer.context().detachedBlock;
		return () => {
			if (writer.context().detachedBlock !== detachedBlock) {
				return;
			}
			let offset = this.rowPaddingTop + (!this.headerRows ? this.topLineWidth : 0);
			writer.context().availableHeight -= this.reservedAtBottom;
			writer.context().moveDown(offset);
		};
	}

	beginRow(rowIndex, writer) {
		this.redrawLineAboveMovedRow(writer);

		const row = this.tableNode.table.body[rowIndex];
		this.dontBreakRows = !!this.tableNode.table.dontBreakRows && !this.breakableBlocks.has(row);
		this.unbreakableRowSpanGroup = null;
		if (this.dontBreakRows) {
			const group = this.getRowSpanGroup(rowIndex);
			if (group.firstRow !== group.lastRow && !group.hasPageBreak && !this.splitRowSpanGroups.has(this.tableNode.table.body[group.firstRow])) {
				this.unbreakableRowSpanGroup = group;
			}
		}
		this.topLineWidth = this.layout.hLineWidth(rowIndex, this.tableNode);
		this.rowPaddingTop = this.layout.paddingTop(rowIndex, this.tableNode);
		this.bottomLineWidth = this.layout.hLineWidth(rowIndex + 1, this.tableNode);
		this.rowPaddingBottom = this.layout.paddingBottom(rowIndex, this.tableNode);

		this.rowCallback = this.onRowBreak(rowIndex, writer);
		writer.addListener('pageChanged', this.rowCallback);
		if (rowIndex == 0 && !this.dontBreakRows && !this.rowsWithoutPageBreak) {
			// We store the 'y' to draw later and if necessary the top border of the table
			this._tableTopBorderY = writer.context().y;
			writer.context().moveDown(this.topLineWidth);
		}

		this.rowTopPageY = writer.context().y + this.rowPaddingTop;

		const rowHasPageBreak = row.some(hasExplicitPageBreak);
		if (this.dontBreakRows && rowHasPageBreak) {
			writer.checkUnbreakableOverflow(true);
		}
		this._isCurrentRowUnbreakable = this.dontBreakRows && rowIndex > 0 && !rowHasPageBreak &&
			(!this.unbreakableRowSpanGroup || rowIndex === this.unbreakableRowSpanGroup.firstRow) &&
			!this.endsSpanBelow(row, writer);

		if (this._isCurrentRowUnbreakable) {
			writer.beginUnbreakableBlock();
		}
		this.rowTopY = writer.context().y;
		this.reservedAtBottom = this.bottomLineWidth + this.rowPaddingBottom;

		writer.context().availableHeight -= this.reservedAtBottom;

		writer.context().moveDown(this.rowPaddingTop);
	}

	/**
	 * Checks if a row span that ends in this row was laid out directly on the pages
	 * (its first row has an explicit page break) and reaches below the current position.
	 * An unbreakable block has its own coordinates, so such a row cannot use one.
	 *
	 * @param {Array<object>} row
	 * @param {object} writer
	 * @returns {boolean}
	 */
	endsSpanBelow(row, writer) {
		const context = writer.context();
		return !writer.transactionLevel && row.some(({ _columnEndingContext: end }) =>
			end && end.documentContext === context &&
			(end.page > context.page || (end.page === context.page && end.y > context.y))
		);
	}

	drawHorizontalLine(lineIndex, writer, overrideY, moveDown = true, forcePage, ignoreRowBelow = false) {
		let lineWidth = this.layout.hLineWidth(lineIndex, this.tableNode);
		if (lineWidth) {
			let style = this.layout.hLineStyle(lineIndex, this.tableNode);
			let dash;
			if (style && style.dash) {
				dash = style.dash;
			}

			let offset = lineWidth / 2;
			let currentLine = null;
			let body = this.tableNode.table.body;
			let cellAbove;
			let currentCell;
			let rowCellAbove;

			for (let i = 0, l = this.rowSpanData.length; i < l; i++) {
				let data = this.rowSpanData[i];
				let shouldDrawLine = !data.rowSpan;
				let borderColor = null;

				// draw only if the current cell requires a top border or the cell in the
				// row above requires a bottom border
				if (shouldDrawLine && i < l - 1) {
					var topBorder = false, bottomBorder = false, rowBottomBorder = false;

					// the cell in the row above
					if (lineIndex > 0) {
						cellAbove = body[lineIndex - 1][i];
						bottomBorder = cellAbove.border ? cellAbove.border[3] : this.layout.defaultBorder;
						if (bottomBorder && cellAbove.borderColor) {
							borderColor = cellAbove.borderColor[3];
						}
					}

					// the current cell
					if (lineIndex < body.length && !ignoreRowBelow) {
						currentCell = body[lineIndex][i];
						topBorder = currentCell.border ? currentCell.border[1] : this.layout.defaultBorder;
						if (topBorder && borderColor == null && currentCell.borderColor) {
							borderColor = currentCell.borderColor[1];
						}
					}

					shouldDrawLine = topBorder || bottomBorder;
				}

				if (cellAbove && cellAbove._rowSpanCurrentOffset) {
					rowCellAbove = body[lineIndex - 1 - cellAbove._rowSpanCurrentOffset][i];
					rowBottomBorder = rowCellAbove && rowCellAbove.border ? rowCellAbove.border[3] : this.layout.defaultBorder;
					if (rowBottomBorder && rowCellAbove && rowCellAbove.borderColor) {
						borderColor = rowCellAbove.borderColor[3];
					}
				}

				if (borderColor == null) {
					borderColor = typeof this.layout.hLineColor === 'function' ? this.layout.hLineColor(lineIndex, this.tableNode, i) : this.layout.hLineColor;
				}

				if (!currentLine && shouldDrawLine) {
					currentLine = { left: data.left, width: 0 };
				}

				if (shouldDrawLine) {
					let colSpanIndex = 0;
					if (rowCellAbove && rowCellAbove.colSpan && rowBottomBorder) {
						while (rowCellAbove.colSpan > colSpanIndex) {
							currentLine.width += (this.rowSpanData[i + colSpanIndex++].width || 0);
						}
						i += colSpanIndex - 1;
					} else if (cellAbove && cellAbove.colSpan && bottomBorder) {
						while (cellAbove.colSpan > colSpanIndex) {
							currentLine.width += (this.rowSpanData[i + colSpanIndex++].width || 0);
						}
						i += colSpanIndex - 1;
					} else if (currentCell && currentCell.colSpan && topBorder) {
						while (currentCell.colSpan > colSpanIndex) {
							currentLine.width += (this.rowSpanData[i + colSpanIndex++].width || 0);
						}
						i += colSpanIndex - 1;
					} else {
						currentLine.width += (this.rowSpanData[i].width || 0);
					}
				}

				let y = (overrideY || 0) + offset;

				if (shouldDrawLine) {
					if (currentLine && currentLine.width) {
						writer.addVector({
							type: 'line',
							x1: currentLine.left,
							x2: currentLine.left + currentLine.width,
							y1: y,
							y2: y,
							lineWidth: lineWidth,
							dash: dash,
							lineColor: borderColor
						}, false, isNumber(overrideY), null, forcePage);
						currentLine = null;
						cellAbove = null;
						currentCell = null;
						rowCellAbove = null;
					}
				}
			}

			if (moveDown) {
				writer.context().moveDown(lineWidth);
			}
		}
	}

	/**
	 * The line above a row is drawn before the row is placed, so it includes the top borders
	 * of the row. If the row has moved to another page or column since then, draws the line
	 * again from the row above only.
	 *
	 * @param {object} writer
	 */
	redrawLineAboveMovedRow(writer) {
		const line = this.lineAbove;
		const context = writer.context();
		// With another context, the row is in an unbreakable block that is not placed on a page yet.
		if (!line || line.context !== context || (line.page === context.page && line.x === context.x)) {
			return;
		}

		const { items } = context.pages[line.page];
		const itemsLength = items.length;

		// Use the column position and row spans the line was drawn with.
		const { x } = context;
		const { rowSpanData } = this;
		context.x = line.x;
		this.rowSpanData = line.rowSpanData;
		this.drawHorizontalLine(line.lineIndex, writer, line.y, false, line.page, true);
		context.x = x;
		this.rowSpanData = rowSpanData;

		// Put the new line in the place of the old one, so the painting order stays the same.
		// Keep the old line if the page would be left empty, because content that does not fit
		// moves to the next page only if the page has items.
		const newItems = items.splice(itemsLength);
		const backgroundLength = context.backgroundLength[line.page] || 0;
		if (newItems.length > 0 || itemsLength - line.items.length > backgroundLength) {
			items.splice(items.indexOf(line.items[0]), line.items.length, ...newItems);
		}
		this.lineAbove = null;
	}

	drawVerticalLine(x, y0, y1, vLineColIndex, writer, vLineRowIndex, beforeVLineColIndex) {
		let width = this.layout.vLineWidth(vLineColIndex, this.tableNode);
		if (width === 0) {
			return;
		}
		let style = this.layout.vLineStyle(vLineColIndex, this.tableNode);
		let dash;
		if (style && style.dash) {
			dash = style.dash;
		}

		let body = this.tableNode.table.body;
		let cellBefore;
		let currentCell;
		let borderColor;

		// the cell in the col before
		if (vLineColIndex > 0) {
			cellBefore = body[vLineRowIndex][beforeVLineColIndex];
			if (cellBefore && cellBefore.borderColor) {
				if (cellBefore.border ? cellBefore.border[2] : this.layout.defaultBorder) {
					borderColor = cellBefore.borderColor[2];
				}
			}
		}

		if (borderColor == null && cellBefore && cellBefore._rowSpanCurrentOffset) {
			let rowCellBeforeAbove = body[vLineRowIndex - cellBefore._rowSpanCurrentOffset][beforeVLineColIndex];
			if (rowCellBeforeAbove.borderColor) {
				if (rowCellBeforeAbove.border ? rowCellBeforeAbove.border[2] : this.layout.defaultBorder) {
					borderColor = rowCellBeforeAbove.borderColor[2];
				}
			}
		}

		// the current cell
		if (borderColor == null && vLineColIndex < body[vLineRowIndex].length) {
			currentCell = body[vLineRowIndex][vLineColIndex];
			if (currentCell && currentCell.borderColor) {
				if (currentCell.border ? currentCell.border[0] : this.layout.defaultBorder) {
					borderColor = currentCell.borderColor[0];
				}
			}
		}

		if (borderColor == null && currentCell && currentCell._rowSpanCurrentOffset) {
			let rowCurrentCellAbove = body[vLineRowIndex - currentCell._rowSpanCurrentOffset][vLineColIndex];
			if (rowCurrentCellAbove.borderColor) {
				if (rowCurrentCellAbove.border ? rowCurrentCellAbove.border[0] : this.layout.defaultBorder) {
					borderColor = rowCurrentCellAbove.borderColor[0];
				}
			}
		}

		if (borderColor == null) {
			borderColor = typeof this.layout.vLineColor === 'function' ? this.layout.vLineColor(vLineColIndex, this.tableNode, vLineRowIndex) : this.layout.vLineColor;
		}

		writer.addVector({
			type: 'line',
			x1: x + width / 2,
			x2: x + width / 2,
			y1: y0,
			y2: y1,
			lineWidth: width,
			dash: dash,
			lineColor: borderColor
		}, false, true);
	}

	endTable(writer) {
		if (this.cleanUpRepeatables) {
			writer.popFromRepeatables();
		}
		if (this.alignmentOffset) {
			writer.context().addMargin(-this.alignmentOffset, this.alignmentOffset);
		}
	}

	getRowSpanGroup(rowIndex) {
		const body = this.tableNode.table.body;
		if (!this.rowSpanGroups) {
			// Index connected spans once per table layout, including transitive overlaps.
			this.rowSpanGroups = new Array(body.length);
			for (let firstRow = 0; firstRow < body.length;) {
				let lastRow = firstRow;
				let hasPageBreak = false;
				for (let i = firstRow; i <= lastRow; i++) {
					body[i].forEach(cell => {
						lastRow = Math.max(lastRow, i + (cell.rowSpan || 1) - 1);
						hasPageBreak = hasPageBreak || hasExplicitPageBreak(cell);
					});
				}
				const group = { firstRow, lastRow, hasPageBreak };
				for (let i = firstRow; i <= lastRow; i++) {
					this.rowSpanGroups[i] = group;
				}
				firstRow = lastRow + 1;
			}
		}
		return this.rowSpanGroups[rowIndex];
	}

	releaseRowSpans(rowIndex) {
		const body = this.tableNode.table.body;
		const { firstRow, lastRow } = this.getRowSpanGroup(rowIndex);
		if (firstRow === lastRow) {
			return;
		}
		for (let i = firstRow; i <= lastRow; i++) {
			this.breakableBlocks.add(body[i]);
			// Discard temporary contexts only within this connected span group.
			body[i].forEach(cell => delete cell._columnEndingContext);
		}
		delete this.tableNode._breaksBySpan;
		delete this.tableNode._bottomByPage;
	}

	retryRowSpanGroup(group) {
		if (group.contentExtendsPastRow) {
			this.releaseRowSpans(group.firstRow);
		} else {
			// Preserve whole rows when spanning content fits within its originating row.
			this.splitRowSpanGroups.add(this.tableNode.table.body[group.firstRow]);
		}
	}

	/**
	 * Commits the block with the header and the rows kept with it. A span that continues below
	 * the block needs space for its whole content, and its end has to follow the block to the page.
	 *
	 * @param {number} rowIndex Last row in the block
	 * @param {object} writer
	 * @returns {boolean} true if the block does not fit on a page
	 */
	commitKeptRows(rowIndex, writer) {
		const block = writer.context();
		const { y: blockY, availableHeight: blockAvailableHeight } = block;
		const spanEnds = [];
		this.tableNode.table.body.slice(0, rowIndex + 1).forEach((row, index) => row.forEach(cell => {
			const end = cell._endingCell?._columnEndingContext;
			if (end && end.documentContext === block && index + cell.rowSpan - 1 > rowIndex) {
				spanEnds.push(end);
			}
		}));

		const reserved = Math.max(0, ...spanEnds.map(end => end.y - blockY));
		block.moveDown(reserved);
		const overflowed = writer.commitUnbreakableBlock();
		const context = writer.context();
		context.moveDown(-reserved);

		if (context !== block) {
			spanEnds.forEach(end => {
				end.documentContext = context;
				end.page = context.page;
				end.y += context.y - blockY;
				end.availableHeight += context.availableHeight - blockAvailableHeight;
			});
		}

		return overflowed;
	}

	endRow(rowIndex, writer, pageBreaks) {
		const getLineXs = () => {
			let result = [];
			let cols = 0;

			for (let i = 0, l = this.tableNode.table.body[rowIndex].length; i < l; i++) {
				if (!cols) {
					result.push({ x: this.rowSpanData[i].left, index: i });

					let item = this.tableNode.table.body[rowIndex][i];
					cols = (item._colSpan || item.colSpan || 0);
				}
				if (cols > 0) {
					cols--;
				}
			}

			result.push({ x: this.rowSpanData[this.rowSpanData.length - 1].left, index: this.rowSpanData.length - 1 });

			return result;
		};

		writer.removeListener('pageChanged', this.rowCallback);
		writer.context().moveDown(this.layout.paddingBottom(rowIndex, this.tableNode));
		writer.context().availableHeight += this.reservedAtBottom;

		let endingPage = writer.context().page;
		let endingY = writer.context().y;

		const group = this.unbreakableRowSpanGroup;
		if (group && !group.contentExtendsPastRow) {
			group.contentExtendsPastRow = this.tableNode.table.body[rowIndex].some(cell => {
				const end = cell._endingCell?._columnEndingContext;
				return end && (end.page > endingPage || (end.page === endingPage && end.y > endingY));
			});
		}

		let xs = getLineXs();

		let ys = [];

		let hasBreaks = pageBreaks && pageBreaks.length > 0;
		let body = this.tableNode.table.body;

		ys.push({
			y0: this.rowTopY,
			page: hasBreaks ? pageBreaks[0].prevPage : endingPage
		});

		if (hasBreaks) {
			for (let i = 0, l = pageBreaks.length; i < l; i++) {
				let pageBreak = pageBreaks[i];
				ys[ys.length - 1].y1 = pageBreak.prevY;

				ys.push({ y0: pageBreak.y, page: pageBreak.prevPage + 1 });
			}
		}

		ys[ys.length - 1].y1 = endingY;

		let skipOrphanePadding = (ys[0].y1 - ys[0].y0 === this.rowPaddingTop);
		if (rowIndex === 0 && !skipOrphanePadding && !this.rowsWithoutPageBreak && !this.dontBreakRows) {
			// Draw the top border of the table
			let pageTableStartedAt = null;
			if (pageBreaks && pageBreaks.length > 0) {
				// Get the page where table started at
				pageTableStartedAt = pageBreaks[0].prevPage;
			}
			this.drawHorizontalLine(0, writer, this._tableTopBorderY, false, pageTableStartedAt);
		}
		if (skipOrphanePadding && hasBreaks) {
			// Only the top padding of the row fit on the first page, its content starts on the next page.
			this.redrawLineAboveMovedRow(writer);
		}
		for (let yi = (skipOrphanePadding ? 1 : 0), yl = ys.length; yi < yl; yi++) {
			let willBreak = yi < ys.length - 1;
			let rowBreakWithoutHeader = (yi > 0 && !this.headerRows);
			let hzLineOffset = rowBreakWithoutHeader ? 0 : this.topLineWidth;
			let y1 = ys[yi].y0;
			let y2 = ys[yi].y1;

			if (willBreak) {
				y2 = y2 + this.rowPaddingBottom;
			}

			if (writer.context().page != ys[yi].page) {
				writer.context().page = ys[yi].page;

				//TODO: buggy, availableHeight should be updated on every pageChanged event
				// TableProcessor should be pageChanged listener, instead of processRow
				this.reservedAtBottom = 0;
			}

			// Draw horizontal lines before the vertical lines so they are not overridden
			// A height break has already accounted for the borders on both pages.
			if (willBreak && this.layout.hLineWhenBroken !== false) {
				// The next row is not on this page, so it does not decide this line.
				this.drawHorizontalLine(rowIndex + 1, writer, y2, !pageBreaks[yi].byHeight, undefined, true);
			}
			if (rowBreakWithoutHeader && this.layout.hLineWhenBroken !== false) {
				this.drawHorizontalLine(rowIndex, writer, y1, !pageBreaks[yi - 1].byHeight);
			}

			let alignmentBottomPosition;
			for (let i = 0, l = xs.length; i < l; i++) {
				let leftCellBorder = false;
				let rightCellBorder = false;
				let colIndex = xs[i].index;

				// current cell
				if (colIndex < body[rowIndex].length) {
					let cell = body[rowIndex][colIndex];
					leftCellBorder = cell.border ? cell.border[0] : this.layout.defaultBorder;
					rightCellBorder = cell.border ? cell.border[2] : this.layout.defaultBorder;
				}

				// before cell
				if (colIndex > 0 && !leftCellBorder) {
					let cell = body[rowIndex][colIndex - 1];
					leftCellBorder = cell.border ? cell.border[2] : this.layout.defaultBorder;
				}

				// after cell
				if (colIndex + 1 < body[rowIndex].length && !rightCellBorder) {
					let cell = body[rowIndex][colIndex + 1];
					rightCellBorder = cell.border ? cell.border[0] : this.layout.defaultBorder;
				}

				if (leftCellBorder) {
					this.drawVerticalLine(xs[i].x, y1 - hzLineOffset, y2 + this.bottomLineWidth, xs[i].index, writer, rowIndex, xs[i - 1] ? xs[i - 1].index : null);
				}

				if (i < l - 1) {
					body[rowIndex][colIndex]._willBreak = body[rowIndex][colIndex]._willBreak ?? willBreak;
					let bottomY = this.dontBreakRows ? y2 + this.bottomLineWidth : y2 + (this.bottomLineWidth / 2);
					if (willBreak || this.dontBreakRows) {
						bottomY = bottomY - this.rowPaddingBottom;
					}
					bottomY -= this.reservedAtBottom;
					if (body[rowIndex][colIndex]._bottomY === undefined) {
						body[rowIndex][colIndex]._bottomY = bottomY;
					}
					const spanOffset = body[rowIndex][colIndex]._rowSpanCurrentOffset || 0;
					const firstPage = body[rowIndex - spanOffset][colIndex]._verticalAlignmentFirstPage;
					if (firstPage) {
						firstPage.hasPageBreak = firstPage.hasPageBreak || hasBreaks;
						if (!alignmentBottomPosition) {
							alignmentBottomPosition = writer.getCurrentPositionOnPage();
							// Whole rows end before their bottom padding; split rows use the break boundary.
							alignmentBottomPosition.top = this.dontBreakRows && !hasBreaks ? y2 - this.rowPaddingBottom : bottomY;
						}
						firstPage.ends.push(alignmentBottomPosition);
					}
					body[rowIndex][colIndex]._rowTopPageY = this.rowTopPageY;
					if (this.dontBreakRows) {
						body[rowIndex][colIndex]._rowTopPageYPadding = this.rowPaddingTop;
					}

					body[rowIndex][colIndex]._lastPageNumber = ys[yi].page + 1;

					let fillColor = body[rowIndex][colIndex]._fillColor;
					let fillOpacity = body[rowIndex][colIndex]._fillOpacity;
					if (!fillColor) {
						fillColor = typeof this.layout.fillColor === 'function' ? this.layout.fillColor(rowIndex, this.tableNode, colIndex) : this.layout.fillColor;
					}
					if (!isNumber(fillOpacity)) {
						fillOpacity = typeof this.layout.fillOpacity === 'function' ? this.layout.fillOpacity(rowIndex, this.tableNode, colIndex) : this.layout.fillOpacity;
					}
					var overlayPattern = body[rowIndex][colIndex].overlayPattern;
					var overlayOpacity = body[rowIndex][colIndex].overlayOpacity;
					if (fillColor || overlayPattern) {
						let widthLeftBorder = leftCellBorder ? this.layout.vLineWidth(colIndex, this.tableNode) : 0;
						let widthRightBorder;
						if ((colIndex === 0 || colIndex + 1 == body[rowIndex].length) && !rightCellBorder) {
							widthRightBorder = this.layout.vLineWidth(colIndex + 1, this.tableNode);
						} else if (rightCellBorder) {
							widthRightBorder = this.layout.vLineWidth(colIndex + 1, this.tableNode) / 2;
						} else {
							widthRightBorder = 0;
						}

						let x1f = this.dontBreakRows ? xs[i].x + widthLeftBorder : xs[i].x + (widthLeftBorder / 2);
						let y1f = this.dontBreakRows ? y1 : y1 - (hzLineOffset / 2);
						let x2f = xs[i + 1].x + widthRightBorder;
						let y2f = this.dontBreakRows ? y2 + this.bottomLineWidth : y2 + (this.bottomLineWidth / 2);
						var bgWidth = x2f - x1f;
						var bgHeight = y2f - y1f;
						if (fillColor) {
							writer.addVector({
								type: 'rect',
								x: x1f,
								y: y1f,
								w: bgWidth,
								h: bgHeight,
								lineWidth: 0,
								color: fillColor,
								fillOpacity: fillOpacity,
								// mark if we are in an unbreakable block,
								// fills inside a vertical alignment block of this unbreakable block keep their position
								_isFillColorFromUnbreakable: !!writer.transactionLevel && !writer.getOpenVerticalAlignment()
							}, false, true, writer.getBackgroundInsertIndex());
						}

						if (overlayPattern) {
							writer.addVector({
								type: 'rect',
								x: x1f,
								y: y1f,
								w: bgWidth,
								h: bgHeight,
								lineWidth: 0,
								color: overlayPattern,
								fillOpacity: overlayOpacity
							}, false, true);
						}
					}
				}
			}
		}

		writer.context().page = endingPage;
		writer.context().y = endingY;

		let row = this.tableNode.table.body[rowIndex];
		for (let i = 0, l = row.length; i < l; i++) {
			if (row[i].rowSpan) {
				this.rowSpanData[i].rowSpan = row[i].rowSpan;

				// fix colSpans
				if (row[i].colSpan && row[i].colSpan > 1) {
					for (let j = 1; j < row[i].rowSpan; j++) {
						this.tableNode.table.body[rowIndex + j][i]._colSpan = row[i].colSpan;
					}
				}

				// fix rowSpans
				if (row[i].rowSpan && row[i].rowSpan > 1) {
					for (let j = 1; j < row[i].rowSpan; j++) {
						this.tableNode.table.body[rowIndex + j][i]._rowSpanCurrentOffset = j;
					}
				}
			}

			if (this.rowSpanData[i].rowSpan > 0) {
				this.rowSpanData[i].rowSpan--;
			}
		}

		const pageItems = writer.context().getCurrentPage().items;
		const itemsBeforeLine = pageItems.length;
		this.drawHorizontalLine(rowIndex + 1, writer);
		let lineItemsCount = pageItems.length - itemsBeforeLine;

		if (this.headerRows && rowIndex === this.headerRows - 1) {
			this.headerRepeatable = writer.currentBlockToRepeatable();
		}

		const shouldCommitCurrentRowUnbreakable = this.dontBreakRows &&
			(group ? rowIndex === group.lastRow : rowIndex === 0 || this._isCurrentRowUnbreakable);

		if (shouldCommitCurrentRowUnbreakable) {
			const firstRow = group ? group.firstRow : rowIndex;
			const pageChangedCallback = () => {
				if (firstRow > 0 && !this.headerRows && this.layout.hLineWhenBroken !== false) {
					// Draw the top border of the row after a page break
					this.drawHorizontalLine(firstRow, writer);
				}
			};

			writer.addListener('pageChanged', pageChangedCallback);

			if (writer.commitUnbreakableBlock()) {
				// The layout is repeated, the line may not be on the page.
				lineItemsCount = 0;
				if (group) {
					this.retryRowSpanGroup(group);
				} else {
					this.breakableBlocks.add(body[rowIndex]);
					this.releaseRowSpans(rowIndex);
				}
			}

			writer.removeListener('pageChanged', pageChangedCallback);
			this.redrawLineAboveMovedRow(writer);
		}

		this._isCurrentRowUnbreakable = false;

		const headerEndRow = Math.min(this.rowsWithoutPageBreak, body.length) - 1;
		if (this.headerRepeatable && rowIndex >= headerEndRow && (!group || rowIndex === group.lastRow)) {
			if (this.commitKeptRows(rowIndex, writer)) {
				lineItemsCount = 0;
				if (rowIndex > headerEndRow) {
					// Retry the span separately from the mandatory header and its kept rows.
					this.retryRowSpanGroup(group);
				} else if (this.rowsWithoutPageBreak === this.headerRows) {
					throw new Error('Table header cannot fit on a page within the available space.');
				} else {
					// Release keepWithHeaderRows, but always preserve the repeating header.
					this.breakableBlocks.add(this.tableNode.table);
					this.releaseRowSpans(rowIndex);
				}
			}
			// Nested headers are measured with their enclosing block and repeated after it is released.
			if (!this.headerInUnbreakableBlock) {
				writer.pushToRepeatables(this.headerRepeatable);
				this.cleanUpRepeatables = true;
			}
			this.headerRepeatable = null;
		}

		// Remember the line in case the next row moves. Rows of a row span group kept in one block
		// move together, so only the line below their last row is needed.
		if (!group || rowIndex === group.lastRow) {
			const context = writer.context();
			const { items } = context.getCurrentPage();
			this.lineAbove = lineItemsCount === 0 ? null : {
				lineIndex: rowIndex + 1,
				context,
				page: context.page,
				x: context.x,
				y: context.y - this.bottomLineWidth,
				// Committing a block copies its items, but the line stays last on the page.
				items: items.slice(items.length - lineItemsCount),
				rowSpanData: this.rowSpanData.map(data => ({ ...data }))
			};
		}
	}
}

export default TableProcessor;
