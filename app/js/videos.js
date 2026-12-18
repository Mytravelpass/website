// Short looping clips for the home-page service panels. Free for commercial use, no credit required (Pexels License).
// Each file lives in app/video/ (about 3 MB, 1280px wide, no sound) and plays on top of the panel's picture; if a file is missing or cannot play,
// the picture underneath simply stays. Add a clip by putting the file in app/video/ and listing it here; tests check every listed file exists.
export const SERVICE_VIDEOS = {
  hero: 'video/hero.mp4',
  // hotels: 'video/hotels.mp4',
  // tour: 'video/tour.mp4',
  // imm: 'video/immigration.mp4',
  // ins: 'video/insurance.mp4',
  // trf: 'video/transfers.mp4',
  // crz: 'video/cruises.mp4',
};

export const videoTag = (key) => SERVICE_VIDEOS[key]
  ? `<video class="ap-vid" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1" disablepictureinpicture><source src="${SERVICE_VIDEOS[key]}" type="video/mp4"></video>`
  : '';

// Play a clip only while its panel is on screen; skip them for people who asked for less motion or are saving data.
export function armVideos(root) {
  const vids = [...root.querySelectorAll('video.ap-vid')];
  if (!vids.length) return;
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  if (calm || !('IntersectionObserver' in window)) { vids.forEach((v) => v.remove()); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (e.isIntersecting) { if (v.preload === 'none') v.preload = 'auto'; v.play().then(() => v.classList.add('on')).catch(() => {}); } else v.pause();
  }), { threshold: 0.25 });
  vids.forEach((v) => io.observe(v));
}
