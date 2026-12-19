// Short looping clips for the home page. Each file lives in app/video/ (no sound) and plays in the panel's picture box; if a file is
// missing or cannot play, the poster or picture underneath simply stays. Add a clip by putting the file in app/video/ and listing
// it here; tests check every listed file exists and is under 6 MB.
// `hero` is the home trailer (19 Dec 2026): five clips the owner supplied (an underground train arriving, Trafalgar Square,
// a shopping street in Japan, snow in a Canadian village, two hands meeting over city lights), cut to the hero frame, cross-faded,
// 15 seconds, looping without a seam, with no captions. Four are Mixkit clips (free licence, no credit required); the owner is to
// confirm the licence of the fifth (the hands). A street-name sign in the snow clip is blurred so no wording is readable.
export const SERVICE_VIDEOS = {
  hero: 'video/hero-trailer.mp4',
  // hotels: 'video/hotels.mp4',
  // tour: 'video/tour.mp4',
  // imm: 'video/immigration.mp4',
  // ins: 'video/insurance.mp4',
  // trf: 'video/transfers.mp4',
  // crz: 'video/cruises.mp4',
};

// A second cut of the same clip for phones (480px wide and under), where the picture box is close to 2:1 and not the wide
// strip of the computer version: the browser picks one file by the `media` of its <source> when the clip loads, so a phone
// never downloads the wide file. Same length, same scenes, same first frame as the wide one.
export const PHONE_VIDEOS = {
  hero: 'video/hero-trailer-phone.mp4',
};

// `poster`: a still frame shown before the clip can play (and if it never can); for a clip that IS the picture
// (no photo underneath, `only: true`), this is what a visitor on a calm-motion or data-saver setting sees permanently,
// so it must be a frame of the clip itself, not left blank.
export function videoTag(key, { poster = '', only = false } = {}) {
  if (!SERVICE_VIDEOS[key]) return '';
  const posterAttr = poster ? ` poster="${poster}"` : '';
  const onlyAttr = only ? ' data-only="1"' : '';
  const phone = PHONE_VIDEOS[key] ? `<source src="${PHONE_VIDEOS[key]}" type="video/mp4" media="(max-width: 480px)">` : '';
  return `<video class="ap-vid" muted loop playsinline preload="none"${posterAttr}${onlyAttr} aria-hidden="true" tabindex="-1" disablepictureinpicture>${phone}<source src="${SERVICE_VIDEOS[key]}" type="video/mp4"></video>`;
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
