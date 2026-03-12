// Dashboard mensuel (A) — extrait depuis index.html

// LINEAR REGRESSION
function linReg(arr) {
  const n = arr.length;
  let sx = 0,
    sy = 0,
    sxy = 0,
    sx2 = 0;
  arr.forEach((y, x) => {
    sx += x;
    sy += y;
    sxy += x * y;
    sx2 += x * x;
  });
  const m = (n * sxy - sx * sy) / (n * sx2 - sx * sx),
    b = (sy - m * sx) / n;
  return arr.map((_, x) => parseFloat((m * x + b).toFixed(3)));
}

// CHART DEFAULTS
if (typeof Chart !== "undefined") Chart.defaults.color = "rgba(232,234,240,0.40)";
Chart.defaults.borderColor = "rgba(255,255,255,0.05)";
Chart.defaults.font.family = "'DM Sans',sans-serif";

const TT = {
  backgroundColor: "rgba(5,6,18,0.96)",
  borderColor: "rgba(255,255,255,0.1)",
  borderWidth: 1,
  padding: 12,
  titleFont: { size: 11, weight: "600" },
  bodyFont: { size: 12, family: "'DM Mono'" },
};

const TREND_STYLE = {
  borderWidth: 2,
  borderDash: [7, 4],
  pointRadius: 0,
  tension: 0,
  fill: false,
  order: 0,
};

// CHART INSTANCES
const charts = {};
const trendOn = { main: false, panier: false };

function toggleTrend(name) {
  trendOn[name] = !trendOn[name];
  document.getElementById("trend-" + name).classList.toggle("active", trendOn[name]);
  const chart = charts[name];
  if (!chart) return;
  if (trendOn[name]) {
    // Get current chart data points for trend line
    const ds0 = chart.data.datasets[0];
    const pts = ds0
      ? ds0.data
          .map(function (v, i) {
            return { x: i, y: v };
          })
          .filter(function (p) {
            return !isNaN(p.y);
          })
      : [];
    chart.data.datasets.push({
      label: "Tendance",
      ...TREND_STYLE,
      data: linReg(
        pts.map(function (p) {
          return p.y;
        }),
      ),
      borderColor: "rgba(255,200,60,0.9)",
    });
  } else {
    chart.data.datasets = chart.data.datasets.filter(function (d) {
      return !d.label?.startsWith("Tendance");
    });
  }
  chart.update();
}

// TAB SWITCHER (no-op — single dataset in new dashboard)
function switchTab(btn, mode) {
  document.querySelectorAll(".chart-tab").forEach(function (t) {
    t.classList.remove("active");
  });
  btn.classList.add("active");
}

// ==========================================================================
// DASHBOARD — alimenté par stat.csv
// ==========================================================================
let DATA = null;

function parseStatForDash(text) {
  var MOIS = [
    "",
    "Jan",
    "Fév",
    "Mar",
    "Avr",
    "Mai",
    "Jun",
    "Jul",
    "Aoû",
    "Sep",
    "Oct",
    "Nov",
    "Déc",
  ];
  var lines = text
    .replace(/"""/g, "")
    .split("\n")
    .filter(function (l) {
      return l.trim();
    });
  var header = lines[0].split(";").map(function (h) {
    return h.trim().replace(/^"|"$/g, "");
  });
  var iDate = header.indexOf("RDate");
  var iFact = header.indexOf("Total facturé");
  var iDem = header.indexOf("Nb. Demandes");
  function pf(s) {
    return parseFloat((s || "").replace(/"/g, "").trim().replace(",", ".")) || 0;
  }
  var byMonth = {};
  for (var i = 1; i < lines.length; i++) {
    var cols = lines[i].split(";").map(function (c) {
      return c.trim().replace(/^"|"$/g, "");
    });
    if (!cols[iDate]) continue;
    var parts = cols[iDate].split("/");
    if (parts.length !== 3) continue;
    var key = parts[2] + "-" + parts[1];
    if (!byMonth[key]) byMonth[key] = { facture: 0, demandes: 0 };
    byMonth[key].facture += pf(cols[iFact]);
    byMonth[key].demandes += pf(cols[iDem]);
  }
  return Object.keys(byMonth)
    .sort()
    .map(function (m) {
      var ymo = m.split("-"),
        mo = parseInt(ymo[1], 10);
      return {
        key: m,
        label: MOIS[mo] + " " + ymo[0].slice(2),
        facture: byMonth[m].facture,
        demandes: byMonth[m].demandes,
        panier: byMonth[m].demandes > 0 ? byMonth[m].facture / byMonth[m].demandes : 0,
      };
    });
}

function dashFmt(v, dec) {
  dec = dec || 0;
  if (v == null || isNaN(v)) return "—";
  return v.toLocaleString("fr-FR", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}
function dashPct(prev, last) {
  if (!prev || prev === 0 || last == null) return null;
  return ((last - prev) / prev) * 100;
}
function dashSameYearAgo(series, key) {
  var ymo = key.split("-");
  var prevKey = parseInt(ymo[0], 10) - 1 + "-" + ymo[1];
  return series.find(function (m) {
    return m.key === prevKey;
  }) || null;
}
function dashSetKPI(valId, changeId, barId, val, pct, barMax, prefix, dec) {
  if (prefix === undefined) prefix = "€ ";
  dec = dec || 0;
  var el = document.getElementById(valId);
  if (el) el.textContent = prefix + dashFmt(val, dec);
  var ch = document.getElementById(changeId);
  if (ch) {
    if (pct == null) {
      ch.innerHTML = '<span class="vs">pas de données N‑1</span>';
      ch.className = "kpi-change flat";
    } else {
      var up = pct >= 0;
      ch.innerHTML =
        "<span>" +
        (up ? "▲" : "▼") +
        " " +
        Math.abs(pct).toFixed(1).replace(".", ",") +
        ' %</span><span class="vs"> vs même mois N‑1</span>';
      ch.className = "kpi-change " + (up ? "up" : "down");
    }
  }
  var bar = document.getElementById(barId);
  if (bar && barMax)
    bar.style.width = Math.min(100, Math.max(0, (val / barMax) * 100)).toFixed(1) + "%";
}

function dashRender(series) {
  if (!series || !series.length) return;
  var last = series[series.length - 1];
  document.getElementById("last-update").textContent = "Données au " + last.label;

  // KPI 1 : CA 12 mois glissants
  var l12 = series.slice(-12),
    p12 = series.slice(-24, -12);
  var ca12 = l12.reduce(function (s, m) {
    return s + m.facture;
  }, 0);
  var ca12p =
    p12.length === 12
      ? p12.reduce(function (s, m) {
          return s + m.facture;
        }, 0)
      : null;
  var pct12 = dashPct(ca12p, ca12);
  var el12 = document.getElementById("v-ca12");
  if (el12) el12.textContent = "€ " + dashFmt(ca12);
  var c12 = document.getElementById("c-ca12");
  if (c12) {
    if (pct12 == null) {
      c12.innerHTML = '<span class="vs">glissant annuel</span>';
      c12.className = "kpi-change flat";
    } else {
      var up12 = pct12 >= 0;
      c12.innerHTML =
        "<span>" +
        (up12 ? "▲" : "▼") +
        " " +
        Math.abs(pct12).toFixed(1).replace(".", ",") +
        ' %</span><span class="vs"> vs 12 mois préc.</span>';
      c12.className = "kpi-change " + (up12 ? "up" : "down");
    }
  }
  var b12 = document.getElementById("bar-ca12");
  if (b12) b12.style.width = "72%";

  // KPIs 2-4 : dernier mois vs même mois N-1
  var ref = dashSameYearAgo(series, last.key);
  dashSetKPI(
    "v-ca",
    "c-ca",
    "bar-ca",
    last.facture,
    dashPct(ref && ref.facture, last.facture),
    3500000,
    "€ ",
    0,
  );
  dashSetKPI(
    "v-dos",
    "c-dos",
    "bar-dos",
    last.demandes,
    dashPct(ref && ref.demandes, last.demandes),
    100000,
    "",
    0,
  );
  dashSetKPI(
    "v-pan",
    "c-pan",
    "bar-pan",
    last.panier,
    dashPct(ref && ref.panier, last.panier),
    55,
    "€ ",
    2,
  );

  // Table
  var chip = document.getElementById("dash-table-chip");
  if (chip) chip.textContent = series.length + " mois";
  var tbody = document.getElementById("tbody");
  if (tbody) {
    tbody.innerHTML = "";
    series
      .slice()
      .reverse()
      .forEach(function (row, i) {
        var r2 = dashSameYearAgo(series, row.key);
        var cvs = r2 ? dashPct(r2.facture, row.facture) : null;
        var cvsHtml =
          cvs != null
            ? '<span style="color:' +
              (cvs >= 0 ? "#34d399" : "#f87171") +
              '">' +
              (cvs >= 0 ? "▲ +" : "▼ ") +
              Math.abs(cvs).toFixed(1) +
              "%</span>"
            : "—";
        var tr = document.createElement("tr");
        if (i === 0) tr.classList.add("latest");
        tr.innerHTML =
          "<td>" +
          row.label +
          "</td><td>€ " +
          dashFmt(row.facture) +
          "</td><td>" +
          dashFmt(row.demandes) +
          "</td><td>€ " +
          dashFmt(row.panier, 2) +
          "</td><td>" +
          cvsHtml +
          "</td>";
        tbody.appendChild(tr);
      });
  }
}

function dashInitCharts(series) {
  if (!series || !series.length) return;
  var disp = series.slice(-12);
  var labels = disp.map(function (m) {
    return m.label;
  });
  function smooth(vals) {
    return vals.map(function (v, i) {
      var sl = vals.slice(Math.max(0, i - 1), i + 2).filter(function (x) {
        return x > 0;
      });
      return sl.length
        ? sl.reduce(function (a, b) {
            return a + b;
          }, 0) / sl.length
        : v;
    });
  }
  function mkGrad(c, c1, c2) {
    var g = c.createLinearGradient(0, 0, 0, 220);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    return g;
  }

  var subCA = document.getElementById("dash-ca-sub");
  if (subCA)
    subCA.textContent = labels[0] + " → " + labels[labels.length - 1] + " · tous labos agrégés";
  var subPan = document.getElementById("dash-pan-sub");
  if (subPan)
    subPan.textContent = labels[0] + " → " + labels[labels.length - 1] + " · €/demande agrégée";

  if (charts.main) charts.main.destroy();
  var el1 = document.getElementById("chart-main");
  if (el1) {
    var c1 = el1.getContext("2d");
    charts.main = new Chart(c1, {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          {
            label: "CA",
            data: smooth(
              disp.map(function (m) {
                return m.facture;
              }),
            ),
            borderColor: "#6c8fff",
            backgroundColor: mkGrad(c1, "rgba(108,143,255,0.28)", "rgba(108,143,255,0.01)"),
            fill: true,
            tension: 0.45,
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 7,
            pointBackgroundColor: "#6c8fff",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...TT,
            callbacks: {
              label: function (c) {
                return "€ " + dashFmt(c.parsed.y);
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 10 }, color: "rgba(232,234,240,0.55)" },
          },
          y: {
            grid: { color: "rgba(255,255,255,0.04)" },
            ticks: {
              font: { size: 10 },
              color: "rgba(232,234,240,0.45)",
              callback: function (v) {
                return "€" + dashFmt(v);
              },
            },
          },
        },
      },
    });
  }

  if (charts.panier) charts.panier.destroy();
  var el2 = document.getElementById("chart-panier");
  if (el2) {
    var c2 = el2.getContext("2d");
    charts.panier = new Chart(c2, {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          {
            label: "Panier",
            data: smooth(
              disp.map(function (m) {
                return m.panier;
              }),
            ),
            borderColor: "#34d399",
            backgroundColor: mkGrad(c2, "rgba(52,211,153,0.26)", "rgba(52,211,153,0.01)"),
            fill: true,
            tension: 0.45,
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 7,
            pointBackgroundColor: "#34d399",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            ...TT,
            callbacks: {
              label: function (c) {
                return "€ " + dashFmt(c.parsed.y, 2);
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 10 }, color: "rgba(232,234,240,0.55)" },
          },
          y: {
            grid: { color: "rgba(255,255,255,0.04)" },
            ticks: {
              font: { size: 10 },
              color: "rgba(232,234,240,0.45)",
              callback: function (v) {
                return "€" + v.toFixed(2);
              },
            },
          },
        },
      },
    });
  }
}

async function mensuelInit() {
  if (DATA) return;
  var banner = document.getElementById("dash-error-banner");
  if (banner) banner.style.display = "none";
  try {
    var r = await fetch("/data/stat.csv");
    if (!r.ok) throw new Error("stat.csv HTTP " + r.status);
    var text = await r.text();
    DATA = parseStatForDash(text);
    if (!DATA || !DATA.length) throw new Error("Aucune donnée depuis stat.csv");
    var dates = DATA.map(function (m) {
      var ymo = m.key.split("-");
      return "01/" + ymo[1] + "/" + ymo[0];
    });
    // drpInit/drpFilter are defined in the main script (date range picker)
    if (typeof drpInit === "function") drpInit("dash", dates);
    dashRender(DATA);
  } catch (err) {
    console.error("[dashboard]", err);
    var el = document.getElementById("last-update");
    if (el) el.textContent = "⚠ " + err.message;
    var banner = document.getElementById("dash-error-banner");
    if (banner) { banner.textContent = "Erreur : " + err.message + " — Vérifiez que data/stat.csv existe et que le serveur tourne sur http://localhost:5757/"; banner.style.display = "block"; }
    return;
  }
  try {
    dashInitCharts(DATA);
  } catch (err) {
    console.error("[dashboard charts]", err);
  }
}
