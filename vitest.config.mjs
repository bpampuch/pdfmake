import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		globals: true,
		slowTestThreshold: 20000,
		projects: [
			{
				extends: true,
				test: {
					name: { label: 'unit', color: 'green' },
					include: ['tests/unit/**/*.spec.js']
				}
			},
			{
				extends: true,
				test: {
					name: { label: 'integration', color: 'green' },
					include: ['tests/integration/**/*.spec.js']
				}
			},
			{
				extends: true,
				test: {
					name: { label: 'browser', color: 'green' },
					include: ['tests/browser/**/*.spec.js']
				}
			},
			{
				extends: true,
				test: {
					name: { label: 'node', color: 'green' },
					include: ['tests/node/**/*.spec.js']
				}
			}
		]
	}
});
