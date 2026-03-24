const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '../../backend');
const targetRoot = path.resolve(__dirname, '../backend');

const requiredPaths = [
  { source: path.join(backendRoot, 'dist'), target: path.join(targetRoot, 'dist') },
  { source: path.join(backendRoot, 'prisma'), target: path.join(targetRoot, 'prisma') },
  { source: path.join(backendRoot, 'package.json'), target: path.join(targetRoot, 'package.json') },
  { source: path.join(backendRoot, 'node_modules'), target: path.join(targetRoot, 'node_modules') },
];

if (fs.existsSync(targetRoot)) {
  fs.rmSync(targetRoot, { recursive: true, force: true });
}

fs.mkdirSync(targetRoot, { recursive: true });

for (const item of requiredPaths) {
  if (!fs.existsSync(item.source)) {
    throw new Error(`Required backend artifact missing: ${item.source}`);
  }

  const stat = fs.statSync(item.source);
  if (stat.isDirectory()) {
    fs.cpSync(item.source, item.target, { recursive: true });
  } else {
    fs.copyFileSync(item.source, item.target);
  }
}

const envSource = path.join(backendRoot, '.env');
const envTarget = path.join(targetRoot, '.env');
if (fs.existsSync(envSource)) {
  fs.copyFileSync(envSource, envTarget);
}

console.log(`Backend prepared: ${targetRoot}`);
