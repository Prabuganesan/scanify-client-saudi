import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const clientName = packageJson.name;

const srcDir = path.resolve('dist');
const destDir = path.resolve(`../scanify-core/kodivian_scanify/public/clients/${clientName}`);

console.log(`Building ${clientName}...`);
execSync('npx vite build', { stdio: 'inherit' });

console.log(`Cleaning target directory: ${destDir}`);
fs.rmSync(destDir, { recursive: true, force: true });

console.log(`Creating target directory: ${destDir}`);
fs.mkdirSync(destDir, { recursive: true });

console.log(`Copying dist/ content to: ${destDir}`);
fs.cpSync(srcDir, destDir, { recursive: true });
console.log('Deploy complete!');


