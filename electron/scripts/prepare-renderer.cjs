const fs = require('fs');
const path = require('path');

const sourceDir = path.resolve(__dirname, '../../frontend/dist');
const targetDir = path.resolve(__dirname, '../renderer');

if (!fs.existsSync(sourceDir)) {
  throw new Error(`Frontend build not found: ${sourceDir}`);
}

if (fs.existsSync(targetDir)) {
  fs.rmSync(targetDir, { recursive: true, force: true });
}

fs.mkdirSync(targetDir, { recursive: true });
fs.cpSync(sourceDir, targetDir, { recursive: true });

console.log(`Renderer prepared: ${targetDir}`);
