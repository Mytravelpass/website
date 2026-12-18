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

// `poster`: a still frame shown before the clip can play (and if it never can); for a clip that IS the picture
// (no photo underneath, `only: true`), this is what a visitor on a calm-motion or data-saver setting sees permanently,
// so it must be a frame of the clip itself, not left blank.
export function videoTag(key, { poster = '', only = false } = {}) {
  if (!SERVICE_VIDEOS[key]) return '';
  const posterAttr = poster ? ` poster="${poster}"` : '';
  const onlyAttr = only ? ' data-only="1"' : '';
  return `<video class="ap-vid" muted loop playsinline preload="none"${posterAttr}${onlyAttr} aria-hidden="true" tabindex="-1" disablepictureinpicture><source src="${SERVICE_VIDEOS[key]}" type="video/mp4"></video>`;
}

// Play a clip only while its panel is on screen; skip them for people who asked for less motion or are saving data.
// A clip with no photo underneath (`data-only`) is kept in place either way: its `poster` frame is the picture
// for those visitors, so removing the element would leave nothing there at all.
export function armVideos(root) {
  const vids = [...root.querySelectorAll('video.ap-vid')];
  if (!vids.length) return;
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  if (calm || !('IntersectionObserver' in window)) { vids.forEach((v) => { if (!v.dataset.only) v.remove(); }); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (e.isIntersecting) { if (v.preload === 'none') v.preload = 'auto'; v.play().then(() => v.classList.add('on')).catch(() => {}); } else v.pause();
  }), { threshold: 0.25 });
  vids.forEach((v) => io.observe(v));
}
