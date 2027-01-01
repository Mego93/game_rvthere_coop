// Development only (saturday.html, not in the build): Saturday's two pieces, one at a time.

const query = new URLSearchParams(location.search);
const piece = query.get('piece');

if (piece === 'lounge') void import('./loungeDemo').then((m) => m.startLoungeDemo(query));
else if (piece === 'return') void import('../carReturn/returnDemo').then((m) => m.startReturnDemo(query));
else {
  const page = document.createElement('main');
  page.innerHTML = `<h1>Saturday, the two pieces</h1>
<p><a href="?piece=return">The car return</a><br><small>friends=1..6, fuel=0..1, health=0..1, seed, me, phone, still, at=seconds; R restarts</small></p>
<p><a href="?piece=lounge">The lounge</a><br><small>me, friends=1..6, suits, bots, phone, still, at=seconds, seed; arrows or A D, E use, 1 2 3 pose</small></p>`;
  document.body.append(page);
}
