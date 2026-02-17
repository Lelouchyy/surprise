/* ── stars ─────────────────────────────────────────────── */
const starsEl = document.getElementById('stars');
for (let i = 0; i < 55; i++) {
  const s = document.createElement('div');
  s.className = 'star';
  s.style.cssText = `
    left:${Math.random()*100}%;
    top:${Math.random()*100}%;
    --dur:${1.5+Math.random()*3}s;
    --del:${Math.random()*4}s;
    background: ${Math.random()>.5 ? '#9B30FF' : '#FF69B4'};
  `;
  starsEl.appendChild(s);
}

/* ── state ──────────────────────────────────────────────── */
let isLit         = false;
let isBlown       = false;
let motionSamples = [];
let frameCount    = 0;
let prevData      = null;

const MOTION_THRESH = 25;
const WARMUP_FRAMES = 30;

const video       = document.getElementById('webcam');
const canvas      = document.getElementById('canvas');
const ctx         = canvas.getContext('2d', { willReadFrequently: true });
const placeholder = document.getElementById('cam-placeholder');
const statusEl    = document.getElementById('status');
const cakeArea    = document.getElementById('cake-area');
const handInd     = document.getElementById('hand-indicator');
const flames      = [f1, f2, f3];

// candles start UNLIT
flames.forEach(f => f.classList.add('out'));

/* ── MediaPipe onResults ────────────────────────────────── */
function onHandResults(results) {
  // ── hand detection ──
  const detected =
    results.multiHandLandmarks &&
    results.multiHandLandmarks.length > 0;

  let handUp = false;
  if (detected) {
    // Wrist (landmark 0) must be in the top 55% of frame (y < 0.55)
    // so blowing close to camera face-level doesn't count
    const wrist = results.multiHandLandmarks[0][0];
    handUp = wrist.y < 0.55;
    console.log(`[hand] wrist.y=${wrist.y.toFixed(3)} handUp=${handUp}`);
  }

  handInd.classList.toggle('visible', handUp);

  if (handUp && !isLit && !isBlown) {
    lightCake();
    return; // skip motion check this frame
  }

  // ── motion / blow detection ──
  // Draw current video frame to canvas so we can read pixels
  if (canvas.width === 0) return; // canvas not ready yet

  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data  = frame.data;

  if (isLit && !isBlown && prevData !== null && frameCount >= WARMUP_FRAMES) {
    let diff = 0;
    const step    = 8;
    const samples = data.length / (step * 4);
    for (let i = 0; i < data.length; i += step * 4) {
      diff += Math.abs(data[i]   - prevData[i])
            + Math.abs(data[i+1] - prevData[i+1])
            + Math.abs(data[i+2] - prevData[i+2]);
    }
    const avgDiff    = diff / (samples * 3);
    motionSamples.push(avgDiff);
    if (motionSamples.length > 6) motionSamples.shift();
    const peakMotion = Math.max(...motionSamples);

    console.log(`[blow] avg=${avgDiff.toFixed(2)} peak=${peakMotion.toFixed(2)} frame=${frameCount}`);

    if (peakMotion > MOTION_THRESH) {
      blowOutCandles();
      return;
    }
  }

  if (isLit) {
    prevData = new Uint8ClampedArray(data);
    frameCount++;
  } else {
    prevData      = null;
    motionSamples = [];
    frameCount    = 0;
  }
}

/* ── start camera ───────────────────────────────────────── */
document.getElementById('start-btn').addEventListener('click', async () => {
  try {
    statusEl.innerHTML = 'Loading hand detector…';

    // 1. Set up MediaPipe Hands
    const hands = new Hands({
      locateFile: (file) =>
        `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 0,             // 0 = lite, faster
      minDetectionConfidence: 0.7,
      minTrackingConfidence: 0.7,
    });

    hands.onResults(onHandResults);

    // 2. Set up MediaPipe Camera utility — this is the correct way
    //    to continuously feed frames; avoids async/await timing issues
    const mpCamera = new Camera(video, {
      onFrame: async () => {
        // Size canvas to match video on first frame
        if (canvas.width === 0 || canvas.width !== video.videoWidth) {
          canvas.width  = video.videoWidth  || 320;
          canvas.height = video.videoHeight || 240;
        }
        if (!isBlown) {
          await hands.send({ image: video });
        }
      },
      width: 640,
      height: 480,
    });

    await mpCamera.start();

    placeholder.style.display = 'none';
    statusEl.innerHTML = 'Raise your hand ✋ above the cake<br>to <em>light</em> it!';
    console.log('[mediapipe] Camera started');

  } catch (err) {
    console.error(err);
    statusEl.innerHTML = '<em>Camera blocked.</em> Allow camera access!';
  }
});

/* ── light cake ─────────────────────────────────────────── */
function lightCake() {
  if (isLit || isBlown) return;

  isLit         = true;
  prevData      = null;
  motionSamples = [];
  frameCount    = 0;

  cakeArea.classList.add('lit');
  flames.forEach(f => f.classList.remove('out'));
  statusEl.innerHTML = '🕯️ Candles are lit!<br>Now <em>blow</em> to make a wish! 💨';

  console.log('[cake] Candles LIT — blow detection starts after warm-up');
}

/* ── blow out ───────────────────────────────────────────── */
function blowOutCandles() {
  if (!isLit || isBlown) {
    console.warn('[blow] BLOCKED — not lit or already blown');
    return;
  }

  isBlown = true;
  cakeArea.classList.remove('lit');
  cakeArea.classList.add('blown');
  flames.forEach(f => f.classList.add('out'));
  statusEl.innerHTML = '🎉 <em>WISH GRANTED!</em> 🎉<br>Happy Birthday my love! 💜';
  launchConfetti();

  console.log('[cake] Candles BLOWN OUT');

  setTimeout(() => {
    window.location.href = 'next.html';
  }, 2500);
}

/* ── confetti ───────────────────────────────────────────── */
const confettiColors = ['#9B30FF','#FF69B4','#FFD700','#D8A8FF','#fff','#c0165b'];
function launchConfetti() {
  const container = document.getElementById('confetti');
  for (let i = 0; i < 90; i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    p.style.cssText = `
      left: ${Math.random()*100}vw;
      top: -15px;
      background: ${confettiColors[Math.floor(Math.random()*confettiColors.length)]};
      width:  ${6+Math.random()*10}px;
      height: ${6+Math.random()*10}px;
      border-radius: ${Math.random()>.5 ? '50%' : '2px'};
      animation: confetti-fall ${1.5+Math.random()*2}s ease ${Math.random()*1.5}s forwards;
    `;
    container.appendChild(p);
  }
}