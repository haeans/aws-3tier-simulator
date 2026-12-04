// 캔버스 화면 기준선: 52-5 디자인 변경 전후 비교용
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { openApp } = require('./helpers');

// icons/는 이 PC에만 있다 (npm run icons). 없으면 그림이 달라져 비교할 수 없다
const hasIcons = fs.existsSync(path.join(__dirname, '..', 'icons'));

for (const key of ['basic', 'ha', 'hybrid', 'serverless']) {
  test(`화면 기준선: ${key}`, async ({ page }) => {
    test.skip(!hasIcons, 'icons/ 없음 (npm run icons)');
    await openApp(page);
    await page.evaluate(k => loadExample(k), key);
    await expect(page.locator('#canvas-wrap')).toHaveScreenshot(`${key}.png`, {
      animations: 'disabled', mask: [page.locator('#toast')], maxDiffPixelRatio: 0.01,
    });
  });
}
