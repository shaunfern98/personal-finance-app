(window.__mods = window.__mods || {}).reports = 1;
// Reports v2 (replaces the old Reports + Charts tabs): one category filter drives the whole page.
(() => {
  const $ = (s) => document.querySelector(s), esc = (s) => escapeHtml(String(s ?? ""));
  const money = (v) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(Number(v) || 0);
  const money2 = (v) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(Number(v) || 0);
  const hue = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  const dot = (c) => `<i style="background:hsl(${hue(c)} 65% 55%)"></i>`;
  const ym = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  const addM = (m, n) => { const [y, mo] = m.split("-").map(Number); return ym(new Date(y, mo - 1 + n, 1)); };
  const mlabel = (m, o) => new Date(m + "-15T12:00:00").toLocaleDateString("en-CA", o || { month: "short" });
  const sum = (a, f = (x) => x) => a.reduce((t, x) => t + f(x), 0);
  const norm = (x) => (x || "").toLowerCase().replace(/[0-9#*]+/g, "").replace(/\s+/g, " ").trim();
  const tile = (l, v, s, c) => `<div class="ins-tile"><span class="muted">${l}</span><strong class="${c || ""}">${v}</strong><small>${s || ""}</small></div>`;
  const root = $("#reports-root"); if (!root) return;
  const S = Object.assign({ range: "6", cat: "", gran: "week", focus: null, day: null, open: false }, JSON.parse(sessionStorage.getItem("rp_state") || "{}")); S.open = false; S.day = null;
  const save = () => sessionStorage.setItem("rp_state", JSON.stringify({ range: S.range, cat: S.cat, gran: S.gran }));
  let D = null, charts = [], cache = {};
  const canon = {}; // one spelling per category (ignores case/extra spaces) so nothing is listed twice
  const fix = (arr) => { arr.forEach((t) => { const c = (t.category || "").trim(), k = c.toLowerCase(); canon[k] = canon[k] || c; t.category = canon[k]; }); return arr; };
  const txs = async (m) => cache[m] || (cache[m] = fix(await api("/api/transactions?month=" + m).then((r) => r.items || []).catch(() => [])));
  const f = (a) => (S.cat ? a.filter((t) => t.category === S.cat) : a);

  async function load(fresh) {
    if (fresh) cache = {};
    if (!D) root.innerHTML = '<p class="muted">Loading…</p>';
    const now = new Date(), n = S.range === "6" ? 6 : now.getMonth() + 1, ms = Array.from({ length: n }, (_, i) => ym(new Date(now.getFullYear(), now.getMonth() - (n - 1) + i, 1)));
    const [data, H, CB, BU, DB] = await Promise.all([Promise.all(ms.map(txs)), api("/api/house").catch(() => null), api("/api/credit-cards/cashback-map").catch(() => ({ map: {} })), api("/api/budget").catch(() => ({ allocations: {} })), api("/api/debts").catch(() => ({ debts: [] }))]);
    if (!S.focus || S.focus > ms[n - 1]) S.focus = ms[n - 1]; await txs(S.focus);
    D = { ms, data, H, cb: CB.map || {}, bud: BU.allocations || {}, debts: (DB.debts || []).filter((d) => d.balance > 0) }; render();
  }
  const cbOf = (t) => { const r = t.payment_method === "credit" && t.credit_card && D.cb[t.credit_card]; return r ? t.amount * (r[t.category] ?? r.__default__ ?? 0) / 100 : 0; };

  function heatHtml() {
    const fm = S.focus, [y, mo] = fm.split("-").map(Number), dim = new Date(y, mo, 0).getDate(), first = new Date(y, mo - 1, 1).getDay(), by = {}, now = new Date();
    f(cache[fm] || []).forEach((t) => (by[Number(t.date.slice(8, 10))] = by[Number(t.date.slice(8, 10))] || []).push(t));
    const sums = {}; Object.entries(by).forEach(([d, a]) => (sums[d] = sum(a, (t) => t.amount))); const mx = Math.max(0, ...Object.values(sums)), mt = sum(Object.values(sums));
    let cells = ["S", "M", "T", "W", "T", "F", "S"].map((x) => `<span class="hm-dow">${x}</span>`).join("") + Array(first).fill('<span></span>').join("");
    for (let d = 1; d <= dim; d++) { const v = sums[d] || 0, r = mx ? v / mx : 0, lv = !v ? 0 : r < 0.2 ? 1 : r < 0.4 ? 2 : r < 0.6 ? 3 : r < 0.8 ? 4 : 5, fut = new Date(y, mo - 1, d) > now;
      cells += `<button class="hm-c l${lv} ${S.day === d ? "sel" : ""} ${fut ? "fut" : ""}" data-day="${d}" title="${money2(v)}"><b>${d}</b><small>${v ? money(v) : ""}</small></button>`; }
    const det = S.day && by[S.day] ? `<div class="hm-det"><b>${mlabel(fm, { month: "short" })} ${S.day} · ${money2(sums[S.day])}</b>${by[S.day].sort((a, b) => b.amount - a.amount).map((t) => `<div><span>${dot(t.category)}${esc(t.purchase || t.category)}</span><span>${money2(t.amount)}</span></div>`).join("")}</div>` : S.day ? '<p class="muted">No spending that day.</p>' : "";
    return `<div class="rp-h"><h2>Spending heatmap</h2><div class="hm-nav"><button class="btn btn-ghost btn-sm" data-hm="-1">‹</button><b>${mlabel(fm, { month: "long", year: "numeric" })}</b><button class="btn btn-ghost btn-sm" data-hm="1" ${fm >= ym(now) ? "disabled" : ""}>›</button></div></div>
      <p class="muted">${money(mt)} this month${S.cat ? " · " + esc(S.cat) : ""} · tap a day for details</p><div class="hm">${cells}</div><div class="hm-leg">Less <i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><i class="l5"></i> More</div>${det}`;
  }

  function render() {
    charts.forEach((c) => c.destroy()); charts = [];
    const { ms, data, H } = D, n = ms.length, now = new Date(), curM = ym(now), fd = data.map(f), per = fd.map((a) => sum(a, (t) => t.amount)), all = fd.flat();
    const totAll = sum(data.flat(), (t) => t.amount), total = sum(per), full = per.filter((v, i) => ms[i] !== curM && v > 0), avg = full.length ? sum(full) / full.length : total / Math.max(per.filter((v) => v > 0).length, 1), hi = Math.max(0, ...per);
    const me = H && H.people.find((p) => (H.viewing_partner ? p.id !== H.me : p.id === H.me)), income = me ? me.income_used : 0;
    const catTot = {}; data.flat().forEach((t) => { const k = t.category.trim(); catTot[k] = (catTot[k] || 0) + t.amount; }); const catList = Object.entries(catTot).sort((a, b) => b[1] - a[1]);
    const cbPer = fd.map((a) => sum(a, cbOf)), credPer = fd.map((a) => sum(a.filter((t) => t.payment_method === "credit"), (t) => t.amount)), cbTotal = sum(cbPer), hasRates = Object.keys(D.cb).length > 0;
    const dd = `<div class="catdd ${S.open ? "open" : ""}"><button type="button" class="catdd-btn" data-dd="1">${S.cat ? dot(S.cat) + esc(S.cat) : "All categories"}<span>▾</span></button><div class="catdd-menu"><button data-c="" class="${S.cat === "" ? "on" : ""}">All categories<em>${money(totAll)}</em></button>${catList.map(([c, v]) => `<button data-c="${esc(c)}" class="${S.cat === c ? "on" : ""}">${dot(c)}${esc(c)}<em>${money(v)}</em></button>`).join("")}</div></div>`;
    const bar = `<div class="rp-bar">${dd}<div class="seg">${[["6", "Last 6 months"], ["y", "This year"]].map(([v, l]) => `<button data-r="${v}" class="${S.range === v ? "on" : ""}">${l}</button>`).join("")}</div>${S.cat ? `<button class="rp-clear" data-clear="1">Showing only ${esc(S.cat)} ✕</button>` : '<span class="muted">Pick a category to filter the whole page</span>'}</div>`;
    const kpis = `<div class="ins-row">${tile("Total spent", money(total), n + " months" + (S.cat ? " · " + esc(S.cat) : ""))}${tile("Average / month", money(avg), full.length ? "completed months" : "so far")}${S.cat ? tile("Share of all spending", totAll ? Math.round(total / totAll * 100) + "%" : "—", money(total) + " of " + money(totAll)) : tile("Estimated saved", income > 0 ? money(income * n - total) : "—", "at current take-home", income * n - total < 0 ? "neg" : "pos")}${tile("Highest month", money(hi), per.indexOf(hi) >= 0 ? mlabel(ms[per.indexOf(hi)]) : "")}${cbTotal > 0 || hasRates ? tile("Cashback earned", money2(cbTotal), "credit card rewards", "pos") : ""}</div>`;
    // category (or purchase) by month matrix
    const grp = {}; all.forEach((t) => { const i = ms.indexOf(t.date.slice(0, 7)), name = S.cat ? (t.purchase || t.category).trim() : t.category.trim(), k = S.cat ? norm(name) || name.toLowerCase() : name; const g2 = (grp[k] = grp[k] || { name, v: Array(n).fill(0) }); g2.v[i] += t.amount; });
    const rows = Object.values(grp).sort((a, b) => sum(b.v) - sum(a.v)).slice(0, S.cat ? 12 : 40), shade = (v, mx) => (v > 0 ? `background:color-mix(in srgb, var(--accent) ${Math.round(8 + 42 * v / mx)}%, transparent)` : "");
    const matrix = `<div class="table-wrap"><table class="mx"><thead><tr><th>${S.cat ? "Purchase" : "Category"}</th>${ms.map((m) => `<th>${m.slice(2)}</th>`).join("")}<th>Last vs prior</th></tr></thead><tbody>${rows.map((r) => { const a = r.v[n - 1], b = r.v[n - 2] || 0, d = b > 0 ? Math.round((a - b) / b * 100) : null; return `<tr><td>${S.cat ? "" : dot(r.name)}${esc(r.name)}</td>${r.v.map((x) => `<td style="${shade(x, Math.max(...r.v))}">${x ? money(x) : "·"}</td>`).join("")}<td class="${d > 0 ? "neg" : "pos"}">${d === null ? "—" : (d > 0 ? "+" : "") + d + "%"}</td></tr>`; }).join("")}<tr><td><b>Total</b></td>${per.map((x) => `<td><b>${money(x)}</b></td>`).join("")}<td></td></tr></tbody></table></div>`;
    // top categories / purchases (deduplicated)
    const tg = {}; all.forEach((t) => { const nm = S.cat ? (t.purchase || t.category).trim() : t.category.trim(), k = S.cat ? norm(nm) || nm.toLowerCase() : nm.toLowerCase(); const g2 = (tg[k] = tg[k] || { name: nm, v: 0 }); g2.v += t.amount; });
    const top = Object.values(tg).sort((a, b) => b.v - a.v).slice(0, 8), tmx = top.length ? top[0].v : 1;
    const topHtml = `<h2>${S.cat ? "Top purchases in " + esc(S.cat) : "Top categories"}</h2><p class="muted">Over the selected period</p>${top.map((t) => `<div class="cat-row" style="cursor:default"><span class="cr-top"><span>${S.cat ? "" : dot(t.name)}${esc(t.name)}</span><b>${money(t.v)}</b></span><span class="cr-bar"><em style="width:${t.v / tmx * 100}%;background:hsl(${hue(t.name)} 65% 55%)"></em></span><span class="cr-sub">${total ? Math.round(t.v / total * 100) : 0}% of ${S.cat ? "this category" : "spending"}</span></div>`).join("") || '<p class="muted">Nothing here yet.</p>'}`;
    // budget health + payment mix for the heatmap month
    const fm = S.focus, fmItems = f(cache[fm] || []), spentBy = {}; fmItems.forEach((t) => (spentBy[t.category.trim()] = (spentBy[t.category.trim()] || 0) + t.amount));
    const be = Object.entries(D.bud).filter(([c, b]) => b > 0 && (!S.cat || c === S.cat)).map(([c, b]) => ({ c, b, s: spentBy[c] || 0, p: (spentBy[c] || 0) / b * 100 })).sort((a, b) => b.p - a.p), unb = sum(Object.entries(spentBy).filter(([c]) => !(D.bud[c] > 0)), ([, v]) => v);
    const budgetHtml = `<h2>Budget health · ${mlabel(fm, { month: "long" })}</h2>${be.length ? be.map((x) => `<div class="cat-row" style="cursor:default"><span class="cr-top"><span>${dot(x.c)}${esc(x.c)}</span><b class="${x.p > 100 ? "neg" : ""}">${money(x.s)} / ${money(x.b)}</b></span><span class="cr-bar"><em style="width:${Math.min(x.p, 100)}%;background:${x.p > 100 ? "var(--danger)" : x.p > 80 ? "var(--warning)" : "var(--success)"}"></em></span></div>`).join("") + (unb > 0 && !S.cat ? `<p class="muted">${money(unb)} spent in categories with no budget set.</p>` : "") : '<p class="muted">No budgets set for this view. Add them under Plan.</p>'}`;
    const pm = {}, cd = {}; fmItems.forEach((t) => { const k = t.payment_method === "gift_card" ? "🎁 gift card" : t.payment_method; pm[k] = (pm[k] || 0) + t.amount; if (t.payment_method === "credit") cd[t.credit_card || "No card"] = (cd[t.credit_card || "No card"] || 0) + t.amount; });
    const bars = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="cat-row" style="cursor:default"><span class="cr-top"><span>${esc(k)}</span><b>${money(v)}</b></span><span class="cr-bar"><em style="width:${v / Math.max(...Object.values(o)) * 100}%;background:var(--accent)"></em></span></div>`).join("") || '<p class="muted">Nothing this month.</p>';
    // recurring charges
    const rg = {}; all.forEach((t) => { const k = norm(t.purchase || t.category); if (!k) return; const g2 = (rg[k] = rg[k] || { name: t.purchase || t.category, cat: t.category, mo: {} }); const m = t.date.slice(0, 7); g2.mo[m] = (g2.mo[m] || 0) + t.amount; });
    const subs = Object.values(rg).map((g2) => { const v = Object.values(g2.mo), a = sum(v) / v.length; return { ...g2, n: v.length, avg: a, steady: v.every((x) => Math.abs(x - a) <= a * 0.15 + 1) }; }).filter((g2) => g2.n >= 3 && g2.steady && g2.avg >= 5).sort((a, b) => b.avg - a.avg).slice(0, 12), subTot = sum(subs, (g2) => g2.avg);
    const subsHtml = `<section class="card"><h2>🔁 Recurring charges</h2>${subs.length ? `<p class="muted">Charges that repeat at about the same amount each month — about <b>${money(subTot)}/month</b> (${money(subTot * 12)}/year)${income > 0 ? `, ${Math.round(subTot / income * 100)}% of your take-home` : ""}.</p><div class="table-wrap"><table class="mx"><thead><tr><th>Charge</th><th>Category</th><th>Per month</th><th>Per year</th><th>Seen</th></tr></thead><tbody>${subs.map((g2) => `<tr><td>${esc(g2.name)}</td><td>${esc(g2.cat)}</td><td>${money(g2.avg)}</td><td>${money(g2.avg * 12)}</td><td>${g2.n} mo</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">Nothing repeating for 3+ months in this view yet.</p>'}</section>`;
    // debt payoff (not category-specific)
    const debts = D.debts, sim = (extra) => { const ds = debts.map((d) => ({ ...d })); let mo = 0, int = 0; while (ds.some((d) => d.balance > 0.01) && mo < 600) { mo++; let pool = extra; ds.sort((a, b) => b.interest_rate - a.interest_rate);
      ds.forEach((d) => { if (d.balance <= 0) return; const i = d.balance * d.interest_rate / 1200; int += i; d.balance += i; const p = Math.min(d.balance, d.minimum_payment); d.balance -= p; }); for (const d of ds) { if (pool <= 0) break; const p = Math.min(d.balance, pool); d.balance -= p; pool -= p; } } return { mo, int, never: ds.some((d) => d.balance > 0.01) }; };
    let debtHtml = ""; if (!S.cat) { const b0 = debts.length ? sim(0) : null, b1 = debts.length ? sim(200) : null;
      debtHtml = `<section class="card"><h2>Debt payoff</h2>${!debts.length ? '<p class="muted">No debts tracked. Add them under Plan → Debt Tracker.</p>' : `<div class="ins-row">${tile("Total debt", money(sum(debts, (d) => d.balance)), money(sum(debts, (d) => d.minimum_payment)) + "/mo minimums")}${tile("Debt-free (minimums only)", b0.never ? "50+ yrs" : b0.mo + " mo", money(b0.int) + " interest")}${tile("With +$200/mo", b1.never ? "—" : b1.mo + " mo", b1.never ? "" : "saves " + money(b0.int - b1.int) + " interest")}</div><div class="table-wrap"><table class="mx"><thead><tr><th>Pay-off order</th><th>Balance</th><th>APR</th><th>Min/mo</th></tr></thead><tbody>${debts.slice().sort((a, b) => b.interest_rate - a.interest_rate).map((d) => `<tr><td>${esc(d.name)}</td><td>${money(d.balance)}</td><td>${d.interest_rate}%</td><td>${money(d.minimum_payment)}</td></tr>`).join("")}</tbody></table></div>`}</section>`; }
    const cbCards = cbTotal > 0 || hasRates ? `<div class="rp-two"><section class="card"><h2>Cashback earned</h2><div class="viz-canvas"><canvas id="rp-cb"></canvas></div></section><section class="card"><h2>Spend vs cashback</h2><p class="muted">Credit card spend (bars) and the cashback it earned (line)</p><div class="viz-canvas"><canvas id="rp-cbs"></canvas></div></section></div>` : '<section class="card"><h2>Cashback</h2><p class="muted">Set cashback rates on your credit cards (Plan → Credit Cards) to see what you earn here.</p></section>';
    root.innerHTML = `<div class="rp">${bar}${kpis}
      <section class="card"><div class="rp-h"><h2>Spending over time${S.cat ? " · " + esc(S.cat) : ""}</h2><div class="seg">${[["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"]].map(([v, l]) => `<button data-g="${v}" class="${S.gran === v ? "on" : ""}">${l}</button>`).join("")}</div></div><div class="viz-canvas"><canvas id="rp-line"></canvas></div></section>
      <section class="card"><h2>${S.cat ? "Purchases in " + esc(S.cat) + " by month" : "Category by month"}</h2>${matrix}</section>
      <div class="rp-two"><section class="card" id="rp-heat">${heatHtml()}</section><section class="card">${topHtml}</section></div>
      ${cbCards}
      <div class="rp-two"><section class="card">${budgetHtml}</section><section class="card"><h2>How you paid · ${mlabel(fm, { month: "long" })}</h2>${bars(pm)}<h3 style="margin:1rem 0 .3rem">Credit card spend</h3>${bars(cd)}</section></div>
      ${subsHtml}${debtHtml}</div>`;
    if (!window.Chart) return;
    const css = getComputedStyle(document.body), col = (v, d) => css.getPropertyValue(v).trim() || d, acc = col("--accent", "#86b8e8"), sec = col("--secondary", "#86d1b5"), mu = col("--muted", "#9aa6b8"), st = col("--stroke", "#3b4659");
    // time series
    const byDay = {}; all.forEach((t) => (byDay[t.date] = (byDay[t.date] || 0) + t.amount));
    const start = new Date(ms[0] + "-01T12:00:00"), endM = new Date(addM(ms[n - 1], 1) + "-01T12:00:00"); endM.setDate(endM.getDate() - 1); const end = endM > now ? now : endM, labels = [], vals = [];
    if (S.gran === "month") ms.forEach((m, i) => { labels.push(m); vals.push(per[i]); });
    else { const wk = {}, order = []; for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) { const iso = d.toLocaleDateString("en-CA"), v = byDay[iso] || 0;
      if (S.gran === "day") { labels.push(iso); vals.push(v); } else { const mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const k = mon.toLocaleDateString("en-CA"); if (!(k in wk)) { wk[k] = 0; order.push(k); } wk[k] += v; } }
      if (S.gran === "week") order.forEach((k) => { labels.push(k); vals.push(wk[k]); }); }
    const fmtL = (l) => (S.gran === "month" ? mlabel(l) : new Date(l + "T12:00:00").toLocaleDateString("en-CA", { month: "short", day: "numeric" }));
    charts.push(new Chart($("#rp-line"), { type: "line", data: { labels, datasets: [{ label: S.cat || "All spending", data: vals, borderColor: acc, backgroundColor: acc + "26", fill: true, tension: 0.3, borderWidth: 3, pointRadius: S.gran === "month" ? 4 : 0, pointHoverRadius: 6 }] },
      options: { maintainAspectRatio: false, interaction: { mode: "index", intersect: false }, plugins: { legend: { display: false }, tooltip: { callbacks: { title: (i) => (S.gran === "week" ? "Week of " : "") + (S.gran === "month" ? mlabel(i[0].label, { month: "long", year: "numeric" }) : new Date(i[0].label + "T12:00:00").toLocaleDateString("en-CA", { weekday: S.gran === "day" ? "short" : undefined, month: "short", day: "numeric" })), label: (c) => money2(c.parsed.y) } } },
        scales: { x: { ticks: { color: mu, maxTicksLimit: 10, callback(v) { return fmtL(this.getLabelForValue(v)); } }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: mu, callback: (v) => money(v) }, grid: { color: st } } } } }));
    if ($("#rp-cb")) {
      const ml = ms.map((m) => mlabel(m));
      charts.push(new Chart($("#rp-cb"), { type: "bar", data: { labels: ml, datasets: [{ label: "Cashback", data: cbPer.map((v) => +v.toFixed(2)), backgroundColor: sec + "cc", borderRadius: 8 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => money2(c.parsed.y) } } }, scales: { x: { ticks: { color: mu }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: mu, callback: (v) => "$" + v }, grid: { color: st } } } } }));
      charts.push(new Chart($("#rp-cbs"), { data: { labels: ml, datasets: [{ type: "bar", label: "Credit spend", data: credPer, backgroundColor: acc + "88", borderRadius: 8, yAxisID: "y" }, { type: "line", label: "Cashback", data: cbPer.map((v) => +v.toFixed(2)), borderColor: sec, backgroundColor: sec, tension: 0.3, pointRadius: 4, yAxisID: "y2" }] },
        options: { maintainAspectRatio: false, plugins: { legend: { labels: { color: mu, usePointStyle: true } }, tooltip: { callbacks: { label: (c) => c.dataset.label + ": " + money2(c.parsed.y) } } }, scales: { x: { ticks: { color: mu }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: mu, callback: (v) => money(v) }, grid: { color: st } }, y2: { position: "right", beginAtZero: true, ticks: { color: sec, callback: (v) => "$" + v }, grid: { display: false } } } } }));
    }
  }
  root.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b || !D) return; const d = b.dataset;
    if (d.dd) { S.open = !S.open; render(); } else if (d.c !== undefined) { S.cat = d.c; S.open = false; S.day = null; save(); render(); } else if (d.clear) { S.cat = ""; save(); render(); }
    else if (d.r) { S.range = d.r; save(); load(); } else if (d.g) { S.gran = d.g; save(); render(); }
    else if (d.hm) { S.focus = addM(S.focus, Number(d.hm)); S.day = null; await txs(S.focus); render(); }
    else if (d.day) { S.day = S.day === Number(d.day) ? null : Number(d.day); $("#rp-heat").innerHTML = heatHtml(); }
  });
  document.addEventListener("click", (e) => { if (S.open && D && !e.target.closest(".catdd")) { S.open = false; render(); } });
  document.querySelectorAll('[data-tab="reports"]').forEach((b) => b.addEventListener("click", () => load(true)));
})();
