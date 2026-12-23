(window.__mods = window.__mods || {}).overview = 1;
// Overview v2: personal hero (photos, greeting, left-to-spend, quick add), heads-up chips, KPI row, calendar slot, goals snapshot, trends.
(() => {
  const $ = (s) => document.querySelector(s), esc = (s) => escapeHtml(String(s ?? ""));
  const money = (v) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(Number(v) || 0);
  const ym = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  const addM = (m, n) => { const [y, mo] = m.split("-").map(Number); return ym(new Date(y, mo - 1 + n, 1)); };
  const txs = (m) => api("/api/transactions?month=" + m).then((r) => r.items || []).catch(() => []);
  const total = (a) => a.reduce((t, x) => t + x.amount, 0), root = $("#overview-root"), go = (t) => $(`.tab[data-tab="${t}"]`).click();
  let charts = [];
  const hue = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  const countUp = (el, to) => { if (!el) return; if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = money(to); return; }
    const t0 = performance.now(), step = (t) => { const p = Math.min(1, (t - t0) / 800); el.textContent = money(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };

  async function overview() {
    if (!root.children.length) root.innerHTML = '<p class="muted">Loading…</p>';
    if (window.PIC && PIC.ready) await PIC.ready;
    const cur = ym(new Date()), ms = [-5, -4, -3, -2, -1, 0].map((n) => addM(cur, n));
    const [data, H, ID, GL, CC, GF] = await Promise.all([Promise.all(ms.map(txs)), api("/api/house").catch(() => null), api("/api/auth/me").catch(() => ({})), api("/api/goals").catch(() => ({ goals: [] })), api("/api/cards/overview").catch(() => ({ cards: [] })), api("/api/giftcards").catch(() => ({ cards: [] }))]);
    const me = H && H.people.find((p) => (H.viewing_partner ? p.id !== H.me : p.id === H.me)), income = me ? me.income_used : 0, ro = !!(H && H.viewing_partner);
    const now = new Date(), dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), daysLeft = dim - now.getDate() + 1;
    const spent = me ? me.month_spent : 0, left = income - spent, spentPct = income > 0 ? Math.min(100, Math.round(spent / income * 100)) : 0, dayPct = Math.round(now.getDate() / dim * 100);
    const spend = data.map(total), done = spend.slice(0, -1).filter((s) => s > 0), avg = done.length ? done.reduce((a, b) => a + b, 0) / done.length : 0, proj = spend[5] / now.getDate() * dim;
    const dates = new Set(data[5].map((t) => t.date)); let streak = 0; for (let d = new Date(now); d.getMonth() === now.getMonth() && !dates.has(d.toLocaleDateString("en-CA")); d.setDate(d.getDate() - 1)) streak++;
    const hr = now.getHours(), greet = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const ahead = income > 0 && spentPct > dayPct + 5;
    const mood = income <= 0 ? "Set your income in Plan to unlock your daily spending guide." : ahead ? "A little ahead of pace this month — a few lighter days will even it out." : streak >= 2 ? `🔥 ${streak} no-spend days in a row — nice.` : "Right on pace. Steady wins. ✨";
    const S = window.PIC ? PIC.state : {}, avs = S.couple && S.partner ? PIC.html("couple") : PIC.html("me") + (S.partner ? PIC.html("partner") : "");
    const names = S.partner ? `${esc(ID.username || "")} &amp; ${esc(S.partner.name)}` : esc(ID.username || "");
    // heads-up chips
    const heads = [];
    CC.cards.filter((c) => c.due_date && !c.paid && c.owed_kind === "statement" && (c.overdue || c.due_in <= 7)).forEach((c) => heads.push({ t: `💳 ${esc(c.nickname)} bill ${c.overdue ? "is overdue" : c.due_in === 0 ? "is due today" : "due in " + c.due_in + " day" + (c.due_in === 1 ? "" : "s")}${c.owed ? " · " + money(c.owed) : ""}`, c: c.overdue ? "bad" : "warn", go: "expenses" }));
    GL.goals.filter((g) => !g.completed && g.target_date && g.saved < g.target_amount).forEach((g) => { const d = Math.ceil((new Date(g.target_date + "T12:00:00") - now) / 864e5); if (d >= 0 && d <= 14) heads.push({ t: `${esc(g.emoji)} ${esc(g.name)}: ${money(g.target_amount - g.saved)} to go · ${d} day${d === 1 ? "" : "s"} left`, c: "warn", go: "savings" }); });
    GF.cards.filter((c) => c.status === "active" && c.days_left != null && c.days_left <= 30).forEach((c) => heads.push({ t: `🎁 ${esc(c.name)} gift card (${money(c.balance)}) expires in ${c.days_left} day${c.days_left === 1 ? "" : "s"}`, c: c.days_left <= 7 ? "bad" : "warn", go: "overview" }));
    // KPIs
    const owedTotal = CC.cards.filter((c) => c.own && c.owed_kind === "statement" && !c.paid).reduce((t, c) => t + c.owed, 0), nUnpaid = CC.cards.filter((c) => c.own && c.owed_kind === "statement" && !c.paid && c.owed > 0).length;
    const hs = H ? H.people.reduce((t, p) => t + p.total, 0) : 0, tg = H ? H.goal.target_amount : 0, saved = income - spent;
    const kpi = (i, l, v, s, c) => `<div class="ov-kpi"><span class="ov-ico">${i}</span><div><small>${l}</small><b class="${c || ""}">${v}</b><em>${s}</em></div></div>`;
    const goals = GL.goals.filter((g) => !g.completed).slice(0, 4);
    const avgSave = income > 0 && done.length ? income - avg : 0, perDayNow = Math.max(left, 0) / daysLeft;
    const affordHtml = (amt) => {
      if (!(amt > 0)) return '<p class="muted">Type an amount to see what it does to your month, your daily spending guide and your goals.</p>';
      if (income <= 0) return '<p class="muted">Set your take-home income in Plan first so I can judge this.</p>';
      const after = left - amt, perDay = Math.max(after, 0) / daysLeft;
      const [cls, head] = after < 0 ? ["bad", `Not from this month's money — it's ${money(-after)} more than you have left.`] : (perDay < perDayNow * 0.5 || after / income < 0.1) ? ["warn", `Doable, but tight — it uses ${Math.round(amt / Math.max(left, 1) * 100)}% of what's left.`] : ["ok", "Comfortable ✅ — it fits this month."];
      const L = [`Your daily spending guide goes from <b>${money(perDayNow)}</b> to <b>${money(perDay)}</b> a day.`];
      if (avgSave > 0) { L.push(`That's about <b>${(amt / avgSave).toFixed(1)} months</b> of your usual savings (${money(avgSave)}/mo).`); if (tg > 0 && hs < tg) L.push(`Paying from savings would push your house goal back roughly <b>${Math.round(amt / avgSave * 30)} days</b>.`); if (after < 0) L.push(`Saving up for it would take about <b>${Math.ceil(amt / avgSave)} month${Math.ceil(amt / avgSave) > 1 ? "s" : ""}</b>.`); }
      else L.push("Log a few full months of spending and I'll show how this affects your savings pace.");
      return `<div class="af ${cls}"><b>${head}</b><ul>${L.map((l) => `<li>${l}</li>`).join("")}</ul><button type="button" class="btn btn-ghost btn-sm" id="af-goal">🎯 Save up for it as a goal</button></div>`;
    };
    const afSection = `<section class="card ov-afford"><h2>🤔 Can I afford it?</h2><div class="af-row"><input id="af-amt" type="number" min="0" step="1" placeholder="Amount, e.g. 450" inputmode="decimal"><input id="af-name" placeholder="What is it? (optional)"></div><div id="af-out">${affordHtml(0)}</div></section>`;
    const goalCard = (g) => { const p = g.target_amount > 0 ? Math.min(100, g.saved / g.target_amount * 100) : 0; return `<button class="ov-goal" data-go="savings"><span class="ov-thumb" ${g.photo ? `style="background-image:url('/api/goals/${g.id}/photo?v=${encodeURIComponent(g.photo)}')"` : ""}>${g.photo ? "" : esc(g.emoji)}</span><div><b>${esc(g.name)}</b><div class="ov-bar"><i style="width:${p}%"></i></div><small>${money(g.saved)}${g.target_amount ? " of " + money(g.target_amount) : ""}</small></div></button>`; };
    const houseCard = tg > 0 ? `<button class="ov-goal" data-go="savings"><span class="ov-thumb">🏡</span><div><b>House fund</b><div class="ov-bar"><i style="width:${Math.min(100, hs / tg * 100)}%"></i></div><small>${money(hs)} of ${money(tg)}</small></div></button>` : "";
    root.innerHTML = `<section class="ov-hero"><div><div class="ov-who"><span class="ov-avs">${avs}</span><div><h3>${greet}${names ? ", " + names : ""}</h3><small>${now.toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" })}${ro ? " · viewing partner (read-only)" : ""}</small></div></div>
        <div class="ov-big"><span id="ov-num">${money(Math.max(left, 0))}</span> <span>left from take-home</span></div>
        <p>${income > 0 ? `About <b>${money(Math.max(left, 0) / daysLeft)}/day</b> for the next ${daysLeft} days${me && me.month_to_savings > 0 ? " · " + money(me.month_to_savings) + " already moved to savings" : ""}.` : ""}</p>
        <div class="pace ${ahead ? "over" : ""}"><i style="width:${spentPct}%"></i><b style="left:${dayPct}%"></b></div><small class="muted">${spentPct}% of take-home spent · ${dayPct}% of the month gone</small><div><span class="ov-mood">${mood}</span></div></div>
      ${ro ? "<div></div>" : `<form id="qa" class="ov-qa"><b>⚡ Quick add</b><input id="qa-text" placeholder="e.g. 12.50 coffee" autocomplete="off"><select id="qa-cat">${$("#category").innerHTML}</select><button class="btn btn-primary" type="submit">Add expense</button><small id="qa-msg" class="muted">Press / anywhere to jump here · <a href="#" id="qa-more">more options</a></small></form>`}</section>
      <section class="ov-heads">${heads.length ? heads.map((h) => `<button class="ov-chip ${h.c}" data-go="${h.go}">${h.t}</button>`).join("") : '<span class="ov-chip ok">✨ All clear — nothing due this week</span>'}</section>
      <div class="ov-kpis">${kpi("💸", "Spent this month", money(spent), "on track for " + money(proj || 0))}${income > 0 ? kpi("🐷", "Saved so far", money(saved), Math.round(saved / income * 100) + "% of take-home", saved < 0 ? "neg" : "pos") : kpi("🐷", "Saved so far", "—", "set income in Plan")}${income > 0 ? kpi("📈", "Savings rate", Math.round(saved / income * 100) + "%", "of take-home this month", saved < 0 ? "neg" : "pos") : kpi("📈", "Savings rate", "—", "set income in Plan")}${kpi("📊", "Typical month", money(avg), "avg of last " + done.length + " full months")}${kpi("💳", "Card bills owed", money(owedTotal), nUnpaid ? nUnpaid + " statement" + (nUnpaid > 1 ? "s" : "") + " to pay" : "nothing due")}<div class="ov-kpi" data-scroll="gift-slot" style="cursor:pointer"><span class="ov-ico">🎁</span><div><small>Gift cards</small><b>${money(GF.total_available || 0)}</b><em>${GF.cards.filter((c) => c.status === "active").length ? GF.cards.filter((c) => c.status === "active").length + " active — tap to view" : "tap to add yours"}</em></div></div>${kpi("🏡", "House fund", tg > 0 ? Math.round(hs / tg * 100) + "%" : money(hs), tg > 0 ? money(hs) + " of " + money(tg) : "set a target in Goals")}</div>
      ${ro ? "" : afSection}
      <div id="cal-slot"></div>
      ${houseCard || goals.length ? `<section class="card"><div class="ov-sech"><h2>Goals</h2><button data-go="savings">Open →</button></div><div class="ov-goals">${houseCard}${goals.map(goalCard).join("")}</div></section>` : ""}
      <div id="gift-slot"></div>
      <div class="ov-charts"><section class="card"><h2>6-month trend</h2><canvas id="ov-trend"></canvas></section><section class="card"><h2>This month by category</h2><canvas id="ov-cats"></canvas></section></div>`;
    countUp($("#ov-num"), Math.max(left, 0));
    const afAmt = $("#af-amt"); if (afAmt) afAmt.oninput = () => { $("#af-out").innerHTML = affordHtml(Number(afAmt.value)); };
    // quick add
    const qa = $("#qa");
    if (qa) {
      const opts = [...$("#qa-cat").options], txt = $("#qa-text"), msg = $("#qa-msg");
      txt.oninput = () => { const t = txt.value.toLowerCase(), hit = opts.find((o) => o.text && t.includes(o.text.toLowerCase())) || (() => { const w = t.replace(/[\d.,$]/g, "").trim().split(/\s+/)[0]; const m = w && data[5].concat(data[4]).find((x) => (x.purchase || "").toLowerCase().includes(w)); return m && opts.find((o) => o.value === m.category); })(); if (hit) $("#qa-cat").value = hit.value; };
      $("#qa-more").onclick = (e) => { e.preventDefault(); $("#btn-add").click(); };
      qa.onsubmit = async (e) => { e.preventDefault(); const m = txt.value.match(/(\d+(?:[.,]\d{1,2})?)/); if (!m) { msg.textContent = "Start with an amount, e.g. 12.50 coffee"; return; }
        const b = { amount: Number(m[1].replace(",", ".")), date: now.toLocaleDateString("en-CA"), category: $("#qa-cat").value, cost_type: "variable", purchase: txt.value.replace(m[0], "").replace("$", "").trim() || $("#qa-cat").value, note: "", payment_method: "debit" };
        try { await api("/api/transactions", { method: "POST", body: JSON.stringify(b) }); $("#month-input").dispatchEvent(new Event("change")); await overview(); const mm = $("#qa-msg"); if (mm) mm.textContent = "Added " + money(b.amount) + " to " + b.category + " ✓"; } catch (er) { msg.textContent = "⚠ " + er.message; } };
    }
    // charts
    charts.forEach((c) => c.destroy()); charts = []; if (!window.Chart) return;
    const css = getComputedStyle(document.body), col = (v, f) => css.getPropertyValue(v).trim() || f, acc = col("--accent", "#86b8e8"), sec = col("--secondary", "#86d1b5"), mu = col("--muted", "#9aa6b8"), st = col("--stroke", "#3b4659");
    charts.push(new Chart($("#ov-trend"), { data: { labels: ms.map((m) => new Date(m + "-15").toLocaleDateString("en-CA", { month: "short" })), datasets: [{ type: "bar", label: "Spent", data: spend, backgroundColor: spend.map((_, i) => (i === 5 ? acc : acc + "55")), borderRadius: 8 }, ...(income > 0 ? [{ type: "line", label: "Take-home", data: ms.map(() => income), borderColor: sec, borderDash: [6, 4], pointRadius: 0 }] : [])] },
      options: { plugins: { legend: { labels: { color: mu, usePointStyle: true } }, tooltip: { callbacks: { label: (c) => c.dataset.label + ": " + money(c.parsed.y) } } }, scales: { x: { ticks: { color: mu }, grid: { display: false } }, y: { ticks: { color: mu, callback: (v) => money(v) }, grid: { color: st } } } } }));
    const catNow = Object.entries(data[5].reduce((o, x) => ((o[x.category] = (o[x.category] || 0) + x.amount), o), {})).sort((a, b) => b[1] - a[1]).slice(0, 6);
    charts.push(new Chart($("#ov-cats"), { type: "doughnut", data: { labels: catNow.map((c) => c[0]), datasets: [{ data: catNow.map((c) => c[1]), backgroundColor: catNow.map((c) => `hsl(${hue(c[0])} 65% 55%)`), borderWidth: 0 }] }, options: { cutout: "60%", plugins: { legend: { position: "bottom", labels: { color: mu, usePointStyle: true, boxWidth: 8 } }, tooltip: { callbacks: { label: (c) => c.label + ": " + money(c.parsed) } } } } }));
  }
  root.addEventListener("click", (e) => { const sc = e.target.closest("[data-scroll]"); if (sc && $("#" + sc.dataset.scroll)) { $("#" + sc.dataset.scroll).scrollIntoView({ behavior: "smooth", block: "center" }); return; } if (e.target.id === "af-goal") { const a = Number($("#af-amt").value), n = $("#af-name").value; go("savings"); setTimeout(() => window.__newGoal && window.__newGoal(n, a), 350); return; } const b = e.target.closest("[data-go]"); if (b) go(b.dataset.go); });
  document.querySelectorAll('[data-tab="overview"]').forEach((b) => b.addEventListener("click", overview));
})();
