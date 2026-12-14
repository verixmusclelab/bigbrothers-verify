/* 5BFC — Hataye gaye members (sab pages me ek jaisa). <script src="bfc-removed.js"></script>
   Hataya hua member jab tak "Restore" na ho, kisi bhi list / page / cloud se wapas nahi aayega. */
(function () {
  if (window.BFC && window.BFC.v >= 2) return;
  var RM_KEY = "5BFC_REMOVED", DATA_KEY = "5BFC_REMOVED_DATA";
  var SKIP = /att_attempts|payments|BILLS|CREDIT|COLLECTIONS|khata|REMOVED|WA_|HIDE/i;
  var CLOUD = ["members", "gym_members", "admissions", "5bfc_admissions", "5BFC_MEMBERS"];
  var HOME = ["5BFC_MEMBERS", "bbf_master_records_v4"];
  var STAFF = "saurabhsingh007604@gmail.com";
  var rawSet = Storage.prototype.setItem;
  var p10 = function (v) { return String(v == null ? "" : v).replace(/\D/g, "").slice(-10); };
  var today = function () { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  function jget(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function rmGet() { return jget(RM_KEY, {}); }
  function rmSet(o) { try { rawSet.call(localStorage, RM_KEY, JSON.stringify(o)); } catch (e) {} }
  function keyOf(m) { var p = p10(m.phone || m.mobile); if (p.length === 10) return p; if (m.id != null && m.id !== "") return "id:" + String(m.id); return "name:" + String(m.name || "").trim().toLowerCase(); }
  function isRemoved(m, rm) {
    rm = rm || rmGet(); var t = rm[keyOf(m)]; if (!t) return false;
    var last = String(m.lastPaid || m.joinDate || m.date || "").slice(0, 10);
    return !last || last <= t.on;
  }
  function clean(v, rm) {
    if (Array.isArray(v)) { var n = v.filter(function (m) { return !(m && typeof m === "object" && (m.name || m.memberName) && isRemoved(m, rm)); }); return n.length !== v.length ? n : null; }
    if (v && Array.isArray(v.members)) { var n2 = v.members.filter(function (m) { return !(m && isRemoved(m, rm)); }); if (n2.length !== v.members.length) { v.members = n2; return v; } }
    return null;
  }
  // Koi bhi page member list save kare to hataye hue log automatically nikal do
  Storage.prototype.setItem = function (k, val) {
    try {
      if (this === localStorage && !SKIP.test(k) && typeof val === "string" && val.charAt(0) !== "" && (val.charAt(0) === "[" || val.charAt(0) === "{")) {
        var rm = rmGet();
        if (Object.keys(rm).length) { var o = JSON.parse(val), c = clean(o, rm); if (c) val = JSON.stringify(c); }
      }
    } catch (e) {}
    return rawSet.call(this, k, val);
  };
  function purgeLocal() {
    var rm = rmGet(); if (!Object.keys(rm).length) return;
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i); if (SKIP.test(k)) continue;
      try { var v = JSON.parse(localStorage.getItem(k)), c = clean(v, rm); if (c) rawSet.call(localStorage, k, JSON.stringify(c)); } catch (e) {}
    }
  }
  function fdb() { try { return (typeof firebase !== "undefined" && firebase.apps.length) ? firebase.firestore() : null; } catch (e) { return null; } }
  async function pullRemoved() {
    var db = fdb(); if (!db) return;
    try { var s = await db.collection("removed_members").get(), rm = rmGet();
      s.forEach(function (d) { var x = d.data(); if (!rm[d.id] || rm[d.id].on < x.on) rm[d.id] = x; }); rmSet(rm); } catch (e) {}
    purgeLocal();
  }
  function saveData(m, rec) {
    try { var d = jget(DATA_KEY, {}); d[keyOf(m)] = Object.assign({}, m, { leftDate: rec.on }); rawSet.call(localStorage, DATA_KEY, JSON.stringify(d)); }
    catch (e) { try { var d2 = jget(DATA_KEY, {}), s = Object.assign({}, m, { leftDate: rec.on }); Object.keys(s).forEach(function (q) { if (typeof s[q] === "string" && s[q].length > 20000) delete s[q]; }); d2[keyOf(m)] = s; rawSet.call(localStorage, DATA_KEY, JSON.stringify(d2)); } catch (e2) {} }
  }
  // Member hatao: pehle phone par tabbstone (turant), phir cloud (parallel, jaldi)
  async function removeEverywhere(m) {
    var k = keyOf(m), ph = p10(m.phone || m.mobile);
    if (k === "name:" || k === "id:") return false;
    var rec = { name: m.name || "", phone: ph, id: String(m.id || ""), on: today(), at: Date.now() };
    saveData(m, rec);
    var rm = rmGet(); rm[k] = rec; rmSet(rm); purgeLocal();
    var db = fdb(); if (!db) { window.BFC_LAST_WHY = "Firebase load nahi hua"; return false; }
    var ok = true, why = "", jobs = [];
    var T = function (p, tag) { return p.catch(function (e) { if (tag) { ok = false; why = why || (tag + ": " + ((e && e.code) || e)); } }); };
    jobs.push(T(db.collection("removed_members").doc(k).set(rec), "removed_members"));
    jobs.push(db.collection("ex_members").doc(String(m.id || ph)).set(JSON.parse(JSON.stringify(Object.assign({}, m, { leftDate: rec.on, archivedAt: rec.at })))).catch(function () {}));
    CLOUD.forEach(function (c) {
      if (m.id != null && m.id !== "") jobs.push(T(db.collection(c).doc(String(m.id)).delete(), c === "members" ? "members" : ""));
      if (ph) [ph, Number(ph), "+91" + ph].forEach(function (val) {
        jobs.push(db.collection(c).where("phone", "==", val).get().then(function (q) { return Promise.all(q.docs.map(function (d) { return d.ref.delete(); })); }).catch(function () {}));
      });
    });
    await Promise.race([Promise.all(jobs), new Promise(function (r) { setTimeout(r, 8000); })]);
    window.BFC_LAST_WHY = why; return ok;
  }
  function listRemoved() {
    var rm = rmGet(), data = jget(DATA_KEY, {});
    return Object.keys(rm).map(function (k) { return Object.assign({ key: k, hasData: !!data[k] }, rm[k]); }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  }
  // Restore: tombstone hatao + member ka data wapas lagao
  async function restore(k) {
    var rm = rmGet(), t = rm[k] || {}, data = jget(DATA_KEY, {}), rec = data[k] || null, db = fdb(), src = rec ? "phone" : "";
    if (db && !rec) { try { var id = t.id || t.phone; if (id) { var d = await db.collection("ex_members").doc(String(id)).get(); if (d.exists) { rec = d.data(); src = "cloud"; } }
      if (!rec && t.phone) { var q = await db.collection("ex_members").where("phone", "==", t.phone).get(); if (!q.empty) { rec = q.docs[0].data(); src = "cloud"; } } } catch (e) {} }
    delete rm[k]; rmSet(rm);
    if (db) { try { await db.collection("removed_members").doc(k).delete(); } catch (e) {} }
    if (rec) {
      rec = Object.assign({}, rec); delete rec.leftDate; delete rec.archivedAt;
      if (!rec.id) rec.id = "m" + (t.phone || "x") + "_" + Date.now().toString(36);
      HOME.forEach(function (h) { var a = jget(h, []); if (!Array.isArray(a)) a = []; if (!a.some(function (x) { return String(x.id) === String(rec.id) || (p10(x.phone) && p10(x.phone) === p10(rec.phone)); })) { a.push(rec); try { rawSet.call(localStorage, h, JSON.stringify(a)); } catch (e) {} } });
      if (db) { try { await db.collection("members").doc(String(rec.id)).set(JSON.parse(JSON.stringify(rec)), { merge: true }); } catch (e) {} }
      delete data[k]; try { rawSet.call(localStorage, DATA_KEY, JSON.stringify(data)); } catch (e) {}
    }
    return rec ? (src === "cloud" ? "full" : "full") : "nodata";
  }
  // Restore panel UI
  function mount(id) {
    var el = document.getElementById(id); if (!el) return;
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function draw() {
      var L = listRemoved();
      el.innerHTML = '<div style="background:#101a12;border:2px solid #2a7;border-radius:14px;padding:12px;margin:12px 0;color:#eee">' +
        '<div style="font-weight:800;color:#7dffa0;margin-bottom:6px">♻️ हटाए गए सदस्य — Restore (' + L.length + ')</div>' +
        '<div style="font-size:12px;color:#aaa;margin-bottom:8px">जब तक आप Restore न दबाएँ, ये कहीं भी वापस नहीं आएँगे।</div>' +
        (L.length ? L.map(function (r) { return '<div style="display:flex;align-items:center;gap:8px;border-top:1px dashed #333;padding:8px 0"><div style="flex:1"><b>' + esc(r.name || "—") + '</b><div style="font-size:12px;color:#aaa">' + esc(r.phone || "") + ' · हटाया: ' + esc(r.on || "") + (r.hasData ? "" : " · (data cloud backup से)") + '</div></div>' +
          '<button data-k="' + esc(r.key) + '" style="background:#00c46a;color:#000;border:0;border-radius:8px;padding:8px 12px;font-weight:800">♻️ Restore</button></div>'; }).join("") : '<div style="color:#888;font-size:13px">कोई हटाया हुआ सदस्य नहीं।</div>') + '</div>';
      Array.prototype.forEach.call(el.querySelectorAll("button[data-k]"), function (b) {
        b.onclick = async function () { b.disabled = true; b.textContent = "⏳..."; var r = await restore(b.getAttribute("data-k"));
          alert(r === "full" ? "✅ सदस्य वापस आ गया।" : "⚠️ हटाने की रोक हटा दी, पर इस फ़ोन में इसका पूरा डेटा नहीं मिला।\nStaff Google login करके (remove-member पेज) फिर Restore दबाएँ, या नया admission करें।");
          draw(); if (window.onBFCRestored) window.onBFCRestored(); };
      });
    }
    draw();
  }
  window.BFC = { v: 2, p10: p10, today: today, rmGet: rmGet, isRemoved: isRemoved, keyOf: keyOf, purgeLocal: purgeLocal, pullRemoved: pullRemoved, removeEverywhere: removeEverywhere, restore: restore, listRemoved: listRemoved, mount: mount, undoRemove: restore };
  purgeLocal();
  var n = 0, t = setInterval(function () { n++; if (fdb()) { clearInterval(t); pullRemoved(); } else if (n > 40) clearInterval(t); }, 500);
})();
