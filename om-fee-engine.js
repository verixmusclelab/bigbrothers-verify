/* om-fee-engine.js — fees due / paid calculation (shared by attendance + fees-pending pages)
   Rule: last payment date + plan months = next due date. Due date aane par member "Pending". */
(function (root) {
  "use strict";

  function pad(n) { return String(n).padStart(2, "0"); }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function isISO(s) { return /^\d{4}-\d{2}-\d{2}/.test(String(s || "")); }
  function cut(s) { return String(s).slice(0, 10); }

  // DD/MM/YYYY ya DD-MM-YYYY ko bhi ISO bana deta hai
  function toISO(v) {
    if (!v) return "";
    var s = String(v).trim();
    if (isISO(s)) return cut(s);
    var m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    return m ? (m[3] + "-" + pad(m[2]) + "-" + pad(m[1])) : "";
  }
  function formatDMY(iso) {
    var s = toISO(iso);
    if (!s) return "--";
    var p = s.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }
  function shiftMonthsISO(iso, delta) {
    var s = toISO(iso);
    if (!s) return "";
    var p = s.split("-").map(Number);
    var tot = p[0] * 12 + (p[1] - 1) + parseInt(delta, 10);
    var y = Math.floor(tot / 12), mo = ((tot % 12) + 12) % 12;
    var last = new Date(y, mo + 1, 0).getDate();
    return y + "-" + pad(mo + 1) + "-" + pad(Math.min(p[2], last));
  }
  function diffDays(aISO, bISO) { // b - a
    return Math.round((new Date(bISO + "T00:00:00") - new Date(aISO + "T00:00:00")) / 86400000);
  }

  function planMonths(m) {
    var n = parseInt(m && (m.planMonths || m.months || m.duration), 10);
    return n > 0 ? n : 1;
  }
  function planAmount(m) {
    var a = Number(m && (m.amount || m.planBase || m.fee));
    return a > 0 ? a : 500;
  }
  function joinISO(m) {
    return toISO(m && (m.joinDate || m.joiningDate || m.admissionDate || m.doj || m.date || m.createdAt));
  }
  function lastPaidISO(m) {
    return toISO(m && m.lastPaid) || joinISO(m) || "";
  }

  function addDaysISO(iso, n) {
    var p = iso.split("-").map(Number);
    var d = new Date(p[0], p[1] - 1, p[2] + n);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  // Attendance page ka hi niyam: due date hamesha JOINING ke din par; late jama karne se date nahi khisakti;
  // 3 din pehle jama ki gayi fees agle cycle ki maani jaati hai. Admin ne "Next Fees Date" khud likhi ho (nextFeeDate) to wahi.
  // (validTill ab nahi padhta — purani atki hui date galat dikhati thi)
  function getNextDueISO(m) {
    var nf = toISO(m && m.nextFeeDate);
    if (nf) return nf;
    var join = joinISO(m), last = toISO(m && m.lastPaid) || join;
    if (!join && !last) return "";
    if (!join) join = last;
    if (!last) last = join;
    var step = planMonths(m);
    var limit = addDaysISO(last, 3);
    var k = 0;
    while (k < 1200 && shiftMonthsISO(join, (k + 1) * step) <= limit) k++;
    return shiftMonthsISO(join, (k + 1) * step);
  }

  function evaluateMemberFee(m) {
    m = m || {};
    var today = todayISO();
    var last = lastPaidISO(m);
    var next = getNextDueISO(m);
    var joinDay = 1;
    var j = joinISO(m) || last || next;
    if (j) joinDay = parseInt(j.slice(8, 10), 10) || 1;

    // "Pending" flag tabhi maanta hai jab wo pichhle payment ke BAAD lagaya gaya ho (purana atka hua status ignore)
    var pm = toISO(m.pendingMarkedAt);
    var manualPending = !!pm && pm >= (last || "") && String(m.manualStatus || m.status || "").toLowerCase() === "pending";
    var datePaid = !!next && today < next;
    var isPaid = datePaid && !manualPending;
    var overdue = (next && today >= next) ? diffDays(next, today) : 0;

    return {
      joinDay: joinDay,
      lastPaidISO: last,
      lastPaidDMY: formatDMY(last),
      nextDueISO: next,
      nextDueDMY: formatDMY(next),
      todayISO: today,
      isPaid: isPaid,
      amount: planAmount(m),
      overdueDays: isPaid ? 0 : Math.max(0, overdue)
    };
  }

  // "Paid" mark: last payment = date; admin wali override saaf; agli due joining-din ke hisaab se
  function applyPaidStatus(m, dateISO) {
    var d = toISO(dateISO) || todayISO();
    var out = Object.assign({}, m);
    out.lastPaid = d;
    out.nextFeeDate = "";
    out.feesPromiseDate = "";
    out.pendingMarkedAt = "";
    out.validTill = getNextDueISO(out);
    out.status = "Paid";
    out.manualStatus = "Paid";
    out.fees = "Paid";
    out.dueAmount = 0;
    out.dueFee = 0;
    return out;
  }

  function getDueMembers(list) {
    return (list || []).filter(function (m) {
      return m && m.name && !evaluateMemberFee(m).isPaid;
    });
  }

  // Browser notification — din me ek hi baar (force=true par turant)
  function triggerDueNotification(dueList, force) {
    try {
      if (!dueList || !dueList.length) return;
      var key = "om_due_notif_" + todayISO();
      if (!force && localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
      if (!("Notification" in root)) return;
      var show = function () {
        var names = dueList.slice(0, 3).map(function (x) { return x.name; }).join(", ");
        if (dueList.length > 3) names += " +" + (dueList.length - 3) + " aur";
        new Notification("🔔 Fees Bakaya: " + dueList.length + " member", { body: names });
      };
      if (Notification.permission === "granted") show();
      else if (Notification.permission === "default") Notification.requestPermission().then(function (p) { if (p === "granted") show(); });
    } catch (e) {}
  }

  root.OMFeeEngine = {
    todayISO: todayISO,
    formatDMY: formatDMY,
    shiftMonthsISO: shiftMonthsISO,
    getNextDueISO: getNextDueISO,
    evaluateMemberFee: evaluateMemberFee,
    applyPaidStatus: applyPaidStatus,
    getDueMembers: getDueMembers,
    triggerDueNotification: triggerDueNotification
  };
})(typeof window !== "undefined" ? window : globalThis);
