/**
 * 5 Brother's Fitness Club - Universal Auth Gate
 * Automatic Default PIN (5555) + Change PIN Anytime + Session Unlock
 */
(function() {
  const DEFAULT_PIN = "5555";
  const PIN_KEYS = ["BFC_ADMIN_PIN", "bfc_admin_pin", "admin_pin"];
  const SESSION_KEY = "bfc_admin_session_active";

  // Get current active PIN or default to 5555
  window.getBfcAdminPin = function() {
    for (let k of PIN_KEYS) {
      let val = localStorage.getItem(k);
      if (val && val.trim()) return val.trim();
    }
    // Auto-initialize if not present so it never says 'PIN set nahi hai'
    localStorage.setItem("BFC_ADMIN_PIN", DEFAULT_PIN);
    return DEFAULT_PIN;
  };

  window.setBfcAdminPin = function(newPin) {
    if (!newPin || newPin.trim().length < 4) return false;
    let clean = newPin.trim();
    for (let k of PIN_KEYS) {
      localStorage.setItem(k, clean);
    }
    return true;
  };

  // Check if admin session is already active
  window.bfcIsAdmin = async function() {
    return localStorage.getItem(SESSION_KEY) === "true" || sessionStorage.getItem(SESSION_KEY) === "true";
  };

  // Logout
  window.bfcLogout = async function() {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
    if (window.__setStaff) window.__setStaff(false);
    location.reload();
  };

  // Change PIN Dialog
  window.changeAdminPinDialog = function() {
    const current = window.getBfcAdminPin();
    const oldEntered = prompt("वर्तमान Admin PIN दर्ज करें (डिफ़ॉल्ट: " + (current === DEFAULT_PIN ? "5555" : "****") + "):");
    if (oldEntered === null) return;
    if (oldEntered.trim() !== current) {
      alert("❌ गलत पुराना PIN!");
      return;
    }
    const newPin = prompt("नया 4-अंकों का Admin PIN दर्ज करें:");
    if (!newPin || newPin.trim().length < 4) {
      alert("❌ PIN कम से कम 4 अंकों का होना चाहिए!");
      return;
    }
    const confirmPin = prompt("नया Admin PIN दोबारा दर्ज करें (Confirm):");
    if (newPin.trim() !== confirmPin?.trim()) {
      alert("❌ दोनों बार दर्ज किया गया PIN मेल नहीं खाया!");
      return;
    }
    window.setBfcAdminPin(newPin.trim());
    alert("✅ Admin PIN सफलतापूर्वक बदल दिया गया है! नया PIN सुरक्षित हो गया है।");
  };

  // Main Login function
  window.bfcLogin = async function() {
    const current = window.getBfcAdminPin();
    const entered = prompt("🔒 Admin PIN दर्ज करें (डिफ़ॉल्ट: 5555):");
    if (entered === null) return false;
    if (entered.trim() === current) {
      sessionStorage.setItem(SESSION_KEY, "true");
      localStorage.setItem(SESSION_KEY, "true");
      if (window.__setStaff) window.__setStaff(true);
      return true;
    } else {
      alert("❌ गलत Admin PIN! कृपया सही PIN दर्ज करें।");
      return false;
    }
  };

  // Check if page has #setpin in URL
  if (location.hash === "#setpin") {
    setTimeout(function() {
      window.changeAdminPinDialog();
      history.replaceState(null, null, ' ');
    }, 300);
  }

  // Check script tag attributes (e.g. data-mode="ondemand")
  const currentScript = document.currentScript;
  const isOnDemand = currentScript && currentScript.getAttribute("data-mode") === "ondemand";

  // If on-demand (like app.html), don't block whole page, let app.html manage tiles
  if (isOnDemand) {
    return;
  }

  // For protected admin pages (e.g. supplement-baaki.html, supplement-udhar.html, etc.)
  document.addEventListener("DOMContentLoaded", async function() {
    const isAdmin = await window.bfcIsAdmin();
    if (isAdmin) {
      // Admin is already verified, remove any existing gates
      let gate = document.getElementById("bfcAuthGateOverlay");
      if (gate) gate.remove();
      return;
    }

    // Otherwise show elegant, unblockable PIN login gate
    const pageTitle = document.title || "Admin Portal";
    const gateOverlay = document.createElement("div");
    gateOverlay.id = "bfcAuthGateOverlay";
    gateOverlay.style.cssText = "position:fixed;inset:0;background:#050505;z-index:999999;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;color:#fff;";
    
    gateOverlay.innerHTML = `
      <div style="background:#121212;border:2px solid #ffcc00;border-radius:18px;max-width:420px;width:100%;padding:24px 20px;text-align:center;box-shadow:0 0 35px rgba(255,204,0,0.2);">
        <div style="font-size:44px;margin-bottom:8px;">🔒</div>
        <h2 style="color:#ffcc00;font-size:19px;font-weight:900;margin-bottom:4px;">${pageTitle}</h2>
        <p style="color:#aaa;font-size:12px;margin-bottom:18px;">5 Brother's Fitness Club — Admin Protected</p>
        
        <div style="background:#1a1708;border:1px dashed #ffcc00;border-radius:10px;padding:10px;margin-bottom:16px;font-size:12px;color:#ffcc00;">
          💡 <b>डिफ़ॉल्ट PIN: 5555</b><br>
          <span style="color:#888;font-size:11px;">(आप इसे जब चाहें नीचे बटन से बदल सकते हैं)</span>
        </div>

        <button type="button" id="btnGateLogin" style="width:100%;background:#ffcc00;color:#000;font-weight:900;font-size:14px;padding:12px;border:none;border-radius:10px;cursor:pointer;margin-bottom:10px;">
          🔑 PIN डालकर खोलें (Login)
        </button>

        <div style="display:flex;gap:8px;">
          <button type="button" id="btnGateChangePin" style="flex:1;background:#222;border:1px solid #ffcc00;color:#ffcc00;font-weight:bold;font-size:11px;padding:9px;border-radius:8px;cursor:pointer;">
            ⚙️ PIN बदलें
          </button>
          <a href="app.html" style="flex:1;background:#181818;border:1px solid #444;color:#aaa;text-decoration:none;font-weight:bold;font-size:11px;padding:9px;border-radius:8px;display:flex;align-items:center;justify-content:center;">
            ⬅ मुख्य मेन्यू
          </a>
        </div>
      </div>
    `;

    document.body.appendChild(gateOverlay);

    document.getElementById("btnGateLogin").addEventListener("click", async function() {
      const ok = await window.bfcLogin();
      if (ok) {
        gateOverlay.remove();
      }
    });

    document.getElementById("btnGateChangePin").addEventListener("click", function() {
      window.changeAdminPinDialog();
    });
  });
})();
