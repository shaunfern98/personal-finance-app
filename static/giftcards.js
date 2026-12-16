(window.__mods = window.__mods || {}).giftcards = 1;
// Gift cards on the Overview tab: see every card and its balance, add/edit/void, history. Spending happens from Expenses (payment type: Gift card).
(() => {
  const $ = (s) => document.querySelector(s), esc = (s) => escapeHtml(String(s ?? ""));
  const money = (v) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(Number(v) || 0);
  const call = (p, m, b) => api(p, { method: m, body: b ? JSON.stringify(b) : undefined });
  const root = document.createElement("section"); root.id = "gift-root"; root.className = "card";
  const dlg = document.createElement("dialog"); dlg.id = "gift-dlg"; document.body.appendChild(dlg);
  const slotIn = () => { let s = $("#gift-slot"); if (!s) { const ch = $(".ov-charts"); if (ch) { s = document.createElement("div"); s.id = "gift-slot"; ch.before(s); } } if (s && !s.contains(root)) s.appendChild(root); };
  new MutationObserver(slotIn).observe($("#overview-root"), { childList: true }); slotIn();
  let G = null, showOld = false; const ro = () => !!$("#view-banner");

  async function load() {
    try { G = await api("/api/giftcards"); } catch (e) { root.innerHTML = `<h2>🎁 Gift cards</h2><p class="muted">Couldn't load gift cards: ${esc(String(e.message).slice(0, 140))}</p>`; return; }
    render();
  }
  const chip = (c) => c.status === "used" ? '<span class="gc-chip">Used up ✓</span>' : c.status === "voided" ? '<span class="gc-chip">Voided</span>' : c.status === "expired" ? '<span class="gc-chip bad">Expired</span>'
    : c.days_left != null && c.days_left <= 30 ? `<span class="gc-chip ${c.days_left <= 7 ? "bad" : "warn"}">Expires in ${c.days_left} day${c.days_left === 1 ? "" : "s"}</span>` : c.expiry_date ? `<span class="gc-chip">Exp ${esc(c.expiry_date)}</span>` : "";
  const tile = (c) => { const pct = c.initial_amount > 0 ? Math.min(100, c.balance / c.initial_amount * 100) : 0;
    return `<button class="gc ${c.status}" data-id="${c.id}"><div class="gc-top"><b>${esc(c.name)}</b>${chip(c)}</div><div class="gc-bal">${money(c.balance)}<span> left</span></div><div class="gc-bar"><i style="width:${pct}%"></i></div><small>of ${money(c.initial_amount)}${c.note ? " · " + esc(c.note) : ""}</small></button>`; };
  function render() {
    const act = G.cards.filter((c) => c.status === "active" || (c.status === "expired" && c.balance > 0)), old = G.cards.filter((c) => !act.includes(c));
    root.innerHTML = `<div class="gc-head"><div><h2>🎁 Gift cards</h2><p class="muted">${act.length ? `<b>${money(G.total_available)}</b> available across ${G.cards.filter((c) => c.status === "active").length} card${G.cards.filter((c) => c.status === "active").length === 1 ? "" : "s"}. To spend one, pick <b>🎁 Gift card</b> as the payment type when you add an expense.` : "Add the gift cards you're holding so you never lose track of them."}</p></div>${ro() ? "" : '<button class="btn btn-primary btn-sm" data-a="new">＋ Add gift card</button>'}</div>
      ${act.length ? `<div class="gc-grid">${act.map(tile).join("")}</div>` : ""}${old.length ? `<button class="btn btn-ghost btn-sm" data-a="old" style="margin-top:.8rem">${showOld ? "Hide" : "Show"} used &amp; voided (${old.length})</button>${showOld ? `<div class="gc-grid" style="margin-top:.8rem">${old.map(tile).join("")}</div>` : ""}` : ""}`;
  }
  function form(c) {
    const x = c || { name: "", initial_amount: "", expiry_date: "", note: "" };
    dlg.innerHTML = `<form method="dialog" class="gd"><h3>${c ? "Edit gift card" : "Add a gift card"}</h3><label>Store / name<input id="gc-n" value="${esc(x.name)}" placeholder="e.g. Starbucks" required></label>
      <div class="gd-row"><label>Value ($)<input id="gc-a" type="number" step="0.01" min="0" value="${x.initial_amount}"></label><label>Expires <span class="muted">(optional)</span><input id="gc-e" type="date" value="${esc(x.expiry_date || "")}"></label></div>
      <label>Note <span class="muted">(optional — e.g. last 4 digits)</span><input id="gc-t" value="${esc(x.note)}"></label><small class="muted">${c ? "Changing the value changes what's left on the card." : "Enter the card's full starting value. Anything already spent can be logged as an expense paid by this card."}</small>
      <p id="gc-err" class="neg"></p><div class="gd-btns"><button value="x" class="btn btn-ghost">Cancel</button><button id="gc-save" class="btn btn-primary">Save</button></div></form>`; dlg.showModal();
    $("#gc-save").onclick = async (e) => { e.preventDefault(); const b = { name: $("#gc-n").value, initial_amount: $("#gc-a").value, expiry_date: $("#gc-e").value, note: $("#gc-t").value };
      try { await (c ? call("/api/giftcards/" + c.id, "PUT", b) : call("/api/giftcards", "POST", b)); dlg.close(); await load(); window.dispatchEvent(new Event("giftspent")); } catch (er) { $("#gc-err").textContent = er.message; } };
  }
  function manage(c) {
    dlg.innerHTML = `<form method="dialog" class="gd"><h3>🎁 ${esc(c.name)}</h3><div class="gc-bal" style="font-size:2rem">${money(c.balance)}<span> left of ${money(c.initial_amount)}</span></div>${chip(c)}
      ${c.note ? `<p class="muted">${esc(c.note)}</p>` : ""}${c.expiry_date ? `<p class="muted">Expires ${esc(c.expiry_date)}</p>` : ""}
      <h4 style="margin:.4rem 0 0">History</h4>${c.history.length ? c.history.map((h) => `<div class="gc-hist"><span>${esc(h.date)} · ${esc(h.purchase || h.category)}</span><b>−${money(h.amount)}</b></div>`).join("") : '<p class="muted">Not used yet.</p>'}
      ${ro() ? "" : `<div class="gd-btns"><button type="button" id="gm-del" class="btn btn-ghost" style="margin-right:auto" ${c.history.length ? "disabled title='Used cards can be voided instead'" : ""}>Delete</button><button type="button" id="gm-void" class="btn btn-ghost">${c.status === "voided" ? "Reactivate" : "Mark voided"}</button><button type="button" id="gm-edit" class="btn btn-primary">Edit</button></div>`}
      <div class="gd-btns"><button value="x" class="btn btn-ghost">Close</button></div></form>`; dlg.showModal();
    if (ro()) return;
    $("#gm-edit").onclick = () => form(c);
    $("#gm-void").onclick = async () => { await call(`/api/giftcards/${c.id}/void`, "POST", { void: c.status !== "voided" }); dlg.close(); await load(); window.dispatchEvent(new Event("giftspent")); };
    $("#gm-del").onclick = async () => { if (confirm("Delete this gift card?")) { try { await call("/api/giftcards/" + c.id, "DELETE"); dlg.close(); await load(); window.dispatchEvent(new Event("giftspent")); } catch (er) { alert(er.message); } } };
  }
  root.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.a === "new") form(null); else if (b.dataset.a === "old") { showOld = !showOld; render(); } else if (b.dataset.id) manage(G.cards.find((c) => String(c.id) === b.dataset.id)); });
  window.addEventListener("giftspent", load); document.querySelectorAll('[data-tab="overview"]').forEach((b) => b.addEventListener("click", () => setTimeout(load, 300))); load();
})();
