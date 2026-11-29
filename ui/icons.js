// Small line icons, drawn on a 20 x 20 grid.
const ICONS = {
  grid: '<rect x="3" y="3" width="6" height="6" rx="1.6"/><rect x="11" y="3" width="6" height="6" rx="1.6"/><rect x="3" y="11" width="6" height="6" rx="1.6"/><rect x="11" y="11" width="6" height="6" rx="1.6"/>',
  bolt: '<path d="M11 2.5 4.5 11.2H9.6L9 17.5l6.5-8.7h-5.1z"/>',
  layers: '<ellipse cx="10" cy="5" rx="6.5" ry="2.5"/><path d="M3.5 5v10c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5V5M3.5 10c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5"/>',
  globe: '<circle cx="10" cy="10" r="7"/><path d="M3 10h14M10 3c2.2 2 3.2 4.4 3.2 7s-1 5-3.2 7c-2.2-2-3.2-4.4-3.2-7s1-5 3.2-7z"/>',
  search: '<circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 3.8 3.8"/>',
  plus: '<path d="M10 4v12M4 10h12"/>', left: '<path d="m12 5-5 5 5 5"/>', right: '<path d="m8 5 5 5-5 5"/>', down: '<path d="m5 8 5 5 5-5"/>',
  panel: '<rect x="3" y="4" width="14" height="12" rx="2.5"/><path d="M8 4v12"/>',
  dice: '<rect x="3" y="3" width="14" height="14" rx="3.5"/><g fill="currentColor" stroke="none"><circle cx="7" cy="7" r="1.2"/><circle cx="13" cy="7" r="1.2"/><circle cx="10" cy="10" r="1.2"/><circle cx="7" cy="13" r="1.2"/><circle cx="13" cy="13" r="1.2"/></g>',
  play: '<path d="M6.5 4.2v11.6l9-5.8z" fill="currentColor"/>', stop: '<rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor"/>',
  dots: '<g fill="currentColor" stroke="none"><circle cx="4.5" cy="10" r="1.5"/><circle cx="10" cy="10" r="1.5"/><circle cx="15.5" cy="10" r="1.5"/></g>',
  pin: '<path d="M7 3h6l-.7 5 2.2 2.6H5.5L7.700 8zM10 10.600V17"/>', user: '<circle cx="10" cy="7" r="3.2"/><path d="M3.800 16.500c.8-3 3.200-4.500 6.200-4.500s5.400 1.500 6.200 4.500"/>',
  x: '<path d="m5 5 10 10M15 5 5 15"/>', min: '<path d="M4 10h12"/>', max: '<rect x="4.500" y="4.500" width="11" height="11" rx="1.500"/>',
  place: '<path d="M10 17.500s5.500-5 5.500-9.200a5.500 5.500 0 0 0-11 0C4.500 12.500 10 17.500 10 17.500z"/><circle cx="10" cy="8.200" r="2"/>'
};
function icon(name) {
  const s = document.createElement('span');
  s.className = 'ic';
  s.innerHTML = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  return s;
}
document.querySelectorAll('[data-i]').forEach(e => e.prepend(icon(e.dataset.i)));
