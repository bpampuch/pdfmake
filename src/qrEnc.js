import { correction, generate } from 'lean-qr';

function buildCanvas(data, options) {
	const canvas = [];
	const background = options.background || '#fff';
	const foreground = options.foreground || '#000';
	const padding = options.padding || 0;
	const eccLevel = (options.eccLevel || 'L').toUpperCase();
	if (!Object.hasOwn(correction, eccLevel)) {
		throw new Error('Invalid QR error correction level');
	}

	const version = Number(options.version || -1);
	const fixedVersion = version < 0 ? undefined : version;
	if (fixedVersion !== undefined && (!Number.isInteger(fixedVersion) || fixedVersion < 1 || fixedVersion > 40)) {
		throw new Error('Invalid QR version. It must be between 1 and 40');
	}

	const mask = Number(options.mask ?? -1);
	if (!Number.isInteger(mask) || mask < -1 || mask > 7) {
		throw new Error('Invalid QR mask. It must be between 0 and 7 or -1 for automatic selection');
	}

	const matrix = generate(data, {
		minVersion: fixedVersion,
		maxVersion: fixedVersion,
		minCorrectionLevel: correction[eccLevel],
		maxCorrectionLevel: correction[eccLevel],
		mask: mask === -1 ? null : mask
	});

	const modSize = Math.floor(options.fit ? options.fit / matrix.size : 5);
	const paddingXY = modSize * padding;
	const size = matrix.size * modSize + paddingXY * 2;

	canvas.push({
		type: 'rect',
		x: 0, y: 0, w: size, h: size, lineWidth: 0, color: background
	});

	for (let y = 0; y < matrix.size; y++) {
		for (let x = 0; x < matrix.size; x++) {
			if (matrix.get(x, y)) {
				canvas.push({
					type: 'rect',
					x: modSize * x + paddingXY,
					y: modSize * y + paddingXY,
					w: modSize,
					h: modSize,
					lineWidth: 0,
					color: foreground
				});
			}
		}
	}

	return { canvas, size };
}

function measure(node) {
	const { canvas, size } = buildCanvas(node.qr, node);
	node._canvas = canvas;
	node._width = node._height = node._minWidth = node._maxWidth = node._minHeight = node._maxHeight = size;
	return node;
}

export default {
	measure
};
