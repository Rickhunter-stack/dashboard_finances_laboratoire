// Core (1) — CHARGES_DATA_LIVE
var CHARGES_DATA_LIVE = { annees: [], postes: [], data: {} };

// Core (2) — NAV + Boot (déclenche mensuelInit)
(function () {
  function bootDashboard() {
    try {
      if (typeof mensuelInit === "function") mensuelInit();
    } catch (err) {
      console.error("[boot]", err);
    }
  }

  function setupNav() {
    try {
      document.querySelectorAll(".nav-item[data-page]").forEach((item) => {
        item.addEventListener("click", (e) => {
          e.preventDefault();
          try {
            document
              .querySelectorAll(".nav-item")
              .forEach((n) => n.classList.remove("active"));
            item.classList.add("active");
            document
              .querySelectorAll(".page-panel")
              .forEach((p) => p.classList.remove("active"));
            document
              .getElementById("page-" + item.dataset.page)
              ?.classList.add("active");
            if (item.dataset.page === "dashboard") bootDashboard();
          } catch (err) {
            console.error("[nav]", err);
          }
        });
      });
    } catch (err) {
      console.error("[nav setup]", err);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      setupNav();
      bootDashboard();
    });
  } else {
    setupNav();
    setTimeout(bootDashboard, 0);
  }
})();
