import assert from 'node:assert/strict';
import EventEmitter from '../../src/EventEmitter.js';

describe('EventEmitter', function () {
	it('supports the layout listener methods and passes arguments with the emitter as this', function () {
		const emitter = new EventEmitter();
		const calls = [];
		function listener(...args) {
			assert.equal(this, emitter);
			calls.push(args);
		}

		assert.equal(emitter.addListener('pageAdded', listener), emitter);
		assert.equal(emitter.emit('pageAdded', 1, 2), true);
		assert.equal(emitter.removeListener('pageAdded', listener), emitter);
		assert.equal(emitter.emit('pageAdded', 3), false);
		assert.deepEqual(calls, [[1, 2]]);
	});

	it('returns true when the only listener removes itself and preserves this for once', function () {
		const emitter = new EventEmitter();
		const event = Symbol('event');
		assert.equal(emitter.once(event, function (value) {
			assert.equal(this, emitter);
			assert.equal(value, 42);
		}), emitter);

		assert.equal(emitter.emit(event, 42), true);
		assert.equal(emitter.emit(event), false);
	});

	it('calls a once listener only once across nested emits', function () {
		const emitter = new EventEmitter();
		const calls = [];

		emitter.on('pageChanged', nested => {
			if (!nested) {
				emitter.emit('pageChanged', true);
			}
		});
		emitter.once('pageChanged', nested => calls.push(nested));

		emitter.emit('pageChanged', false);
		assert.deepEqual(calls, [true]);
	});

	it('removes the most recent registration, including once by its original callback', function () {
		const emitter = new EventEmitter();
		const calls = [];
		const listener = () => calls.push('shared');

		emitter.on('pageChanged', listener);
		emitter.on('pageChanged', () => calls.push('middle'));
		emitter.once('pageChanged', listener);
		emitter.on('pageChanged', listener);
		assert.equal(emitter.off('pageChanged', listener), emitter);
		emitter.removeListener('pageChanged', listener);

		emitter.emit('pageChanged');
		assert.deepEqual(calls, ['shared', 'middle']);
	});

	it('applies listener changes only to subsequent emits', function () {
		const emitter = new EventEmitter();
		const calls = [];
		const removed = () => calls.push('removed');

		emitter.once('lineAdded', () => {
			emitter.off('lineAdded', removed);
			emitter.on('lineAdded', () => calls.push('added'));
		});
		emitter.on('lineAdded', removed);

		emitter.emit('lineAdded');
		emitter.emit('lineAdded');
		assert.deepEqual(calls, ['removed', 'added']);
	});

	it('throws on unhandled error events and dispatches handled errors', function () {
		const emitter = new EventEmitter();
		const error = new Error('test');

		assert.throws(() => emitter.emit('error', error), thrown => thrown === error);
		assert.throws(() => emitter.emit('error', 'test'), { code: 'ERR_UNHANDLED_ERROR', context: 'test' });
		emitter.once('error', cause => assert.equal(cause, error));
		assert.equal(emitter.emit('error', error), true);
	});

	it('validates listeners when they are registered or removed', function () {
		const emitter = new EventEmitter();
		assert.throws(() => emitter.on('event', null), TypeError);
		assert.throws(() => emitter.once('event', null), TypeError);
		assert.throws(() => emitter.off('event', null), TypeError);
	});
});
