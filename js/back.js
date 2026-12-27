// The link at the top left goes back to whichever home you came from: the front page or the planet
{
  const a = document.currentScript.previousElementSibling, base = a.getAttribute('href');
  let from = '';
  try {
    const r = document.referrer && new URL(document.referrer);
    if (r && r.origin === location.origin && /^\/(planet\/)?(index\.html)?$/.test(r.pathname)) sessionStorage.from = r.pathname.startsWith('/planet/') ? 'planet' : 'home';
    from = sessionStorage.from;
  } catch {}
  if (from === 'planet') { a.href = base + 'planet/'; a.querySelector('span').textContent = 'Planet'; }
}
