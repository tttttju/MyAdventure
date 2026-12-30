const icons = {
 boat:'<path d="M12 2v14H4l8-12m2 2 5 9h-5M2 17l4 4h12l4-4z"/>',
 parcel:'<path d="m3 7 9-5 9 5v11l-9 5-9-5zM3 7l9 5 9-5m-9 5v11M7 5l10 5v4"/>',
 back:'<path d="m9 4-6 6 6 6M4 10h10a6 6 0 0 1 0 12"/>',
 fullscreen:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
 shrink:'<path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',
 book:'<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1zm0 0v14"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="m15 8-2 6-5 2 2-6z"/>',
 pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
 lamp:'<path d="M9 7V5a3 3 0 0 1 6 0v2M6 8h12l-2 11H8zM6 21h12M10 15l2-4 2 4"/>',
 anchor:'<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 10h8M3 14q1 6 9 7 8-1 9-7"/>',
 paw:'<circle cx="5" cy="10" r="2"/><circle cx="10" cy="6" r="2"/><circle cx="16" cy="7" r="2"/><circle cx="20" cy="12" r="2"/><path d="M7 17q4-10 9 0 1 5-4 3-6 2-5-3z"/>',
 key:'<circle cx="8" cy="9" r="4"/><path d="m11 12 8 8 2-2m-6-2 2-2"/>',
 speaker:'<path d="m3 10 4 0 5-5v14l-5-5H3zM16 8q5 4 0 8"/>',
 sfxOn:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
 sfxOff:'<path d="M9 18V5l12-2v13M3 3l18 18"/><circle cx="6" cy="18" r="3"/>',
 slow:'<circle cx="12" cy="13" r="7"/><path d="M12 9v4l2.5 1.5M9 3h6"/>',
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>',
 ear:'<path d="M6.5 10a5.5 5.5 0 1 1 11 0c0 3.2-2.2 4.3-3.1 5.9-.6 1.1-.9 2.6-2.4 2.6-1.4 0-2.1-.9-2.1-2.1"/><path d="M10 10a2 2 0 1 1 4 0c0 1.3-1 1.9-1.5 2.8"/>',
 play:'<polygon points="7 5 19 12 7 19 7 5" fill="currentColor" stroke="none"/>',
 basket:'<path d="M4 11h16l-1.8 8.2a2 2 0 0 1-2 1.6H7.8a2 2 0 0 1-2-1.6L4 11Z"/><path d="m7.5 11 3.2-6M16.5 11l-3.2-6M9 15v2.5M12 15v2.5M15 15v2.5"/>',
 star:'<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9z"/>',
 moon:'<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>'
};
function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>'}
document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon));
