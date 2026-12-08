// Chapter menu: a full-screen index behind the top-right button, one column per chapter.
// It is built from the chapters on the page, so names and lines are written only once.
// Hovering or focusing a column reveals its picture (data-preview) behind it.
const WIDE = '(min-width: 901px)';   // narrower menus are rows, with no previews

export function createMenu(button, dialog, chapters, current, go, calm) {
  const list = dialog.querySelector('ol');
  const clips = [];
  const entries = chapters.map((el) => {
    const h2 = el.querySelector('h2');
    const entry = document.createElement('button');
    entry.type = 'button';
    entry.innerHTML = '<span class="number"></span><span class="name"></span><span class="line"></span>';
    const [number, name, line] = entry.children;
    number.textContent = h2.querySelector('span').textContent;
    name.textContent = h2.lastChild.textContent.trim();
    line.textContent = el.querySelector('p').textContent;
    entry.onclick = () => { dialog.close(); go(el); };
    const item = list.appendChild(document.createElement('li'));
    item.append(preview(el.dataset.preview, item, entry), entry);
    return entry;
  });

  // a still, or a silent clip that plays only while its column is pointed at or focused
  function preview(src, item, entry) {
    const video = src.endsWith('.mp4');
    const media = document.createElement(video ? 'video' : 'img');
    media.className = 'preview';
    media.setAttribute('aria-hidden', 'true');
    if (!video) {
      media.alt = '';
      media.loading = 'lazy';   // not fetched while the menu is closed or the preview hidden
      media.src = src;
      return media;
    }
    media.muted = media.loop = media.playsInline = true;
    media.preload = 'none';
    clips.push({ media, src });
    const play = () => { if (!calm && media.src) media.play().catch(() => {}); };
    const pause = () => media.pause();
    item.addEventListener('pointerenter', play);
    item.addEventListener('pointerleave', pause);
    entry.addEventListener('focus', play);
    entry.addEventListener('blur', pause);
    return media;
  }

  // the page's grain sits under a modal dialog, so the menu carries its own copy
  const grain = document.querySelector('.grain');
  if (grain) dialog.append(grain.cloneNode());

  button.addEventListener('click', () => {
    const now = current();
    entries.forEach((entry, i) => entry.setAttribute('aria-current', i === now));
    if (matchMedia(WIDE).matches) {
      for (const { media, src } of clips) {
        if (media.src) continue;
        media.poster = src.replace('.mp4', '.webp');
        media.src = src;
      }
    }
    dialog.showModal();
  });
  dialog.addEventListener('close', () => clips.forEach(({ media }) => media.pause()));
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
}
