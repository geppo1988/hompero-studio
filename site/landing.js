// Download links: site.json says where the installers live. With "repo" set ("user/repo") they come from that repo's latest
// GitHub release (Pages cannot hold files over 100 MB); without it, from downloads/ next to this page (local preview).
(async () => {
  let cfg = {};
  try { cfg = await (await fetch('site.json', { cache: 'no-cache' })).json(); } catch { /* defaults */ }
  const files = cfg.files ?? {};
  for (const a of document.querySelectorAll('[data-dl]')) {
    const f = files[a.dataset.dl];
    if (!f) { a.classList.add('off'); a.textContent = 'Coming soon'; continue; }
    a.href = cfg.repo ? `https://github.com/${cfg.repo}/releases/latest/download/${f.name}` : `downloads/${f.name}`;
    a.setAttribute('download', '');
    const size = document.querySelector(`[data-size="${a.dataset.dl}"]`);
    if (size) size.textContent = `${f.name} · ${f.size}${cfg.version ? ` · version ${cfg.version}` : ''}`;
  }
  const repo = document.querySelector('[data-repo]');
  if (repo) { if (cfg.repo) repo.href = `https://github.com/${cfg.repo}`; else repo.replaceWith('The source code will be on GitHub soon.'); }
})();
