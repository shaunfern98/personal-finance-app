// Sidebar icons + profile/couple photos. Exposes window.PIC for other scripts. Loaded after app.js (uses api()).
(() => {
  const $ = (s) => document.querySelector(s);
  const IC = { overview: "🏠", expenses: "🧾", reports: "📊", dashboard: "📈", investing: "💼", savings: "🎯", budget: "⚙️" };
  document.querySelectorAll("#main-tabs .tab").forEach((t) => { t.dataset.ico = IC[t.dataset.tab] || "•"; });
  const S = { me: null, partner: null, couple: null };
  const hue = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  const PIC = (window.PIC = {
    state: S,
    html(which) {
      if (which === "couple") return S.couple ? `<img class="av" src="/api/photo/couple?v=${encodeURIComponent(S.couple)}" alt="">` : '<span class="av av-i">💑</span>';
      const p = S[which]; if (!p) return '<span class="av av-i">?</span>';
      return p.v ? `<img class="av" src="/api/photo/avatar?uid=${p.id}&v=${encodeURIComponent(p.v)}" alt="">`
        : `<span class="av av-i" style="background:hsl(${hue(p.name)} 40% 42%)">${(p.name || "?")[0].toUpperCase()}</span>`;
    },
    async refresh() { try { Object.assign(S, await api("/api/photos")); } catch (e) { /* offline */ } paint(); window.dispatchEvent(new Event("pics")); },
  });
  const bar = $(".user-bar"), me = document.createElement("button"), cp = document.createElement("button");
  me.id = "me-avatar"; me.type = "button"; me.className = "av-btn"; me.title = "Change your profile picture";
  cp.id = "couple-btn"; cp.type = "button"; cp.className = "btn btn-ghost btn-sm"; cp.title = "Set your couple photo"; cp.textContent = "💑 Couple photo";
  bar.prepend(cp); bar.prepend(me);
  const paint = () => { me.innerHTML = PIC.html("me"); cp.style.display = S.partner ? "" : "none"; };
  function shrink(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => { const n = 480, s = Math.min(img.width, img.height), c = document.createElement("canvas"); c.width = c.height = n;
        c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, n, n); res(c.toDataURL("image/jpeg", 0.86)); };
      img.onerror = () => rej(new Error("Could not read that image")); img.src = URL.createObjectURL(file);
    });
  }
  function pick(kind) {
    const f = document.createElement("input"); f.type = "file"; f.accept = "image/*";
    f.onchange = async () => { if (!f.files[0]) return; try { await api("/api/photo/" + kind, { method: "POST", body: JSON.stringify({ image: await shrink(f.files[0]) }) }); } catch (e) { alert(e.message); } PIC.refresh(); };
    f.click();
  }
  me.onclick = () => pick("avatar"); cp.onclick = () => pick("couple");
  PIC.ready = PIC.refresh();
  // ---- Site-file check: warn if any front-end file didn't load (e.g. forgotten in the static folder) ----
  setTimeout(() => {
    const miss = ["expenses", "overview", "goals", "cards", "calendar", "giftcards", "portfolio"].filter((m) => !(window.__mods || {})[m]); if (!miss.length) return;
    const b = document.createElement("div"); b.id = "files-banner"; b.className = "deploy-warn";
    b.innerHTML = `⚠ Some site files didn't load: <b>${miss.map((m) => m + ".js").join(", ")}</b>. Upload them (and index.html) into the <b>static</b> folder, then redeploy and hard-refresh. <button type="button" aria-label="Dismiss">✕</button>`;
    b.querySelector("button").onclick = () => b.remove(); bn().appendChild(b);
  }, 2500);
  const bn = () => { let c = $("#banners"); if (!c) { c = document.createElement("div"); c.id = "banners"; document.body.prepend(c); } return c; };
  // ---- Deployment check: warn clearly if the server is missing part of the latest update ----
  api("/api/health").then((h) => h.modules || []).catch(() => []).then((mods) => {
    const need = ["house", "goals", "cards", "giftcards"].filter((m) => !mods.includes(m)); if (!need.length) return;
    const b = document.createElement("div"); b.id = "health-banner";
    b.innerHTML = `⚠ Your server is running an older version (missing: ${need.join(", ")}). Upload <b>app.py, house.py, goals.py, cards.py and giftcards.py</b> to the <b>main</b> project folder (not the static folder), then redeploy. <button type="button" aria-label="Dismiss">✕</button>`;
    b.querySelector("button").onclick = () => b.remove(); bn().appendChild(b);
  });

  // ---- Logo: a rising line chart on a soft gradient tile (sidebar brand + browser tab icon) ----
  const logo = (a, b) => `<svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true"><defs><linearGradient id="lgA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="48" height="48" rx="14" fill="url(#lgA)"/><path d="M10 32l8-8 6 5 14-15" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M29.5 14H38v8.5" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="38" r="2.4" fill="#fff" opacity=".85"/><circle cx="20" cy="38" r="2.4" fill="#fff" opacity=".55"/><circle cx="28" cy="38" r="2.4" fill="#fff" opacity=".3"/></svg>`;
  const mark = $(".brand-mark"); if (mark) { mark.style.background = "none"; mark.style.boxShadow = "none"; mark.innerHTML = logo("var(--accent)", "var(--secondary)").replace(/stop-color="(var\([^"]+\))"/g, 'style="stop-color:$1"'); }
  document.querySelectorAll('link[rel~="icon"]').forEach((l) => l.remove());
  const fav = document.createElement("link"); fav.rel = "icon"; fav.type = "image/svg+xml"; fav.href = "data:image/svg+xml," + encodeURIComponent(logo("#86b8e8", "#86d1b5")); document.head.appendChild(fav);

  // ---- Mobile: phone-width screens automatically get the mobile layout; the 📱 toggle can still force it on a desktop window ----
  const mq = matchMedia("(max-width: 900px)");
  const sync = () => document.body.classList.toggle("mobile-view", mq.matches || localStorage.getItem("mobile-view") === "1");
  mq.addEventListener("change", sync); sync();
  // "More" menu in the bottom bar so Charts and Investing stay reachable on mobile
  const nav = $(".bottom-nav");
  if (nav) {
    const more = document.createElement("button"), sheet = document.createElement("div");
    more.type = "button"; more.className = "bottom-nav-btn"; more.innerHTML = "☰<span>More</span>"; nav.appendChild(more);
    sheet.className = "more-sheet"; document.body.appendChild(sheet);
    [["dashboard", "📈 Charts"], ["investing", "💼 Investing"]].forEach(([t, l]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = l;
      b.onclick = () => { $(`.tab[data-tab="${t}"]`).click(); sheet.classList.remove("open"); }; sheet.appendChild(b); });
    more.onclick = (e) => { e.stopPropagation(); sheet.classList.toggle("open"); }; document.addEventListener("click", () => sheet.classList.remove("open"));
  }
})();
