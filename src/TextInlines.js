import TextBreaker from './TextBreaker.js';
import StyleContextStack from './StyleContextStack.js';

const LEADING = /^(\s)+/g;
const TRAILING = /(\s)+$/g;

/**
 * @param {Array} array
 * @returns {Array}
 */
const flattenTextArray = array => {
	const result = [];

	function flatten(items, styles) {
		for (const item of items) {
			if (Array.isArray(item)) {
				flatten(item, styles);
			} else if (Array.isArray(item.text)) {
				// Keep named styles and direct overrides in stack order so a
				// child's named style can override an explicit parent property.
				const overrides = StyleContextStack.copyStyle(item);
				flatten(item.text, styles.concat(item.style || [], overrides));
			} else if (styles.length) {
				const leaf = typeof item === 'object' ? item : { text: item };
				result.push({ ...leaf, style: styles.concat(leaf.style || []) });
			} else {
				result.push(item);
			}
		}
	}

	flatten(Array.isArray(array) ? array : [array], []);
	return result;
};


/**
 * Text measurement utility
 */
class TextInlines {

	/**
	 * @param {object} pdfDocument object is instance of PDFDocument
	 */
	constructor(pdfDocument) {
		this.pdfDocument = pdfDocument;
	}

	/**
	 * Converts an array of strings (or inline-definition-objects) into a collection
	 * of inlines and calculated minWidth/maxWidth and their min/max widths
	 *
	 * @param {Array|object} textArray an array of inline-definition-objects (or strings)
	 * @param {StyleContextStack} styleContextStack current style stack
	 * @returns {object} collection of inlines, minWidth, maxWidth
	 */
	buildInlines(textArray, styleContextStack) {
		const getTrimmedWidth = item => {
			return Math.max(0, item.width - item.leadingCut - item.trailingCut);
		};

		let minWidth = 0;
		let maxWidth = 0;
		let currentLineWidth;

		let flattenedTextArray = flattenTextArray(textArray);

		const textBreaker = new TextBreaker();
		let brokenText = textBreaker.getBreaksByFragment(flattenedTextArray, styleContextStack);

		let measuredText = brokenText.flatMap((words, index) => this.measure(words, styleContextStack, index === 0));

		measuredText.forEach(inline => {
			minWidth = Math.max(minWidth, getTrimmedWidth(inline));

			if (!currentLineWidth) {
				currentLineWidth = { width: 0, leadingCut: inline.leadingCut, trailingCut: 0 };
			}

			currentLineWidth.width += inline.width;
			currentLineWidth.trailingCut = inline.trailingCut;

			maxWidth = Math.max(maxWidth, getTrimmedWidth(currentLineWidth));

			if (inline.lineEnd) {
				currentLineWidth = null;
			}
		});

		if (StyleContextStack.getStyleProperty({}, styleContextStack, 'noWrap', false)) {
			minWidth = maxWidth;
		}

		return {
			items: measuredText,
			minWidth: minWidth,
			maxWidth: maxWidth
		};
	}

	/**
	 * Measures the words of one fragment. They all have the same styles, so these are looked up only once.
	 *
	 * @param {Array} words
	 * @param {StyleContextStack} styleContextStack current style stack
	 * @param {boolean} isFirst whether it is the first fragment of the text
	 * @returns {Array} copies of the words with their styles and sizes
	 */
	measure(words, styleContextStack, isFirst) {
		const getStyle = (property, defaultValue) => StyleContextStack.getStyleProperty(words[0], styleContextStack, property, defaultValue);

		if (isFirst) {
			let leadingIndent = getStyle('leadingIndent', 0);
			if (leadingIndent) {
				words[0].leadingCut = -leadingIndent;
				words[0].leadingIndent = leadingIndent;
			}
		}

		const style = {
			font: this.pdfDocument.provideFont(getStyle('font', 'Roboto'), getStyle('bold', false), getStyle('italics', false)),
			alignment: getStyle('alignment', 'left'),
			fontSize: getStyle('fontSize', 12),
			fontFeatures: getStyle('fontFeatures', null),
			characterSpacing: getStyle('characterSpacing', 0),
			color: getStyle('color', 'black'),
			decoration: getStyle('decoration', null),
			decorationColor: getStyle('decorationColor', null),
			decorationStyle: getStyle('decorationStyle', null),
			decorationThickness: getStyle('decorationThickness', null),
			background: getStyle('background', null),
			link: getStyle('link', null),
			linkToPage: getStyle('linkToPage', null),
			linkToDestination: getStyle('linkToDestination', null),
			noWrap: getStyle('noWrap', null),
			opacity: getStyle('opacity', 1),
			sup: getStyle('sup', false),
			sub: getStyle('sub', false)
		};

		if (style.sup || style.sub) {
			// font size reduction taken from here: https://en.wikipedia.org/wiki/Subscript_and_superscript#Desktop_publishing
			style.fontSize *= 0.58;
		}

		const lineHeight = getStyle('lineHeight', null);
		const isCssLineHeight = lineHeight !== null && getStyle('lineHeightMode', 'fontHeight') === 'css';
		const preserveLeadingSpaces = getStyle('preserveLeadingSpaces', false);
		const preserveTrailingSpaces = getStyle('preserveTrailingSpaces', false);

		return words.map(word => {
			const item = { ...word, ...style };

			let naturalHeight = item.font.lineHeight(item.fontSize);

			item.width = this.widthOfText(item.text, item);

			if (isCssLineHeight) {
				// same as CSS: the line box is `lineHeight * fontSize` high and the height of the
				// font (ascender + descender) is centered in it (half-leading above and below)
				item.height = item.fontSize * lineHeight;
				item.naturalHeight = naturalHeight;
				item.baseline = item.font.ascender / 1000 * item.fontSize + (item.height - naturalHeight) / 2;
			} else {
				item.height = naturalHeight * (lineHeight === null ? 1 : lineHeight);
			}

			if (!item.leadingCut) {
				item.leadingCut = 0;
			}

			if (!preserveLeadingSpaces) {
				let leadingSpaces = item.text.match(LEADING);
				if (leadingSpaces) {
					item.leadingCut += this.widthOfText(leadingSpaces[0], item);
				}
			}

			item.trailingCut = 0;

			if (!preserveTrailingSpaces) {
				let trailingSpaces = item.text.match(TRAILING);
				if (trailingSpaces) {
					item.trailingCut = this.widthOfText(trailingSpaces[0], item);
				}
			}

			return item;
		});
	}

	/**
	 * Width of text
	 *
	 * @param {string} text
	 * @param {object} inline
	 * @returns {number}
	 */
	widthOfText(text, inline) {
		let width = inline.font.widthOfString(text, inline.fontSize, inline.fontFeatures);
		if (inline.characterSpacing) {
			// Include spacing after the last character to keep adjacent inlines spaced.
			width += inline.characterSpacing * Array.from(text).length;
		}
		return width;
	}

	/**
	 * Returns size of the specified string (without breaking it) using the current style
	 *
	 * @param {string} text text to be measured
	 * @param {object} styleContextStack current style stack
	 * @returns {object} size of the specified string
	 */
	sizeOfText(text, styleContextStack) {
		//TODO: refactor - extract from measure
		let fontName = StyleContextStack.getStyleProperty({}, styleContextStack, 'font', 'Roboto');
		let fontSize = StyleContextStack.getStyleProperty({}, styleContextStack, 'fontSize', 12);
		let fontFeatures = StyleContextStack.getStyleProperty({}, styleContextStack, 'fontFeatures', null);
		let bold = StyleContextStack.getStyleProperty({}, styleContextStack, 'bold', false);
		let italics = StyleContextStack.getStyleProperty({}, styleContextStack, 'italics', false);
		let lineHeightStyle = StyleContextStack.getStyleProperty({}, styleContextStack, 'lineHeight', null);
		let lineHeight = lineHeightStyle === null ? 1 : lineHeightStyle;
		let characterSpacing = StyleContextStack.getStyleProperty({}, styleContextStack, 'characterSpacing', 0);

		let font = this.pdfDocument.provideFont(fontName, bold, italics);

		let size = {
			width: this.widthOfText(text, { font: font, fontSize: fontSize, characterSpacing: characterSpacing, fontFeatures: fontFeatures }),
			height: font.lineHeight(fontSize) * lineHeight,
			fontSize: fontSize,
			lineHeight: lineHeight,
			ascender: font.ascender / 1000 * fontSize,
			descender: font.descender / 1000 * fontSize
		};

		if (lineHeightStyle !== null && StyleContextStack.getStyleProperty({}, styleContextStack, 'lineHeightMode', 'fontHeight') === 'css') {
			// distance the baseline is moved down by the half-leading (see measure)
			size.baselineOffset = (fontSize * lineHeight - font.lineHeight(fontSize)) / 2;
		}

		return size;
	}

	/**
	 * Returns size of the specified rotated string (without breaking it) using the current style
	 *
	 * @param {string} text text to be measured
	 * @param {number} angle
	 * @param {object} styleContextStack current style stack
	 * @returns {object} size of the specified string
	 */
	sizeOfRotatedText(text, angle, styleContextStack) {
		let angleRad = angle * Math.PI / -180;
		let size = this.sizeOfText(text, styleContextStack);
		return {
			width: Math.abs(size.height * Math.sin(angleRad)) + Math.abs(size.width * Math.cos(angleRad)),
			height: Math.abs(size.width * Math.sin(angleRad)) + Math.abs(size.height * Math.cos(angleRad))
		};
	}
}

export default TextInlines;
