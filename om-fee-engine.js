(function () {
  if (window.OMFeeEngine) return;

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function parseDateAny(v) {
    if (!v) return null;
    var s = String(v).trim();
    var m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) {
      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    }
    if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/))) {
      return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    }
    var d = new Date(s);
    return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function toISO(d) {
    if (!d || isNaN(d.getTime())) return "";
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function formatDMY(v) {
    var d = typeof v === "string" ? parseDateAny(v) : v;
    if (!d || isNaN(d.getTime())) return "—";
    return pad2(d.getDate()) + "/" + pad2(d.getMonth() + 1) + "/" + d.getFullYear();
  }

  function getJoinDay(m) {
    var jd = parseDateAny(m && (m.joinDate || m.joiningDate || m.date || m.admissionDate));
    if (jd) return jd.getDate();
    var lp = parseDateAny(m && (m.lastPaid || m.lastPayment || m.paidOn));
    return lp ? lp.getDate() : 1;
  }

  function clampMonthDay(year, monthIdx, day) {
    var lastDay = new Date(year, monthIdx + 1, 0).getDate();
    return new Date(year, monthIdx, Math.min(Math.max(1, day), lastDay));
  }

  // Next due date always keeps the joining day-of-month, advancing by planMonths past lastPaid.
  function getNextDueDateObj(m) {
    if (!m) return null;
    var joinD = parseDateAny(m.joinDate || m.joiningDate || m.date || m.admissionDate);
    var lastD = parseDateAny(m.lastPaid || m.lastPayment || m.paidOn);
    var step = Math.max(1, parseInt(m.planMonths, 10) || 1);

    if (!joinD && !lastD) return null;
    var anchorStart = joinD || lastD;
    var targetDay = anchorStart.getDate();
    var refPaid = lastD || joinD;

    var cycle = 1;
    var candidate = clampMonthDay(anchorStart.getFullYear(), anchorStart.getMonth() + cycle * step, targetDay);
    // If payment happened within 2 days before a due date, treat that due date as covered
    var coveredLimit = new Date(refPaid.getFullYear(), refPaid.getMonth(), refPaid.getDate() + 2);

    while (cycle < 1200 && candidate <= coveredLimit) {
      cycle++;
      candidate = clampMonthDay(anchorStart.getFullYear(), anchorStart.getMonth() + cycle * step, targetDay);
    }
    return candidate;
  }

  function getNextDueISO(m) {
    var d = getNextDueDateObj(m);
    return d ? toISO(d) : "";
  }

  // Unified rule: if month cycle is completed (today >= nextDueDate) OR explicit status is Pending/Unpaid -> PENDING.
  function evaluateMemberFee(m) {
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var tISO = toISO(today);

    var rawStatus = String((m && (m.manualStatus || m.status || m.fees)) || "").trim().toLowerCase();
    var explicitPending = rawStatus.indexOf("pending") >= 0 || rawStatus.indexOf("unpaid") >= 0 || rawStatus.indexOf("due") >= 0;

    var nextDueObj = getNextDueDateObj(m);
    var nextDueISO = nextDueObj ? toISO(nextDueObj) : "";
    var monthExpired = !!(nextDueObj && today >= nextDueObj);

    var lastPaidRaw = (m && (m.lastPaid || m.lastPayment || m.paidOn)) ? String(m.lastPaid || m.lastPayment || m.paidOn).slice(0, 10) : "";
    var lastPaidObj = parseDateAny(lastPaidRaw);
    var lastPaidISO = lastPaidObj ? toISO(lastPaidObj) : "";

    var isPaid = !explicitPending && !monthExpired && !!lastPaidISO;
    var overdueDays = 0;
    if (!isPaid && nextDueObj && today > nextDueObj) {
      overdueDays = Math.round((today - nextDueObj) / 86400000);
    }

    var amt = Number((m && (m.dueAmount || m.dueFee || m.amount || m.planBase || m.totalFee)) || (m && m.type === "student" ? 300 : 500)) || 500;

    return {
      isPaid: isPaid,
      statusLabel: isPaid ? "PAID" : "PENDING",
      monthExpired: monthExpired,
      overdueDays: overdueDays,
      lastPaidISO: lastPaidISO,
      lastPaidDMY: lastPaidISO ? formatDMY(lastPaidISO) : "—",
      nextDueISO: nextDueISO,
      nextDueDMY: nextDueISO ? formatDMY(nextDueISO) : "—",
      joinDay: getJoinDay(m),
      amount: amt,
      todayISO: tISO
    };
  }

  function applyPaidStatus(m, paidDateISO) {
    var pISO = paidDateISO || todayISO();
    var copy = Object.assign({}, m);
    copy.lastPaid = pISO;
    copy.lastPayment = pISO;
    copy.paidOn = pISO;
    if (!copy.joinDate) copy.joinDate = pISO;
    var nextISO = getNextDueISO(copy);
    copy.validTill = nextISO;
    copy.nextFeeDate = nextISO;
    copy.status = "Paid";
    copy.manualStatus = "Paid";
    copy.fees = "Paid";
    copy.dueAmount = 0;
    copy.dueFee = 0;
    copy.feesPromiseDate = "";
    return copy;
  }

  function applyPendingStatus(m) {
    var copy = Object.assign({}, m);
    copy.status = "Pending";
    copy.manualStatus = "Pending";
    copy.fees = "Pending";
    if (!copy.dueAmount && !copy.dueFee) {
      var fallbackAmt = Number(copy.amount || copy.planBase || copy.totalFee || (copy.type === "student" ? 300 : 500)) || 500;
      copy.dueAmount = fallbackAmt;
      copy.dueFee = fallbackAmt;
    }
    return copy;
  }

  function getDueMembers(members) {
    return (members || []).filter(function (m) {
      if (!m || !m.name) return false;
      return !evaluateMemberFee(m).isPaid;
    });
  }

  function triggerDueNotification(members, forcePopup) {
    var dueList = getDueMembers(members);
    if (!dueList.length) return dueList;

    var namesSummary = dueList.slice(0, 8).map(function (m) {
      var ev = evaluateMemberFee(m);
      return m.name + " (Due: " + ev.nextDueDMY + (ev.overdueDays > 0 ? ", " + ev.overdueDays + "d late" : "") + ")";
    }).join(" • ");

    try {
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("5BFC Fees Due Alert (" + dueList.length + " Members)", {
          body: namesSummary
        });
      } else if (typeof Notification !== "undefined" && Notification.permission === "default" && forcePopup) {
        Notification.requestPermission().then(function (perm) {
          if (perm === "granted") {
            new Notification("5BFC Fees Due Alert (" + dueList.length + " Members)", {
              body: namesSummary
            });
          }
        }).catch(function () {});
      }
    } catch (e) {}

    return dueList;
  }

  window.OMFeeEngine = {
    todayISO: todayISO,
    parseDateAny: parseDateAny,
    toISO: toISO,
    formatDMY: formatDMY,
    getJoinDay: getJoinDay,
    getNextDueDateObj: getNextDueDateObj,
    getNextDueISO: getNextDueISO,
    evaluateMemberFee: evaluateMemberFee,
    applyPaidStatus: applyPaidStatus,
    applyPendingStatus: applyPendingStatus,
    getDueMembers: getDueMembers,
    triggerDueNotification: triggerDueNotification
  };
})();
