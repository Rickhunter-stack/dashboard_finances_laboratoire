// Indicateurs (D) - extrait depuis index.html

// INDICATEURS
// ══════════════════════════════════════════════════════
let INDIC_DATA = null;
const INDIC = { charts: {}, trendOn: { dom: true, pad: true } };

function parseIndicateursCSV(text) {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .filter((l) => l.trim());
  const header = lines[0].split(";").map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(";").map((c) => c.trim());
    const mois = cols[0];
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(mois)) continue;
    const r = { mois };
    header.slice(1).forEach((h, j) => {
      const raw = (cols[j + 1] || "")
        .replace(/\s/g, "")
        .replace(",", ".");
      const v = parseFloat(raw);
      r[h] = isFinite(v) ? v : null;
    });
    rows.push(r);
  }
  return rows;
}

function indicFmt(v, dec = 0) {
  if (v == null || !isFinite(v)) return "—";
  return v.toLocaleString("fr-FR", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function indicPct(prev, last) {
  if (prev == null || last == null || prev === 0) return null;
  return ((last - prev) / Math.abs(prev)) * 100;
}

function indicSetKPI(valId, chgId, val, prevVal, suffix = "", dec = 0) {
  const el = document.getElementById(valId);
  if (el)
    el.textContent =
      val != null
        ? indicFmt(val, dec) + (suffix ? " " + suffix : "")
        : "—";
  const chg = document.getElementById(chgId);
  if (!chg) return;
  const p = indicPct(prevVal, val);
  if (p == null) {
    chg.textContent = "";
    return;
  }
  const up = p >= 0;
  chg.innerHTML = `<span class="${up ? "ch-up" : "ch-down"}">${up ? "▲" : "▼"} ${Math.abs(p).toFixed(1).replace(".", ",")} %</span> <span class="vs">vs mois préc.</span>`;
}

function indicRenderKPIs(rows) {
  const data = rows.filter((r) =>
    Object.values(r).some((v, i) => i > 0 && v != null),
  );
  const last = data[data.length - 1] || {};
  const prev = data[data.length - 2] || {};
  const lastMois = last.mois ? last.mois.slice(3) : "";

  document.getElementById("indic-sub").textContent =
    "Données au " + (last.mois || "—");

  indicSetKPI(
    "indic-ist",
    "indic-ist-chg",
    last["TESTS IST"],
    prev["TESTS IST"],
  );
  indicSetKPI(
    "indic-dom",
    "indic-dom-chg",
    last["DOM Moy/Jr"],
    prev["DOM Moy/Jr"],
    "",
    1,
  );
  indicSetKPI(
    "indic-camp",
    "indic-camp-chg",
    last["CAMPAGNES"],
    prev["CAMPAGNES"],
  );
  indicSetKPI(
    "indic-partoo",
    "indic-partoo-chg",
    last["PARTOO"],
    prev["PARTOO"],
    "/5",
    2,
  );
  indicSetKPI(
    "indic-pad",
    "indic-pad-chg",
    last["NBRE PAD"],
    prev["NBRE PAD"],
  );
  indicSetKPI(
    "indic-pad-jr",
    "indic-pad-jr-chg",
    last["NBRE PAD/Jr"],
    prev["NBRE PAD/Jr"],
    "",
    1,
  );
  indicSetKPI(
    "indic-jours",
    "indic-jours-chg",
    last["JOURS OUVRABLES"],
    prev["JOURS OUVRABLES"],
    "j",
  );
}

function indicBuildCharts(rows) {
  const data = rows.filter((r) =>
    Object.values(r).some((v, i) => i > 0 && v != null),
  );
  const labels = data.map(
    (r) => r.mois.slice(3, 5) + "/" + r.mois.slice(6),
  );

  // MA helper
  const ma = (vals, w = 3) =>
    vals.map((_, i) => {
      const s = Math.max(0, i - Math.floor(w / 2)),
        e = Math.min(vals.length, i + Math.ceil(w / 2));
      const sl = vals.slice(s, e).filter((v) => v != null && !isNaN(v));
      return sl.length ? sl.reduce((a, b) => a + b, 0) / sl.length : NaN;
    });

  // Helper: trim leading null/NaN from a series and return {trimLabels, trimVals}
  const trimSeries = (vals) => {
    const firstIdx = vals.findIndex(
      (v) => v != null && !isNaN(v) && v !== "",
    );
    if (firstIdx <= 0) return { trimLabels: labels, trimVals: vals };
    return {
      trimLabels: labels.slice(firstIdx),
      trimVals: vals.slice(firstIdx),
    };
  };

  const domVals = data.map((r) => r["DOM Moy/Jr"]);
  const campVals = data.map((r) => r["CAMPAGNES"]);
  const padVals = data.map((r) => r["NBRE PAD"]);
  const istVals = data.map((r) => r["TESTS IST"]);
  const partooVals = data.map((r) => r["PARTOO"]);

  Object.values(INDIC.charts).forEach((c) => {
    try {
      c.destroy();
    } catch (e) {}
  });
  INDIC.charts = {};

  const mkGrad = (ctx, c1, c2) => {
    const g = ctx.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    return g;
  };

  const mkChart = (
    canvasId,
    key,
    trimVals,
    trimLabels,
    color,
    rgba,
    tooltipLabel,
    yOpts = {},
  ) => {
    const el = document.getElementById(canvasId);
    if (!el) return null;
    const ctx = el.getContext("2d");
    return new Chart(ctx, {
      type: "line",
      data: {
        labels: trimLabels,
        datasets: [
          {
            label: key,
            data: trimVals,
            borderColor: color,
            backgroundColor: mkGrad(
              ctx,
              rgba.replace("0.25", "0.28"),
              rgba.replace("0.25", "0.01"),
            ),
            fill: true,
            tension: 0.4,
            borderWidth: 2,
            pointRadius: 2,
            pointHoverRadius: 5,
            spanGaps: false,
          },
          {
            label: "MM " + key,
            data: ma(trimVals),
            borderColor: "rgba(255,200,80,0.9)",
            backgroundColor: "transparent",
            fill: false,
            tension: 0.4,
            borderWidth: 2,
            pointRadius: 0,
            borderDash: [4, 3],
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
            ...PTT,
            callbacks: {
              label: (ctx) =>
                ctx.dataset.label?.startsWith("MM")
                  ? null
                  : tooltipLabel(ctx.parsed.y),
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { maxTicksLimit: 10, font: { size: 9 } },
          },
          y: {
            grid: { color: "rgba(255,255,255,0.04)" },
            ticks: { font: { size: 9 } },
            ...yOpts,
          },
        },
      },
    });
  };

  const domT = trimSeries(domVals);
  const campT = trimSeries(campVals);
  const padT = trimSeries(padVals);
  const istT = trimSeries(istVals);
  const prtT = trimSeries(partooVals);

  INDIC.charts.dom = mkChart(
    "indic-chart-dom",
    "DOM Moy/Jr",
    domT.trimVals,
    domT.trimLabels,
    "#f87171",
    "rgba(248,113,113,0.25)",
    (v) => "DOM: " + indicFmt(v, 1) + " j",
  );
  INDIC.charts.camp = mkChart(
    "indic-chart-camp",
    "Campagnes",
    campT.trimVals,
    campT.trimLabels,
    "#38bdf8",
    "rgba(56,189,248,0.25)",
    (v) => "Campagnes: " + indicFmt(v, 0),
  );
  INDIC.charts.pad = mkChart(
    "indic-chart-pad",
    "NBRE PAD",
    padT.trimVals,
    padT.trimLabels,
    "#a78bfa",
    "rgba(167,139,250,0.25)",
    (v) => "PAD: " + indicFmt(v, 0),
  );
  INDIC.charts.ist = mkChart(
    "indic-chart-ist",
    "Tests IST",
    istT.trimVals,
    istT.trimLabels,
    "#fbbf24",
    "rgba(251,191,36,0.25)",
    (v) => "Tests IST: " + indicFmt(v, 0),
  );
  INDIC.charts.partoo = mkChart(
    "indic-chart-partoo",
    "Partoo",
    prtT.trimVals,
    prtT.trimLabels,
    "#34d399",
    "rgba(52,211,153,0.25)",
    (v) => "Partoo: " + indicFmt(v, 2) + " /5",
    {
      min: 3.5,
      max: 5.5,
      ticks: { font: { size: 9 }, callback: (v) => v.toFixed(1) },
    },
  );
}

function indicBuildTable(rows) {
  const data = rows.filter((r) => r.mois);
  const cols = [
    "JOURS OUVRABLES",
    "TESTS IST",
    "DOM Moy/Jr",
    "CAMPAGNES",
    "NBRE PAD",
    "NBRE PAD/Jr",
    "PARTOO",
  ];
  const thead = document.getElementById("indic-thead");
  const tbody = document.getElementById("indic-tbody");
  const countEl = document.getElementById("indic-table-count");
  if (countEl) countEl.textContent = data.length + " mois";
  thead.innerHTML =
    "<th>Mois</th>" +
    cols
      .map(
        (c) =>
          `<th>${c.replace("DOM Moy/Jr", "DOM MOY/JR").replace("NBRE PAD/Jr", "PAD / JOUR")}</th>`,
      )
      .join("");
  tbody.innerHTML = "";
  [...data].reverse().forEach((r) => {
    const tr = document.createElement("tr");
    tr.innerHTML =
      `<td style="font-family:var(--font);font-weight:600;color:var(--muted);font-size:.75rem">${r.mois.slice(3, 5) + "/" + r.mois.slice(6)}</td>` +
      cols
        .map(
          (c) =>
            `<td>${r[c] != null && !isNaN(r[c]) ? indicFmt(r[c], c === "DOM Moy/Jr" || c === "NBRE PAD/Jr" || c === "PARTOO" ? (c === "PARTOO" ? 2 : 1) : 0) : "—"}</td>`,
        )
        .join("");
    tbody.appendChild(tr);
  });
}

function indicToggleTrend(name) {
  // map 'dom','camp','pad','ist' to chart keys
  INDIC.trendOn[name] = !INDIC.trendOn[name];
  document
    .getElementById("indic-trend-" + name)
    ?.classList.toggle("active", INDIC.trendOn[name]);
  const chart = INDIC.charts[name];
  if (!chart) return;
  chart.data.datasets.forEach((ds) => {
    if (ds.label?.startsWith("MM")) ds.hidden = !INDIC.trendOn[name];
  });
  chart.update();
}

async function indicInit() {
  if (INDIC_DATA) return;
  try {
    const r = await fetch("/data/indicateurs.csv");
    if (!r.ok) throw new Error("indicateurs.csv HTTP " + r.status);
    const text = await r.text();
    INDIC_DATA = parseIndicateursCSV(text);
    const _iDates = INDIC_DATA.filter((r) => r.mois).map((r) => r.mois);
    if (typeof drpInit === "function") drpInit("indic", _iDates);
    indicRenderKPIs(INDIC_DATA);
    indicBuildCharts(INDIC_DATA);
    indicBuildTable(INDIC_DATA);
  } catch (err) {
    console.error("[indicateurs] error:", err);
  }
}

var _indicNav = document.querySelector('[data-page="indicateurs"]');
if (_indicNav) _indicNav.addEventListener("click", () => {
  if (!INDIC_DATA) setTimeout(indicInit, 50);
});
