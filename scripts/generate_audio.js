const fs = require('fs');
const path = require('path');

// Generate 46.5 seconds of 124 BPM modern tech/electronic soundtrack
function generateSoundtrack(filename, durationSec = 47) {
  const sampleRate = 44100;
  const numChannels = 2;
  const bytesPerSample = 2; // 16-bit
  const totalSamples = Math.floor(sampleRate * durationSec);
  const buffer = Buffer.alloc(44 + totalSamples * numChannels * bytesPerSample);

  // WAV Header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + totalSamples * numChannels * bytesPerSample, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // Subchunk1Size (16 for PCM)
  buffer.writeUInt16LE(1, 20);  // AudioFormat (1 = PCM)
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28); // ByteRate
  buffer.writeUInt16LE(numChannels * bytesPerSample, 32); // BlockAlign
  buffer.writeUInt16LE(16, 34); // BitsPerSample
  buffer.write('data', 36);
  buffer.writeUInt32LE(totalSamples * numChannels * bytesPerSample, 40);

  const bpm = 124;
  const beatDuration = 60 / bpm; // ~0.4838s
  const stepDuration = beatDuration / 4; // 16th note (~0.121s)

  // Bass scale notes (frequencies in Hz): A1, C2, D2, F2, E2
  const bassNotes = [55.0, 65.41, 73.42, 87.31, 82.41];
  // Chord frequencies (A minor, F major, C major, G major)
  const chords = [
    [220.0, 261.63, 329.63, 440.0], // Am
    [174.61, 220.0, 261.63, 349.23], // F
    [261.63, 329.63, 392.0, 523.25], // C
    [196.0, 246.94, 293.66, 392.0]  // G
  ];

  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const beat = t / beatDuration;
    const step = Math.floor(t / stepDuration);
    const measure = Math.floor(beat / 4);

    let left = 0;
    let right = 0;

    // 1. Kick Drum (on every beat 0, 1, 2, 3 - starting from beat 4 / t > 2s)
    if (t >= 3.0 && t <= durationSec - 2.0) {
      const beatProgress = (t % beatDuration) / beatDuration;
      if (beatProgress < 0.35) {
        const kickEnv = Math.exp(-beatProgress * 18);
        const kickFreq = 42 + 110 * Math.exp(-beatProgress * 32);
        const kickPhase = 2 * Math.PI * kickFreq * beatProgress * beatDuration;
        const kickSample = Math.sin(kickPhase) * kickEnv * 0.45;
        left += kickSample;
        right += kickSample;
      }
    }

    // 2. Snare / Clap on beat 2 and 4 (starting from t > 7s)
    if (t >= 7.0 && t <= durationSec - 2.5) {
      const beatInMeasure = (beat % 4);
      const isClapBeat = (beatInMeasure >= 1.0 && beatInMeasure < 1.3) || (beatInMeasure >= 3.0 && beatInMeasure < 3.3);
      if (isClapBeat) {
        const clapProgress = (beatInMeasure % 1.0) / 0.3;
        const clapEnv = Math.exp(-clapProgress * 14);
        const noise = (Math.random() * 2 - 1) * 0.28 * clapEnv;
        const tone = Math.sin(2 * Math.PI * 180 * t) * 0.15 * clapEnv;
        left += (noise + tone);
        right += (noise + tone);
      }
    }

    // 3. Hi-Hat (on every 16th note, louder on off-beat, t > 3s)
    if (t >= 3.5 && t <= durationSec - 2.0) {
      const stepProgress = (t % stepDuration) / stepDuration;
      if (stepProgress < 0.25) {
        const hatEnv = Math.exp(-stepProgress * 28);
        const isOffbeat = (step % 2 === 1);
        const hatVol = isOffbeat ? 0.16 : 0.08;
        const hatNoise = (Math.random() * 2 - 1) * hatVol * hatEnv;
        left += hatNoise * 0.9;
        right += hatNoise * 1.1;
      }
    }

    // 4. Synth Bassline (punchy sawtooth/sine in 16th groove, t > 3.0s)
    if (t >= 3.0 && t <= durationSec - 2.5) {
      const chordIndex = measure % chords.length;
      const rootFreq = bassNotes[chordIndex % bassNotes.length];
      const stepInBeat = step % 4;
      // 16th note groove pattern
      if (stepInBeat === 0 || stepInBeat === 2 || stepInBeat === 3) {
        const noteProgress = (t % stepDuration) / stepDuration;
        const bassEnv = Math.exp(-noteProgress * 8);
        const bassSample = (
          Math.sin(2 * Math.PI * rootFreq * t) * 0.6 +
          Math.sin(2 * Math.PI * rootFreq * 2 * t) * 0.25
        ) * bassEnv * 0.35;
        left += bassSample;
        right += bassSample;
      }
    }

    // 5. Atmospheric Ambient Pad & Arp (playing throughout)
    const chordIndex = measure % chords.length;
    const currentChord = chords[chordIndex];
    let pad = 0;
    for (let c = 0; c < currentChord.length; c++) {
      const freq = currentChord[c];
      const slowLfo = 0.8 + 0.2 * Math.sin(2 * Math.PI * 0.2 * t + c);
      pad += Math.sin(2 * Math.PI * freq * t) * 0.05 * slowLfo;
    }
    // Arpeggio note
    const arpIndex = step % currentChord.length;
    const arpFreq = currentChord[arpIndex] * 2;
    const arpProgress = (t % stepDuration) / stepDuration;
    const arpEnv = Math.exp(-arpProgress * 6);
    const arpSample = Math.sin(2 * Math.PI * arpFreq * t) * 0.07 * arpEnv;

    left += pad + arpSample * 0.7;
    right += pad + arpSample * 1.3;

    // Intro Fade-in (0 - 3s) and Outro Fade-out (last 3s)
    let masterVol = 1.0;
    if (t < 2.5) {
      masterVol = t / 2.5;
    } else if (t > durationSec - 3.0) {
      masterVol = Math.max(0, (durationSec - t) / 3.0);
    }

    left *= masterVol;
    right *= masterVol;

    // Soft clip / limiter to prevent distortion
    left = Math.tanh(left * 1.2) * 0.88;
    right = Math.tanh(right * 1.2) * 0.88;

    const intLeft = Math.floor(Math.max(-1, Math.min(1, left)) * 32767);
    const intRight = Math.floor(Math.max(-1, Math.min(1, right)) * 32767);

    buffer.writeInt16LE(intLeft, offset);
    buffer.writeInt16LE(intRight, offset + 2);
    offset += 4;
  }

  fs.writeFileSync(filename, buffer);
  console.log(`Generated soundtrack: ${filename} (${durationSec}s, ${buffer.length} bytes)`);
}

const outputPath = path.resolve(__dirname, '../../recordings/soundtrack.wav');
generateSoundtrack(outputPath, 47);
