const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = x => x >= 1e6 ? '$' + (x/1e6).toFixed(2) + 'M' : x >= 1e3 ? '$' + (x/1e3).toFixed(1) + 'K' : '$' + Math.round(x);
const num = x => Number(x).toLocaleString('en-US');
const age = h => h < 1 ? Math.round(h*60) + 'm' : h < 48 ? h.toFixed(1).replace(/\.0$/,'') + 'h' : (h/24).toFixed(1) + 'd';
const bandColor = b => b === 'resilient' ? '#3ddc84' : b === 'watch' ? '#f5c542' : '#ff6b6b';
const COMP = [['liquidity','Liquidity depth',35],['activity','Trading activity',25],['balance','Buy/sell balance',15],['age','Age survived',15],['stability','Price stability',10]];

let pools = [], filter = 'all', query = '', sortKey = 'score';

function ring(score, band) {
  const r = 34, c = 2 * Math.PI * r, filled = c * score / 100;
  return `<svg class="ring" width="84" height="84" viewBox="0 0 84 84" role="img" aria-label="Survival score ${score} of 100">
    <circle cx="42" cy="42" r="${r}" fill="none" stroke="#1e2c22" stroke-width="8"/>
    <circle cx="42" cy="42" r="${r}" fill="none" stroke="${bandColor(band)}" stroke-width="8" stroke-linecap="round"
      stroke-dasharray="${filled} ${c}" transform="rotate(-90 42 42)"/>
    <text x="42" y="48" text-anchor="middle" font-size="24" font-weight="800" fill="#e9f2ec" font-family="ui-monospace,monospace">${score}</text></svg>`;
}

function detail(p) {
  const comps = COMP.map(([k, label, max]) => `
    <div class="comp"><span>${label}</span>
      <span class="bar"><i style="width:${Math.min(p.components[k]/max*100,100)}%"></i></span>
      <span class="val">${p.components[k].toFixed(1)} / ${max}</span></div>`).join('');
  const flags = p.flags.length
    ? `<div class="flags">${p.flags.map(f => `<span class="flag">${esc(f)}</span>`).join('')}</div>`
    : `<div class="flags"><span class="no-flag">✓ No red flags in this snapshot</span></div>`;
  const gt = `https://www.geckoterminal.com/solana/pools/${encodeURIComponent(p.address)}`;
  const scan = p.token_address ? `https://solscan.io/token/${encodeURIComponent(p.token_address)}` : null;
  return `<tr class="detail"><td colspan="11"><div class="detail-grid">
    <div><h4>Score breakdown — ${p.score} / 100</h4>${comps}${flags}</div>
    <div><h4>Pool facts</h4><div class="facts">
      DEX <b>${esc(p.dex)}</b> · pair <b>${esc(p.name)}</b><br>
      Liquidity <b>${money(p.liquidity)}</b> (${p.liq_fdv_pct}% of FDV)<br>
      FDV <b>${money(p.fdv)}</b> · price <b>$${p.price_usd >= 0.01 ? p.price_usd.toFixed(4) : p.price_usd.toFixed(9).replace(/0+$/,'')}</b><br>
      Volume 24h <b>${money(p.volume24h)}</b> (${p.vol_fdv}× FDV)<br>
      Buys / sells <b>${num(p.buys)} / ${num(p.sells)}</b> · unique buyers / sellers <b>${num(p.buyers)} / ${num(p.sellers)}</b><br>
      Δ 1h <b>${p.change1h >= 0 ? '+' : ''}${p.change1h}%</b> · Δ 24h <b>${p.change24h >= 0 ? '+' : ''}${p.change24h}%</b><br>
      Created <b>${esc(p.created_at.replace('T',' ').replace('Z',' UTC'))}</b> · age <b>${age(p.age_hours)}</b><br>
      Pool <b>${esc(p.address.slice(0,6))}…${esc(p.address.slice(-4))}</b>
    </div>
    <div class="detail-links">
      <a href="${gt}" target="_blank" rel="noopener">View on GeckoTerminal ↗</a>
      ${scan ? `<a href="${scan}" target="_blank" rel="noopener">Token on Solscan ↗</a>` : ''}
      <a href="https://www.coingecko.com" target="_blank" rel="noopener">CoinGecko ↗</a>
    </div></div>
  </div></td></tr>`;
}

function render() {
  let list = pools.filter(p =>
    (filter === 'all' || (filter === 'flags' ? p.flags.length > 0 : p.band === filter)) &&
    (p.name + ' ' + p.dex + ' ' + p.symbol).toLowerCase().includes(query));
  list = [...list].sort((a, b) => b[sortKey] - a[sortKey]);
  $('#rows').innerHTML = list.map((p, i) => `
    <tr class="pool-row" data-addr="${esc(p.address)}" tabindex="0" aria-expanded="false">
      <td class="rank">${pools.indexOf(p) + 1}</td>
      <td><span class="pool-name">${esc(p.name)}</span><span class="pool-sub">${esc(p.dex)} · ${esc(p.address.slice(0,6))}…${esc(p.address.slice(-4))}${p.flags.length ? ' · ⚠ ' + p.flags.length : ''}</span></td>
      <td><div class="score-cell"><span class="score-num" style="color:${bandColor(p.band)}">${p.score}</span>
        <span class="score-bar"><i style="width:${p.score}%;background:${bandColor(p.band)}"></i></span></div></td>
      <td><span class="band band-${p.band}">${p.band}</span></td>
      <td class="num">${money(p.liquidity)}</td>
      <td class="num">${money(p.fdv)}</td>
      <td class="num">${money(p.volume24h)}</td>
      <td class="num">${num(p.buys)} / ${num(p.sells)}</td>
      <td class="num ${p.change24h >= 0 ? 'up' : 'dn'}">${p.change24h >= 0 ? '+' : ''}${p.change24h.toFixed(1)}%</td>
      <td class="num">${age(p.age_hours)}</td>
      <td class="chev">▾</td>
    </tr>`).join('');
  $('#empty').hidden = list.length > 0;
  document.querySelectorAll('.pool-row').forEach(row => {
    const toggle = () => {
      const wasOpen = row.classList.contains('open');
      document.querySelectorAll('.detail').forEach(d => d.remove());
      document.querySelectorAll('.pool-row.open').forEach(r => { r.classList.remove('open'); r.setAttribute('aria-expanded','false'); });
      if (!wasOpen) {
        const p = pools.find(x => x.address === row.dataset.addr);
        row.classList.add('open'); row.setAttribute('aria-expanded','true');
        row.insertAdjacentHTML('afterend', detail(p));
      }
    };
    row.addEventListener('click', toggle);
    row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  });
}

fetch('data/snapshot.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(snap => {
  pools = snap.pools;
  const when = new Date(snap.generated_at);
  const stamp = when.toLocaleString('en-GB', {day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', timeZone:'UTC'}) + ' UTC';
  $('#heroMeta').textContent = `Snapshot ${stamp} · Solana pools ≤72h old · reserve ≥$5K · FDV $10K–$2M · source: CoinGecko Onchain API`;
  $('#footMeta').textContent = `Snapshot generated ${snap.generated_at} · ${snap.screened} pools screened, top ${snap.shown} shown`;
  $('#boardSub').textContent = `${snap.shown} pools ranked by score, from ${snap.screened} screened. Click any row for the full breakdown.`;
  const s = snap.stats;
  $('#statStrip').innerHTML = [
    [snap.screened, 'pools screened (≤72h)'],
    [s.median_score, 'median survival score'],
    [money(s.median_liquidity), 'median liquidity'],
    [money(s.total_volume24h), 'combined 24h volume'],
  ].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');
  $('#spotlight').innerHTML = pools.slice(0, 3).map((p, i) => `
    <article class="spot">
      <span class="spot-rank">#${i + 1} · ${p.band}</span>
      <h3>${esc(p.name)}</h3><div class="dex">${esc(p.dex)} · ${age(p.age_hours)} old</div>
      <div class="spot-flex">${ring(p.score, p.band)}
        <div class="spot-meta">Liquidity <b>${money(p.liquidity)}</b><br>FDV <b>${money(p.fdv)}</b><br>Vol 24h <b>${money(p.volume24h)}</b><br>Buys/sells <b>${num(p.buys)}/${num(p.sells)}</b></div>
      </div>
    </article>`).join('');
  render();
  const m = location.hash.match(/pool=([A-Za-z0-9]+)/);
  if (m) { const row = document.querySelector(`[data-addr="${m[1]}"]`); if (row) { row.click(); row.scrollIntoView({block:'center'}); } }
}).catch(err => { $('#heroMeta').textContent = 'Could not load data/snapshot.json (' + err.message + '). Serve this folder over HTTP — see README.'; });

document.querySelectorAll('.chip').forEach(chip => chip.addEventListener('click', () => {
  document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  chip.classList.add('active'); filter = chip.dataset.filter; render();
}));
$('#search').addEventListener('input', e => { query = e.target.value.trim().toLowerCase(); render(); });
$('#sort').addEventListener('change', e => { sortKey = e.target.value; render(); });
