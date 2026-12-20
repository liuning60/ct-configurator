const symbols = {
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  plan:'M3 4h18v16H3zM3 14h18M15 14v6M8 4v10M11 8h6m-6 3h3',
  parts:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  terminal:'M2 6h20v12H2zM6 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0M14 12a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
  plate:'M2 7h20v10H2zM5 12h3m8 0h3',
  bolt:'M5 8V4h14v4H5ZM10 8v12h4V8M8 12l8-2m-8 6 8-2',
  bracket:'M5 3h4v14h12v4H5z',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6',
  plus:'M12 4v16M4 12h16',
  right:'m9 5 7 7-7 7',
  move:'M12 2v20m-4-16 4-4 4 4m-8 12 4 4 4-4M2 12h20m-16-4-4 4 4 4m12-8 4 4-4 4',
  undo: 'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
  redo: 'm15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
  save: 'M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM7 3v6h9V3M7 21v-7h10v7',
  folder: 'M4 20h15a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7l-2-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2ZM2 10h19',
  link: 'M9 15 15 9m-5-1-2 0-4 4a5 5 0 1 0 7 7l2-2m1-1h2l4-4a5 5 0 0 0-7-7l-2 2',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  chevron: 'm6 9 6 6 6-6',
  reset: 'M3 5v6h6M3 11a9 9 0 1 1 2.3 7.1',
  box: 'm12 2 9 5v10l-9 5-9-5V7Zm-9 5 9 5 9-5m-9 5v10',
  wire: 'm12 2 9 5v10l-9 5-9-5V7Zm-9 5 9 5 9-5m-9 5v10M12 2v10l-9 5m9-5 9 5',
  fit: 'M3 9V4q0-1 1-1h5m6 0h5q1 0 1 1v5m0 6v5q0 1-1 1h-5m-6 0H4q-1 0-1-1v-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  expand: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  collapse: 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
  ruler: 'm2 16 14-14 6 6-14 14ZM6 12l3 3m1-7 2 2m2-6 3 3',
  image: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 4 4 4-5 5 6M15 7a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  file:'M5 3h10l5 5v13H5ZM14 3v6h6M9 13h7m-7 4h5',
  mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0Zm7-3v4',
  bounds:'M3 4h18v16H3ZM7 8h10v8H7ZM3 4l4 4m10 0 4-4m-4 12 4 4M3 20l4-4',
  aperture:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM4 20 20 4',
  weight:'M6 8h12l3 13H3ZM15 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  info:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 11v5m0-9v.5',
  check:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM8 12l3 3 5-6',
  close:'M6 6l12 12M18 6 6 18',
  trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
};
export function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[name]+'"/></svg>';
}
export function decorate() {
  document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
}
