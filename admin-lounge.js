// ════════════════════════════════════════════════════════════════
// VIE JEWELS ADMIN — "Member Lounge" tab (clients, invites, private products)
// Loaded from admin.html with:  <script src="admin-lounge.js"></script>
// Uses globals from admin.html: sb(), esc(), toast(), openConfirm(), openProductModal(), loadProducts()
// ════════════════════════════════════════════════════════════════
(function () {
  const INVITE_FROM_ACCOUNT = "hello@viejewels.com"; // Gmail account the invite email is composed from
  const SECTIONS = [["private", "Private Collection"], ["orders", "Order Tracking & History"], ["enquiries", "Enquiries"]];
  const STATUS_LABEL = { invited: "Invited (not signed up yet)", active: "Active", suspended: "Suspended" };
  let clients = [], privProducts = [], editing = null, prodClient = null;

  const style = document.createElement("style");
  style.textContent = `
    .ml-st{display:inline-block;padding:3px 10px;border-radius:20px;font-size:11px;font-weight:600;background:var(--surface2);border:1px solid var(--border)}
    .ml-st.s-active{background:rgba(39,174,96,.15);color:#27ae60;border-color:transparent}
    .ml-st.s-suspended{background:rgba(192,57,43,.15);color:#e74c3c;border-color:transparent}
    .ml-st.s-invited{background:rgba(184,146,42,.18);color:var(--accent);border-color:transparent}
    .ml-checks{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px}
    .ml-checks label{display:flex;gap:6px;align-items:center;text-transform:none;letter-spacing:0;font-weight:400}
    .ml-hint{font-size:11px;color:var(--text-muted);margin-top:4px;line-height:1.6}
    .ml-code{font-weight:600;letter-spacing:.05em}`;
  document.head.appendChild(style);

  const tabs = document.querySelector(".admin-tabs"), app = document.getElementById("app");
  if (!tabs || !app) return;

  const btn = document.createElement("button");
  btn.className = "tab-btn"; btn.dataset.tab = "lounge"; btn.textContent = "Member Lounge";
  tabs.appendChild(btn);

  const panel = document.createElement("div");
  panel.className = "tab-panel"; panel.id = "tab-lounge";
  panel.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-left">
        <input class="search-input" id="ml-search" placeholder="Search ID, name, email, company..." />
        <select class="filter-select" id="ml-filter"><option value="">All statuses</option>
          ${Object.entries(STATUS_LABEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-secondary" id="ml-refresh">↻ Refresh</button>
        <button class="btn btn-primary" id="ml-new">+ Add Client</button>
      </div>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Member ID</th><th>Client</th><th>Status</th><th>Sections</th><th>Private Products</th><th>Joined</th><th>Actions</th></tr></thead>
      <tbody id="ml-tbody"><tr><td colspan="7" class="state-msg">Loading…</td></tr></tbody>
    </table></div>
    <p class="ml-hint" style="margin-top:10px">Add a client first, then send the invite. The moment they sign up with the <b>same email</b> and confirm it, they are in.
      To make a design private, open it in Products and pick the client under <b>Private for client</b> (or use <b>Private Products</b> here).</p>`;
  app.appendChild(panel);

  const mk = html => { const d = document.createElement("div"); d.className = "modal-overlay"; d.innerHTML = html; document.body.appendChild(d); return d; };
  const clientModal = mk(`
    <div class="modal" style="max-width:640px">
      <div class="modal-header"><h2 id="ml-title">Add Client</h2><button class="modal-close" data-close>×</button></div>
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-group"><label>Member ID</label><input type="text" id="ml-code" disabled placeholder="Created automatically" /></div>
          <div class="form-group"><label>Status</label><select id="ml-status">${Object.entries(STATUS_LABEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
          <div class="form-group"><label>Full Name *</label><input type="text" id="ml-name" /></div>
          <div class="form-group"><label>Email * <span style="font-weight:400;text-transform:none;letter-spacing:0">— must match their login</span></label><input type="email" id="ml-email" /></div>
          <div class="form-group"><label>WhatsApp / Phone</label><input type="text" id="ml-phone" placeholder="with country code" /></div>
          <div class="form-group"><label>Company</label><input type="text" id="ml-company" /></div>
          <div class="form-group full"><label>Sections this client can use</label><div class="ml-checks" id="ml-sections">
            ${SECTIONS.map(([k, v]) => `<label><input type="checkbox" value="${k}" /> ${v}</label>`).join("")}</div></div>
          <div class="form-group full"><label>Private notes <span style="font-weight:400;text-transform:none;letter-spacing:0">— never shown to the client</span></label><textarea id="ml-notes"></textarea></div>
        </div>
      </div>
      <div class="modal-footer"><button class="btn btn-secondary" data-close>Cancel</button><button class="btn btn-primary" id="ml-save">Save Client</button></div>
    </div>`);
  const inviteModal = mk(`
    <div class="modal" style="max-width:600px">
      <div class="modal-header"><h2>Invite Client</h2><button class="modal-close" data-close>×</button></div>
      <div class="modal-body">
        <div class="form-group"><label>Message</label><textarea id="ml-msg" rows="7"></textarea></div>
        <div class="ml-hint"><b>Send Invite Email</b> emails the client a personal one-click link from hello@viejewels.com (the text above is not used for it).
          The buttons below send the text above yourself, by WhatsApp or Gmail.</div>
      </div>
      <div class="modal-footer"><button class="btn btn-primary" id="ml-send">Send Invite Email</button><button class="btn btn-secondary" id="ml-copy">Copy</button><button class="btn btn-secondary" id="ml-wa">WhatsApp</button><button class="btn btn-secondary" id="ml-mail">Email (Gmail)</button></div>
    </div>`);
  const prodModal = mk(`
    <div class="modal" style="max-width:720px">
      <div class="modal-header"><h2 id="ml-ptitle">Private Products</h2><button class="modal-close" data-close>×</button></div>
      <div class="modal-body">
        <div class="form-group"><label>Add a product by SKU</label>
          <div style="display:flex;gap:8px"><input type="text" id="ml-psku" placeholder="e.g. VR88003" /><button class="btn btn-primary" id="ml-padd">Make Private</button></div></div>
        <div class="table-wrap" style="margin-top:14px"><table><thead><tr><th>SKU</th><th>Design</th><th>Actions</th></tr></thead><tbody id="ml-ptbody"></tbody></table></div>
      </div>
    </div>`);
  const $ = id => document.getElementById(id);
  [clientModal, inviteModal, prodModal].forEach(m => m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-close]")) m.classList.remove("open"); }));

  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active"); panel.classList.add("active"); load();
  });

  const fmt = d => d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
  async function load() {
    try {
      clients = await sb("lounge_clients?select=*&order=created_at.desc");
      privProducts = await sb("products?select=id,sku,name,private_client_id&private_client_id=not.is.null&limit=5000");
      render();
    } catch (e) { $("ml-tbody").innerHTML = `<tr><td colspan="7" class="state-msg">Could not load clients. Has Part A of member-lounge-setup.sql been run? (${esc(e.message)})</td></tr>`; }
  }
  function render() {
    const q = $("ml-search").value.trim().toLowerCase(), sf = $("ml-filter").value;
    const rows = clients.filter(c => (!sf || c.status === sf) && (!q || [c.member_code, c.full_name, c.email, c.company, c.phone].filter(Boolean).join(" ").toLowerCase().includes(q)));
    $("ml-tbody").innerHTML = rows.length ? rows.map(c => {
      const n = privProducts.filter(p => p.private_client_id === c.id).length;
      const secs = (c.sections || []).map(k => (SECTIONS.find(s => s[0] === k) || [0, k])[1]).join(", ") || "—";
      return `<tr><td class="ml-code">${esc(c.member_code)}</td>
        <td>${esc(c.full_name || "—")}<div style="font-size:12px;color:var(--text-muted)">${esc(c.email)}${c.company ? " · " + esc(c.company) : ""}</div></td>
        <td><span class="ml-st s-${esc(c.status)}">${esc(STATUS_LABEL[c.status] || c.status)}</span>${c.invite_sent_at ? `<div class="ml-hint">Invite emailed ${esc(fmt(c.invite_sent_at))}</div>` : ""}</td>
        <td style="font-size:12px">${esc(secs)}</td><td>${n}</td><td style="font-size:12px">${esc(fmt(c.joined_at))}</td>
        <td><div class="actions-cell">
          <button class="btn btn-secondary btn-sm" data-act="edit" data-id="${c.id}">Edit</button>
          <button class="btn btn-secondary btn-sm" data-act="invite" data-id="${c.id}">Invite</button>
          <button class="btn btn-secondary btn-sm" data-act="prod" data-id="${c.id}">Private Products</button>
          <button class="btn btn-danger btn-sm" data-act="del" data-id="${c.id}">Remove</button></div></td></tr>`;
    }).join("") : `<tr><td colspan="7" class="state-msg">No clients yet.</td></tr>`;
  }
  $("ml-search").addEventListener("input", render);
  $("ml-filter").addEventListener("change", render);
  $("ml-refresh").addEventListener("click", load);
  $("ml-new").addEventListener("click", () => openClient(null));
  $("ml-tbody").addEventListener("click", e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const c = clients.find(x => x.id === b.dataset.id); if (!c) return;
    if (b.dataset.act === "edit") openClient(c);
    if (b.dataset.act === "invite") openInvite(c);
    if (b.dataset.act === "prod") openProducts(c);
    if (b.dataset.act === "del") openConfirm(`Remove ${c.full_name || c.email} (${c.member_code}) from the Member Lounge? Their account stays, but they lose access.`, async () => {
      try { await sb("lounge_clients?id=eq." + c.id, "DELETE"); toast("Client removed."); load(); }
      catch (err) { toast(/23503|foreign key/i.test(err.message) ? "This client still has private products. Make them public or reassign them first." : "Error: " + err.message, "error"); }
    });
  });

  function openClient(c) {
    editing = c;
    $("ml-title").textContent = c ? "Edit Client" : "Add Client";
    $("ml-code").value = c ? c.member_code : ""; $("ml-status").value = c ? c.status : "invited";
    $("ml-name").value = c ? c.full_name || "" : ""; $("ml-email").value = c ? c.email : "";
    $("ml-phone").value = c ? c.phone || "" : ""; $("ml-company").value = c ? c.company || "" : ""; $("ml-notes").value = c ? c.notes || "" : "";
    const on = c ? c.sections || [] : SECTIONS.map(s => s[0]);
    $("ml-sections").querySelectorAll("input").forEach(i => i.checked = on.includes(i.value));
    clientModal.classList.add("open");
  }
  $("ml-save").addEventListener("click", async () => {
    const email = $("ml-email").value.trim().toLowerCase(), name = $("ml-name").value.trim();
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) { toast("Enter the client's name and a valid email.", "error"); return; }
    const payload = { email, full_name: name, phone: $("ml-phone").value.trim() || null, company: $("ml-company").value.trim() || null,
      status: $("ml-status").value, notes: $("ml-notes").value.trim() || null,
      sections: [...$("ml-sections").querySelectorAll("input:checked")].map(i => i.value) };
    $("ml-save").disabled = true;
    try {
      if (editing) await sb("lounge_clients?id=eq." + editing.id, "PATCH", payload);
      else await sb("lounge_clients", "POST", payload);
      toast(editing ? "Client updated." : "Client added. Now send the invite.");
      clientModal.classList.remove("open"); load();
    } catch (e) { toast(/23505|duplicate/i.test(e.message) ? "A client with this email already exists." : "Error: " + e.message, "error"); }
    finally { $("ml-save").disabled = false; }
  });

  let invite = null;
  function openInvite(c) {
    const link = new URL("register.html?redirect=member-lounge.html", location.href).href;
    invite = c;
    $("ml-msg").value = `Hello ${c.full_name || ""},\n\nYou have been invited to the Vie Jewels Member Lounge (Member ID ${c.member_code}) — your private space for your personal designs, order tracking and history.\n\nPlease create your account here, using this email address (${c.email}):\n${link}\n\nOnce you confirm your email, you will see the Member Lounge in the menu.\n\nWarm regards,\nVie Jewels`;
    inviteModal.classList.add("open");
  }
  $("ml-send").addEventListener("click", async () => {
    const b = $("ml-send"); b.disabled = true; b.textContent = "Sending…";
    try {
      const res = await fetch(SUPABASE_URL + "/functions/v1/invite-client", {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + (await adminToken()), "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: invite.id }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || ("Error " + res.status));
      toast("Invite emailed to " + out.email + ".");
      inviteModal.classList.remove("open"); load();
    } catch (e) { toast("Could not send: " + e.message, "error"); }
    finally { b.disabled = false; b.textContent = "Send Invite Email"; }
  });
  $("ml-copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("ml-msg").value); toast("Message copied."); } catch { $("ml-msg").select(); toast("Press Ctrl+C to copy.", "error"); } });
  $("ml-wa").addEventListener("click", () => { const ph = (invite.phone || "").replace(/\D/g, ""); window.open("https://wa.me/" + ph + "?text=" + encodeURIComponent($("ml-msg").value), "_blank"); });
  // Opens a Gmail compose window (not the computer's default mail app).
// For Outlook instead, swap the URL for: "https://outlook.office.com/mail/deeplink/compose?to=" + enc(invite.email) + "&subject=" + enc(subject) + "&body=" + enc(body)
$("ml-mail").addEventListener("click", () => {
  const enc = encodeURIComponent, subject = "Your Vie Jewels Member Lounge invitation";
  window.open("https://mail.google.com/mail/?authuser=" + enc(INVITE_FROM_ACCOUNT) + "&view=cm&fs=1&to=" + enc(invite.email) + "&su=" + enc(subject) + "&body=" + enc($("ml-msg").value), "_blank");
});

  function openProducts(c) { prodClient = c; $("ml-ptitle").textContent = `Private Products — ${c.full_name || c.email} (${c.member_code})`; $("ml-psku").value = ""; renderProd(); prodModal.classList.add("open"); }
  function renderProd() {
    const list = privProducts.filter(p => p.private_client_id === prodClient.id);
    $("ml-ptbody").innerHTML = list.length ? list.map(p => `<tr><td>${esc(p.sku || "—")}</td><td>${esc(p.name || "—")}</td><td><div class="actions-cell">
      <button class="btn btn-secondary btn-sm" data-open="${p.id}">Open</button><button class="btn btn-secondary btn-sm" data-pub="${p.id}">Make public</button></div></td></tr>`).join("")
      : `<tr><td colspan="3" class="state-msg">No private products yet.</td></tr>`;
  }
  const refreshAdminProducts = () => { try { if (typeof loadProducts === "function") loadProducts(); } catch (e) {} };
  $("ml-padd").addEventListener("click", async () => {
    const sku = $("ml-psku").value.trim(); if (!sku) return;
    try {
      const r = await sb("products?select=id,name,sku,private_client_id&sku=ilike." + encodeURIComponent(sku.replace(/[\\%_*]/g, "\\$&")));
      const p = (r || []).find(x => (x.sku || "").toLowerCase() === sku.toLowerCase());
      if (!p) { toast("No product with that SKU.", "error"); return; }
      if (p.private_client_id && p.private_client_id !== prodClient.id) { toast("That product is already private to another client.", "error"); return; }
      await sb("products?id=eq." + p.id, "PATCH", { private_client_id: prodClient.id });
      toast("Product is now private to this client."); $("ml-psku").value = ""; await load(); renderProd(); refreshAdminProducts();
    } catch (e) { toast("Error: " + e.message, "error"); }
  });
  $("ml-ptbody").addEventListener("click", e => {
    const o = e.target.closest("[data-open]"), u = e.target.closest("[data-pub]");
    if (o) { prodModal.classList.remove("open"); openProductModal(o.dataset.open); }
    if (u) openConfirm("Make this design PUBLIC? Everyone will be able to see it on the website.", async () => {
      try { await sb("products?id=eq." + u.dataset.pub, "PATCH", { private_client_id: null }); toast("Product is now public."); await load(); renderProd(); refreshAdminProducts(); }
      catch (err) { toast("Error: " + err.message, "error"); }
    });
  });
})();
