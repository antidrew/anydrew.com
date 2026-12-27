// The Planet switch: slide first, then change page
document.querySelectorAll('.sw').forEach(a => {
  const was = a.getAttribute('aria-checked');
  a.onclick = e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); a.setAttribute('aria-checked', was === 'true' ? 'false' : 'true'); setTimeout(() => location.href = a.href, 230); };
  a.onkeydown = e => { if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); a.click(); } };
  // remember which home this is, for the back link on the other pages
  const here = () => { a.setAttribute('aria-checked', was); try { sessionStorage.from = was === 'true' ? 'planet' : 'home'; } catch {} };
  here(); addEventListener('pageshow', here);
});
