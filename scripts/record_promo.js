const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

async function smoothScroll(page, distance, steps = 30, delay = 50) {
  for (let i = 0; i < steps; i++) {
    await page.evaluate((d) => window.scrollBy({ top: d, behavior: 'smooth' }), distance / steps);
    await page.waitForTimeout(delay);
  }
}

async function recordPromo() {
  const outputDir = path.resolve(__dirname, '../../recordings');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  console.log('🚀 Launching Playwright browser...');
  const browser = await chromium.launch({
    headless: false, // show browser so it renders with full hardware acceleration
    args: ['--start-maximized', '--no-sandbox']
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: {
      dir: outputDir,
      size: { width: 1920, height: 1080 }
    }
  });

  const page = await context.newPage();

  console.log('🎬 [Scene 1] Opening Homepage...');
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);

  // Smooth scroll down the hero and features
  console.log('📜 Scrolling through Homepage showcase...');
  await smoothScroll(page, 700, 25, 40);
  await page.waitForTimeout(1500);

  // Hover over product cards if visible
  const cards = page.locator('a[href*="/product/"], div[class*="group"]');
  const count = await cards.count();
  if (count > 0) {
    try {
      await cards.first().hover();
      await page.waitForTimeout(1200);
    } catch (e) {}
  }

  await smoothScroll(page, 900, 25, 40);
  await page.waitForTimeout(1500);

  console.log('🎬 [Scene 2] Navigating to Frequency Graph / Visualizer...');
  try {
    await page.goto('http://localhost:3000/graph', { waitUntil: 'networkidle', timeout: 15000 });
    await page.waitForTimeout(2500);
    // Smooth scroll down the graph page
    await smoothScroll(page, 400, 20, 50);
    await page.waitForTimeout(2000);
  } catch (err) {
    console.log('Notice: /graph navigation skipped or failed, moving to collection...');
  }

  console.log('🎬 [Scene 3] Navigating to Collection Page...');
  try {
    await page.goto('http://localhost:3000/collection', { waitUntil: 'networkidle', timeout: 15000 });
    await page.waitForTimeout(2500);
    await smoothScroll(page, 600, 25, 40);
    await page.waitForTimeout(2000);
  } catch (err) {
    console.log('Notice: /collection navigation skipped...');
  }

  console.log('🎬 [Scene 4] Navigating to Product Detail Page...');
  try {
    // Try to click first product or go to prod-chu3
    const productLink = page.locator('a[href*="/product/"]').first();
    if (await productLink.isVisible({ timeout: 3000 }).catch(() => false)) {
      await productLink.click();
    } else {
      await page.goto('http://localhost:3000/product/prod-chu3', { waitUntil: 'networkidle', timeout: 15000 });
    }
    await page.waitForTimeout(3000);
    await smoothScroll(page, 500, 25, 40);
    await page.waitForTimeout(2000);
  } catch (err) {
    console.log('Notice: Product detail navigation:', err.message);
  }

  console.log('🛑 Finishing recording...');
  await page.waitForTimeout(1500);
  
  const video = page.video();
  await page.close();
  await context.close();
  await browser.close();

  const videoPath = await video.path();
  const finalTarget = path.join(outputDir, 'tonalzone-promo-walkthrough.webm');
  if (fs.existsSync(videoPath)) {
    fs.copyFileSync(videoPath, finalTarget);
    console.log(`\n🎉 Rekaman berhasil disimpan di: ${finalTarget}`);
  }
}

recordPromo().catch(err => {
  console.error('Error during recording:', err);
  process.exit(1);
});
