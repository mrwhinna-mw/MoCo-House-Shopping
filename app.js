const $ = id => document.getElementById(id);
const money = n => '$' + n.toLocaleString('en-US');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rating = n => n ? `${n}★` : 'not rated';
const get = f => fetch('data/' + f, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(f); return r.json(); });

const map = L.map('map', {preferCanvas: true}).setView([39.07, -77.11], 11);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);
map.createPane('homes').style.zIndex = 450;
const svg = L.svg({pane: 'homes'});
const pins = L.layerGroup().addTo(map);
let homes = [], esLayer, changes = {}, changeLayer;
const next = h => changes[h.ES] ? `<div class="next">2027-28: ${esc(changes[h.ES].t)}</div>` : '';
const LOOK = {all: {color: '#c2410c', weight: 1.5, fillColor: '#e8590c', fillOpacity: .55},
  part: {color: '#c2410c', weight: 1.5, dashArray: '5 4', fillColor: '#e8590c', fillOpacity: .25},
  unmapped: {color: '#6b7280', weight: 1, dashArray: '3 4', fillColor: '#6b7280', fillOpacity: .22}};

const path = h => ['ES', 'MS', 'HS'].map(l => h[l] ? `${esc(h[l])} <b>${rating(h[l + '_stars'])}</b>` : '').filter(Boolean).join(' → ');
const zillow = h => 'https://www.zillow.com/homes/' + encodeURIComponent(h.address.replace(/ /g, '-')) + '_rb/';
const facts = h => [h.beds != null && `${h.beds} bd`, h.baths != null && `${h.baths} ba`,
  h.sqft && `${h.sqft.toLocaleString()} sq ft`, h.type, h.year && `built ${h.year}`,
  h.days != null && `${h.days} days listed`].filter(Boolean).map(esc).join(' · ');
const card = h => `<div>${esc(h.address)}</div><div class="meta">${facts(h)}</div><div class="path">${path(h)}</div>${next(h)}
  <a href="${zillow(h)}" target="_blank" rel="noopener">Look up on Zillow</a>`;

function render() {
  const max = +$('price').value, beds = +$('beds').value, stars = +$('stars').value;
  const pref = $('pref').checked, sort = $('sort').value, type = $('type').value;
  const main = ['Single Family', 'Townhouse', 'Condo'];
  const typeOk = h => !type || (type === 'other' ? !main.includes(h.type) : h.type === type);
  const shown = homes.filter(h => typeOk(h) && h.price <= max && (h.beds ?? 0) >= beds && (h.ES_stars ?? 0) >= stars && (!pref || h.preferred));
  shown.sort((a, b) => sort === 'days' ? (a.days ?? 1e9) - (b.days ?? 1e9)
    : sort === 'stars' ? (b.ES_stars ?? 0) - (a.ES_stars ?? 0) || a.price - b.price : a.price - b.price);
  if (changeLayer) {
    if ($('changes').checked) changeLayer.addTo(map).bringToFront(); else changeLayer.remove();
  }
  $('key27').hidden = !$('changes').checked;
  pins.clearLayers();
  $('list').innerHTML = '';
  $('count').textContent = `${shown.length} home${shown.length === 1 ? '' : 's'}`;
  if (!shown.length) {
    $('list').innerHTML = `<li class="empty">${homes.length ? 'No homes match these filters.' : 'No listings yet. They appear after the first update runs.'}</li>`;
  }
  for (const h of shown) {
    const under = h.price <= 900000;
    const pin = L.circleMarker([h.lat, h.lon], {renderer: svg, radius: 7, color: '#fff', weight: 2,
      fillColor: under ? '#0b7a55' : '#3557b7', fillOpacity: 1})
      .bindPopup(`<b>${money(h.price)}</b>${card(h)}`).addTo(pins);
    const li = document.createElement('li');
    li.className = under ? 'under' : '';
    li.innerHTML = `<button class="price" type="button">${money(h.price)}</button>${card(h)}`;
    li.onclick = e => {
      if (e.target.closest('a')) return;
      map.setView([h.lat, h.lon], 15); pin.openPopup();
      if (innerWidth <= 760) $('map').scrollIntoView({behavior: 'smooth'});
    };
    $('list').append(li);
  }
}

async function start() {
  const [zones, points, data, next27] = await Promise.all([get('zones.json'), get('points.json'), get('listings.json'), get('changes2027.json')]);
  changes = next27;
  changeLayer = L.geoJSON(zones.ES, {
    filter: f => f.properties.name in changes,
    style: f => LOOK[changes[f.properties.name].s],
    onEachFeature: (f, l) => l.bindTooltip(`<b>${esc(f.properties.name)}</b><br>2027-28: ${esc(changes[f.properties.name].t)}`, {sticky: true, className: 'tip27'})
  });
  const outline = (lv, color, weight) => L.geoJSON(zones[lv], {
    style: f => ({color, weight, fillColor: '#fbc02d', fillOpacity: lv === 'ES' && f.properties.preferred ? .3 : 0, fill: lv === 'ES'}),
    onEachFeature: (f, l) => lv === 'ES' && l.bindTooltip(`${esc(f.properties.name)} · ${rating(f.properties.stars)}`, {sticky: true})
  });
  esLayer = outline('ES', '#9aa5b1', 1).addTo(map);
  const overlays = {'Elementary zones': esLayer, 'Middle school zones': outline('MS', '#5b3a99', 2),
    'High school zones': outline('HS', '#222', 2.5).addTo(map)};
  map.fitBounds(L.featureGroup(esLayer.getLayers().filter(l => l.feature.properties.preferred)).getBounds());
  const colors = {'Elementary schools': '#b7791f', 'Middle schools': '#5b3a99', 'High schools': '#222',
    'Metro, parks, grocery': '#d1495b', 'Special education centers': '#2a9d8f'};
  for (const [group, color] of Object.entries(colors)) {
    overlays[group] = L.layerGroup(points.filter(p => p.group === group).map(p =>
      L.circleMarker([p.lat, p.lon], {renderer: svg, radius: 4, color, weight: 2, fillColor: '#fff', fillOpacity: 1})
        .bindTooltip(esc(p.name))));
  }
  overlays['Metro, parks, grocery'].addTo(map);
  L.control.layers(null, overlays, {collapsed: true}).addTo(map);
  homes = data.homes;
  $('updated').textContent = data.updated ? `Listings updated ${data.updated}` : 'Waiting for the first listing update';
  render();
}
$('filters').addEventListener('input', render);
$('filters').addEventListener('submit', e => e.preventDefault());
start().catch(() => { $('updated').textContent = 'Could not load the data. Open this page through GitHub Pages, not as a local file.'; });
