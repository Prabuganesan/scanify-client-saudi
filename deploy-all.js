import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

console.log('Building Scanify Client...');
execSync('npx vite build', { stdio: 'inherit' });

const srcDir = path.resolve('dist');
const clients = ['kodivianscanify', 'sify', 'kpmanish', 'irctc', 'scanify'];

for (const c of clients) {
    const destDir = path.resolve(`../scanify-core/kodivian_scanify/public/clients/${c}`);
    console.log(`Cleaning target directory: ${destDir}`);
    fs.rmSync(destDir, { recursive: true, force: true });
    
    console.log(`Creating target directory: ${destDir}`);
    fs.mkdirSync(destDir, { recursive: true });
    
    console.log(`Copying dist/ content to: ${destDir}`);
    fs.cpSync(srcDir, destDir, { recursive: true });
}

console.log('All deployments complete!');
