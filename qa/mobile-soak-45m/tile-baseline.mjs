// Measures a video tile once the call layout has settled: every expected tile shows a decoded picture
// and the tile keeps its size. Returns tilesReady=false instead of hiding a picture that never arrived.
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function measureSettledTile(page, videoEl, { tiles = 3, timeoutMs = 45_000, settleMs = 500 } = {}) {
  const tilesReady = await page.waitForFunction((n) => {
    const videos = [...document.querySelectorAll("#videos .video-card")].map((card) => card.querySelector("video"));
    return videos.length >= n && videos.every((video) => video && video.videoWidth > 0 && video.readyState >= 2);
  }, tiles, { timeout: timeoutMs }).then(() => true, () => false);
  let box = await videoEl.boundingBox();
  for (let attempt = 0; attempt < 10; attempt++) {
    await pause(settleMs);
    const next = await videoEl.boundingBox();
    const settled = box && next && Math.abs(next.width - box.width) < 1 && Math.abs(next.height - box.height) < 1;
    box = next;
    if (settled) return { box, tilesReady };
  }
  return { box, tilesReady: false };
}
