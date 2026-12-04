const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const fontBold = 'C\\:/Windows/Fonts/segoeuib.ttf';
const fontRegular = 'C\\:/Windows/Fonts/segoeui.ttf';

const recordingsDir = path.resolve(__dirname, '../../recordings');
const tempDir = path.join(recordingsDir, 'temp_build');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

const vid1 = path.join(recordingsDir, '2026-10-19 18-09-13.mp4');
const vid2 = path.join(recordingsDir, '2026-10-19 18-10-22.mp4');
const audioTrack = path.join(recordingsDir, 'soundtrack.wav');

function runFfmpeg(cmd) {
  const fullCmd = `$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User"); ${cmd}`;
  console.log(`Executing: ${cmd.substring(0, 100)}...`);
  execSync(fullCmd, { shell: 'powershell.exe', stdio: 'inherit' });
}

function makeBadgeFilter(tag, title, desc, fadeIn = 0.5, fadeOut = 0.5, duration = 7.0) {
  return [
    `crop=1280:638:0:82`,
    `scale=1280:720`,
    // Dark glass box
    `drawbox=x=36:y=570:w=880:h=114:color=black@0.82:t=fill`,
    // Neon Lime accent line
    `drawbox=x=36:y=570:w=6:h=114:color=0xBFDD25:t=fill`,
    // Top category tag
    `drawtext=fontfile='${fontBold}':text='${tag}':fontcolor=0xBFDD25:fontsize=15:x=56:y=584`,
    // Main Title
    `drawtext=fontfile='${fontBold}':text='${title}':fontcolor=white:fontsize=24:x=56:y=608`,
    // Description
    `drawtext=fontfile='${fontRegular}':text='${desc}':fontcolor=0xC8C8C8:fontsize=15:x=56:y=642`,
    // Fade in/out
    `fade=t=in:st=0:d=${fadeIn}`,
    `fade=t=out:st=${duration - fadeOut}:d=${fadeOut}`
  ].join(',');
}

console.log('🎬 [Step 1] Rendering Scene 0: Cinematic Intro...');
const scene0Path = path.join(tempDir, 'scene0.mp4');
runFfmpeg(`ffmpeg -y -f lavfi -i color=c=0x080808:s=1280x720:d=3.5 -vf "\
drawbox=x=0:y=0:w=1280:h=4:color=0xBFDD25:t=fill,\
drawbox=x=0:y=716:w=1280:h=4:color=0xBFDD25:t=fill,\
drawtext=fontfile='${fontBold}':text='// TONALZONE OFFICIAL LAUNCH //':fontcolor=0xBFDD25:fontsize=18:x=(w-text_w)/2:y=240,\
drawtext=fontfile='${fontBold}':text='TONALZONE':fontcolor=white:fontsize=76:x=(w-text_w)/2:y=280,\
drawtext=fontfile='${fontBold}':text='THE PREMIER IEM MARKETPLACE':fontcolor=0xE0E0E0:fontsize=22:x=(w-text_w)/2:y=380,\
drawtext=fontfile='${fontRegular}':text='Curated In-Ear Monitors  •  Frequency Response Comparison  •  Escrow Protection':fontcolor=0x909090:fontsize=16:x=(w-text_w)/2:y=425,\
fade=t=in:st=0:d=0.6,fade=t=out:st=3.0:d=0.5" \
-c:v libx264 -pix_fmt yuv420p -r 30 "${scene0Path}"`);

console.log('🎬 [Step 2] Rendering Scene 1: Catalog & Brands...');
const scene1Path = path.join(tempDir, 'scene1.mp4');
const filter1 = makeBadgeFilter('EXPLORE CATALOG', 'CURATED AUDIO SELECTION', 'Moondrop • Sennheiser • Tangzu • Flagship & Budget Gear', 0.5, 0.5, 6.5);
runFfmpeg(`ffmpeg -y -ss 00:00:01 -i "${vid1}" -t 6.5 -vf "${filter1}" -an -c:v libx264 -pix_fmt yuv420p -r 30 "${scene1Path}"`);

console.log('🎬 [Step 3] Rendering Scene 2: Sound Signatures...');
const scene2Path = path.join(tempDir, 'scene2.mp4');
const filter2 = makeBadgeFilter('ACOUSTIC TUNING', 'FIND YOUR SOUND SIGNATURE', 'Harman Target • Dynamic V-Shape • Neutral • Warm & Lush', 0.5, 0.5, 7.0);
runFfmpeg(`ffmpeg -y -ss 00:00:11.5 -i "${vid2}" -t 7.0 -vf "${filter2}" -an -c:v libx264 -pix_fmt yuv420p -r 30 "${scene2Path}"`);

console.log('🎬 [Step 4] Rendering Scene 3: Frequency Graph Visualizer...');
const scene3Path = path.join(tempDir, 'scene3.mp4');
const filter3 = makeBadgeFilter('MEASUREMENT ENGINE', 'AUTOEQ LIVE GRAPH COMPARISON', 'Compare Calibrated Frequency Response Curves Before You Buy', 0.5, 0.5, 8.0);
runFfmpeg(`ffmpeg -y -ss 00:00:21 -i "${vid2}" -t 8.0 -vf "${filter3}" -an -c:v libx264 -pix_fmt yuv420p -r 30 "${scene3Path}"`);

console.log('🎬 [Step 5] Rendering Scene 4: Flagship Product Detail...');
const scene4Path = path.join(tempDir, 'scene4.mp4');
const filter4 = makeBadgeFilter('PRODUCT SPECIFICATIONS', 'COMPLETE DRIVER & TUNING SPECS', 'Verified Storefronts • High-Res Gallery • Real-time Chat', 0.5, 0.5, 7.0);
runFfmpeg(`ffmpeg -y -ss 00:00:13.5 -i "${vid1}" -t 7.0 -vf "${filter4}" -an -c:v libx264 -pix_fmt yuv420p -r 30 "${scene4Path}"`);

console.log('🎬 [Step 6] Rendering Scene 5: Secure Checkout & Escrow...');
const scene5Path = path.join(tempDir, 'scene5.mp4');
const filter5 = makeBadgeFilter('BUYER SECURITY', 'SAFE & DIRECT CHECKOUT', 'Instant QRIS • 48-Hour Audiophile Escrow Guarantee', 0.5, 0.5, 7.0);
runFfmpeg(`ffmpeg -y -ss 00:00:26 -i "${vid1}" -t 7.0 -vf "${filter5}" -an -c:v libx264 -pix_fmt yuv420p -r 30 "${scene5Path}"`);

console.log('🎬 [Step 7] Rendering Scene 6: Outro Call to Action...');
const scene6Path = path.join(tempDir, 'scene6.mp4');
runFfmpeg(`ffmpeg -y -f lavfi -i color=c=0x080808:s=1280x720:d=4.5 -vf "\
drawbox=x=0:y=0:w=1280:h=4:color=0xBFDD25:t=fill,\
drawbox=x=0:y=716:w=1280:h=4:color=0xBFDD25:t=fill,\
drawtext=fontfile='${fontBold}':text='// READY TO UPGRADE YOUR SOUND? //':fontcolor=0xBFDD25:fontsize=18:x=(w-text_w)/2:y=230,\
drawtext=fontfile='${fontBold}':text='TONALZONE':fontcolor=white:fontsize=76:x=(w-text_w)/2:y=270,\
drawtext=fontfile='${fontBold}':text='BUILT BY AUDIOPHILES, FOR AUDIOPHILES':fontcolor=0xE0E0E0:fontsize=22:x=(w-text_w)/2:y=375,\
drawbox=x=460:y=430:w=360:h=52:color=0xBFDD25:t=fill,\
drawtext=fontfile='${fontBold}':text='VISIT TONALZONE.ID':fontcolor=0x030303:fontsize=22:x=(w-text_w)/2:y=444,\
fade=t=in:st=0:d=0.6,fade=t=out:st=3.8:d=0.7" \
-c:v libx264 -pix_fmt yuv420p -r 30 "${scene6Path}"`);

console.log('🎬 [Step 8] Concatenating Scenes and Merging Electronic Soundtrack...');
const concatListFile = path.join(tempDir, 'concat_list.txt');
const scenes = [scene0Path, scene1Path, scene2Path, scene3Path, scene4Path, scene5Path, scene6Path];
const listContent = scenes.map(s => `file '${s.replace(/\\/g, '/')}'`).join('\n');
fs.writeFileSync(concatListFile, listContent);

const finalOutputFile = path.join(recordingsDir, 'tonalzone-launch-promo.mp4');

runFfmpeg(`ffmpeg -y -f concat -safe 0 -i "${concatListFile}" -i "${audioTrack}" \
-c:v copy -c:a aac -b:a 192k -shortest "${finalOutputFile}"`);

console.log(`\n🎉 PROMO VIDEO SELESAI! Tersimpan di:\n${finalOutputFile}`);
