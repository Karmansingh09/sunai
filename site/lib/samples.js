// Built-in pages to listen to. All names and brands are invented.
// The first two are the same booking form: once as it is often shipped, and
// once with the markup repaired. They look identical on screen.

const pic = (label, bg = '#d9d3c4', fg = '#4a463d', w = 120, h = 44) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" rx="6" fill="${bg}"/><text x="50%" y="54%" font-family="Arial" font-size="14" font-weight="700" fill="${fg}" text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`)}`;

const SWAP = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 4v16M7 4l-4 4M7 4l4 4M17 20V4M17 20l-4-4M17 20l4-4"/></svg>';
const CAL = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';

const CSS = `
  body{font-family:Arial,Helvetica,sans-serif;margin:0;background:#f4f1ea;color:#1d1b17}
  .bar{display:flex;align-items:center;gap:18px;padding:12px 20px;background:#17324d;color:#fff}
  .bar a{color:#cfe1f2;font-size:14px;text-decoration:none}
  .wrap{max-width:560px;margin:22px auto;padding:22px;background:#fff;border-radius:10px;box-shadow:0 1px 0 #ddd}
  .big{font-size:24px;font-weight:700;margin:0 0 4px}
  .sub{font-size:16px;font-weight:700;margin:22px 0 10px}
  .row{display:flex;gap:10px;align-items:center;margin-bottom:10px}
  input,select{flex:1;padding:11px;border:1px solid #bdb7a8;border-radius:6px;font-size:15px;min-width:0}
  .ic{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border:1px solid #bdb7a8;border-radius:6px;background:#fff;cursor:pointer;color:#17324d;padding:0}
  .go{display:block;width:100%;box-sizing:border-box;background:#d9541e;color:#fff;text-align:center;padding:13px;border-radius:6px;font-weight:700;font-size:16px;cursor:pointer;margin-top:14px;border:0;font-family:inherit}
  .note{font-size:13px;color:#5b564b}
  .note a{color:#17324d}
  label.t{display:block;font-size:13px;color:#5b564b;margin:0 0 4px}
  .col{flex:1;min-width:0}.col input,.col select{width:100%;box-sizing:border-box}
`;

export const SAMPLES = [
  {
    id: 'rail-broken',
    name: 'Train booking form',
    note: 'A typical form, with typical faults',
    tone: 'bad',
    html: `<!doctype html>
<html>
<head><meta charset="utf-8"><style>${CSS}</style></head>
<body>
  <div class="bar">
    <img src="${pic('RailYatra', '#f2b233', '#17324d')}" data-file="IMG_0042.png">
    <a href="/pnr">PNR status</a>
    <a href="/help">Help</a>
    <a href="/account"><img src="${pic('☺', '#cfe1f2', '#17324d', 30, 30)}" data-file="usr.png"></a>
  </div>
  <div class="wrap">
    <div class="big">Book a ticket</div>
    <div class="note">New Year rush: seats on most routes are filling fast.</div>
    <div class="sub">Journey</div>
    <div class="row">
      <input type="text" placeholder="From">
      <div class="ic" onclick="swap()">${SWAP}</div>
      <input type="text" placeholder="To">
    </div>
    <div class="row">
      <input type="text">
      <button class="ic">${CAL}</button>
      <select><option>All classes</option><option>Sleeper</option><option>AC 3 tier</option></select>
    </div>
    <div class="sub">Passenger</div>
    <div class="row">
      <input type="text" placeholder="Full name">
      <input type="text" placeholder="Age">
    </div>
    <div class="row">
      <img src="${pic('k7Xp2', '#e9e4d6', '#1d1b17', 110, 40)}" data-file="captcha.php">
      <input type="text">
    </div>
    <div class="go" onclick="search()">Search trains</div>
    <p class="note">Cancellation charges apply. <a href="/refunds">Click here</a>. For senior citizen concession <a href="/concession">click here</a>.</p>
  </div>
</body>
</html>`,
  },
  {
    id: 'rail-fixed',
    name: 'The same form, repaired',
    note: 'Same layout, visible labels added',
    tone: 'good',
    html: `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Book a ticket – RailYatra</title><style>${CSS} h1.big,h2.sub{font-family:inherit} .row{align-items:flex-end}</style></head>
<body>
  <header class="bar">
    <img src="${pic('RailYatra', '#f2b233', '#17324d')}" alt="RailYatra">
    <nav aria-label="Main">
      <a href="/pnr">PNR status</a>
      <a href="/help">Help</a>
      <a href="/account"><img src="${pic('☺', '#cfe1f2', '#17324d', 30, 30)}" alt="My account"></a>
    </nav>
  </header>
  <main class="wrap">
    <h1 class="big">Book a ticket</h1>
    <p class="note">New Year rush: seats on most routes are filling fast.</p>
    <form>
      <h2 class="sub">Journey</h2>
      <div class="row">
        <div class="col"><label class="t" for="from">From station</label><input id="from" type="text" required></div>
        <button type="button" class="ic" aria-label="Swap From and To stations">${SWAP}</button>
        <div class="col"><label class="t" for="to">To station</label><input id="to" type="text" required></div>
      </div>
      <div class="row">
        <div class="col"><label class="t" for="date">Date of journey (DD/MM/YYYY)</label><input id="date" type="text" required></div>
        <button type="button" class="ic" aria-label="Open calendar">${CAL}</button>
        <div class="col"><label class="t" for="class">Class</label><select id="class"><option>All classes</option><option>Sleeper</option><option>AC 3 tier</option></select></div>
      </div>
      <h2 class="sub">Passenger</h2>
      <div class="row">
        <div class="col"><label class="t" for="pname">Full name</label><input id="pname" type="text" required></div>
        <div class="col"><label class="t" for="age">Age in years</label><input id="age" type="text" required></div>
      </div>
      <div class="row">
        <img src="${pic('k7Xp2', '#e9e4d6', '#1d1b17', 110, 40)}" alt="Security code shown as a picture">
        <div class="col"><label class="t" for="code">Security code</label><input id="code" type="text" required></div>
      </div>
      <p class="note"><a href="/audio-code">Hear the security code instead</a>. The better repair is to remove the picture code altogether.</p>
      <button type="submit" class="go">Search trains</button>
    </form>
    <p class="note"><a href="/refunds">Read the cancellation charges</a>. <a href="/concession">Senior citizen concession rules</a>.</p>
  </main>
</body>
</html>`,
  },
  {
    id: 'sale',
    name: 'New Year sale page',
    note: 'A shop front with the usual faults',
    tone: 'bad',
    html: `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Home</title><style>
  body{font-family:Arial,Helvetica,sans-serif;margin:0;background:#fff8ec;color:#231f18}
  .top{display:flex;justify-content:space-between;align-items:center;padding:12px 20px;background:#7a1f2b;color:#fff}
  .top span{cursor:pointer;margin-left:14px;font-size:14px}
  h1{font-size:26px;margin:20px 20px 4px} h4{margin:18px 20px 8px;font-size:17px}
  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;padding:0 20px}
  .card{background:#fff;border:1px solid #ead9bd;border-radius:10px;padding:12px;font-size:14px}
  .card img{width:100%;height:auto;border-radius:6px}
  .buy{background:#7a1f2b;color:#fff;text-align:center;padding:9px;border-radius:6px;margin-top:8px;cursor:pointer;font-weight:700}
  .card a{color:#7a1f2b}
  table{border-collapse:collapse;margin:0 20px 20px;font-size:14px} td{border:1px solid #ead9bd;padding:8px 12px}
  .news{margin:0 20px 24px;display:flex;gap:8px} .news input{padding:10px;border:1px solid #c9b48f;border-radius:6px;flex:1}
</style></head>
<body>
  <div class="top">
    <img src="${pic('Dukaan', '#f2b233', '#7a1f2b', 100, 36)}" alt="logo">
    <div><span onclick="menu()">Categories</span><span onclick="cart()">Cart (2)</span>
    <a href="/wishlist" tabindex="5"><img src="${pic('♥', '#fff', '#7a1f2b', 28, 28)}" data-file="ic_heart_2x.png"></a></div>
  </div>
  <h1>New Year Sale</h1>
  <video autoplay loop src="promo.mp4" style="display:block;width:calc(100% - 40px);height:70px;margin:10px 20px;background:#231f18;border-radius:10px"></video>
  <h4>Top deals</h4>
  <div class="grid">
    <div class="card"><img src="${pic('40% off', '#f6d9a3', '#7a1f2b', 200, 110)}" data-file="banner_final_v3.jpg"><b>Woollen shawl</b><br>₹899 <s>₹1,499</s><div class="buy" onclick="add(1)">Add to cart</div><a href="/p/1">Read more</a></div>
    <div class="card"><img src="${pic('25% off', '#f6d9a3', '#7a1f2b', 200, 110)}" alt="banner_2.jpg"><b>Steel tiffin, 3 tier</b><br>₹449 <s>₹599</s><div class="buy" role="button">Add to cart</div><a href="/p/2">Read more</a></div>
    <div class="card"><img src="${pic('New', '#f6d9a3', '#7a1f2b', 200, 110)}" alt="Brass diya set of six on a wooden tray"><b>Brass diya set</b><br>₹649<button class="buy" style="border:0;width:100%;font:inherit">Add to cart</button><a href="/p/3">See the brass diya set</a></div>
  </div>
  <h4>Delivery times</h4>
  <table><tr><td>Metro cities</td><td>2 days</td></tr><tr><td>Other towns</td><td>5 days</td></tr></table>
  <h2 style="margin:0 20px 8px;font-size:17px"></h2>
  <div class="news"><input type="email" placeholder="Email for offers"><button><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>
  <iframe src="https://example.com/map" style="display:block;width:calc(100% - 40px);height:60px;margin:0 20px 20px;border:1px solid #ead9bd;border-radius:10px"></iframe>
</body>
</html>`,
  },
];

// In the samples, pictures are inline so the preview works offline. A real
// page would point at a file, and a screen reader reads that file's name when
// there is no description. Each such image carries the name in data-file:
// this swaps it in while `fn` runs, then puts the inline picture back.
export function withFileNames(doc, fn) {
  const imgs = [...doc.querySelectorAll('img[data-file]')];
  const kept = imgs.map((img) => img.getAttribute('src'));
  imgs.forEach((img) => img.setAttribute('src', `/assets/${img.getAttribute('data-file')}`));
  const result = fn(doc);
  imgs.forEach((img, k) => { img.setAttribute('src', kept[k]); img.removeAttribute('data-file'); });
  return result;
}
