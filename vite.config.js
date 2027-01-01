import fs from 'fs'
import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import { createRequire } from 'module'

// Helper to copy directories
function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// Copy PDF.js assets to public directory so they are served correctly in dev and prod
try {
  const nodeModulesPath = path.resolve('node_modules/pdfjs-dist');
  if (fs.existsSync(nodeModulesPath)) {
    copyDir(path.join(nodeModulesPath, 'wasm'), path.resolve('public/pdfjs-wasm'));
    copyDir(path.join(nodeModulesPath, 'cmaps'), path.resolve('public/cmaps'));
    copyDir(path.join(nodeModulesPath, 'standard_fonts'), path.resolve('public/standard_fonts'));
    console.log('[Antigravity] Copied PDF.js assets (wasm, cmaps, standard_fonts) to public/');
  }
} catch (err) {
  console.error('[Antigravity] Failed to copy PDF.js assets:', err);
}


function esToolkitResolver() {
  const requireInstance = createRequire(import.meta.url);
  return {
    name: 'es-toolkit-resolver',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source.startsWith('es-toolkit/compat/')) {
        const name = source.replace('es-toolkit/compat/', '');
        try {
          let basePkg;
          if (importer) {
            try {
              basePkg = requireInstance.resolve('es-toolkit/package.json', { paths: [path.dirname(importer)] });
            } catch {
              // Ignore
            }
          }
          if (!basePkg) {
            basePkg = requireInstance.resolve('es-toolkit/package.json');
          }
          const distDir = path.join(path.dirname(basePkg), 'dist', 'compat');
          const subDirs = ['array', 'object', 'math', 'predicate', 'function', 'string', 'util', 'date'];
          for (const dir of subDirs) {
            const testFile = path.join(distDir, dir, `${name}.mjs`);
            if (fs.existsSync(testFile)) {
              return testFile;
            }
          }
        } catch {
          // Ignore
        }
      }
      return null;
    },
    load(id) {
      const normalizedId = id.replace(/\\/g, '/');
      if (normalizedId.includes('es-toolkit') && normalizedId.includes('dist/compat/') && normalizedId.endsWith('.mjs')) {
        const name = path.basename(normalizedId, '.mjs');
        try {
          const content = fs.readFileSync(id, 'utf8');
          const exportRegex = new RegExp(`\\bexport\\s*\\{[^}]*\\b${name}\\b`);
          if (exportRegex.test(content)) {
            return content + `\nexport default ${name};\n`;
          }
          return content;
        } catch {
          // Ignore
        }
      }
      return null;
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  base: './',
  plugins: [
    esToolkitResolver(),
    react(),
    nodePolyfills({
      include: ['buffer', 'stream', 'string_decoder', 'util', 'process'],
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
    }),
  ],
  build: {
    minify: false
  },
  server: {
    port: 3002,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:2000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, '')
      }
    }
  }
})
