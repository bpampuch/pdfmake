// Fixed build operations using Node APIs, without a shell/glob/watch dependency tree.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
function destination(relative) {
	const target = path.resolve(root, relative);
	if (!target.startsWith(root + path.sep)) throw new Error('Build target must remain inside the repository');
	return target;
}
switch (process.argv[2]) {
	case 'clean':
		for (const name of ['js', 'build']) fs.rmSync(destination(name), { recursive: true, force: true });
		break;
	case 'fonts': {
		const target = destination('build/fonts/Roboto');
		fs.mkdirSync(target, { recursive: true });
		for (const entry of fs.readdirSync(path.join(root, 'fonts/Roboto'), { withFileTypes: true })) {
			if (entry.isFile()) fs.copyFileSync(path.join(root, 'fonts/Roboto', entry.name), path.join(target, entry.name));
		}
		const output = execFileSync(process.execPath, [require.resolve('brfs/bin/cmd.js'), './src/browser-extensions/fonts/Roboto.js'], { cwd: root, maxBuffer: 16 * 1024 * 1024 });
		fs.writeFileSync(destination('build/fonts/Roboto.js'), output);
		break;
	}
	default:
		throw new Error('Expected one of: clean, fonts');
}
