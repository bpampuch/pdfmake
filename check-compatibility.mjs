import { runChecks } from 'es-check';
import { supportedBrowsers } from './rolldown.browser.config.mjs';
import { supportedNode } from './rolldown.node.config.mjs';

const checks = [
	{ targets: supportedBrowsers, files: 'build/**/*.js' },
	{ targets: supportedNode, files: 'js/**/*.cjs' },
	{ targets: supportedNode, files: 'js/**/*.mjs', module: true }
];

const unsupportedFeatures = new Map();
const otherErrors = [];

for (const { targets, files, module = false } of checks) {
	const browserslistQuery = Object.entries(targets).map(([name, version]) => `${name} ${version}`).join(', ');
	console.log(`Checking ${files} against ${browserslistQuery}`);
	const result = await runChecks([{
		files,
		module,
		checkBrowser: true,
		browserslistQuery,
		checkFeatures: true,
		checkForPolyfills: true
	}]);

	for (const { file, err } of result.errors) {
		if (!err.features?.length) {
			otherErrors.push(`${file}: ${err.message}`);
			continue;
		}

		for (const feature of err.features) {
			const targetGroups = unsupportedFeatures.get(feature) ?? new Map();
			const group = targetGroups.get(browserslistQuery) ?? {
				files: new Set(),
				runtimes: err.browserDetails?.[feature] ?? []
			};
			group.files.add(file);
			targetGroups.set(browserslistQuery, group);
			unsupportedFeatures.set(feature, targetGroups);
		}
	}

	if (!result.success) {
		process.exitCode = 1;
	}
}

if (unsupportedFeatures.size) {
	console.error('\nUnsupported JavaScript features');
	for (const [feature, targetGroups] of unsupportedFeatures) {
		console.error(`\n${feature}`);
		for (const [targets, { files, runtimes }] of targetGroups) {
			console.error(`  Files: ${[...files].sort().join(', ')}`);
			for (const { name, version, requiredVersion } of runtimes) {
				const requirement = requiredVersion === false ? 'no support' : `available from ${requiredVersion}`;
				console.error(`    - ${name} ${version} (${requirement})`);
			}
			if (!runtimes.length) {
				console.error(`    - Requires a newer ECMAScript version for ${targets}`);
			}
		}
	}
}

if (otherErrors.length) {
	console.error('\nCompatibility check errors');
	for (const error of otherErrors) {
		console.error(`  - ${error}`);
	}
}
