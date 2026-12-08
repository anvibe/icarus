// Chapter menu: a full-screen index behind the top-right button, one column per chapter.
// It is built from the chapters on the page, so names and lines are written only once.
export function createMenu(button, dialog, chapters, current, go) {
  const list = dialog.querySelector('ol');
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
    list.appendChild(document.createElement('li')).append(entry);
    return entry;
  });

  // the page's grain sits under a modal dialog, so the menu carries its own copy
  const grain = document.querySelector('.grain');
  if (grain) dialog.append(grain.cloneNode());

  button.addEventListener('click', () => {
    const now = current();
    entries.forEach((entry, i) => entry.setAttribute('aria-current', i === now));
    dialog.showModal();
  });
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
}
