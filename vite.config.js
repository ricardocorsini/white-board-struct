import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';

const require = createRequire(import.meta.url);
const pdf = resolve(require.resolve('pdfjs-dist/package.json'), '..');
const assets = new Map([['/LICENSE', join(pdf, 'LICENSE')]]);
for (const directory of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  for (const file of readdirSync(join(pdf, directory), { withFileTypes: true })) {
    if (file.isFile()) assets.set(`/${directory}/${file.name}`, join(pdf, directory, file.name));
  }
}

// PDF.js asks for auxiliary files by their original names; serve the same files in development and offline builds.
export default defineConfig({
  plugins: [{
    name: 'whiteboard-pdf-resources',
    configureServer(server) {
      server.middlewares.use('/pdf-resources', (request, response, next) => {
        const key = request.url?.split('?')[0] ?? '';
        const file = assets.get(key);
        if (!file) return next();
        response.setHeader('Content-Type', key.endsWith('.wasm') ? 'application/wasm'
          : key.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        response.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [name, file] of assets)
        this.emitFile({ type: 'asset', fileName: `pdf-resources${name}`, source: readFileSync(file) });
    },
  }],
});
