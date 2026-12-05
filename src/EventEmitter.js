const originalListener = Symbol('originalListener');

function validateListener(listener) {
	if (typeof listener !== 'function') {
		throw new TypeError('The listener must be a function');
	}
}

class EventEmitter {
	constructor() {
		this._listeners = Object.create(null);
	}

	on(event, listener) {
		validateListener(listener);
		if (!this._listeners[event]) {
			this._listeners[event] = [];
		}
		this._listeners[event].push(listener);
		return this;
	}

	addListener(event, listener) {
		return this.on(event, listener);
	}

	once(event, listener) {
		validateListener(listener);
		let fired = false;
		const wrapper = (...args) => {
			// A nested emit may already have called this wrapper from another snapshot.
			if (fired) {
				return;
			}
			fired = true;
			this.off(event, wrapper);
			Reflect.apply(listener, this, args);
		};
		wrapper[originalListener] = listener;
		return this.on(event, wrapper);
	}

	off(event, listener) {
		validateListener(listener);
		const listeners = this._listeners[event];
		if (listeners) {
			for (let index = listeners.length - 1; index >= 0; index--) {
				const registered = listeners[index];
				if (registered === listener || registered[originalListener] === listener) {
					listeners.splice(index, 1);
					break;
				}
			}
			if (listeners.length === 0) {
				delete this._listeners[event];
			}
		}
		return this;
	}

	removeListener(event, listener) {
		return this.off(event, listener);
	}

	emit(event, ...args) {
		const listeners = this._listeners[event];
		if (!listeners) {
			if (event === 'error') {
				const [cause] = args;
				if (cause instanceof Error) {
					throw cause;
				}
				const error = new Error('Unhandled error event');
				error.code = 'ERR_UNHANDLED_ERROR';
				error.context = cause;
				throw error;
			}
			return false;
		}
		for (const listener of listeners.slice()) {
			Reflect.apply(listener, this, args);
		}
		return true;
	}
}

export default EventEmitter;
