const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

async function recordMotionPromo() {
  const recordingsDir = path.resolve(__dirname, '../../recordings');
  if (!fs.existsSync(recordingsDir)) {
    fs.mkdirSync(recordingsDir, { recursive: true });
  }

  console.log('🚀 Launching Playwright for Fluid Motion Graphics capture...');
  const browser = await chromium.launch({
    headless: false,
    args: ['--start-maximized', '--no-sandbox']
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: {
      dir: recordingsDir,
      size: { width: 1920, height: 1080 }
    }
  });

  const page = await context.newPage();

  console.log('🎬 Navigating to http://localhost:3000/promo?autoplay=1&clean=1 ...');
  await page.goto('http://localhost:3000/promo?autoplay=1&clean=1', { waitUntil: 'networkidle', timeout: 30000 });
  
  console.log('▶️ Anime.js Fluid Motion Timeline playing automatically in Clean Mode...');
  // Wait for the complete 28.5 seconds animation + buffer
  console.log('⏳ Recording choreographed fluid motion sequence (29 seconds)...');
  await page.waitForTimeout(29000);

  console.log('🛑 Finalizing recording...');
  const video = page.video();
  await page.close();
  await context.close();
  await browser.close();

  const rawVideoPath = await video.path();
  console.log(`Raw video saved at: ${rawVideoPath}`);

  // Merge with audio using FFmpeg
  const audioTrack = path.join(recordingsDir, 'soundtrack.wav');
  const finalMp4 = path.join(recordingsDir, 'tonalzone-fluid-motion-promo.mp4');

  if (fs.existsSync(audioTrack)) {
    console.log('🎵 Merging synchronized soundtrack with FFmpeg...');
    const ffmpegCmd = `$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User"); ffmpeg -y -i "${rawVideoPath}" -i "${audioTrack}" -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest "${finalMp4}"`;
    execSync(ffmpegCmd, { shell: 'powershell.exe', stdio: 'inherit' });
    console.log(`\n🎉 FLUID MOTION PROMO VIDEO BERHASIL DIBUAT:\n${finalMp4}`);
  }
}

recordMotionPromo().catch(err => {
  console.error('Error recording motion promo:', err);
  process.exit(1);
});
