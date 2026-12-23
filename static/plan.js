(window.__mods = window.__mods || {}).plan = 1;
// Plan page: organised into labelled sections with a sticky section menu, and an Edit option for recurring expenses.
(() => {
  const $ = (s) => document.querySelector(s), esc = (s) => escapeHtml(String(s ?? ""));
  const panel = $("#panel-budget"), wrap = panel && panel.querySelector(".grid-budget"); if (!wrap) return;

  // ---------- 1) layout ----------
  const card = (sel) => { const e = wrap.querySelector(sel); return e ? e.closest("section.card") : null; };
  const C = { income: card("#income-streams-container"), cc: card("#credit-cards-container"), debt: card("#debts-container"), goals: card("#goals-container"), exp: card("#btn-export-json"), theme: card("#theme-selector"), rec: card("#recurring-expenses-container"), bud: card("#budget-editor-body") };
  if (Object.values(C).every(Boolean)) {
    const SECS = [["inc", "💵", "Income & deductions", "Income", "What comes in each month, and what's set aside before you see it.", [C.income], 1],
      ["bud", "📋", "Spending plan", "Budgets", "How much you plan to spend in each category.", [C.bud], 1],
      ["acc", "🏦", "Cards & debts", "Cards & debts", "Credit cards (with cashback rates) and anything you're paying off.", [C.cc, C.debt], 2],
      ["rec", "🔁", "Recurring & savings plans", "Recurring", "Bills that repeat on a schedule, and simple monthly savings plans.", [C.rec, C.goals], 2],
      ["app", "⚙️", "App", "App", "Backups and appearance.", [C.exp, C.theme], 2]];
    const page = document.createElement("div"), nav = document.createElement("nav"); page.className = "plan-page"; nav.className = "plan-nav";
    SECS.forEach(([id, ico, title, short, sub, cs, cols]) => {
      const s = document.createElement("section"); s.className = "plan-sec"; s.id = "plan-" + id;
      s.innerHTML = `<div class="plan-sech"><h3>${ico} ${title}</h3><p>${sub}</p></div><div class="plan-grid cols-${cols}"></div>`; cs.forEach((c) => s.querySelector(".plan-grid").appendChild(c)); page.appendChild(s);
      nav.insertAdjacentHTML("beforeend", `<a href="#plan-${id}" data-s="plan-${id}">${ico} ${short}</a>`);
    });
    const oldNav = panel.querySelector(".jump"); if (oldNav) oldNav.remove();
    wrap.replaceWith(page); page.before(nav);
    nav.addEventListener("click", (e) => { const a = e.target.closest("a"); if (!a) return; e.preventDefault(); document.getElementById(a.dataset.s).scrollIntoView({ behavior: "smooth", block: "start" }); });
    if (window.IntersectionObserver) { const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) nav.querySelectorAll("a").forEach((a) => a.classList.toggle("on", a.dataset.s === en.target.id)); }), { rootMargin: "-20% 0px -70% 0px" }); page.querySelectorAll(".plan-sec").forEach((s) => io.observe(s)); }
    // the older "Savings Goals" tracker keeps working; make clear how it differs from the Goals tab
    const gh = C.goals.querySelector("h2"), gp = C.goals.querySelector(".card-head p"); if (gh) gh.textContent = "Monthly savings plans"; if (gp) gp.textContent = "A simple target plus a monthly contribution. For photos, dates and shared goals, use the Goals tab.";
  }

  // ---------- 2) edit recurring expenses ----------
  const rc = $("#recurring-expenses-container"); if (!rc) return;
  const dlg = document.createElement("dialog"); dlg.id = "rec-edit-dlg"; document.body.appendChild(dlg);
  const decorate = () => rc.querySelectorAll(".btn-remove-recurring").forEach((rb) => {
    if (rb.parentNode.classList.contains("rowbtns")) return;
    const e = document.createElement("button"); e.type = "button"; e.className = "btn btn-ghost btn-edit-recurring"; e.textContent = "Edit"; e.dataset.id = rb.dataset.id;
    const g = document.createElement("div"); g.className = "rowbtns"; rb.before(g); g.append(e, rb);
  });
  new MutationObserver(decorate).observe(rc, { childList: true }); decorate();
  const opt = (v, l, cur) => `<option value="${v}" ${v === cur ? "selected" : ""}>${l}</option>`;
  function edit(id) {
    const ex = recurringExpenses.find((r) => Number(r.id) === id); if (!ex) return;
    const cats = $("#category") ? $("#category").innerHTML : "";
    dlg.innerHTML = `<form method="dialog" class="gd"><h3>Edit recurring expense</h3><label>Name<input id="re-name" value="${esc(ex.name)}"></label>
      <div class="gd-row"><label>Amount ($)<input id="re-amt" type="number" min="0" step="0.01" value="${ex.amount}"></label><label>Day of month<input id="re-day" type="number" min="1" max="31" value="${ex.day_of_month}"></label></div>
      <div class="gd-row"><label>Category<select id="re-cat">${cats}</select></label><label>Cost type<select id="re-ct">${opt("variable", "Variable", ex.cost_type)}${opt("fixed", "Fixed", ex.cost_type)}</select></label></div>
      <label>Frequency<select id="re-fr">${opt("monthly", "Monthly", ex.frequency)}${opt("quarterly", "Quarterly", ex.frequency)}${opt("annually", "Annually", ex.frequency)}</select></label>
      <div class="gd-row"><label>Start date<input id="re-s" type="date" value="${ex.start_date}"></label><label>End date<input id="re-e" type="date" value="${ex.end_date}"></label></div>
      <fieldset class="re-apply"><legend>Apply changes to</legend><label class="gd-check"><input type="radio" name="re-ap" value="future" checked> Today onward <span class="muted">(past payments stay exactly as they are)</span></label>
      <label class="gd-check"><input type="radio" name="re-ap" value="all"> Every payment, including past ones</label></fieldset>
      <p id="re-err" class="neg"></p><div class="gd-btns"><button value="x" class="btn btn-ghost">Cancel</button><button id="re-save" class="btn btn-primary">Save changes</button></div></form>`;
    const sel = $("#re-cat"); if (![...sel.options].some((o) => o.value === ex.category)) sel.insertAdjacentHTML("afterbegin", `<option>${esc(ex.category)}</option>`); sel.value = ex.category; dlg.showModal();
    $("#re-save").onclick = async (ev) => { ev.preventDefault();
      const body = { name: $("#re-name").value, amount: Number($("#re-amt").value), category: sel.value, cost_type: $("#re-ct").value, start_date: $("#re-s").value, end_date: $("#re-e").value, frequency: $("#re-fr").value, day_of_month: Number($("#re-day").value), apply_to: dlg.querySelector('input[name="re-ap"]:checked').value };
      if (!body.name.trim() || !(body.amount >= 0) || !body.start_date || !body.end_date) { $("#re-err").textContent = "Please fill in every field."; return; }
      try { const r = await api("/api/recurring-expenses/" + id, { method: "PUT", body: JSON.stringify(body) }); Object.assign(ex, r); renderRecurringExpenses(); dlg.close(); await reloadMonth(); showFlash("Recurring expense updated."); }
      catch (er) { $("#re-err").textContent = er.message; } };
  }
  rc.addEventListener("click", (e) => { const b = e.target.closest(".btn-edit-recurring"); if (b) edit(Number(b.dataset.id)); });
})();
