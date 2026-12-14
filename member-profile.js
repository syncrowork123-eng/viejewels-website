/* ════════════════════════════════════════════════════════════════
   VIE JEWELS — shared "My Profile"
   One design and one set of behaviour used in two places:
     • Member Lounge → My Profile        (member-lounge.html)
     • the profile icon, top right of every page   (profile.html)
   Needs script.js first (vjAuth, esc, SUPABASE_URL / SUPABASE_KEY).
   Use:  VJProfile.mount(element, { me, onSignOut, onNameChange })
         me = the Member Lounge record (member_code, sections, full_name) or null for a client who is not a lounge member.
   ════════════════════════════════════════════════════════════════ */
(function () {
  const $ = (id) => document.getElementById(id);
  const storeSession = (s) => localStorage.setItem("vj_auth", JSON.stringify(s));
  let me = null, ctx = {}, host = null;

  const CSS = `
    /* ── PROFILE ── */
    .pf{max-width:920px}
    .pf-hero{position:relative;display:flex;align-items:center;gap:26px;flex-wrap:wrap;padding:34px 38px;border-radius:18px;color:#f6efe0;overflow:hidden;
      background:radial-gradient(120% 160% at 85% -20%,#4a3a22 0,#241c12 55%,#14110d 100%);box-shadow:0 24px 60px rgba(22,20,18,.18)}
    .pf-hero::after{content:"";position:absolute;inset:10px;border:1px solid rgba(216,188,114,.28);border-radius:12px;pointer-events:none}
    .pf-mono{flex:none;width:84px;height:84px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-family:var(--font-display);font-size:28px;font-weight:300;letter-spacing:.08em;color:#1a140a;background:linear-gradient(135deg,#f6e3ab,#c9a24a 55%,#a8862f);box-shadow:0 0 0 4px rgba(216,188,114,.25),0 12px 30px rgba(0,0,0,.35)}
    .pf-id-wrap{flex:1;min-width:220px}
    .pf-eyebrow{font-size:10.5px;letter-spacing:.34em;text-transform:uppercase;color:#d8bc72;margin:0 0 8px}
    .pf-name{font-family:var(--font-display);font-size:clamp(24px,4vw,34px);font-weight:300;letter-spacing:.03em;color:#fbf6ea;margin:0 0 6px;line-height:1.2}
    .pf-sub{font-size:12.5px;letter-spacing:.14em;color:#cfc4ac;margin:0}
    .pf-edit{position:relative;z-index:1;border:1px solid rgba(216,188,114,.7);background:transparent;color:#f0d78f;padding:12px 26px;border-radius:2px;font:inherit;font-size:11px;font-weight:600;letter-spacing:.26em;text-transform:uppercase;cursor:pointer;transition:background .25s,color .25s}
    .pf-edit:hover{background:linear-gradient(135deg,#f0d78f,#c9a24a);color:#1a140a}
    .pf-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:18px;margin:22px 0 0}
    .pf-card{background:linear-gradient(180deg,#fffdf8,#fbf7ee);border:1px solid #e6dcc3;border-radius:14px;padding:24px 26px 20px;box-shadow:0 12px 34px rgba(22,20,18,.05)}
    .pf-card.wide{grid-column:1/-1}
    .pf-card h4{display:flex;align-items:center;gap:10px;margin:0 0 14px;padding-bottom:12px;border-bottom:1px solid #efe6cf;font-size:11px;font-weight:600;letter-spacing:.26em;text-transform:uppercase;color:#8f7236}
    .pf-card h4 svg{width:18px;height:18px;stroke:#a8862f;fill:none;stroke-width:1.3;stroke-linecap:round;stroke-linejoin:round}
    .pf-row{display:grid;grid-template-columns:minmax(110px,150px) 1fr;gap:14px;padding:9px 0;align-items:baseline}
    .pf-row+.pf-row{border-top:1px dashed #efe6cf}
    .pf-l{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:#8a7f69;margin:0}
    .pf-v{font-size:14.5px;color:#161412;margin:0;line-height:1.65;word-break:break-word;white-space:pre-line}
    .pf-v.none{color:#b3aa97}
    .pf-tags{display:flex;gap:8px;flex-wrap:wrap}
    .pf-tag{font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:#8f7236;border:1px solid #e3d9c2;border-radius:999px;padding:6px 14px;background:#fff}
    .pf-form{margin-top:22px;background:linear-gradient(180deg,#fffdf8,#fbf7ee);border:1px solid #e6dcc3;border-radius:16px;padding:30px 32px 28px;box-shadow:0 18px 46px rgba(22,20,18,.07)}
    .pf-form-h{font-family:var(--font-display);font-size:20px;font-weight:400;letter-spacing:.03em;color:#161412;margin:0 0 4px}
    .pf-form-s{font-size:12.5px;color:#8a7f69;margin:0 0 22px}
    .pf-fgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 22px}
    .pf-full{grid-column:1/-1}
    .ml-fld{display:flex;flex-direction:column;gap:7px}
    .ml-fld label{font-size:10px;font-weight:600;letter-spacing:.2em;text-transform:uppercase;color:#8a7f69}
    .ml-fld input,.ml-fld textarea,.ml-fld select{width:100%;box-sizing:border-box;padding:13px 14px;border:1px solid #e3d9c2;border-radius:6px;background:#fff;font-size:14px;font-family:inherit;color:#161412;outline:none;transition:border-color .2s,box-shadow .2s}
    .ml-fld textarea{resize:vertical;min-height:84px}
    .ml-fld input:focus,.ml-fld textarea:focus,.ml-fld select:focus{border-color:#a8862f;box-shadow:0 0 0 3px rgba(168,134,47,.12)}
    .ml-fld input[readonly]{background:#f6f1e4;color:#7a7060;cursor:not-allowed}
    .ml-fld small{font-size:11px;color:#a59c88}
    .ml-fld-state{display:none}.ml-fld-state.show{display:flex}
    .pf-actions{display:flex;gap:12px;margin-top:26px;flex-wrap:wrap}
    .ml-msg-ok,.ml-msg-bad{display:none;font-size:13px;line-height:1.5;border-radius:8px;padding:12px 16px;margin:0 0 18px}
    .ml-msg-ok{color:#6b5416;background:#fbf4dc;border:1px solid #ecd9a0}
    .ml-msg-bad{color:#9a3a3a;background:rgba(154,58,58,.08);border:1px solid rgba(154,58,58,.2)}
    .ml-msg-ok.show,.ml-msg-bad.show{display:block}
    @media(max-width:620px){.pf-hero{padding:26px 22px}.pf-row{grid-template-columns:1fr;gap:3px}.pf-fgrid{grid-template-columns:1fr}.pf-form{padding:24px 20px}}

    .ml-pactions{display:flex;gap:10px;margin-top:22px;flex-wrap:wrap}
  `;
  if (!document.getElementById("vj-profile-css")) {
    const st = document.createElement("style"); st.id = "vj-profile-css"; st.textContent = CSS; document.head.appendChild(st);
  }

  const ML_COUNTRIES = [
        "India","United States","United Arab Emirates","United Kingdom","Canada","Australia",
        "Singapore","Saudi Arabia","Qatar","Kuwait","Bahrain","Oman","Germany","France","Italy",
        "Spain","Netherlands","Switzerland","Ireland","Sweden","Norway","Denmark","Belgium",
        "Austria","Portugal","Japan","China","Hong Kong","South Korea","Malaysia","Indonesia",
        "Thailand","Philippines","Vietnam","Pakistan","Bangladesh","Sri Lanka","Nepal",
        "New Zealand","South Africa","Nigeria","Kenya","Egypt","Turkey","Israel","Brazil",
        "Mexico","Argentina","Russia","Other"
      ];
      const ML_CITIES = {
        "India": ["Mumbai","Delhi","Bengaluru","Hyderabad","Ahmedabad","Chennai","Kolkata","Pune","Jaipur","Surat","Lucknow","Chandigarh","Kochi","Other"],
        "United States": ["New York","Los Angeles","Chicago","Houston","San Francisco","Miami","Dallas","Seattle","Boston","Atlanta","San Jose","Washington DC","Other"],
        "United Arab Emirates": ["Dubai","Abu Dhabi","Sharjah","Ajman","Ras Al Khaimah","Fujairah","Other"],
        "United Kingdom": ["London","Manchester","Birmingham","Leeds","Glasgow","Edinburgh","Liverpool","Bristol","Other"],
        "Canada": ["Toronto","Vancouver","Montreal","Calgary","Ottawa","Edmonton","Other"],
        "Australia": ["Sydney","Melbourne","Brisbane","Perth","Adelaide","Canberra","Other"],
        "Singapore": ["Singapore","Other"],
        "Saudi Arabia": ["Riyadh","Jeddah","Dammam","Mecca","Medina","Other"],
        "Qatar": ["Doha","Al Rayyan","Other"],
        "Kuwait": ["Kuwait City","Hawalli","Other"],
        "Bahrain": ["Manama","Riffa","Other"],
        "Oman": ["Muscat","Salalah","Other"],
        "Germany": ["Berlin","Munich","Frankfurt","Hamburg","Cologne","Stuttgart","Other"],
        "France": ["Paris","Marseille","Lyon","Nice","Toulouse","Other"],
        "Italy": ["Rome","Milan","Naples","Turin","Florence","Other"],
        "Spain": ["Madrid","Barcelona","Valencia","Seville","Other"],
        "Netherlands": ["Amsterdam","Rotterdam","The Hague","Utrecht","Other"],
        "Switzerland": ["Zurich","Geneva","Basel","Bern","Other"],
        "Ireland": ["Dublin","Cork","Galway","Other"],
        "Sweden": ["Stockholm","Gothenburg","Malmo","Other"],
        "Norway": ["Oslo","Bergen","Other"],
        "Denmark": ["Copenhagen","Aarhus","Other"],
        "Belgium": ["Brussels","Antwerp","Other"],
        "Austria": ["Vienna","Salzburg","Other"],
        "Portugal": ["Lisbon","Porto","Other"],
        "Japan": ["Tokyo","Osaka","Yokohama","Nagoya","Other"],
        "China": ["Shanghai","Beijing","Shenzhen","Guangzhou","Other"],
        "Hong Kong": ["Hong Kong","Kowloon","Other"],
        "South Korea": ["Seoul","Busan","Incheon","Other"],
        "Malaysia": ["Kuala Lumpur","Penang","Johor Bahru","Other"],
        "Indonesia": ["Jakarta","Surabaya","Bali (Denpasar)","Other"],
        "Thailand": ["Bangkok","Phuket","Chiang Mai","Other"],
        "Philippines": ["Manila","Cebu City","Davao City","Other"],
        "Vietnam": ["Ho Chi Minh City","Hanoi","Da Nang","Other"],
        "Pakistan": ["Karachi","Lahore","Islamabad","Other"],
        "Bangladesh": ["Dhaka","Chittagong","Other"],
        "Sri Lanka": ["Colombo","Kandy","Other"],
        "Nepal": ["Kathmandu","Pokhara","Other"],
        "New Zealand": ["Auckland","Wellington","Christchurch","Other"],
        "South Africa": ["Johannesburg","Cape Town","Durban","Pretoria","Other"],
        "Nigeria": ["Lagos","Abuja","Other"],
        "Kenya": ["Nairobi","Mombasa","Other"],
        "Egypt": ["Cairo","Alexandria","Other"],
        "Turkey": ["Istanbul","Ankara","Izmir","Other"],
        "Israel": ["Tel Aviv","Jerusalem","Haifa","Other"],
        "Brazil": ["Sao Paulo","Rio de Janeiro","Brasilia","Other"],
        "Mexico": ["Mexico City","Guadalajara","Monterrey","Other"],
        "Argentina": ["Buenos Aires","Cordoba","Other"],
        "Russia": ["Moscow","Saint Petersburg","Other"],
      };
      const ML_STATES_INDIA = [
        "Andaman and Nicobar Islands","Andhra Pradesh","Arunachal Pradesh","Assam","Bihar",
        "Chandigarh","Chhattisgarh","Dadra and Nagar Haveli and Daman and Diu","Delhi","Goa",
        "Gujarat","Haryana","Himachal Pradesh","Jammu and Kashmir","Jharkhand","Karnataka",
        "Kerala","Ladakh","Lakshadweep","Madhya Pradesh","Maharashtra","Manipur","Meghalaya",
        "Mizoram","Nagaland","Odisha","Puducherry","Punjab","Rajasthan","Sikkim","Tamil Nadu",
        "Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal"
      ];
      const ML_STATES_US = [
        "Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut","Delaware",
        "District of Columbia","Florida","Georgia","Hawaii","Idaho","Illinois","Indiana","Iowa",
        "Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts","Michigan","Minnesota",
        "Mississippi","Missouri","Montana","Nebraska","Nevada","New Hampshire","New Jersey",
        "New Mexico","New York","North Carolina","North Dakota","Ohio","Oklahoma","Oregon",
        "Pennsylvania","Rhode Island","South Carolina","South Dakota","Tennessee","Texas","Utah",
        "Vermont","Virginia","Washington","West Virginia","Wisconsin","Wyoming"
      ];
  
    /* ── profile: everything captured at registration — name, email, phone, address, city, state, country ── */
  const PF_ICON = {
    contact: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    address: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.500C19 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/></svg>',
    member: '<svg viewBox="0 0 24 24"><path d="M7 4h10l4 6-9 10L3 10z"/><path d="M3 10h18"/></svg>',
  };
  const SEC_LABEL = { orders: "My VIE Order Journey", enquiries: "My Enquiries", private: "My Priv\u00e9 Collection" };
  function renderProfile(saved) {
    const auth = vjAuth(); if (!auth) { if (ctx.onSignOut) ctx.onSignOut(); return; }
    const u = auth.user || {}, m = u.user_metadata || {};
    const name = (m.full_name || (me && me.full_name) || "").trim();
    const initials = (name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("") || (u.email || "V")[0]).toUpperCase();
    const since = u.created_at ? new Date(u.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" }) : "";
    const row = (l, v) => `<div class="pf-row"><p class="pf-l">${l}</p><p class="pf-v${v ? "" : " none"}">${v ? esc(v) : "Not provided"}</p></div>`;
    const inc = ((me && me.sections) || []).map((k) => SEC_LABEL[k]).filter(Boolean);
    host.innerHTML = `
      <div class="pf">
        <div class="ml-msg-ok${saved ? " show" : ""}" id="ml-p-ok">Your profile has been updated.</div>
        <div id="ml-p-view">
          <div class="pf-hero">
            <div class="pf-mono">${esc(initials)}</div>
            <div class="pf-id-wrap"><p class="pf-eyebrow">${since ? (me ? "Member since " : "Client since ") + esc(since) : (me ? "Member" : "Client")}</p><h3 class="pf-name">${esc(name || "Vie Jewels Client")}</h3><p class="pf-sub">${me ? "Member ID " + esc(me.member_code) : esc(u.email || "")}</p></div>
            <button type="button" class="pf-edit" id="ml-p-edit">Edit Profile</button>
          </div>
          <div class="pf-grid">
            <div class="pf-card"><h4>${PF_ICON.contact}Contact</h4>${row("Email", u.email)}${row("Phone / WhatsApp", m.phone)}</div>
            <div class="pf-card"><h4>${PF_ICON.address}Address</h4>${row("Address", m.address)}${row("City", m.city)}${row("State", m.state)}${row("Country", m.country)}</div>
            ${me ? `<div class="pf-card wide"><h4>${PF_ICON.member}Your Membership</h4>${row("Member ID", me.member_code)}${row("Member since", since)}
              <div class="pf-row"><p class="pf-l">Your lounge</p><div class="pf-tags">${inc.map((t) => `<span class="pf-tag">${esc(t)}</span>`).join("")}<span class="pf-tag">My Profile</span></div></div></div>` : ""}
          </div>
        </div>
        <form class="pf-form" id="ml-p-form" style="display:none" novalidate>
          <h3 class="pf-form-h">Edit Your Profile</h3><p class="pf-form-s">Your details are shown below exactly as we hold them. Change anything you like, then save.</p>
          <div class="ml-msg-bad" id="ml-p-err"></div>
          <div class="pf-fgrid">
            <div class="ml-fld"><label for="ml-e-name">Full name</label><input id="ml-e-name" type="text" autocomplete="name" required /></div>
            <div class="ml-fld"><label for="ml-e-email">Email</label><input id="ml-e-email" type="email" readonly /><small>This is your sign-in. To change it, please contact us.</small></div>
            <div class="ml-fld"><label for="ml-e-phone">Phone / WhatsApp</label><input id="ml-e-phone" type="tel" autocomplete="tel" required /></div>
            ${me ? `<div class="ml-fld"><label for="ml-e-id">Member ID</label><input id="ml-e-id" type="text" readonly /></div>` : ""}
            <div class="ml-fld pf-full"><label for="ml-e-address">Address</label><textarea id="ml-e-address" autocomplete="street-address" required></textarea></div>
            <div class="ml-fld"><label for="ml-e-country">Country</label><select id="ml-e-country" required></select></div>
            <div class="ml-fld"><label for="ml-e-city">City</label><select id="ml-e-city" required disabled></select><input id="ml-e-city-other" type="text" placeholder="Enter your city" style="display:none" /></div>
            <div class="ml-fld ml-fld-state" id="ml-e-state-wrap"><label for="ml-e-state">State</label><select id="ml-e-state"></select></div>
          </div>
          <div class="pf-actions"><button type="submit" class="primary-btn" id="ml-p-save">Save Changes</button><button type="button" class="secondary-btn" id="ml-p-cancel">Cancel</button></div>
        </form>
      </div>`;
    const country = $("ml-e-country");
    country.innerHTML = '<option value="" disabled>Select country\u2026</option>' + ML_COUNTRIES.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    country.addEventListener("change", () => updateLocation());
    $("ml-p-edit").addEventListener("click", () => {
      $("ml-p-ok").classList.remove("show"); $("ml-p-err").classList.remove("show");
      $("ml-e-name").value = m.full_name || (me && me.full_name) || ""; $("ml-e-email").value = u.email || ""; if (me) $("ml-e-id").value = me.member_code || "";
      $("ml-e-phone").value = m.phone || ""; $("ml-e-address").value = m.address || "";
      country.value = m.country || ""; updateLocation(m.city || "", m.state || "");
      $("ml-p-view").style.display = "none"; $("ml-p-form").style.display = "block"; window.scrollTo({ top: 0, behavior: "smooth" });
    });
    $("ml-p-cancel").addEventListener("click", () => { $("ml-p-form").style.display = "none"; $("ml-p-view").style.display = "block"; });
    $("ml-p-form").addEventListener("submit", saveProfile);
  }
  function updateLocation(preCity, preState) {
    const c = $("ml-e-country").value, citySel = $("ml-e-city"), cityOther = $("ml-e-city-other"), stWrap = $("ml-e-state-wrap"), stSel = $("ml-e-state");
    const cities = ML_CITIES[c];
    if (cities) {
      citySel.innerHTML = '<option value="" disabled selected>Select city\u2026</option>' + cities.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join("");
      citySel.disabled = false; citySel.required = true; citySel.style.display = ""; cityOther.style.display = "none"; cityOther.value = "";
      if (preCity && cities.includes(preCity)) citySel.value = preCity; else if (preCity) citySel.value = "Other";
    } else if (c) {
      citySel.style.display = "none"; citySel.required = false; citySel.disabled = true; cityOther.style.display = ""; if (preCity) cityOther.value = preCity;
    } else {
      citySel.innerHTML = '<option value="" disabled selected>Select country first\u2026</option>'; citySel.disabled = true; citySel.style.display = ""; cityOther.style.display = "none";
    }
    if (c === "India" || c === "United States") {
      const list = c === "India" ? ML_STATES_INDIA : ML_STATES_US;
      stSel.innerHTML = '<option value="" disabled selected>Select state\u2026</option>' + list.map((x) => `<option value="${esc(x)}">${esc(x)}</option>`).join("");
      stWrap.classList.add("show"); if (preState && list.includes(preState)) stSel.value = preState;
    } else { stWrap.classList.remove("show"); stSel.value = ""; }
  }
  async function saveProfile(e) {
    e.preventDefault();
    const err = $("ml-p-err"); err.classList.remove("show");
    const auth = vjAuth(); if (!auth) { err.textContent = "Your session has expired. Please sign in again."; err.classList.add("show"); return; }
    const citySel = $("ml-e-city"), state = $("ml-e-state-wrap").classList.contains("show") ? $("ml-e-state").value : "";
    const data = { full_name: $("ml-e-name").value.trim(), phone: $("ml-e-phone").value.trim(), address: $("ml-e-address").value.trim(),
      country: $("ml-e-country").value, city: citySel.style.display === "none" ? $("ml-e-city-other").value.trim() : citySel.value, state: state || null };
    if (!data.full_name || !data.phone || !data.address || !data.country || !data.city) { err.textContent = "Please complete every field."; err.classList.add("show"); return; }
    const btn = $("ml-p-save"); btn.disabled = true; btn.textContent = "Saving\u2026";
    try {
      const res = await fetch(SUPABASE_URL + "/auth/v1/user", { method: "PUT",
        headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + auth.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ data }) });
      const u = await res.json();
      if (!res.ok) throw new Error(u.error_description || u.msg || u.error || "Could not update your profile.");
      storeSession({ ...auth, user: u });
      if (data.full_name && ctx.onNameChange) ctx.onNameChange(data.full_name);
      renderProfile(true);
    } catch (x) { err.textContent = x.message || "Something went wrong. Please try again."; err.classList.add("show"); btn.disabled = false; btn.textContent = "Save Changes"; }
  }


  window.VJProfile = {
    mount(el, opts) { host = el; ctx = opts || {}; me = ctx.me || null; renderProfile(); },
  };
})();
