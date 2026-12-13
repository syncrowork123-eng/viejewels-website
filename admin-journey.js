// ════════════════════════════════════════════════════════════════
// VIE JEWELS ADMIN — Order Journey
//  1) Masters → "Order Journey": the list of process names (Casting, Stone Setting …)
//  1b) Order types (Jewelry Manufacturing, CAD Order, Image Rendering Order, Video Animation Order …):
//     each has its own processes; the admin can add / rename / delete types. Needs member-lounge-order-types.sql
//  2) Tab "Order Journeys" (the old Enquiries tab now lives inside it): all enquiries, confirm enquiries as orders,
//     add orders manually, type your own order number, mark each process Pending / In the making / Completed.
//     Clients see only their own orders.
// Loaded from admin.html with <script src="admin-journey.js"></script> (after admin-lounge.js)
// Uses globals from admin.html: sb(), esc(), toast(), openConfirm(), allEnquiries, loadEnquiries(), formatEnquiryItems()
// ════════════════════════════════════════════════════════════════
(function () {
  const STEP_LABEL = { pending: "Pending", in_progress: "In the making", completed: "Completed" };
  const ORDER_LABEL = { in_progress: "In the making", completed: "Completed", cancelled: "Cancelled" };
  let steps = [], orders = [], clients = [], view = "orders", current = null;
  const $ = (id) => document.getElementById(id);
  const fmtD = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
  const snapshotItems = (items) =>
    (Array.isArray(items) ? items : []).map((i) => ({
      name: i.name || "Untitled item", sku: i.sku || null,
      qty: Math.max(1, parseInt(i.qty, 10) || 1), image: i.image || null,
    }));
  const byOrder = (a, b) => (a.sort_order || 0) - (b.sort_order || 0);
  const progress = (o) => {
    const s = o.steps || [], done = s.filter((x) => x.status === "completed").length;
    return { done, total: s.length, pct: s.length ? Math.round((done / s.length) * 100) : 0 };
  };

  // Order types, each with its own processes
  let types = [], typeId = null, mSteps = [];
  const loadTypes = async () => { types = (await sb("order_types?select=*&order=sort_order.asc,created_at.asc")) || []; };
  const stepsForType = (id, onlyActive) => sb("journey_steps?select=*&order_type_id=eq." + id + (onlyActive ? "&is_active=eq.true" : "") + "&order=sort_order.asc,created_at.asc");
  const typeOptions = (sel) => types.filter((t) => t.is_active).map((t) => `<option value="${t.id}" ${t.id === sel ? "selected" : ""}>${esc(t.name)}</option>`).join("");
  const checksHtml = (list) => list.length
    ? list.map((x) => `<label><input type="checkbox" value="${x.id}" checked /><span><b>${esc(x.name)}</b>${x.description ? `<br><span class="oj-note">${esc(x.description)}</span>` : ""}</span></label>`).join("")
    : `<div class="oj-warn">No active processes for this order type yet. Add them under Masters → Order Journey first.</div>`;
  // Switching the order type in a form swaps in that type's own processes
  const wireType = (selId, checksId) => $(selId).addEventListener("change", async (e) => {
    try { steps = await stepsForType(e.target.value, true); $(checksId).innerHTML = checksHtml(steps); } catch (x) { toast("Could not load processes: " + x.message, "error"); }
  });
  // Order type + the number the admin typed (empty = automatic VO-####)
  const orderMeta = (typeSel, noInp) => {
    const t = types.find((x) => x.id === $(typeSel).value), no = $(noInp).value.trim();
    return Object.assign({ order_type_id: t ? t.id : null, order_type: t ? t.name : null }, no ? { order_no: no } : {});
  };
  const dupMsg = (e, fromEnquiry) => /order_no/i.test(e.message) ? "That order number is already used by another order. Please type a different one."
    : fromEnquiry && /23505|duplicate/i.test(e.message) ? "This enquiry has already been confirmed as an order." : "Error: " + e.message;

  const style = document.createElement("style");
  style.textContent = `
    .oj-head{padding:4px 0 18px}
    .oj-sub{font-size:13px;color:var(--text-muted);line-height:1.7;max-width:680px;margin-top:6px}
    .oj-card{background:var(--surface);border:1px solid var(--border);border-radius:14px;box-shadow:0 1px 2px rgba(26,20,16,.04)}
    .oj-step{display:flex;gap:14px;align-items:center;padding:14px 18px;border-bottom:1px solid var(--border)}
    .oj-step:last-child{border-bottom:0}
    .oj-num{flex:0 0 32px;height:32px;border-radius:50%;background:linear-gradient(135deg,#d8bc72,#b8922a);color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:600}
    .oj-num.off{background:var(--surface2);color:var(--text-muted)}
    .oj-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
    .oj-in{width:100%;box-sizing:border-box;padding:8px 12px;border:1px solid transparent;border-radius:8px;background:transparent;font:inherit;font-size:13px;color:var(--text);outline:none;transition:border-color .2s,background .2s}
    .oj-in:hover{background:var(--surface2)} .oj-in:focus{border-color:var(--accent);background:#fff}
    .oj-name{font-size:14px;font-weight:600;letter-spacing:.02em}
    .oj-desc{color:var(--text-muted)}
    .oj-switch{font-size:12px;color:var(--text-muted);display:flex;gap:6px;align-items:center;white-space:nowrap}
    .oj-mv{display:flex;gap:4px}
    .oj-mv button,.oj-x{border:1px solid var(--border);background:var(--surface);border-radius:8px;width:30px;height:30px;cursor:pointer;color:var(--text-muted)}
    .oj-mv button:hover,.oj-x:hover{border-color:var(--accent);color:var(--accent)}
    .oj-add{display:flex;gap:10px;padding:16px 18px;background:var(--surface2);border-radius:0 0 14px 14px;flex-wrap:wrap}
    .oj-add input{flex:1;min-width:180px;padding:10px 14px;border:1px solid var(--border);border-radius:10px;font:inherit;font-size:13px;background:#fff;outline:none}
    .oj-add input:focus{border-color:var(--accent)}
    .oj-bar{height:5px;border-radius:5px;background:var(--surface2);overflow:hidden;min-width:90px}
    .oj-bar i{display:block;height:100%;background:linear-gradient(90deg,#d8bc72,#b8922a);border-radius:5px;transition:width .4s}
    .oj-pill{display:inline-block;padding:3px 11px;border-radius:20px;font-size:11px;font-weight:600;letter-spacing:.04em;background:var(--surface2);color:var(--text-muted)}
    .oj-pill.s-in_progress{background:rgba(184,146,42,.16);color:#8f7236}
    .oj-pill.s-completed{background:rgba(39,174,96,.14);color:#1e8e4e}
    .oj-pill.s-cancelled{background:rgba(192,57,43,.12);color:#c0392b}
    .oj-no{font-weight:700;letter-spacing:.08em;color:var(--accent)}
    .oj-note{font-size:12px;color:var(--text-muted);line-height:1.6}
    .oj-warn{background:rgba(184,146,42,.12);border:1px solid rgba(184,146,42,.35);border-radius:10px;padding:10px 14px;font-size:12px;line-height:1.6;color:#6b5314;margin-top:8px}
    .oj-band{display:flex;gap:18px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:18px 20px;border-radius:12px;background:linear-gradient(135deg,#1a1410,#2d241b);color:#f4efe4;margin-bottom:18px}
    .oj-band .oj-no{color:#d8bc72;font-size:15px}
    .oj-band .oj-bar{background:rgba(255,255,255,.16);width:220px}
    .oj-seg{display:inline-flex;border:1px solid var(--border);border-radius:999px;overflow:hidden;background:var(--surface)}
    .oj-seg button{border:0;background:transparent;padding:7px 14px;font:inherit;font-size:12px;cursor:pointer;color:var(--text-muted);white-space:nowrap;transition:background .2s,color .2s}
    .oj-seg button+button{border-left:1px solid var(--border)}
    .oj-seg button:hover{background:var(--surface2)}
    .oj-seg button.on-pending{background:var(--surface2);color:var(--text);font-weight:600}
    .oj-seg button.on-in_progress{background:rgba(184,146,42,.2);color:#8f7236;font-weight:600}
    .oj-seg button.on-completed{background:linear-gradient(135deg,#d8bc72,#b8922a);color:#fff;font-weight:600}
    .oj-ostep{display:flex;gap:14px;padding:14px 0;border-bottom:1px solid var(--border);align-items:flex-start}
    .oj-ostep:last-child{border-bottom:0}
    .oj-ostep .oj-main{gap:8px}
    .oj-times{font-size:11px;color:var(--text-muted)}
    .oj-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px 16px}
    .oj-grid .full{grid-column:1/-1}
    .oj-grid label{display:block;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--text-muted);margin-bottom:5px}
    .oj-grid input,.oj-grid select,.oj-grid textarea{width:100%;box-sizing:border-box;padding:9px 12px;border:1px solid var(--border);border-radius:10px;font:inherit;font-size:13px;background:#fff;outline:none}
    .oj-grid input:focus,.oj-grid select:focus,.oj-grid textarea:focus{border-color:var(--accent)}
    .oj-h3{font-size:11px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:var(--accent);margin:22px 0 8px}
    .oj-checks label{display:flex;gap:8px;align-items:flex-start;padding:7px 0;font-size:13px;text-transform:none;letter-spacing:0;font-weight:400;color:var(--text)}
    .oj-typebar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 16px}
    .oj-tabs{display:flex;gap:8px;flex-wrap:wrap}
    .oj-tbtn{border:1px solid var(--border);background:var(--surface);color:var(--text-muted);border-radius:999px;padding:9px 18px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;transition:all .2s}
    .oj-tbtn:hover{border-color:var(--accent);color:var(--accent)}
    .oj-tbtn.on{background:linear-gradient(135deg,#d8bc72,#b8922a);color:#fff;border-color:transparent}
    .oj-newtype{display:flex;gap:8px;margin-left:auto;flex-wrap:wrap}
    .oj-newtype input{padding:9px 14px;border:1px solid var(--border);border-radius:999px;font:inherit;font-size:13px;background:#fff;outline:none;min-width:190px}
    .oj-newtype input:focus{border-color:var(--accent)}
    .oj-typehead{display:flex;gap:12px;align-items:center;padding:14px 18px;border-bottom:1px solid var(--border);flex-wrap:wrap}
    .oj-tname{flex:1;min-width:200px;font-size:16px;font-weight:600}
    @media(max-width:700px){.oj-grid{grid-template-columns:1fr}.oj-step{flex-wrap:wrap}.oj-newtype{margin-left:0}}`;
  document.head.appendChild(style);

  // ───────────────────────────── 1) MASTERS → ORDER JOURNEY ─────────────────────────────
  const mastersTab = $("tab-masters"), subTabs = mastersTab && mastersTab.querySelector(".sub-tabs");
  if (mastersTab && subTabs) {
    const sbtn = document.createElement("button");
    sbtn.className = "sub-tab-btn"; sbtn.dataset.sub = "journey"; sbtn.textContent = "Order Journey";
    subTabs.appendChild(sbtn);
    const sp = document.createElement("div");
    sp.className = "sub-panel"; sp.id = "sub-journey";
    sp.innerHTML = `
      <div class="oj-head"><div class="sm-eyebrow">Order Journey</div>
        <h2 class="sm-title">The steps of <em>every creation</em></h2>
        <p class="oj-sub">Each type of order has its own processes, in order. When you confirm or add an order you pick its type and tick which of that type's processes apply, then mark each one <b>In the making</b> or <b>Completed</b>. Clients read the name and the line under it. Changes here never alter orders already confirmed. Add as many order types as you need.</p></div>
      <div class="oj-typebar"><div class="oj-tabs" id="oj-tabs"></div>
        <div class="oj-newtype"><input id="oj-newtype" placeholder="New order type, e.g. Engraving" /><button class="btn btn-secondary" id="oj-newtype-add">＋ Add Type</button></div></div>
      <div class="oj-card">
        <div class="oj-typehead"><input class="oj-in oj-tname" id="oj-tname" title="Rename this order type" /><button class="btn btn-danger btn-sm" id="oj-tdel">Delete this type</button></div>
        <div id="oj-steps"><div class="state-msg">Loading…</div></div>
        <div class="oj-add"><input id="oj-new-name" placeholder="New process name, e.g. Hallmarking" /><input id="oj-new-desc" placeholder="One line the client will read (optional)" /><button class="btn btn-primary" id="oj-new-add">+ Add Process</button></div></div>`;
    mastersTab.appendChild(sp);
    sbtn.addEventListener("click", () => {
      mastersTab.querySelectorAll(".sub-tab-btn").forEach((b) => b.classList.remove("active"));
      mastersTab.querySelectorAll(".sub-panel").forEach((p) => p.classList.remove("active"));
      sbtn.classList.add("active"); sp.classList.add("active"); loadSteps();
    });

    const curType = () => types.find((t) => t.id === typeId);
    function renderTypes() {
      $("oj-tabs").innerHTML = types.map((t) => `<button class="oj-tbtn ${t.id === typeId ? "on" : ""}" data-type="${t.id}">${esc(t.name)}</button>`).join("");
      const t = curType(); $("oj-tname").value = t ? t.name : ""; $("oj-tname").disabled = !t; $("oj-tdel").style.display = t ? "" : "none";
    }
    async function loadSteps() {
      try {
        await loadTypes();
        if (!typeId || !curType()) typeId = types[0] ? types[0].id : null;
        renderTypes();
        mSteps = typeId ? await stepsForType(typeId) : [];
        renderSteps();
      } catch (e) { $("oj-steps").innerHTML = `<div class="state-msg">Could not load. Have member-lounge-orders.sql and member-lounge-order-types.sql been run? (${esc(e.message)})</div>`; }
    }
    function renderSteps() {
      if (!typeId) { $("oj-steps").innerHTML = `<div class="state-msg">No order types yet. Add the first one above.</div>`; return; }
      $("oj-steps").innerHTML = mSteps.length ? mSteps.map((s, i) => `
        <div class="oj-step" data-id="${s.id}">
          <div class="oj-num ${s.is_active ? "" : "off"}">${i + 1}</div>
          <div class="oj-main"><input class="oj-in oj-name" data-f="name" value="${esc(s.name)}" /><input class="oj-in oj-desc" data-f="description" value="${esc(s.description || "")}" placeholder="One line the client will read" /></div>
          <label class="oj-switch"><input type="checkbox" data-f="is_active" ${s.is_active ? "checked" : ""} /> Active</label>
          <div class="oj-mv"><button data-mv="-1" title="Move up">↑</button><button data-mv="1" title="Move down">↓</button></div>
          <button class="oj-x" data-del title="Delete">✕</button>
        </div>`).join("") : `<div class="state-msg">No processes for ${esc(curType() ? curType().name : "this type")} yet. Add the first one below.</div>`;
    }
    // order-type tabs: switch, add, rename, delete
    $("oj-tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-type]"); if (b) { typeId = b.dataset.type; loadSteps(); } });
    $("oj-newtype-add").addEventListener("click", async () => {
      const name = $("oj-newtype").value.trim(); if (!name) { toast("Enter a name for the new order type.", "error"); return; }
      try {
        const r = await sb("order_types", "POST", { name, sort_order: types.reduce((m, x) => Math.max(m, x.sort_order || 0), 0) + 1 });
        $("oj-newtype").value = ""; typeId = r[0].id; toast("Order type added. Now add its processes below."); loadSteps();
      } catch (err) { toast(/23505|duplicate/i.test(err.message) ? "There is already an order type with that name." : "Error: " + err.message, "error"); }
    });
    $("oj-tname").addEventListener("change", async (e) => {
      const t = curType(), v = e.target.value.trim(); if (!t) return;
      if (!v) { toast("An order type needs a name.", "error"); e.target.value = t.name; return; }
      try { await sb("order_types?id=eq." + t.id, "PATCH", { name: v }); t.name = v; renderTypes(); toast("Saved."); }
      catch (err) { toast(/23505|duplicate/i.test(err.message) ? "There is already an order type with that name." : "Error: " + err.message, "error"); e.target.value = t.name; }
    });
    $("oj-tdel").addEventListener("click", () => {
      const t = curType(); if (!t) return;
      openConfirm(`Delete the order type "${t.name}" and all of its processes? Orders already confirmed keep their name and processes.`, async () => {
        try { await sb("order_types?id=eq." + t.id, "DELETE"); typeId = null; toast("Order type deleted."); loadSteps(); } catch (err) { toast("Error: " + err.message, "error"); }
      });
    });
    // processes of the selected type
    $("oj-steps").addEventListener("change", async (e) => {
      const f = e.target.dataset.f, row = e.target.closest(".oj-step"); if (!f || !row) return;
      const s = mSteps.find((x) => x.id === row.dataset.id); if (!s) return;
      let v = f === "is_active" ? e.target.checked : e.target.value.trim();
      if (f === "name" && !v) { toast("A process needs a name.", "error"); e.target.value = s.name; return; }
      if (f === "description") v = v || null;
      try { await sb("journey_steps?id=eq." + s.id, "PATCH", { [f]: v }); s[f] = v; toast("Saved."); if (f === "is_active") renderSteps(); }
      catch (err) { toast("Error: " + err.message, "error"); }
    });
    $("oj-steps").addEventListener("click", async (e) => {
      const row = e.target.closest(".oj-step"); if (!row) return;
      const i = mSteps.findIndex((x) => x.id === row.dataset.id), s = mSteps[i];
      const mv = e.target.closest("[data-mv]");
      if (mv) {
        const j = i + Number(mv.dataset.mv); if (j < 0 || j >= mSteps.length) return;
        const list = mSteps.slice(); [list[i], list[j]] = [list[j], list[i]];
        try {
          await Promise.all(list.map((x, k) => (x.sort_order !== k + 1 ? sb("journey_steps?id=eq." + x.id, "PATCH", { sort_order: k + 1 }) : null)));
          list.forEach((x, k) => (x.sort_order = k + 1)); mSteps = list; renderSteps();
        } catch (err) { toast("Error: " + err.message, "error"); }
      }
      if (e.target.closest("[data-del]"))
        openConfirm(`Delete the process "${s.name}"? Orders already confirmed keep their copy of it. To only stop using it for new orders, switch it to inactive instead.`, async () => {
          try { await sb("journey_steps?id=eq." + s.id, "DELETE"); toast("Deleted."); loadSteps(); } catch (err) { toast("Error: " + err.message, "error"); }
        });
    });
    $("oj-new-add").addEventListener("click", async () => {
      if (!typeId) { toast("Add an order type first.", "error"); return; }
      const name = $("oj-new-name").value.trim(); if (!name) { toast("Enter a process name.", "error"); return; }
      try {
        await sb("journey_steps", "POST", { name, order_type_id: typeId, description: $("oj-new-desc").value.trim() || null, sort_order: mSteps.reduce((m, x) => Math.max(m, x.sort_order || 0), 0) + 1 });
        $("oj-new-name").value = ""; $("oj-new-desc").value = ""; toast("Process added."); loadSteps();
      } catch (err) { toast("Error: " + err.message, "error"); }
    });
  }

  // ───────────────────────────── 2) ORDER JOURNEYS TAB ─────────────────────────────
  const tabs = document.querySelector(".admin-tabs"), app = document.getElementById("app");
  if (!tabs || !app) return;
  const btn = document.createElement("button");
  btn.className = "tab-btn"; btn.dataset.tab = "journeys"; btn.textContent = "Order Journeys";
  const after = tabs.querySelector('[data-tab="enquiries"]');
  if (after) after.after(btn); else tabs.appendChild(btn);

  const panel = document.createElement("div");
  panel.className = "tab-panel"; panel.id = "tab-journeys";
  panel.innerHTML = `
    <div class="oj-head"><div class="sm-eyebrow">Order Journey</div>
      <h2 class="sm-title">Every piece, <em>from creation to delivery</em></h2>
      <p class="oj-sub">Confirm an enquiry as an order — or add an order manually when it did not come through an enquiry — choose its processes, then mark each one as the work progresses. The client sees only their own orders, in their Member Lounge.</p></div>
    <div class="toolbar"><div class="toolbar-left">
      <div class="enq-view-toggle" style="margin:0">
        <button class="enq-view-btn active" id="oj-v-orders">Confirmed Orders<span class="cnt" id="oj-c-orders"></span></button>
        <button class="enq-view-btn" id="oj-v-enq">Enquiries to confirm<span class="cnt" id="oj-c-enq"></span></button>
        <button class="enq-view-btn" id="oj-v-all">All Enquiries</button></div>
      <input class="search-input" id="oj-search" placeholder="Search order, client, item..." />
      <select class="filter-select" id="oj-filter"><option value="">All orders</option><option value="in_progress">In the making</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select>
      <select class="filter-select" id="oj-tfilter"><option value="">All order types</option></select>
    </div><span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary" id="oj-add-manual">＋ Add Order Manually</button><button class="btn btn-secondary" id="oj-refresh">↻ Refresh</button></span></div>
    <div class="table-wrap" id="oj-orders-wrap"><table><thead><tr><th>Order</th><th>Client</th><th>Pieces</th><th>Journey</th><th>Status</th><th>Expected</th><th></th></tr></thead><tbody id="oj-orders-body"></tbody></table></div>
    <div class="table-wrap" id="oj-enq-wrap" style="display:none"><table><thead><tr><th>Enquiry</th><th>Customer</th><th>Pieces</th><th>Submitted</th><th>Member Lounge client</th><th></th></tr></thead><tbody id="oj-enq-body"></tbody></table></div>
    <div id="oj-allenq-wrap" style="display:none"></div>`;
  app.appendChild(panel);

  // The old "Enquiries" tab now lives inside this tab (view "All Enquiries"); its own button is hidden
  const oldEnqBtn = tabs.querySelector('[data-tab="enquiries"]'), oldEnqPanel = document.getElementById("tab-enquiries");
  if (oldEnqBtn && oldEnqPanel) {
    const inner = oldEnqPanel.querySelector(".enquiries-panel");
    if (inner) $("oj-allenq-wrap").appendChild(inner);
    oldEnqBtn.style.display = "none";
    oldEnqBtn.addEventListener("click", () => { setView("all"); btn.click(); });   // any old link / remembered tab lands here
  }

  const mk = (html) => { const d = document.createElement("div"); d.className = "modal-overlay"; d.innerHTML = html; document.body.appendChild(d); d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) { d.classList.remove("open"); if (d === manageModal) render(); } }); return d; };
  const confirmModal = mk(`<div class="modal" style="max-width:700px"><div class="modal-header"><h2>Confirm as Order</h2><button class="modal-close" data-close>×</button></div><div class="modal-body" id="oj-cf-body"></div><div class="modal-footer"><button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" id="oj-cf-save">Confirm Order</button></div></div>`);
  const manageModal = mk(`<div class="modal" style="max-width:860px"><div class="modal-header"><h2 id="oj-m-title">Order</h2><button class="modal-close" data-close>×</button></div><div class="modal-body" id="oj-m-body"></div></div>`);

  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active"); panel.classList.add("active"); load();
  });
  $("oj-refresh").addEventListener("click", load);
  $("oj-search").addEventListener("input", render);
  $("oj-filter").addEventListener("change", render);
  const setView = (v) => { view = v; ["orders", "enq", "all"].forEach((k) => $("oj-v-" + k).classList.toggle("active", v === k)); render(); };
  $("oj-v-orders").addEventListener("click", () => setView("orders"));
  $("oj-v-enq").addEventListener("click", () => setView("enq"));
  $("oj-v-all").addEventListener("click", () => setView("all"));
  $("oj-tfilter").addEventListener("change", render);

  async function load() {
    try {
      const [o, c] = await Promise.all([
        sb("lounge_orders?select=*,steps:lounge_order_steps(*)&order=created_at.desc"),
        sb("lounge_clients?select=id,member_code,full_name,email,status,invite_sent_at&order=member_code.asc"),
      ]);
      orders = o || []; clients = c || [];
      try { await loadTypes(); } catch (e) { types = []; }
      const tv = $("oj-tfilter").value;
      $("oj-tfilter").innerHTML = '<option value="">All order types</option>' + types.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("");
      $("oj-tfilter").value = tv;
      if (typeof allEnquiries !== "undefined" && !allEnquiries.length && typeof loadEnquiries === "function") await loadEnquiries();
      render();
    } catch (e) {
      $("oj-orders-body").innerHTML = `<tr><td colspan="7" class="state-msg">Could not load. Have member-lounge-setup.sql (Part A) and member-lounge-orders.sql been run? (${esc(e.message)})</td></tr>`;
    }
  }
  const clientOf = (id) => clients.find((c) => c.id === id);
  const matchClient = (q) => clients.find((c) => (c.email || "").toLowerCase() === String(q.email || "").trim().toLowerCase());
  const pending = () => { const used = new Set(orders.map((o) => String(o.enquiry_id))); return (typeof allEnquiries !== "undefined" ? allEnquiries : []).filter((q) => !used.has(String(q.id)) && (q.status || "new") !== "archived"); };
  const piecesText = (items) => (Array.isArray(items) && items.length ? items.slice(0, 3).map((i) => `${i.name || "Untitled"} ×${Math.max(1, parseInt(i.qty, 10) || 1)}`).join(" • ") + (items.length > 3 ? " • …" : "") : "—");

  function render() {
    const q = $("oj-search").value.trim().toLowerCase(), sf = $("oj-filter").value, tf = $("oj-tfilter").value, pend = pending();
    $("oj-c-orders").textContent = orders.length ? " " + orders.length : ""; $("oj-c-enq").textContent = pend.length ? " " + pend.length : "";
    $("oj-orders-wrap").style.display = view === "orders" ? "" : "none"; $("oj-enq-wrap").style.display = view === "enq" ? "" : "none";
    $("oj-allenq-wrap").style.display = view === "all" ? "" : "none";
    $("oj-filter").style.display = view === "orders" ? "" : "none"; $("oj-tfilter").style.display = view === "orders" ? "" : "none";
    $("oj-search").style.display = view === "all" ? "none" : "";
    const rows = orders.filter((o) => {
      const c = clientOf(o.client_id) || {};
      const hay = [o.order_no, o.order_type, o.title, c.full_name, c.email, c.member_code].filter(Boolean).join(" ").toLowerCase();
      return (!sf || o.status === sf) && (!tf || o.order_type_id === tf) && (!q || hay.includes(q));
    });
    $("oj-orders-body").innerHTML = rows.length ? rows.map((o) => {
      const c = clientOf(o.client_id) || {}, p = progress(o);
      return `<tr><td><span class="oj-no">${esc(o.order_no)}</span><div class="oj-note">${esc(fmtD(o.created_at))}</div>${o.order_type ? `<div class="oj-note">${esc(o.order_type)}</div>` : ""}</td>
        <td>${esc(c.full_name || c.email || "—")}<div class="oj-note">${esc(c.member_code || "")}</div></td>
        <td style="max-width:240px"><div class="oj-note">${esc(o.title || piecesText(o.items))}</div></td>
        <td style="min-width:130px"><div class="oj-bar"><i style="width:${p.pct}%"></i></div><div class="oj-note" style="margin-top:4px">${p.done} of ${p.total} steps</div></td>
        <td><span class="oj-pill s-${esc(o.status)}">${esc(ORDER_LABEL[o.status] || o.status)}</span></td>
        <td class="oj-note">${esc(fmtD(o.expected_delivery))}</td>
        <td><button class="btn btn-primary btn-sm" data-manage="${o.id}">Manage</button></td></tr>`;
    }).join("") : `<tr><td colspan="7" class="state-msg">No orders yet. Open <b>Enquiries to confirm</b>, or use <b>Add Order Manually</b>, to create the first.</td></tr>`;
    const ev = pend.filter((r) => !q || [r.full_name, r.email, r.phone, piecesText(r.items), r.id].join(" ").toLowerCase().includes(q));
    $("oj-enq-body").innerHTML = ev.length ? ev.map((r) => {
      const m = matchClient(r);
      return `<tr><td><span class="oj-no">#${esc(r.id)}</span></td>
        <td>${esc(r.full_name || "—")}<div class="oj-note">${esc(r.email || "")}</div></td>
        <td style="max-width:260px"><div class="oj-note">${esc(piecesText(r.items))}</div></td>
        <td class="oj-note">${esc(fmtD(r.created_at))}</td>
        <td>${m ? `<span class="oj-pill s-completed">✓ ${esc(m.member_code)} · ${esc(m.full_name || m.email)}</span>` : `<span class="oj-pill">New client — invite sent automatically</span>`}</td>
        <td><button class="btn btn-primary btn-sm" data-confirm="${esc(r.id)}">Confirm as Order</button></td></tr>`;
    }).join("") : `<tr><td colspan="6" class="state-msg">All enquiries are already confirmed or archived.</td></tr>`;
  }
  panel.addEventListener("click", (e) => {
    const m = e.target.closest("[data-manage]"), c = e.target.closest("[data-confirm]");
    if (m) openManage(m.dataset.manage);
    if (c) openConfirm2(c.dataset.confirm);
  });

  // ── Confirm an enquiry as an order ──
  const validEmail = (e) => /^\S+@\S+\.\S+$/.test(String(e || "").trim());
  // Same edge function the Member Lounge tab's "Send Invite Email" button uses
  async function sendInvite(clientId) {
    const res = await fetch(SUPABASE_URL + "/functions/v1/invite-client", {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + (await adminToken()), "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || "Error " + res.status);
    return out.email;
  }
  let cfEnquiry = null;
  async function openConfirm2(id) {
    cfEnquiry = allEnquiries.find((x) => String(x.id) === String(id)); if (!cfEnquiry) return;
    try {
      if (!types.length) await loadTypes();
      if (!types.some((t) => t.is_active)) { toast("Add an order type under Masters → Order Journey first.", "error"); return; }
      steps = await stepsForType(types.find((t) => t.is_active).id, true);
    } catch (e) { toast("Could not load order types. Has member-lounge-order-types.sql been run? (" + e.message + ")", "error"); return; }
    const m = matchClient(cfEnquiry), usable = clients.filter((c) => c.status !== "suspended");
    $("oj-cf-body").innerHTML = `
      <div class="oj-grid">
        <div class="full"><label>Enquiry #${esc(cfEnquiry.id)}</label><div class="oj-note"><b>${esc(cfEnquiry.full_name || "—")}</b> · ${esc(cfEnquiry.email || "—")} · ${esc(cfEnquiry.phone || "")}<br>${esc(piecesText(cfEnquiry.items))}</div></div>
        <div class="full"><label>Member Lounge client who owns this order</label>
          <select id="oj-cf-client">${!m && validEmail(cfEnquiry.email) ? `<option value="__new__" selected>＋ New client from this enquiry — ${esc(String(cfEnquiry.email).trim())}</option>` : ""}<option value="">— Choose a client —</option>${usable.map((c) => `<option value="${c.id}" ${m && m.id === c.id ? "selected" : ""}>${esc(c.member_code)} · ${esc(c.full_name || c.email)} (${esc(c.email)})</option>`).join("")}</select>
          ${!m && validEmail(cfEnquiry.email) ? `<div class="oj-note" style="margin-top:6px">No Member Lounge client has this email, so one is <b>created automatically</b> and the <b>Member Lounge invite is emailed</b> as soon as you confirm. The client will only ever see their own orders.</div>`
            : !m ? `<div class="oj-warn">This enquiry has no valid email address. Choose the right client above, or add this person first under <b>Member Lounge → Add Client</b>.</div>`
            : (m.status === "invited" && !m.invite_sent_at) ? `<div class="oj-note" style="margin-top:6px">This client has not been invited yet — the <b>Member Lounge invite is emailed automatically</b> when you confirm.</div>`
            : `<div class="oj-note" style="margin-top:6px">Existing Member Lounge client — no new invite is needed.</div>`}</div>
        <div><label>Order type</label><select id="oj-cf-type">${typeOptions()}</select></div>
        <div><label>Order number</label><input id="oj-cf-no" placeholder="Type one, or leave empty for automatic" /></div>
        <div class="full"><label>Order title (shown to the client)</label><input id="oj-cf-title" value="${esc(typeof formatEnquiryItems === "function" ? formatEnquiryItems(cfEnquiry.items) : piecesText(cfEnquiry.items))}" /></div>
        <div><label>Expected delivery</label><input type="date" id="oj-cf-date" /></div>
        <div></div>
        <div class="full"><label>Message to the client (optional)</label><textarea id="oj-cf-note" rows="2" placeholder="A personal line shown at the top of their order"></textarea></div>
      </div>
      <div class="oj-h3">Processes for this order</div>
      <div class="oj-checks" id="oj-cf-checks">${checksHtml(steps)}</div>
      <div class="oj-note" style="margin-top:8px">Untick any that do not apply. You can add or reorder processes later.</div>`;
    wireType("oj-cf-type", "oj-cf-checks"); confirmModal.classList.add("open");
  }
  $("oj-cf-save").addEventListener("click", async () => {
    let client_id = $("oj-cf-client").value; if (!client_id) { toast("Choose the client who owns this order.", "error"); return; }
    const chosen = steps.filter((s) => $("oj-cf-body").querySelector(`input[type=checkbox][value="${s.id}"]`)?.checked);
    if (!chosen.length) { toast("Tick at least one process.", "error"); return; }
    const b = $("oj-cf-save"); b.disabled = true; b.textContent = "Confirming…";
    let order = null, inviteId = null;
    try {
      if (client_id === "__new__") {
        // Any client who enquires can become a Member Lounge client: create them from the enquiry, with every section on
        const email = String(cfEnquiry.email || "").trim().toLowerCase();
        try {
          const made = await sb("lounge_clients", "POST", { email, full_name: (cfEnquiry.full_name || "").trim() || email.split("@")[0],
            phone: (cfEnquiry.phone || "").trim() || null, status: "invited", sections: ["private", "orders", "enquiries"] });
          client_id = made[0].id; inviteId = client_id;
        } catch (e) {
          if (!/23505|duplicate/i.test(e.message)) throw e;
          const ex = await sb("lounge_clients?select=id,status,invite_sent_at&email=eq." + encodeURIComponent(email));
          if (!ex[0]) throw e;
          client_id = ex[0].id; if (ex[0].status === "invited" && !ex[0].invite_sent_at) inviteId = client_id;
        }
      } else {
        const c = clientOf(client_id); if (c && c.status === "invited" && !c.invite_sent_at) inviteId = client_id;
      }
      const res = await sb("lounge_orders", "POST", {
        client_id, enquiry_id: cfEnquiry.id, ...orderMeta("oj-cf-type", "oj-cf-no"), title: $("oj-cf-title").value.trim() || null, items: snapshotItems(cfEnquiry.items),
        client_note: $("oj-cf-note").value.trim() || null, expected_delivery: $("oj-cf-date").value || null,
      });
      order = res[0];
      await sb("lounge_order_steps", "POST", chosen.map((s, i) => ({ order_id: order.id, step_name: s.name, step_description: s.description, sort_order: i + 1 })));
      let inviteNote = "";
      if (inviteId) {
        try { inviteNote = " Member Lounge invite emailed to " + (await sendInvite(inviteId)) + "."; }
        catch (x) { toast("Order confirmed, but the invite could not be emailed (" + x.message + "). Send it from Member Lounge → Invite.", "error"); }
      }
      toast("Order " + order.order_no + " confirmed." + inviteNote); confirmModal.classList.remove("open");
      await load(); setView("orders"); openManage(order.id);
    } catch (e) {
      if (order) { try { await sb("lounge_orders?id=eq." + order.id, "DELETE"); } catch (x) {} }
      toast(dupMsg(e, true), "error");
    } finally { b.disabled = false; b.textContent = "Confirm Order"; }
  });

  // ── Add an order manually (no enquiry needed) ──
  const addModal = mk(`<div class="modal" style="max-width:720px"><div class="modal-header"><h2>Add Order Manually</h2><button class="modal-close" data-close>×</button></div><div class="modal-body" id="oj-ad-body"></div><div class="modal-footer"><button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" id="oj-ad-save">Confirm Order</button></div></div>`);
  const itemRow = () => `<div class="oj-irow" style="display:grid;grid-template-columns:2fr 1fr 70px 34px;gap:8px;margin-bottom:8px;align-items:center">
      <input data-i="name" placeholder="Piece, e.g. Solitaire ring" /><input data-i="sku" placeholder="Code (optional)" /><input data-i="qty" type="number" min="1" value="1" title="Quantity" /><button type="button" class="oj-x" data-rm title="Remove">✕</button></div>`;
  // Create (or find) a Member Lounge client from typed details; says whether an invite should go out
  async function makeClient(email, full_name, phone) {
    try {
      const made = await sb("lounge_clients", "POST", { email, full_name, phone: phone || null, status: "invited", sections: ["private", "orders", "enquiries"] });
      return { id: made[0].id, invite: true };
    } catch (e) {
      if (!/23505|duplicate/i.test(e.message)) throw e;
      const ex = await sb("lounge_clients?select=id,status,invite_sent_at&email=eq." + encodeURIComponent(email));
      if (!ex[0]) throw e;
      return { id: ex[0].id, invite: ex[0].status === "invited" && !ex[0].invite_sent_at };
    }
  }
  $("oj-add-manual").addEventListener("click", async () => {
    try {
      if (!types.length) await loadTypes();
      if (!types.some((t) => t.is_active)) { toast("Add an order type under Masters → Order Journey first.", "error"); return; }
      steps = await stepsForType(types.find((t) => t.is_active).id, true);
    } catch (e) { toast("Could not load order types. Has member-lounge-order-types.sql been run? (" + e.message + ")", "error"); return; }
    if (!clients.length) { try { clients = await sb("lounge_clients?select=id,member_code,full_name,email,status,invite_sent_at&order=member_code.asc"); } catch (e) {} }
    const usable = clients.filter((c) => c.status !== "suspended");
    $("oj-ad-body").innerHTML = `
      <div class="oj-grid">
        <div class="full"><label>Member Lounge client who owns this order</label>
          <select id="oj-ad-client"><option value="">— Choose a client —</option><option value="__new__">＋ New client (they will be invited automatically)</option>${usable.map((c) => `<option value="${c.id}">${esc(c.member_code)} · ${esc(c.full_name || c.email)} (${esc(c.email)})</option>`).join("")}</select></div>
        <div class="full" id="oj-ad-new" style="display:none"><div class="oj-grid">
          <div><label>Client name</label><input id="oj-ad-nname" placeholder="Full name" /></div>
          <div><label>Email (they sign in with this)</label><input id="oj-ad-nemail" type="email" placeholder="name@example.com" /></div>
          <div><label>Phone (optional)</label><input id="oj-ad-nphone" /></div><div></div>
          <div class="full oj-note">A Member Lounge client is created with every section on and the <b>invite is emailed</b> when you confirm.</div></div></div>
        <div class="full"><label>Pieces in this order</label><div id="oj-ad-items">${itemRow()}</div>
          <button type="button" class="btn btn-secondary btn-sm" id="oj-ad-more">＋ Add another piece</button></div>
        <div><label>Order type</label><select id="oj-ad-type">${typeOptions()}</select></div>
        <div><label>Order number</label><input id="oj-ad-no" placeholder="Type one, or leave empty for automatic" /></div>
        <div class="full"><label>Order title (shown to the client — optional, pieces are used if left empty)</label><input id="oj-ad-title" /></div>
        <div><label>Expected delivery</label><input type="date" id="oj-ad-date" /></div><div></div>
        <div class="full"><label>Message to the client (optional)</label><textarea id="oj-ad-note" rows="2" placeholder="A personal line shown at the top of their order"></textarea></div>
      </div>
      <div class="oj-h3">Processes for this order</div>
      <div class="oj-checks" id="oj-ad-checks">${checksHtml(steps)}</div>
      <div class="oj-note" style="margin-top:8px">Untick any that do not apply. You can add or reorder processes later.</div>`;
    $("oj-ad-client").addEventListener("change", (e) => { $("oj-ad-new").style.display = e.target.value === "__new__" ? "" : "none"; });
    $("oj-ad-more").addEventListener("click", () => $("oj-ad-items").insertAdjacentHTML("beforeend", itemRow()));
    $("oj-ad-items").addEventListener("click", (e) => { const rm = e.target.closest("[data-rm]"); if (rm && $("oj-ad-items").children.length > 1) rm.closest(".oj-irow").remove(); });
    wireType("oj-ad-type", "oj-ad-checks"); addModal.classList.add("open");
  });
  $("oj-ad-save").addEventListener("click", async () => {
    const sel = $("oj-ad-client").value; if (!sel) { toast("Choose the client who owns this order.", "error"); return; }
    const items = [...$("oj-ad-items").querySelectorAll(".oj-irow")].map((r) => ({
      name: r.querySelector('[data-i="name"]').value.trim(), sku: r.querySelector('[data-i="sku"]').value.trim() || null,
      qty: Math.max(1, parseInt(r.querySelector('[data-i="qty"]').value, 10) || 1), image: null })).filter((i) => i.name);
    if (!items.length) { toast("Add at least one piece.", "error"); return; }
    const chosen = steps.filter((s) => $("oj-ad-body").querySelector(`input[type=checkbox][value="${s.id}"]`)?.checked);
    if (!chosen.length) { toast("Tick at least one process.", "error"); return; }
    let nName = "", nEmail = "", nPhone = "";
    if (sel === "__new__") {
      nName = $("oj-ad-nname").value.trim(); nEmail = $("oj-ad-nemail").value.trim().toLowerCase(); nPhone = $("oj-ad-nphone").value.trim();
      if (!validEmail(nEmail)) { toast("Enter the new client's email address.", "error"); return; }
    }
    const b = $("oj-ad-save"); b.disabled = true; b.textContent = "Confirming…";
    let order = null, client_id = sel, inviteId = null;
    try {
      if (sel === "__new__") { const r = await makeClient(nEmail, nName || nEmail.split("@")[0], nPhone); client_id = r.id; if (r.invite) inviteId = r.id; }
      else { const c = clientOf(sel); if (c && c.status === "invited" && !c.invite_sent_at) inviteId = sel; }
      const res = await sb("lounge_orders", "POST", {
        client_id, ...orderMeta("oj-ad-type", "oj-ad-no"), title: $("oj-ad-title").value.trim() || items.map((i) => i.name + (i.qty > 1 ? " ×" + i.qty : "")).join(", "), items,
        client_note: $("oj-ad-note").value.trim() || null, expected_delivery: $("oj-ad-date").value || null,
      });
      order = res[0];
      await sb("lounge_order_steps", "POST", chosen.map((s, i) => ({ order_id: order.id, step_name: s.name, step_description: s.description, sort_order: i + 1 })));
      let inviteNote = "";
      if (inviteId) {
        try { inviteNote = " Member Lounge invite emailed to " + (await sendInvite(inviteId)) + "."; }
        catch (x) { toast("Order confirmed, but the invite could not be emailed (" + x.message + "). Send it from Member Lounge → Invite.", "error"); }
      }
      toast("Order " + order.order_no + " confirmed." + inviteNote); addModal.classList.remove("open");
      await load(); setView("orders"); openManage(order.id);
    } catch (e) {
      if (order) { try { await sb("lounge_orders?id=eq." + order.id, "DELETE"); } catch (x) {} }
      toast(dupMsg(e), "error");
    } finally { b.disabled = false; b.textContent = "Confirm Order"; }
  });

  // ── Manage one order ──
  async function openManage(id) {
    try {
      const r = await sb("lounge_orders?id=eq." + id + "&select=*,steps:lounge_order_steps(*)"); current = r[0];
      if (!current) return; current.steps = (current.steps || []).sort(byOrder);
      steps = current.order_type_id ? await stepsForType(current.order_type_id) : await sb("journey_steps?select=*&order=sort_order.asc,created_at.asc");
      renderManage(); manageModal.classList.add("open");
    } catch (e) { toast("Error: " + e.message, "error"); }
  }
  async function patchOrder(data) {
    data.updated_at = new Date().toISOString();
    await sb("lounge_orders?id=eq." + current.id, "PATCH", data); Object.assign(current, data);
  }
  function renderManage() {
    const o = current, c = clientOf(o.client_id) || {}, p = progress(o);
    $("oj-m-title").textContent = "Order " + o.order_no;
    const free = steps.filter((s) => s.is_active && !o.steps.some((x) => x.step_name === s.name));
    $("oj-m-body").innerHTML = `
      <div class="oj-band"><div><div class="oj-no">${esc(o.order_no)}</div><div style="font-size:13px;opacity:.85;margin-top:3px">${esc(c.full_name || c.email || "—")} · ${esc(c.member_code || "")}</div></div>
        <div style="min-width:220px"><div class="oj-bar"><i style="width:${p.pct}%"></i></div><div style="font-size:12px;opacity:.85;margin-top:5px">${p.done} of ${p.total} steps completed · <span class="oj-pill s-${esc(o.status)}">${esc(ORDER_LABEL[o.status])}</span></div></div></div>
      <div class="oj-h3" style="margin-top:0">Processes</div>
      <div id="oj-osteps">${o.steps.length ? o.steps.map((s, i) => `
        <div class="oj-ostep" data-id="${s.id}">
          <div class="oj-num ${s.status === "pending" ? "off" : ""}">${i + 1}</div>
          <div class="oj-main"><div><b style="font-size:14px">${esc(s.step_name)}</b></div>
            <div class="oj-seg">${["pending", "in_progress", "completed"].map((k) => `<button data-st="${k}" class="${s.status === k ? "on-" + k : ""}">${STEP_LABEL[k]}</button>`).join("")}</div>
            <input class="oj-in" data-note placeholder="Note shown to the client (optional)" value="${esc(s.note || "")}" style="border-color:var(--border)" />
            <div class="oj-times">${s.started_at ? "Started " + esc(fmtD(s.started_at)) : ""}${s.completed_at ? " · Completed " + esc(fmtD(s.completed_at)) : ""}</div></div>
          <div class="oj-mv"><button data-mv="-1" title="Move up">↑</button><button data-mv="1" title="Move down">↓</button></div>
          <button class="oj-x" data-rm title="Remove from this order">✕</button></div>`).join("") : `<div class="state-msg">No processes on this order. Add one below.</div>`}</div>
      <div class="oj-add" style="border-radius:12px;margin-top:10px"><select id="oj-addsel" style="flex:1;min-width:200px;padding:10px 12px;border:1px solid var(--border);border-radius:10px;background:#fff">${free.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}<option value="__custom">Other (type a name)…</option></select>
        <input id="oj-addname" placeholder="Custom process name" style="display:none" /><button class="btn btn-secondary" id="oj-addbtn">+ Add to this order</button></div>
      <div class="oj-h3">Order details</div>
      <div class="oj-grid">
        <div><label>Order number</label><input id="oj-d-no" value="${esc(o.order_no)}" /></div>
        <div><label>Order type</label><div class="oj-note" style="padding:9px 0;font-size:13px;color:var(--text)">${esc(o.order_type || "—")}</div></div>
        <div class="full"><label>Title (shown to the client)</label><input id="oj-d-title" value="${esc(o.title || "")}" /></div>
        <div><label>Order status</label><select id="oj-d-status">${Object.entries(ORDER_LABEL).map(([k, v]) => `<option value="${k}" ${o.status === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div><label>Expected delivery</label><input type="date" id="oj-d-date" value="${esc(o.expected_delivery || "")}" /></div>
        <div><label>Courier</label><input id="oj-d-courier" value="${esc(o.courier || "")}" placeholder="e.g. BlueDart" /></div>
        <div><label>Tracking number</label><input id="oj-d-track" value="${esc(o.tracking_no || "")}" /></div>
        <div class="full"><label>Message to the client</label><textarea id="oj-d-note" rows="2">${esc(o.client_note || "")}</textarea></div>
      </div>
      <div style="margin-top:14px;display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap"><button class="btn btn-danger btn-sm" id="oj-d-del">Delete order</button><button class="btn btn-primary" id="oj-d-save">Save details</button></div>`;
  }
  $("oj-m-body").addEventListener("change", async (e) => {
    if (e.target.id === "oj-addsel") { $("oj-addname").style.display = e.target.value === "__custom" ? "" : "none"; return; }
    const row = e.target.closest(".oj-ostep");
    if (row && e.target.matches("[data-note]")) {
      const s = current.steps.find((x) => x.id === row.dataset.id); if (!s) return;
      try { await sb("lounge_order_steps?id=eq." + s.id, "PATCH", { note: e.target.value.trim() || null }); s.note = e.target.value.trim() || null; toast("Saved."); } catch (err) { toast("Error: " + err.message, "error"); }
    }
  });
  $("oj-m-body").addEventListener("click", async (e) => {
    const row = e.target.closest(".oj-ostep"), s = row && current.steps.find((x) => x.id === row.dataset.id);
    try {
      const st = e.target.closest("[data-st]");
      if (st && s) {
        const now = new Date().toISOString(), k = st.dataset.st;
        const data = { status: k, started_at: k === "pending" ? null : s.started_at || now, completed_at: k === "completed" ? now : null };
        await sb("lounge_order_steps?id=eq." + s.id, "PATCH", data); Object.assign(s, data);
        const all = current.steps.length && current.steps.every((x) => x.status === "completed");
        if (all && current.status === "in_progress") await patchOrder({ status: "completed", completed_at: now });
        else if (!all && current.status === "completed") await patchOrder({ status: "in_progress", completed_at: null });
        renderManage(); toast(STEP_LABEL[k] + ".");
      }
      const mv = e.target.closest("[data-mv]");
      if (mv && s) {
        const i = current.steps.indexOf(s), j = i + Number(mv.dataset.mv); if (j < 0 || j >= current.steps.length) return;
        const list = current.steps.slice(); [list[i], list[j]] = [list[j], list[i]];
        await Promise.all(list.map((x, n) => (x.sort_order !== n + 1 ? sb("lounge_order_steps?id=eq." + x.id, "PATCH", { sort_order: n + 1 }) : null)));
        list.forEach((x, n) => (x.sort_order = n + 1)); current.steps = list; renderManage();
      }
      if (e.target.closest("[data-rm]") && s)
        openConfirm(`Remove "${s.step_name}" from this order?`, async () => {
          try { await sb("lounge_order_steps?id=eq." + s.id, "DELETE"); current.steps = current.steps.filter((x) => x !== s); renderManage(); } catch (err) { toast("Error: " + err.message, "error"); }
        });
      if (e.target.id === "oj-addbtn") {
        const sel = $("oj-addsel").value; let name, description = null;
        if (sel === "__custom") name = $("oj-addname").value.trim(); else { const m = steps.find((x) => x.id === sel); if (m) { name = m.name; description = m.description; } }
        if (!name) { toast("Choose or type a process.", "error"); return; }
        const r = await sb("lounge_order_steps", "POST", { order_id: current.id, step_name: name, step_description: description, sort_order: current.steps.reduce((m, x) => Math.max(m, x.sort_order || 0), 0) + 1 });
        current.steps.push(r[0]);
        if (current.status === "completed") await patchOrder({ status: "in_progress", completed_at: null });
        renderManage(); toast("Process added.");
      }
      if (e.target.id === "oj-d-save") {
        await patchOrder({ order_no: $("oj-d-no").value.trim() || current.order_no, title: $("oj-d-title").value.trim() || null, status: $("oj-d-status").value, expected_delivery: $("oj-d-date").value || null,
          courier: $("oj-d-courier").value.trim() || null, tracking_no: $("oj-d-track").value.trim() || null, client_note: $("oj-d-note").value.trim() || null,
          completed_at: $("oj-d-status").value === "completed" ? current.completed_at || new Date().toISOString() : null });
        renderManage(); toast("Details saved.");
      }
      if (e.target.id === "oj-d-del")
        openConfirm(`Delete order ${current.order_no} completely? The client will no longer see it, and the enquiry can be confirmed again.`, async () => {
          try { await sb("lounge_orders?id=eq." + current.id, "DELETE"); manageModal.classList.remove("open"); toast("Order deleted."); load(); } catch (err) { toast("Error: " + err.message, "error"); }
        });
    } catch (err) { toast(dupMsg(err), "error"); }
  });
})();
