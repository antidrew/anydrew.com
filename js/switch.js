// The Planet switch: slide first, then change page
document.querySelectorAll('.sw').forEach(a => {
  const was = a.getAttribute('aria-checked');
  a.onclick = e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); a.setAttribute('aria-checked', was === 'true' ? 'false' : 'true'); setTimeout(() => location.href = a.href, 230); };
  a.onkeydown = e => { if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); a.click(); } };
  addEventListener('pageshow', () => a.setAttribute('aria-checked', was));
});
