// Performances (B) — extrait depuis index.html

const PERF = {
  raw: null, // { dates[], labs[], data:{lab:{date:{col:val}}} }
  activeLab: "TOUS",
  charts: {},
  trendOn: {},
};

const PERF_NUM_COLS = [
  "Nb. Demandes",
  "Total facturé",
  "Total B",
  "Nombre HN",
  "Nombre EE",
  "TOTAL AMO",
  "TOTAL AMC",
  "TOTAL Patient",
  "Total HN",
  "Total EE",
  "Total Frais",
];

const PERF_FMT = {
  "Total facturé": (v) => "€ " + fmtP(v, 2),
  "Nb. Demandes": (v) => fmtP(v, 0),
  "Moy. / Demande": (v) => "€ " + fmtP(v, 2),
  "Total B": (v) => fmtP(v, 0),
  "TOTAL AMO": (v) => "€ " + fmtP(v, 2),
  "TOTAL AMC": (v) => "€ " + fmtP(v, 2),
  "TOTAL Patient": (v) => "€ " + fmtP(v, 2),
  "Nombre EE": (v) => fmtP(v, 0),
  "Nombre HN": (v) => fmtP(v, 0),
};
function fmtP(n, d = 0) {
  return isFinite(n)
    ? n.toLocaleString("fr-FR", {
        minimumFractionDigits: d,
        maximumFractionDigits: d,
      })
    : "—";
}

// ── CSV Parser ────────────────────────────────────────────────────────────────
function parseStatCSV(text) {
  // Strip triple-quoted columns
  const cleaned = text.replace(/"""/g, '"');
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim());

  // Parse header
  const header = lines[0]
    .split(";")
    .map((h) => h.replace(/^"|"$/g, "").trim());

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(";");
    if (parts.length < 3) continue;
    const obj = {};
    header.forEach((h, j) => {
      obj[h] = (parts[j] || "").replace(/^"|"$/g, "").trim();
    });
    // Only keep rows with a proper date dd/mm/yyyy
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(obj["RDate"] || "")) continue;
    rows.push(obj);
  }

  // Aggregate by lab then date
  const byLab = {};
  const moyNum = {},
    moyDen = {};

  rows.forEach((r) => {
    const labRaw = r["Laboratoire"] || "";
    const lab = labRaw.replace("Laboratoire :", "").trim();
    if (!lab || lab === "_TEST") return;
    const date = r["RDate"];

    if (!byLab[lab]) byLab[lab] = {};
    if (!byLab[lab][date]) byLab[lab][date] = {};
    if (!moyNum[lab]) moyNum[lab] = {};
    if (!moyDen[lab]) moyDen[lab] = {};
    if (!moyNum[lab][date]) {
      moyNum[lab][date] = 0;
      moyDen[lab][date] = 0;
    }

    PERF_NUM_COLS.forEach((col) => {
      const v = parseFloat((r[col] || "0").replace(",", "."));
      byLab[lab][date][col] =
        (byLab[lab][date][col] || 0) + (isFinite(v) ? v : 0);
    });
    const moy = parseFloat((r["Moy. / Demande"] || "0").replace(",", "."));
    if (isFinite(moy)) {
      moyNum[lab][date] += moy;
      moyDen[lab][date]++;
    }
  });

  // Finalize Moy./Demande per lab/date
  Object.keys(byLab).forEach((lab) => {
    Object.keys(byLab[lab]).forEach((date) => {
      const n = moyDen[lab][date] || 1;
      byLab[lab][date]["Moy. / Demande"] =
        Math.round((moyNum[lab][date] / n) * 100) / 100;
    });
  });

  // Sorted dates
  const allDates = [...new Set(rows.map((r) => r["RDate"]))]
    .filter((d) => /^\d{2}\/\d{2}\/\d{4}$/.test(d))
    .sort((a, b) => {
      const pa = a.split("/"),
        pb = b.split("/");
      return (
        new Date(pa[2], pa[1] - 1, pa[0]) -
        new Date(pb[2], pb[1] - 1, pb[0])
      );
    });

  const labs = Object.keys(byLab).sort();

  // Build TOUS aggregate
  byLab["TOUS"] = {};
  const tousMoy = {},
    tousDen = {};
  allDates.forEach((date) => {
    byLab["TOUS"][date] = {};
    tousMoy[date] = 0;
    tousDen[date] = 0;
    PERF_NUM_COLS.forEach((col) => {
      byLab["TOUS"][date][col] = labs.reduce((sum, lab) => {
        return sum + (byLab[lab]?.[date]?.[col] || 0);
      }, 0);
    });
    labs.forEach((lab) => {
      if (byLab[lab]?.[date]?.["Moy. / Demande"]) {
        tousMoy[date] += byLab[lab][date]["Moy. / Demande"];
        tousDen[date]++;
      }
    });
    byLab["TOUS"][date]["Moy. / Demande"] = tousDen[date]
      ? Math.round((tousMoy[date] / tousDen[date]) * 100) / 100
      : 0;
  });

  return { dates: allDates, labs, data: byLab };
}

// ── Get series for active lab ─────────────────────────────────────────────────
function perfGetSeries(col) {
  const d = PERF.raw.data[PERF.activeLab] || {};
  const _raw = drpFilter(PERF.raw.dates, "perf");
  const dates = perfFilterDates(_raw, PERF.activeLab);
  return dates.map((date) => d[date]?.[col] ?? null);
}

// ── Label format dd/mm → "02 Fév" ──────────────────────────────────────────
function perfDateLabel(d) {
  const MN = [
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
  const p = d.split("/");
  return p[0] + " " + MN[+p[1]];
}

// ── KPI computation ──────────────────────────────────────────────────────────
function perfComputeKPIs() {
  const _rawC = drpFilter(PERF.raw.dates, "perf");
  const _dates = perfFilterDates(_rawC, PERF.activeLab);
  const d = PERF.raw.data[PERF.activeLab] || {};
  const vals = (date) => d[date] || {};

  let totFacture = 0,
    totDemandes = 0,
    totB = 0,
    totAMO = 0,
    totAMC = 0,
    totPatient = 0,
    totEE = 0,
    totHN = 0;
  let moySum = 0,
    moyN = 0;
  _dates.forEach((date) => {
    const v = vals(date);
    totFacture += v["Total facturé"] || 0;
    totDemandes += v["Nb. Demandes"] || 0;
    totB += v["Total B"] || 0;
    totAMO += v["TOTAL AMO"] || 0;
    totAMC += v["TOTAL AMC"] || 0;
    totPatient += v["TOTAL Patient"] || 0;
    totEE += v["Nombre EE"] || 0;
    totHN += v["Nombre HN"] || 0;
    if (v["Moy. / Demande"]) {
      moySum += v["Moy. / Demande"];
      moyN++;
    }
  });
  return {
    totFacture,
    totDemandes,
    totB,
    totAMO,
    totAMC,
    totPatient,
    totEE,
    totHN,
    moyMoy: moyN ? moySum / moyN : 0,
  };
}

// ── Tooltip defaults ─────────────────────────────────────────────────────────
const PTT = {
  backgroundColor: "rgba(5,6,18,0.96)",
  borderColor: "rgba(255,255,255,0.1)",
  borderWidth: 1,
  padding: 12,
  titleFont: { size: 11, weight: "600" },
  bodyFont: { size: 12, family: "'DM Mono'" },
};

// ── Linear regression ────────────────────────────────────────────────────────
function perfLinReg(arr) {
  const data = arr
    .map((v, i) => ({ x: i, y: v }))
    .filter((p) => p.y != null);
  if (data.length < 2) return arr.map(() => null);
  const n = data.length;
  let sx = 0,
    sy = 0,
    sxy = 0,
    sx2 = 0;
  data.forEach(({ x, y }) => {
    sx += x;
    sy += y;
    sxy += x * y;
    sx2 += x * x;
  });
  const m = (n * sxy - sx * sy) / (n * sx2 - sx * sx),
    b = (sy - m * sx) / n;
  return arr.map((_, i) => parseFloat((m * i + b).toFixed(3)));
}

const TREND_S = {
  borderWidth: 2,
  borderDash: [7, 4],
  pointRadius: 0,
  tension: 0,
  fill: false,
  order: 0,
};

// ── Destroy & recreate a chart ───────────────────────────────────────────────
function perfMakeGrad(ctx, c1, c2, h = 210) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  return g;
}

// ── Build all charts ─────────────────────────────────────────────────────────
function perfBuildCharts() {
  // Apply date range filter THEN activity filter (no sundays/holidays)
  const _rawDates = drpFilter(PERF.raw.dates, "perf");
  const allDates = perfFilterDates(_rawDates, PERF.activeLab);
  const allLabels = allDates.map(perfDateLabel);

  // Raw series
  const rawFacture = perfGetSeries("Total facturé");
  const rawDemandes = perfGetSeries("Nb. Demandes");
  const rawMoy = perfGetSeries("Moy. / Demande");
  const rawAmo = perfGetSeries("TOTAL AMO");
  const rawAmc = perfGetSeries("TOTAL AMC");
  const rawPatient = perfGetSeries("TOTAL Patient");
  const rawB = perfGetSeries("Total B");
  const rawEE = perfGetSeries("Nombre EE");

  // Aggregate according to current mode
  const agg = PERF_AGG_MODE;
  const { labels, values: factureData } = aggregateSeries(
    allDates,
    rawFacture,
    agg,
  );
  const { values: demandesData } = aggregateSeries(
    allDates,
    rawDemandes,
    agg,
  );
  const { values: moyData } = aggregateAvg(allDates, rawMoy, agg);
  const { values: amoData } = aggregateSeries(allDates, rawAmo, agg);
  const { values: amcData } = aggregateSeries(allDates, rawAmc, agg);
  const { values: patientData } = aggregateSeries(
    allDates,
    rawPatient,
    agg,
  );
  const { values: bData } = aggregateSeries(allDates, rawB, agg);
  const { values: eeData } = aggregateSeries(allDates, rawEE, agg);

  // Moving average window: 7 in day mode, 4 in week, 3 in month
  const maWin = agg === "day" ? 7 : agg === "week" ? 4 : 3;
  const maFacture = movingAverage(factureData, maWin);
  const maDemandes = movingAverage(demandesData, maWin);
  const maMoy = movingAverage(moyData, maWin);
  const maAmo = movingAverage(amoData, maWin);
  const maAmc = movingAverage(amcData, maWin);
  const maPatient = movingAverage(patientData, maWin);

  // Update subtitle
  const subEl = document.getElementById("perf-chart-sub");
  if (subEl)
    subEl.textContent =
      agg === "day"
        ? "Évolution journalière"
        : agg === "week"
          ? "Agrégé par semaine"
          : "Agrégé par mois";

  // Destroy old
  Object.values(PERF.charts).forEach((c) => {
    try {
      c.destroy();
    } catch (e) {}
  });
  PERF.charts = {};
  PERF.trendOn = { main: true, moy: true, repartition: true, b: false };

  // ── Chart MAIN (CA + Demandes) ──
  const cm = document.getElementById("perf-chart-main").getContext("2d");
  PERF.charts.main = new Chart(cm, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Total Facturé (€)",
          data: factureData,
          borderColor: "#6c8fff",
          backgroundColor: perfMakeGrad(
            cm,
            "rgba(108,143,255,0.28)",
            "rgba(108,143,255,0.01)",
          ),
          fill: true,
          tension: 0.3,
          borderWidth: 1.5,
          pointRadius: agg === "day" ? 0 : 3,
          pointHoverRadius: 5,
          yAxisID: "y",
          order: 2,
        },
        {
          label: "Nb. Demandes",
          data: demandesData,
          borderColor: "#8fb832",
          backgroundColor: perfMakeGrad(
            cm,
            "rgba(143,184,50,0.20)",
            "rgba(143,184,50,0.01)",
          ),
          fill: true,
          tension: 0.3,
          borderWidth: 1.5,
          pointRadius: agg === "day" ? 0 : 3,
          pointHoverRadius: 5,
          yAxisID: "y2",
          order: 2,
          hidden: true,
        },
        {
          label: "MM CA",
          data: maFacture,
          borderColor: "rgba(255,200,80,0.9)",
          backgroundColor: "transparent",
          fill: false,
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 0,
          yAxisID: "y",
          order: 1,
          borderDash: agg === "day" ? [] : [4, 3],
        },
        {
          label: "MM Demandes",
          data: maDemandes,
          borderColor: "rgba(255,200,80,0.9)",
          backgroundColor: "transparent",
          fill: false,
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 0,
          yAxisID: "y2",
          order: 1,
          hidden: true,
          borderDash: agg === "day" ? [] : [4, 3],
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
            label: (ctx) => {
              if (ctx.dataset.label?.startsWith("Total Facturé"))
                return "CA: € " + fmtP(ctx.parsed.y, 2);
              if (ctx.dataset.label?.startsWith("Nb."))
                return "Demandes: " + fmtP(ctx.parsed.y, 0);
              if (ctx.dataset.label?.startsWith("MM CA"))
                return "Moy. mobile CA: € " + fmtP(ctx.parsed.y, 2);
              return null;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 10, font: { size: 10 } },
        },
        y: {
          position: "left",
          grid: { color: "rgba(255,255,255,0.04)" },
          ticks: { font: { size: 10 } },
        },
        y2: {
          position: "right",
          display: false,
          grid: { display: false },
        },
      },
    },
  });

  // ── Chart MOY (Panier moyen) ──
  const cmoy = document.getElementById("perf-chart-moy").getContext("2d");
  PERF.charts.moy = new Chart(cmoy, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Moy./Demande",
          data: moyData,
          borderColor: "#34d399",
          backgroundColor: perfMakeGrad(
            cmoy,
            "rgba(52,211,153,0.25)",
            "rgba(52,211,153,0.01)",
          ),
          fill: true,
          tension: 0.3,
          borderWidth: 1.5,
          pointRadius: agg === "day" ? 0 : 3,
          pointHoverRadius: 5,
          order: 2,
        },
        {
          label: "MM Panier",
          data: maMoy,
          borderColor: "rgba(255,200,80,0.9)",
          backgroundColor: "transparent",
          fill: false,
          tension: 0.4,
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 0,
          order: 1,
          borderDash: agg === "day" ? [] : [4, 3],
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
            label: (ctx) => {
              if (ctx.dataset.label === "Moy./Demande")
                return "€ " + fmtP(ctx.parsed.y, 2);
              if (ctx.dataset.label === "MM Panier")
                return "Moy. mobile: € " + fmtP(ctx.parsed.y, 2);
              return null;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 8, font: { size: 10 } },
        },
        y: {
          grid: { color: "rgba(255,255,255,0.04)" },
          ticks: {
            font: { size: 10 },
            callback: (v) => "€" + fmtP(v, 0),
          },
        },
      },
    },
  });

  // ── Chart RÉPARTITION (AMO + AMC + Patient) ──
  const crep = document
    .getElementById("perf-chart-repartition")
    .getContext("2d");
  PERF.charts.repartition = new Chart(crep, {
    type: agg === "day" ? "bar" : "line",
    data: {
      labels,
      datasets: [
        {
          label: "AMO",
          data: amoData,
          borderColor: "#6c8fff",
          backgroundColor:
            agg === "day" ? "rgba(108,143,255,0.55)" : "transparent",
          fill: false,
          tension: 0.3,
          borderWidth: 1.5,
          pointRadius: agg === "day" ? 0 : 3,
          borderRadius: 2,
          stack: agg === "day" ? "r" : undefined,
          order: 2,
        },
        {
          label: "AMC",
          data: amcData,
          borderColor: "#a78bfa",
          backgroundColor:
            agg === "day" ? "rgba(167,139,250,0.55)" : "transparent",
          fill: false,
          tension: 0.3,
          borderWidth: 1.5,
          pointRadius: agg === "day" ? 0 : 3,
          borderRadius: 2,
          stack: agg === "day" ? "r" : undefined,
          order: 2,
        },
        {
          label: "Patient",
          data: patientData,
          borderColor: "#34d399",
          backgroundColor:
            agg === "day" ? "rgba(52,211,153,0.55)" : "transparent",
          fill: false,
          tension: 0.3,
          borderWidth: 1.5,
          pointRadius: agg === "day" ? 0 : 3,
          borderRadius: 2,
          stack: agg === "day" ? "r" : undefined,
          order: 2,
        },
        {
          label: "MM AMO",
          data: maAmo,
          borderColor: "rgba(108,143,255,0.5)",
          backgroundColor: "transparent",
          fill: false,
          tension: 0.4,
          borderWidth: 1.5,
          pointRadius: 0,
          borderDash: [4, 3],
          order: 1,
          hidden: agg === "day",
        },
        {
          label: "MM AMC",
          data: maAmc,
          borderColor: "rgba(167,139,250,0.5)",
          backgroundColor: "transparent",
          fill: false,
          tension: 0.4,
          borderWidth: 1.5,
          pointRadius: 0,
          borderDash: [4, 3],
          order: 1,
          hidden: agg === "day",
        },
        {
          label: "MM Patient",
          data: maPatient,
          borderColor: "rgba(52,211,153,0.5)",
          backgroundColor: "transparent",
          fill: false,
          tension: 0.4,
          borderWidth: 1.5,
          pointRadius: 0,
          borderDash: [4, 3],
          order: 1,
          hidden: agg === "day",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          display: true,
          labels: {
            color: "rgba(232,234,240,0.6)",
            font: { size: 10 },
            boxWidth: 10,
            usePointStyle: true,
            filter: (item) => !item.text.startsWith("MM"),
          },
        },
        tooltip: {
          ...PTT,
          callbacks: {
            label: (ctx) => {
              if (ctx.dataset.label?.startsWith("MM")) return null;
              return ctx.dataset.label + ": € " + fmtP(ctx.parsed.y, 2);
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 8, font: { size: 10 } },
        },
        y: {
          grid: { color: "rgba(255,255,255,0.04)" },
          stacked: agg === "day",
          ticks: { font: { size: 10 } },
        },
      },
    },
  });

  // ── Chart TOTAL B + EE ──
  const cb = document.getElementById("perf-chart-b").getContext("2d");
  PERF.charts.b = new Chart(cb, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Total B",
          data: bData,
          borderColor: "#fbbf24",
          backgroundColor: perfMakeGrad(
            cb,
            "rgba(251,191,36,0.20)",
            "rgba(251,191,36,0.01)",
            155,
          ),
          fill: true,
          tension: 0.3,
          borderWidth: 1.5,
          pointRadius: agg === "day" ? 0 : 3,
          pointHoverRadius: 4,
          yAxisID: "y",
          order: 1,
        },
        {
          label: "Nbre EE",
          data: eeData,
          borderColor: "#a78bfa",
          backgroundColor: "transparent",
          borderDash: [4, 3],
          tension: 0.3,
          borderWidth: 1.5,
          pointRadius: agg === "day" ? 0 : 3,
          pointHoverRadius: 4,
          yAxisID: "y2",
          order: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          display: true,
          labels: {
            color: "rgba(232,234,240,0.6)",
            font: { size: 10 },
            boxWidth: 10,
            usePointStyle: true,
          },
        },
        tooltip: { ...PTT },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 8, font: { size: 10 } },
        },
        y: {
          position: "left",
          grid: { color: "rgba(255,255,255,0.04)" },
          ticks: { font: { size: 10 } },
        },
        y2: {
          position: "right",
          display: true,
          grid: { display: false },
          ticks: { font: { size: 10 } },
        },
      },
    },
  });
}

function setPerfAgg(mode) {
  PERF_AGG_MODE = mode;
  // Update button states
  ["day", "week", "month"].forEach((m) => {
    const el = document.getElementById("agg-" + m);
    if (el) el.classList.toggle("active", m === mode);
  });
  // Rebuild charts with new aggregation
  perfBuildCharts();
  // Set MA trend buttons active by default
  ["main", "moy", "repartition"].forEach((n) => {
    document.getElementById("perf-trend-" + n)?.classList.add("active");
  });
}

// ── Trend toggle ─────────────────────────────────────────────────────────────
function perfToggleTrend(name) {
  PERF.trendOn[name] = !PERF.trendOn[name];
  document
    .getElementById("perf-trend-" + name)
    ?.classList.toggle("active", PERF.trendOn[name]);
  const chart = PERF.charts[name];
  if (!chart) return;
  if (PERF.trendOn[name]) {
    if (name === "main") {
      chart.data.datasets.push({
        label: "Tendance CA",
        ...TREND_S,
        data: perfLinReg(perfGetSeries("Total facturé")),
        borderColor: "rgba(255,200,60,0.9)",
        yAxisID: "y",
      });
      chart.data.datasets.push({
        label: "Tendance Dem.",
        ...TREND_S,
        data: perfLinReg(perfGetSeries("Nb. Demandes")),
        borderColor: "rgba(255,140,60,0.7)",
        yAxisID: "y2",
      });
    } else if (name === "moy") {
      chart.data.datasets.push({
        label: "Tendance",
        ...TREND_S,
        data: perfLinReg(perfGetSeries("Moy. / Demande")),
        borderColor: "rgba(255,200,60,0.9)",
      });
    } else if (name === "b") {
      chart.data.datasets.push({
        label: "Tendance B",
        ...TREND_S,
        data: perfLinReg(perfGetSeries("Total B")),
        borderColor: "rgba(255,200,60,0.9)",
        yAxisID: "y",
      });
    } else if (name === "repartition") {
      chart.data.datasets.push({
        label: "Tendance Facturé",
        ...TREND_S,
        type: "line",
        data: perfLinReg(perfGetSeries("Total facturé")),
        borderColor: "rgba(255,200,60,0.9)",
      });
    }
  } else {
    chart.data.datasets = chart.data.datasets.filter(
      (d) => !d.label?.startsWith("Tendance"),
    );
  }
  chart.update();
}

// ── Tab switcher main chart ──────────────────────────────────────────────────
function perfSwitchTab(btn, mode) {
  btn
    .closest(".chart-tabs")
    .querySelectorAll(".chart-tab")
    .forEach((t) => t.classList.remove("active"));
  btn.classList.add("active");
  const ds = PERF.charts.main?.data.datasets;
  if (!ds) return;
  const fa = ds.find((d) => d.label === "Total Facturé (€)");
  const de = ds.find((d) => d.label === "Nb. Demandes");
  const mma = ds.find((d) => d.label === "MM CA");
  const mmd = ds.find((d) => d.label === "MM Demandes");
  const trendVisible = PERF.trendOn?.main;
  if (fa) fa.hidden = mode === "demandes";
  if (de) de.hidden = mode === "facture";
  if (mma) mma.hidden = mode === "demandes" || !trendVisible;
  if (mmd) mmd.hidden = mode === "facture" || !trendVisible;
  PERF.charts.main.options.scales.y2.display =
    mode === "demandes" || mode === "both";
  PERF.charts.main.update();
}

// ── Render KPIs ───────────────────────────────────────────────────────────────
function perfRenderKPIs() {
  const k = perfComputeKPIs();
  const dates = PERF.raw.dates;
  const n = dates.length;

  // Period label
  const d0 = dates[0],
    d1 = dates[n - 1];
  document.getElementById("perf-table-title").textContent =
    "Détail journalier — " +
    (PERF.activeLab === "TOUS" ? "Réseau complet" : PERF.activeLab);
  document.getElementById("perf-table-count").textContent =
    fmtP(n) + " jours · " + (PERF.activeLab === "TOUS" ? "Tous labos" : PERF.activeLab);

  // KPI cards
  document.getElementById("pk-facture").textContent =
    "€ " + fmtP(k.totFacture, 2);
  document.getElementById("pk-demandes").textContent = fmtP(
    k.totDemandes,
    0,
  );
  document.getElementById("pk-moy").textContent =
    "€ " + fmtP(k.moyMoy, 2);
  document.getElementById("pk-totalb").textContent = fmtP(k.totB, 0);
  document.getElementById("pk-amo").textContent =
    "€ " + fmtP(k.totAMO, 2);
  document.getElementById("pk-amc").textContent =
    "€ " + fmtP(k.totAMC, 2);
  document.getElementById("pk-patient").textContent =
    "€ " + fmtP(k.totPatient, 2);
  document.getElementById("pk-ee").textContent = fmtP(k.totEE, 0);
  document.getElementById("pk-hn").textContent = fmtP(k.totHN, 0);

  // Progress bars (relative to max across all labs)
  const allLabs = ["TOUS", ...PERF.raw.labs];
  const maxFact = Math.max(
    ...allLabs.map((l) =>
      PERF.raw.dates.reduce(
        (s, d) => s + (PERF.raw.data[l]?.[d]?.["Total facturé"] || 0),
        0,
      ),
    ),
  );
  const maxDem = Math.max(
    ...allLabs.map((l) =>
      PERF.raw.dates.reduce(
        (s, d) => s + (PERF.raw.data[l]?.[d]?.["Nb. Demandes"] || 0),
        0,
      ),
    ),
  );
  document.getElementById("pkb-facture").style.width = maxFact
    ? ((k.totFacture / maxFact) * 100).toFixed(1) + "%"
    : "0%";
  document.getElementById("pkb-demandes").style.width = maxDem
    ? ((k.totDemandes / maxDem) * 100).toFixed(1) + "%"
    : "0%";
  document.getElementById("pkb-moy").style.width =
    ((k.moyMoy / 65) * 100).toFixed(1) + "%";

  // sub text
  document.getElementById("pkc-facture").innerHTML =
    '<span class="vs">' + n + " jours · " + PERF.activeLab + "</span>";
  document.getElementById("pkc-demandes").innerHTML =
    '<span class="vs">' + n + " jours · " + PERF.activeLab + "</span>";
  document.getElementById("pkc-moy").innerHTML =
    '<span class="vs">Moy. journalière</span>';
}

// ── Render table ─────────────────────────────────────────────────────────────
function perfRenderTable() {
  const tbody = document.getElementById("perf-tbody");
  tbody.innerHTML = "";
  const d = PERF.raw.data[PERF.activeLab] || {};
  [...PERF.raw.dates].reverse().forEach((date, i) => {
    const v = d[date] || {};
    const tr = document.createElement("tr");
    if (i === 0) tr.classList.add("latest");
    [
      date,
      fmtP(v["Nb. Demandes"] || 0, 0),
      "€ " + fmtP(v["Total facturé"] || 0, 2),
      "€ " + fmtP(v["Moy. / Demande"] || 0, 2),
      fmtP(v["Total B"] || 0, 0),
      "€ " + fmtP(v["TOTAL AMO"] || 0, 2),
      "€ " + fmtP(v["TOTAL AMC"] || 0, 2),
      "€ " + fmtP(v["TOTAL Patient"] || 0, 2),
      fmtP(v["Nombre HN"] || 0, 0),
      fmtP(v["Nombre EE"] || 0, 0),
    ].forEach((val, j) => {
      const td = document.createElement("td");
      td.textContent = val;
      if (j === 0)
        td.style.cssText =
          "font-family:var(--font);font-weight:600;color:var(--muted);font-size:.75rem";
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
}

// ── Build labo nav ────────────────────────────────────────────────────────────
function perfBuildLaboNav() {
  const nav = document.getElementById("perf-labo-nav");
  const labs = ["TOUS", ...PERF.raw.labs];
  // Keep label
  const label = nav.querySelector("span");
  nav.innerHTML = "";
  nav.appendChild(label);
  labs.forEach((lab) => {
    const btn = document.createElement("button");
    btn.className =
      "perf-labo-btn" + (lab === PERF.activeLab ? " active" : "");
    btn.textContent = lab === "TOUS" ? "🌐 Tous" : lab;
    btn.onclick = () => perfSelectLab(lab);
    nav.appendChild(btn);
  });
}

// ── Select labo & refresh ─────────────────────────────────────────────────────
function perfSelectLab(lab) {
  PERF.activeLab = lab;
  // Update nav
  document.querySelectorAll(".perf-labo-btn").forEach((b) => {
    b.classList.toggle(
      "active",
      b.textContent.replace("🌐 ", "") === (lab === "TOUS" ? "Tous" : lab),
    );
  });
  // Update title
  document.getElementById("perf-title").textContent =
    "Performances — " + (lab === "TOUS" ? "Réseau complet" : lab);
  document.getElementById("perf-sub").textContent =
    PERF.raw.dates.length +
    " jours · " +
    PERF.raw.labs.length +
    " laboratoires";

  // Reset trend buttons
  PERF.trendOn = {};
  ["main", "moy", "repartition", "b"].forEach((n) => {
    document
      .getElementById("perf-trend-" + n)
      ?.classList.remove("active");
  });

  perfRenderKPIs();
  perfBuildCharts();
  perfRenderTable();
}

// ── Initialisation Performances ───────────────────────────────────────────────
async function perfInit() {
  document.getElementById("perf-status").textContent = "Chargement…";
  try {
    const r = await fetch("/data/stat.csv");
    if (!r.ok) throw new Error("stat.csv HTTP " + r.status);
    const text = await r.text();
    PERF.raw = parseStatCSV(text);
    if (!PERF.raw.dates.length)
      throw new Error("Aucune ligne valide dans stat.csv");

    document.getElementById("perf-status").innerHTML =
      '<span style="width:6px;height:6px;border-radius:50%;background:#8fb832;animation:blink 1.5s infinite;display:inline-block;margin-right:4px"></span>' +
      PERF.raw.dates.length +
      " jours · " +
      PERF.raw.labs.length +
      " labos";

    perfBuildLaboNav();
    // drpInit est défini dans le script principal
    if (typeof drpInit === "function") drpInit("perf", PERF.raw.dates);
    perfSelectLab("TOUS");
  } catch (err) {
    document.getElementById("perf-status").textContent = "⚠ stat.csv";
    document.getElementById("perf-status").style.cssText =
      "background:rgba(248,113,113,.1);border-color:rgba(248,113,113,.3);color:#f87171";
    const errDiv = document.createElement("div");
    errDiv.className = "perf-error";
    errDiv.innerHTML = `<div class="perf-error-icon">⚠️</div><h3>Impossible de charger stat.csv</h3>
<p>${err.message}<br><br>Placez <strong>stat.csv</strong> dans le même dossier et lancez via le serveur local.</p>`;
    const laboNav = document.getElementById("perf-labo-nav");
    if (laboNav) laboNav.after(errDiv);
    document.getElementById("perf-kpi-grid").style.display = "none";
    document
      .querySelectorAll(
        "#page-performances .sec-grid,#page-performances .charts-grid,#page-performances .charts-row,#page-performances .table-card",
      )
      .forEach((el) => (el.style.display = "none"));
  }
}

// Trigger when user clicks on Performances nav item
var _perfNav = document.querySelector('[data-page="performances"]');
if (_perfNav) _perfNav.addEventListener("click", () => {
  if (!PERF.raw) setTimeout(perfInit, 50);
});

