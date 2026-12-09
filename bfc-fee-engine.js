/* 5 Brother's Fitness Club — Fee Engine (BFCFeeEngine)
   Rule: fees ki due date hamesha joining-date ke din par (same din agle mahine); late jama karne se date nahi khisakti. */
(function () {
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function toISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(v) {
    if (!v) return null;
    if (v instanceof Date) return isNaN(v) ? null : new Date(v.getFullYear(), v.getMonth(), v.getDate());
    if (typeof v === "object" && typeof v.toDate === "function") { try { return parse(v.toDate()); } catch (e) { return null; } }
    var t = String(v).trim(), x, d;
    if ((x = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) d = new Date(+x[1], +x[2] - 1, +x[3]);
    else if ((x = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/))) d = new Date(+x[3], +x[2] - 1, +x[1]);
    else d = new Date(t);
    return (d && !isNaN(d)) ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : null;
  }
  function addMonths(d, n) {
    var t = new Date(d.getFullYear(), d.getMonth() + n, 1);
    var last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    return new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last));
  }
  function today() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function todayISO() { return toISO(today()); }
  function formatDMY(v) { var d = parse(v); return d ? pad(d.getDate()) + "-" + pad(d.getMonth() + 1) + "-" + d.getFullYear() : "—"; }

  // joining din se cycle; 3 din pehle jama fees agle cycle ki maani jaati hai
  function computeNextDue(m) {
    var join = parse(m && m.joinDate), last = parse(m && m.lastPaid) || join;
    if (!join && !last) return null;
    if (!join) join = last;
    if (!last) last = join;
    var step = Math.max(1, parseInt(m.planMonths) || 1);
    var limit = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 3);
    var k = 0;
    while (k < 1200 && addMonths(join, (k + 1) * step) <= limit) k++;
    return addMonths(join, (k + 1) * step);
  }
  function getNextDueISO(m) { var d = computeNextDue(m); return d ? toISO(d) : ""; }

  function evaluateMemberFee(m) {
    m = m || {};
    var manual = String(m.manualStatus || m.status || "Paid").toLowerCase();
    var manualPaid = manual.indexOf("paid") >= 0 && manual.indexOf("unpaid") < 0;
    var due = parse(m.nextFeeDate) || computeNextDue(m);   // admin ne date set ki ho to wahi
    var diff = due ? Math.round((due - today()) / 86400000) : null;
    var overdue = diff !== null && diff < 0;
    var lp = parse(m.lastPaid) || parse(m.joinDate);
    return {
      isPaid: manualPaid && !overdue,
      overdue: overdue,
      daysLeft: diff,
      nextDueISO: due ? toISO(due) : "",
      nextDueDMY: due ? formatDMY(due) : "—",
      lastPaidISO: lp ? toISO(lp) : ""
    };
  }

  function applyPaidStatus(m, paidISO) {
    var p = parse(paidISO) || today(), iso = toISO(p);
    var tmp = Object.assign({}, m, { lastPaid: iso, nextFeeDate: "" });
    var next = getNextDueISO(tmp);
    return {
      lastPaid: iso, lastPayment: iso, paidOn: iso,
      manualStatus: "Paid", status: "Paid",
      feesPromiseDate: "", dueAmount: 0,
      nextFeeDate: next, validTill: next
    };
  }

  function getDueMembers(list) {
    return (list || []).filter(function (m) {
      return m && m.activeInGym !== false && !evaluateMemberFee(m).isPaid;
    });
  }

  function triggerDueNotification(list, force) {
    try {
      if (!list || !list.length || !("Notification" in window)) return;
      var show = function () { new Notification("💸 Fees Bakaya", { body: list.length + " members ki fees baaki hai" }); };
      if (Notification.permission === "granted") show();
      else if (force && Notification.permission !== "denied") Notification.requestPermission().then(function (p) { if (p === "granted") show(); });
    } catch (e) {}
  }

  window.BFCFeeEngine = { evaluateMemberFee: evaluateMemberFee, getNextDueISO: getNextDueISO, applyPaidStatus: applyPaidStatus,
    getDueMembers: getDueMembers, triggerDueNotification: triggerDueNotification, formatDMY: formatDMY, todayISO: todayISO };
})();
