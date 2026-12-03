const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  page.on('console', m => console.log('BROWSER LOG:', m.type(), m.text()));
  page.on('pageerror', e => console.error('PAGE ERROR:', e.message));
  await page.goto('http://localhost:3000/promo');
  await page.waitForTimeout(1000);
  console.log('Clicking play button...');
  await page.locator('button:has-text("Play Motion Promo")').click();
  await page.waitForTimeout(4000);
  const screenshot = await page.screenshot({ path: 'scripts/test_screen.png' });
  console.log('Screenshot taken!');
  await browser.close();
})();
