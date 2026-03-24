const fs = require('fs');
const path = require('path');

const sourceDir = path.resolve(__dirname, '..');
const distDir = path.resolve(__dirname, '../dist');

// Ensure dist directory exists
if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

// Copy splash.html
const splashSrc = path.join(sourceDir, 'splash.html');
const splashDest = path.join(distDir, 'splash.html');

if (fs.existsSync(splashSrc)) {
  fs.copyFileSync(splashSrc, splashDest);
  console.log('✓ splash.html copied to dist/');
} else {
  console.warn('⚠ splash.html not found at', splashSrc);
}

// Copy assets folder
const assetsSrc = path.join(sourceDir, 'assets');
const assetsDest = path.join(distDir, 'assets');

if (fs.existsSync(assetsSrc)) {
  if (fs.existsSync(assetsDest)) {
    fs.rmSync(assetsDest, { recursive: true });
  }
  
  function copyDir(src, dst) {
    fs.mkdirSync(dst, { recursive: true });
    fs.readdirSync(src).forEach(file => {
      const srcFile = path.join(src, file);
      const dstFile = path.join(dst, file);
      if (fs.lstatSync(srcFile).isDirectory()) {
        copyDir(srcFile, dstFile);
      } else {
        fs.copyFileSync(srcFile, dstFile);
      }
    });
  }

  copyDir(assetsSrc, assetsDest);
  console.log('✓ assets folder copied to dist/');
} else {
  console.warn('⚠ assets folder not found at', assetsSrc);
}
