// Suivi Charges (C) - extrait depuis index.html


// ══════════════════════════════════════════════════════════════════════════════
// SUIVI CHARGES
// ══════════════════════════════════════════════════════════════════════════════
// Charges data loaded via fetch — see chargesInit()

const CH = {
  charts: {},
  trendOn: {},
  activePoste: "Consommables",
};

const CH_COLORS = [
  "#6c8fff",
  "#8fb832",
  "#34d399",
  "#fbbf24",
  "#f87171",
  "#a78bfa",
  "#38bdf8",
  "#fb923c",
  "#e879f9",
  "#4ade80",
  "#facc15",
  "#60a5fa",
];

// CH_ANNEES and CH_POSTES are dynamic getters — data loaded via fetch
const getCHAnnees = () => CHARGES_DATA_LIVE.annees;
const getCHPostes = () =>
  CHARGES_DATA_LIVE.postes.filter(
    (p) => p && !["Dossiers", "Impayés totaux"].includes(p),
  );

function chGetSeries(poste) {
  return getCHAnnees().map((y) => {
    const v = CHARGES_DATA_LIVE.data[y]?.[poste];
    return v != null && !isNaN(v) ? v : NaN;
  });
}

function chFmt(v, decimals = 0) {
  if (v == null || !isFinite(v)) return "—";
  return v.toLocaleString("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function chDelta(a, b) {
  if (!a || !b) return null;
  return ((b - a) / a) * 100;
}

// ── KPI cards ──────────────────────────────────────────────────────────────
function chRenderKPIs() {
  const annees = getCHAnnees();
  const lastY = annees[annees.length - 1];
  const prevY = annees[annees.length - 2];
  const y2023 = CHARGES_DATA_LIVE.data[lastY] || {};
  const y2022 = CHARGES_DATA_LIVE.data[prevY] || {};

  // Update KPI card labels dynamically
  document
    .querySelectorAll("#ch-kpi-grid .kpi-label")
    .forEach((el, i) => {
      const labels = [
        "Total Charges " + lastY,
        "Consommables " + lastY,
        "Loyers " + lastY,
        "Coûts Réactifs " + lastY,
      ];
      if (labels[i]) el.textContent = labels[i];
    });
  document
    .querySelectorAll("#page-charges .kpi-change .vs")
    .forEach((el) => {
      el.textContent = "vs " + prevY;
    });
  // Update page subtitle
  const sub = document.querySelector("#page-charges .page-sub");
  if (sub)
    sub.textContent =
      "Évolution annuelle " +
      annees[0] +
      "–" +
      lastY +
      " · " +
      getCHPostes().length +
      " postes";

  // Total charges latest year = sum of all postes except Dossiers
  const total2023 = Object.entries(y2023)
    .filter(([k]) => !["Dossiers", "Impayés totaux"].includes(k))
    .reduce((s, [, v]) => s + (v || 0), 0);
  const total2022 = Object.entries(y2022)
    .filter(([k]) => !["Dossiers", "Impayés totaux"].includes(k))
    .reduce((s, [, v]) => s + (v || 0), 0);

  const setKPI = (valId, barId, deltaId, val, prevVal, barMax) => {
    document.getElementById(valId).textContent = "€ " + chFmt(val, 0);
    const bar = document.getElementById(barId);
    if (bar)
      bar.style.width = barMax
        ? Math.min((val / barMax) * 100, 100).toFixed(1) + "%"
        : "0%";
    const d = chDelta(prevVal, val);
    const el = document.getElementById(deltaId);
    if (el && d !== null) {
      const up = d >= 0;
      el.innerHTML = `<span class="${up ? "ch-up" : "ch-down"}">${up ? "▲" : "▼"} ${Math.abs(d).toFixed(1).replace(".", ",")} %</span><span class="vs">vs année préc.</span>`;
    }
  };

  setKPI(
    "ch-total-2023",
    "ch-bar-total",
    "ch-delta-total",
    total2023,
    total2022,
    total2023 * 1.2,
  );
  setKPI(
    "ch-conso-2023",
    "ch-bar-conso",
    "ch-delta-conso",
    y2023["Consommables"] || 0,
    y2022["Consommables"] || 0,
    total2023 * 0.6,
  );
  setKPI(
    "ch-loyers-2023",
    "ch-bar-loyers",
    "ch-delta-loyers",
    y2023["Loyers"] || 0,
    y2022["Loyers"] || 0,
    total2023 * 0.25,
  );
  setKPI(
    "ch-reactifs-2023",
    "ch-bar-reactifs",
    "ch-delta-reactifs",
    y2023["Coûts Réactifs"] || 0,
    y2022["Coûts Réactifs"] || 0,
    total2023 * 0.25,
  );
}

// ── Trend helper ──────────────────────────────────────────────────────────
function chLinReg(arr) {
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
  return arr.map((_, i) => parseFloat((m * i + b).toFixed(2)));
}

const CH_TREND_STYLE = {
  borderWidth: 2,
  borderDash: [7, 4],
  pointRadius: 0,
  tension: 0,
  fill: false,
  order: 0,
};

function chToggleTrend(name) {
  CH.trendOn[name] = !CH.trendOn[name];
  document
    .getElementById("ch-trend-" + name)
    ?.classList.toggle("active", CH.trendOn[name]);
  const chart = CH.charts[name];
  if (!chart) return;
  if (CH.trendOn[name]) {
    if (name === "zoom") {
      chart.data.datasets.push({
        label: "Tendance",
        ...CH_TREND_STYLE,
        data: chLinReg(chGetSeries(CH.activePoste)),
        borderColor: "rgba(255,200,60,0.9)",
      });
    } else {
      // Add trend for first dataset
      const ds0 = chart.data.datasets[0];
      if (ds0)
        chart.data.datasets.push({
          label: "Tendance",
          ...CH_TREND_STYLE,
          data: chLinReg(ds0.data),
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

// ── Chart builders ────────────────────────────────────────────────────────
const CTT = {
  backgroundColor: "rgba(5,6,18,0.96)",
  borderColor: "rgba(255,255,255,0.1)",
  borderWidth: 1,
  padding: 12,
  titleFont: { size: 11, weight: "600" },
  bodyFont: { size: 12, family: "'DM Mono'" },
};

function chMkGrad(ctx, c1, c2, h = 220) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  return g;
}

function chBuildOverview() {
  // Top 8 postes by 2023 value (exclude Consommables which dwarfs others — keep as option)
  const _ann = getCHAnnees();
  const _ly = _ann[_ann.length - 1];
  const y2023 = CHARGES_DATA_LIVE.data[_ly] || {};
  const ranked = getCHPostes()
    .filter((p) => y2023[p] != null)
    .sort((a, b) => (y2023[b] || 0) - (y2023[a] || 0))
    .slice(0, 8);

  if (CH.charts.overview) CH.charts.overview.destroy();
  const _el_ch_chart_overview =
    document.getElementById("ch-chart-overview");
  if (!_el_ch_chart_overview) return;
  const ctx = _el_ch_chart_overview.getContext("2d");
  CH.charts.overview = new Chart(ctx, {
    type: "line",
    data: {
      labels: getCHAnnees(),
      datasets: ranked.map((poste, i) => ({
        label: poste,
        data: chGetSeries(poste),
        borderColor: CH_COLORS[i % CH_COLORS.length],
        backgroundColor: "transparent",
        tension: 0.35,
        borderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 6,
      })),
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
        tooltip: {
          ...CTT,
          callbacks: {
            label: (ctx) =>
              ctx.dataset.label + ": € " + chFmt(ctx.parsed.y, 0),
          },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
        y: {
          grid: { color: "rgba(255,255,255,0.04)" },
          ticks: {
            font: { size: 10 },
            callback: (v) => "€" + chFmt(v, 0),
          },
        },
      },
    },
  });
}

function chBuildPie() {
  const _annees = getCHAnnees();
  const _lastY = _annees[_annees.length - 1];
  const y2023 = CHARGES_DATA_LIVE.data[_lastY] || {};
  // Update pie chart title
  const _pieTitleEl = document.getElementById("ch-pie-title");
  if (_pieTitleEl) _pieTitleEl.textContent = "Répartition " + _lastY;

  // Top 10 by value
  const ranked = getCHPostes()
    .filter((p) => y2023[p] != null && y2023[p] > 0)
    .sort((a, b) => (y2023[b] || 0) - (y2023[a] || 0))
    .slice(0, 10);

  if (CH.charts.pie) CH.charts.pie.destroy();
  const ctx = document.getElementById("ch-chart-pie").getContext("2d");
  CH.charts.pie = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ranked,
      datasets: [
        {
          data: ranked.map((p) => y2023[p] || 0),
          backgroundColor: ranked.map((_, i) => {
            const hex = CH_COLORS[i % CH_COLORS.length];
            const r = parseInt(hex.slice(1, 3), 16),
              g = parseInt(hex.slice(3, 5), 16),
              b = parseInt(hex.slice(5, 7), 16);
            return `rgba(${r},${g},${b},0.75)`;
          }),
          borderColor: "rgba(255,255,255,0.08)",
          borderWidth: 1,
          hoverOffset: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: "right",
          labels: {
            color: "rgba(232,234,240,0.55)",
            font: { size: 9 },
            boxWidth: 10,
            padding: 6,
          },
        },
        tooltip: {
          ...CTT,
          callbacks: {
            label: (ctx) => ctx.label + ": € " + chFmt(ctx.parsed, 0),
          },
        },
      },
      cutout: "60%",
    },
  });
}

let CH_ZOOM_VIEW = "abs";

function chZoomSetView(mode) {
  CH_ZOOM_VIEW = mode;
  document
    .getElementById("ch-zoom-abs-btn")
    ?.classList.toggle("active", mode === "abs");
  document
    .getElementById("ch-zoom-delta-btn")
    ?.classList.toggle("active", mode === "delta");
  // Trend only makes sense in abs mode
  const trendBtn = document.getElementById("ch-trend-zoom");
  if (trendBtn) {
    trendBtn.style.opacity = mode === "delta" ? "0.3" : "1";
    trendBtn.style.pointerEvents = mode === "delta" ? "none" : "";
  }
  if (CH.activePoste) chBuildZoom(CH.activePoste);
}

function chBuildZoom(poste) {
  CH.activePoste = poste;
  document.getElementById("ch-zoom-title").textContent =
    "Zoom — " + poste;
  document.getElementById("ch-poste-select").value = poste;

  // Reset trend
  CH.trendOn.zoom = false;
  document.getElementById("ch-trend-zoom")?.classList.remove("active");

  // Highlight table row
  document.querySelectorAll(".ch-poste-row").forEach((r) => {
    r.classList.toggle("selected", r.dataset.poste === poste);
  });

  const absData = chGetSeries(poste);
  const annees = getCHAnnees();

  // Compute delta series
  const deltaData = absData.map((v, i) => {
    if (i === 0 || v == null) return null;
    const prev = absData[i - 1];
    if (prev == null || prev === 0) return null;
    return Math.round(((v - prev) / prev) * 1000) / 10;
  });

  const isAbs = CH_ZOOM_VIEW === "abs";
  const dispData = isAbs ? absData : deltaData;

  if (CH.charts.zoom) CH.charts.zoom.destroy();
  const ctx = document.getElementById("ch-chart-zoom").getContext("2d");
  const color =
    CH_COLORS[getCHPostes().indexOf(poste) % CH_COLORS.length] ||
    "#6c8fff";
  const hex = color.replace("#", "");
  const cr = parseInt(hex.slice(0, 2), 16),
    cg = parseInt(hex.slice(2, 4), 16),
    cb = parseInt(hex.slice(4, 6), 16);

  if (isAbs) {
    // ── Absolute mode: line + gradient fill ───────────────────────────────
    const grad = chMkGrad(
      ctx,
      `rgba(${cr},${cg},${cb},0.25)`,
      "rgba(0,0,0,0.01)",
      190,
    );
    CH.charts.zoom = new Chart(ctx, {
      type: "line",
      data: {
        labels: annees,
        datasets: [
          {
            label: poste,
            data: dispData,
            borderColor: color,
            backgroundColor: grad,
            fill: true,
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 5,
            pointHoverRadius: 7,
            pointBackgroundColor: color,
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
            ...CTT,
            callbacks: { label: (c) => "€ " + chFmt(c.parsed.y, 0) },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 11 }, color: "rgba(232,234,240,0.6)" },
          },
          y: {
            grid: { color: "rgba(255,255,255,0.04)" },
            ticks: {
              font: { size: 10 },
              callback: (v) => "€" + chFmt(v, 0),
            },
          },
        },
      },
    });
  } else {
    // ── Delta % mode: bar chart rouge/vert + annotations Δ ────────────────
    const barColors = dispData.map((v) =>
      v == null
        ? "transparent"
        : v > 0
          ? "rgba(248,113,113,0.75)"
          : "rgba(52,211,153,0.7)",
    );
    const barBorder = dispData.map((v) =>
      v == null ? "transparent" : v > 0 ? "#f87171" : "#34d399",
    );

    CH.charts.zoom = new Chart(ctx, {
      type: "bar",
      data: {
        labels: annees,
        datasets: [
          {
            label: poste,
            data: dispData,
            backgroundColor: barColors,
            borderColor: barBorder,
            borderWidth: 1,
            borderRadius: 5,
            borderSkipped: false,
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
            ...CTT,
            callbacks: {
              label: (c) => {
                if (c.parsed.y == null) return null;
                return (
                  (c.parsed.y > 0 ? "▲ +" : "▼ ") +
                  c.parsed.y.toFixed(1) +
                  "%"
                );
              },
            },
          },
          // Inline Δ% labels on bars
          datalabels: { display: false },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 11 }, color: "rgba(232,234,240,0.6)" },
          },
          y: {
            grid: { color: "rgba(255,255,255,0.04)" },
            ticks: {
              font: { size: 10 },
              color: "rgba(232,234,240,0.5)",
              callback: (v) => (v > 0 ? "+" : "") + v + "%",
            },
          },
        },
      },
    });
  }
}

function chSelectPoste(poste) {
  chBuildZoom(poste);
}

function chBuildEnergie() {
  const postes = [
    "Edf",
    "Service des eaux",
    "Déchets médicaux",
    "Entretien réparation générale",
    "Entretien mat. Labo",
    "Entretien informatique",
  ];
  if (CH.charts.energie) CH.charts.energie.destroy();
  const _el_ch_chart_energie =
    document.getElementById("ch-chart-energie");
  if (!_el_ch_chart_energie) return;
  const ctx = _el_ch_chart_energie.getContext("2d");
  CH.charts.energie = new Chart(ctx, {
    type: "line",
    data: {
      labels: getCHAnnees(),
      datasets: postes
        .filter((p) => getCHPostes().includes(p))
        .map((p, i) => ({
          label: p,
          data: chGetSeries(p),
          borderColor: CH_COLORS[i],
          backgroundColor: "transparent",
          tension: 0.35,
          borderWidth: 2,
          pointRadius: 3,
          pointHoverRadius: 5,
        })),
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
            font: { size: 9 },
            boxWidth: 10,
            usePointStyle: true,
          },
        },
        tooltip: {
          ...CTT,
          callbacks: { label: (ctx) => "€ " + chFmt(ctx.parsed.y, 0) },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
        y: {
          grid: { color: "rgba(255,255,255,0.04)" },
          ticks: { font: { size: 10 } },
        },
      },
    },
  });
}

function chBuildStructure() {
  const postes = [
    "Loyers",
    "Assurances",
    "Téléphone",
    "Prestations informatiques",
    "Contrat de maintenance",
    "Travail temporaire",
  ];
  if (CH.charts.structure) CH.charts.structure.destroy();
  const _el_ch_chart_structure =
    document.getElementById("ch-chart-structure");
  if (!_el_ch_chart_structure) return;
  const ctx = _el_ch_chart_structure.getContext("2d");
  CH.charts.structure = new Chart(ctx, {
    type: "line",
    data: {
      labels: getCHAnnees(),
      datasets: postes
        .filter((p) => getCHPostes().includes(p))
        .map((p, i) => ({
          label: p,
          data: chGetSeries(p),
          borderColor: CH_COLORS[i + 4],
          backgroundColor: "transparent",
          tension: 0.35,
          borderWidth: 2,
          pointRadius: 3,
          pointHoverRadius: 5,
        })),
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
            font: { size: 9 },
            boxWidth: 10,
            usePointStyle: true,
          },
        },
        tooltip: {
          ...CTT,
          callbacks: { label: (ctx) => "€ " + chFmt(ctx.parsed.y, 0) },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
        y: {
          grid: { color: "rgba(255,255,255,0.04)" },
          ticks: { font: { size: 10 } },
        },
      },
    },
  });
}

// ── Table ─────────────────────────────────────────────────────────────────

// ── Détail par poste — toutes les courbes individuelles ───────────────────
const CH_CATEGORIES = [
  {
    id: "energie",
    icon: "⚡",
    label: "Énergie",
    sub: "Électricité & Eau",
    color: "#38bdf8",
    bg: "rgba(56,189,248,0.1)",
    postes: ["Edf", "Service des eaux", "Carburant"],
  },
  {
    id: "maintenance",
    icon: "🔧",
    label: "Maintenance & Entretien",
    sub: "Équipements, Véhicules, Déchets",
    color: "#fbbf24",
    bg: "rgba(251,191,36,0.1)",
    postes: [
      "Entretien réparation générale",
      "Entretien mat. Transport",
      "Entretien mat. Labo",
      "Entretien informatique",
      "Déchets médicaux",
    ],
  },
  {
    id: "conso",
    icon: "🧪",
    label: "Consommables & Fournitures",
    sub: "Réactifs, Matériel, Papeterie, Sous-traitance",
    color: "#6c8fff",
    bg: "rgba(108,143,255,0.1)",
    postes: [
      "Consommables",
      "Petit outillage+ produit entretien",
      "Papeterie",
      "Sous traitance Paragon",
    ],
  },
  {
    id: "immo",
    icon: "🏢",
    label: "Immobilier & Locations",
    sub: "Loyers, Crédits, Charges",
    color: "#a78bfa",
    bg: "rgba(167,139,250,0.1)",
    postes: [
      "Loyers",
      "Crédit bail",
      "Location Mobilières",
      "Charges locatives / copro",
      "Nettoyage blouses",
    ],
  },
  {
    id: "structure",
    icon: "🛡️",
    label: "Assurances & Services",
    sub: "Contrats, Téléphone, Informatique, Banque",
    color: "#34d399",
    bg: "rgba(52,211,153,0.1)",
    postes: [
      "Assurances",
      "Contrat de maintenance",
      "Prestations informatiques",
      "Téléphone",
      "Services bancaires",
      "Cotisations professionnelles",
      "Timbres",
    ],
  },
  {
    id: "personnel",
    icon: "👥",
    label: "Personnel Externe",
    sub: "Intérim, Gardiennage",
    color: "#fb923c",
    bg: "rgba(251,146,60,0.1)",
    postes: ["Travail temporaire", "Surveillance"],
  },
  {
    id: "transport",
    icon: "🚗",
    label: "Transport & Déplacements",
    sub: "Frais de route, Déménagement",
    color: "#f472b6",
    bg: "rgba(244,114,182,0.1)",
    postes: [
      "Transport",
      "Frais de déplacement",
      "Frais de démenagement",
    ],
  },
  {
    id: "com",
    icon: "📢",
    label: "Communication & Marketing",
    sub: "Annonces, Documentation",
    color: "#4ade80",
    bg: "rgba(74,222,128,0.1)",
    postes: ["Annonces insertion", "Documentation"],
  },
  {
    id: "relations",
    icon: "🎁",
    label: "Relations & Divers",
    sub: "Réception, Cadeaux, Restauration",
    color: "#e879f9",
    bg: "rgba(232,121,249,0.1)",
    postes: [
      "Cadeaux + Décoration",
      "Pourboires dons courants",
      "Réception",
      "Frais restau gardes",
    ],
  },
  {
    id: "honora",
    icon: "⚖️",
    label: "Honoraires & Formation",
    sub: "Juridique, Biologistes, Formation, Contentieux",
    color: "#facc15",
    bg: "rgba(250,204,21,0.1)",
    postes: [
      "Honoraires juridiques &archi& qualité",
      "Honoraires des biologistes BNC",
      "Frais actes / contentieux",
      "Frais de formation",
    ],
  },
  {
    id: "revenus",
    icon: "💰",
    label: "Redevances & Créances",
    sub: "Redevances, Irrecouvrables",
    color: "#f87171",
    bg: "rgba(248,113,113,0.1)",
    postes: [
      "Redevances",
      "Redevances cliniques+ pharmacies",
      "Irrecouvrables",
    ],
  },
];

function chBuildTable() {
  const theadRow = document.getElementById("ch-thead-row");
  const tbody = document.getElementById("ch-tbody");
  const _ann = getCHAnnees();
  const _ly = _ann[_ann.length - 1];
  const _py = _ann[_ann.length - 2] || "";
  theadRow.innerHTML =
    "<th>Poste de charge</th>" +
    _ann.map((y) => `<th>${y}</th>`).join("") +
    `<th>N-1 (${_py}\u2192${_ly})</th><th>\u00c9volution ${_ann[0]}\u2192${_ly}</th>`;
  tbody.innerHTML = "";
  getCHPostes().forEach((poste) => {
    const vals = chGetSeries(poste);
    const hasAny = vals.some((v) => v != null);
    if (!hasAny) return;
    const first = vals.find((v) => v != null);
    const last = [...vals].reverse().find((v) => v != null);
    const evol = chDelta(first, last);
    const tr = document.createElement("tr");
    tr.className = "ch-poste-row";
    tr.dataset.poste = poste;
    tr.onclick = () => chBuildZoom(poste);
    const prevVal = vals[vals.length - 2];
    const lastVal = vals[vals.length - 1];
    const yr2yr = chDelta(prevVal, lastVal);
    tr.innerHTML = `
<td class="poste-name">${poste}</td>
${vals
  .map((v, i) => {
    const prev = vals[i - 1];
    const d = prev != null && v != null ? chDelta(prev, v) : null;
    let cls = "";
    if (d !== null) cls = d > 0 ? "ch-up" : d < 0 ? "ch-down" : "";
    return `<td class="${cls}">${v != null ? "\u20ac " + chFmt(v, 0) : "\u2014"}</td>`;
  })
  .join("")}
<td class="${yr2yr != null ? (yr2yr > 0 ? "ch-up" : "ch-down") : ""}">${yr2yr != null ? (yr2yr > 0 ? "\u25b2 " : "\u25bc ") + Math.abs(yr2yr).toFixed(1) + "%" : "\u2014"}</td>
<td class="${evol != null ? (evol > 0 ? "ch-up" : "ch-down") : ""}">${evol != null ? (evol > 0 ? "\u25b2 " : "\u25bc ") + Math.abs(evol).toFixed(1) + "%" : "\u2014"}</td>`;
    tbody.appendChild(tr);
  });
}

// ── Parse charges.csv ────────────────────────────────────────────────────────
function parseChargesCSV(text) {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .filter((l) => l.trim());
  const header = lines[0]
    .split(";")
    .map((h) => h.replace(/^"|"$/g, "").trim());
  const postes = header.slice(1);

  function parseVal(s) {
    if (s == null) return null;
    s = s
      .trim()
      .replace(/\u20ac/g, "")
      .replace(/\s/g, "")
      .replace(/\u00a0/g, "");
    if (!s || s === "-") return null;
    s = s.replace(",", ".");
    const v = parseFloat(s);
    return isFinite(v) ? v : null;
  }

  const data = {};
  const annees = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(";");
    const annee = (cols[0] || "").replace(/^"|"$/g, "").trim();
    if (!/^\d{4}$/.test(annee)) continue;
    const row = {};
    let hasData = false;
    postes.forEach((p, j) => {
      const v = parseVal(cols[j + 1]);
      if (v !== null) {
        row[p] = v;
        hasData = true;
      }
    });
    if (hasData) {
      data[annee] = row;
      annees.push(annee);
    }
  }
  return { annees: annees.sort(), postes, data };
}

async function chargesInit() {
  if (CH.charts.overview) return;
  try {
    const r = await fetch("/data/charges.csv");
    if (!r.ok) throw new Error("charges.csv HTTP " + r.status);
    const text = await r.text();
    const parsed = parseChargesCSV(text);
    CHARGES_DATA_LIVE.annees = parsed.annees;
    CHARGES_DATA_LIVE.postes = parsed.postes;
    CHARGES_DATA_LIVE.data = parsed.data;
    chRenderKPIs();
    chBuildTable();
  } catch (err) {
    console.error("[charges] load error:", err.message);
    const root = document.getElementById("ch-detail-root");
    if (root)
      root.innerHTML =
        '<div style="padding:60px 20px;text-align:center;color:var(--muted)"><div style="font-size:2rem">⚠️</div><strong style="color:var(--text)">Impossible de charger charges.csv</strong><p style="font-size:0.8rem;font-family:var(--mono)">' +
        err.message +
        "</p></div>";
    return;
  }
  try {
    chBuildOverview();
    chBuildPie();
    chBuildZoom("Consommables");
    chBuildEnergie();
    chBuildStructure();
    chBuildDetailSection();
  } catch (err) {
    console.error("[charges] chart error:", err.message, err.stack);
  }
}

const CH_DETAIL_CHARTS = {};
let CH_VIEW_MODE = "abs";

function chSetView(mode) {
  CH_VIEW_MODE = mode;
  document.querySelectorAll(".ch-view-btn").forEach((b) => {
    b.classList.toggle(
      "active",
      b.getAttribute("onclick").includes("'" + mode + "'"),
    );
  });
  chBuildDetailSection();
}

function chAlertStats(vals) {
  const clean = vals.filter((v) => v != null && isFinite(v));
  if (clean.length < 3) return { mean: 0, sigma: 0, isAlert: false };
  const mean = clean.reduce((a, b) => a + b, 0) / clean.length;
  const sigma = Math.sqrt(
    clean.reduce((s, v) => s + (v - mean) ** 2, 0) / clean.length,
  );
  const last = clean[clean.length - 1];
  const prevClean = clean[clean.length - 2];
  const deltaNm1 = prevClean ? ((last - prevClean) / prevClean) * 100 : 0;
  const isAlert = last > mean + 1.5 * sigma || deltaNm1 > 30;
  return { mean, sigma, isAlert, last, deltaNm1 };
}

function chToBase100(vals) {
  const first = vals.find((v) => v != null && v > 0);
  if (!first) return vals;
  return vals.map((v) =>
    v != null ? Math.round((v / first) * 100 * 10) / 10 : null,
  );
}

function chToDelta(vals) {
  return vals.map((v, i) => {
    if (i === 0 || v == null) return null;
    const prev = vals[i - 1];
    if (prev == null || prev === 0) return null;
    return Math.round(((v - prev) / prev) * 1000) / 10;
  });
}

function chBuildDetailSection() {
  const root = document.getElementById("ch-detail-root");
  if (!root || !CHARGES_DATA_LIVE) return;
  root.innerHTML = "";
  const annees = getCHAnnees();
  const allPostes = getCHPostes();
  const lastY = annees[annees.length - 1];
  let totalAlerts = 0;

  CH_CATEGORIES.forEach((cat, catIdx) => {
    const validPostes = cat.postes.filter((p) => allPostes.includes(p));
    if (!validPostes.length) return;
    const catTotal = validPostes.reduce(
      (s, p) => s + (CHARGES_DATA_LIVE.data[lastY]?.[p] || 0),
      0,
    );

    const section = document.createElement("div");
    section.className = "detail-section";
    section.innerHTML = `
<div class="detail-section-header">
  <div class="detail-section-icon" style="background:${cat.bg}">${cat.icon}</div>
  <div>
    <div class="detail-section-title">${cat.label}</div>
    <div class="detail-section-sub">${cat.sub} · ${validPostes.length} poste${validPostes.length > 1 ? "s" : ""}</div>
  </div>
  <div class="detail-section-total">Total ${lastY} : €${chFmt(catTotal, 0)}</div>
</div>
<div class="postes-grid" id="pgrid-${cat.id}"></div>
    `;
    root.appendChild(section);
    const grid = section.querySelector(`#pgrid-${cat.id}`);

    validPostes.forEach((poste, idx) => {
      const absVals = annees.map((y) => {
        const v = CHARGES_DATA_LIVE.data[y]?.[poste];
        return v != null && !isNaN(v) ? v : null;
      });
      const lastVal = absVals[absVals.length - 1];
      const prevVal = absVals[absVals.length - 2];
      const stats = chAlertStats(absVals);
      if (stats.isAlert) totalAlerts++;

      const delta =
        lastVal != null && prevVal != null && prevVal !== 0
          ? ((lastVal - prevVal) / prevVal) * 100
          : null;
      const deltaEur =
        lastVal != null && prevVal != null ? lastVal - prevVal : null;
      const badgeClass =
        delta == null
          ? "flat"
          : Math.abs(delta) > 20
            ? "alert"
            : delta > 0
              ? "up"
              : "down";
      const badgeText =
        delta == null
          ? "—"
          : (delta > 0 ? "▲ " : "▼ ") + Math.abs(delta).toFixed(1) + "%";
      const firstVal = absVals.find((v) => v != null && v > 0);
      const indexNow =
        lastVal != null && firstVal
          ? Math.round((lastVal / firstVal) * 100)
          : null;
      const canvasId = `chd-${cat.id}-${idx}`;

      const card = document.createElement("div");
      card.className =
        "glass poste-mini-card anim" +
        (stats.isAlert ? " alert-card" : "");
      card.style.cursor = "pointer";
      card.onclick = () => {
        chBuildZoom(poste);
        window.scrollTo({ top: 0, behavior: "smooth" });
      };

      const eurDiffHtml =
        deltaEur != null
          ? `<span class="poste-mini-badge euro-diff">${deltaEur > 0 ? "+" : ""}${chFmt(deltaEur, 0)} €</span>`
          : "";
      const alertDotHtml = stats.isAlert
        ? '<div class="alert-dot"></div>'
        : "";
      const indexHtml = "";
      const chartH = CH_VIEW_MODE === "abs" ? 78 : 94;

      card.innerHTML = `
  ${alertDotHtml}
  <div class="poste-mini-header">
    <div class="poste-mini-name">${poste}</div>
    <div class="poste-mini-badges">
      <span class="poste-mini-badge ${badgeClass}">${badgeText}</span>
      ${eurDiffHtml}
    </div>
  </div>
  <div class="poste-mini-val-row">
    <div class="poste-mini-val" style="color:${cat.color}">€${lastVal != null ? chFmt(lastVal, 0) : "—"}</div>
    ${indexHtml}
  </div>
  <div class="poste-mini-chart" style="height:${chartH}px"><canvas id="${canvasId}"></canvas></div>
`;
      grid.appendChild(card);

      requestAnimationFrame(() => {
        const canvasEl = document.getElementById(canvasId);
        if (!canvasEl) return;
        if (CH_DETAIL_CHARTS[canvasId])
          CH_DETAIL_CHARTS[canvasId].destroy();
        const ctx = canvasEl.getContext("2d");
        const hex = cat.color.replace("#", "");
        const r = parseInt(hex.slice(0, 2), 16),
          g = parseInt(hex.slice(2, 4), 16),
          b = parseInt(hex.slice(4, 6), 16);

        let displayVals, tooltipCb;
        if (CH_VIEW_MODE === "delta") {
          displayVals = chToDelta(absVals);
          tooltipCb = (c) =>
            "Δ : " +
            (c.parsed.y != null
              ? (c.parsed.y > 0 ? "+" : "") + c.parsed.y.toFixed(1) + "%"
              : "—");
        } else {
          displayVals = absVals;
          tooltipCb = (c) => "€ " + chFmt(c.parsed.y, 0);
        }

        const extraDatasets = [];
        if (CH_VIEW_MODE !== "delta") {
          const srcVals = absVals;
          const cleanSrc = srcVals.filter(
            (v) => v != null && isFinite(v),
          );
          if (cleanSrc.length >= 3) {
            const mean =
              cleanSrc.reduce((a, b) => a + b, 0) / cleanSrc.length;
            const sigma = Math.sqrt(
              cleanSrc.reduce((s, v) => s + (v - mean) ** 2, 0) /
                cleanSrc.length,
            );
            const upper = annees.map(() =>
              parseFloat((mean + 1.5 * sigma).toFixed(2)),
            );
            const meanLine = annees.map(() =>
              parseFloat(mean.toFixed(2)),
            );
            extraDatasets.push({
              label: "Moy.",
              data: meanLine,
              borderColor: "rgba(255,255,255,0.16)",
              borderDash: [4, 3],
              borderWidth: 1,
              pointRadius: 0,
              fill: false,
              tension: 0,
              order: 0,
              type: "line",
            });
            extraDatasets.push({
              label: "Seuil",
              data: upper,
              borderColor: "rgba(248,113,113,0.4)",
              borderDash: [3, 3],
              borderWidth: 1,
              pointRadius: 0,
              fill: { target: "-1", above: "rgba(248,113,113,0.07)" },
              tension: 0,
              order: 0,
              type: "line",
            });
          }
        }

        const cleanD = displayVals.filter(
          (v) => v != null && isFinite(v),
        );
        const meanD = cleanD.length
          ? cleanD.reduce((a, b) => a + b, 0) / cleanD.length
          : 0;
        const sigmaD =
          cleanD.length >= 3
            ? Math.sqrt(
                cleanD.reduce((s, v) => s + (v - meanD) ** 2, 0) /
                  cleanD.length,
              )
            : 0;
        const thr = meanD + 1.5 * sigmaD;
        const ptColors = displayVals.map((v, i) =>
          v != null && v > thr && CH_VIEW_MODE !== "delta"
            ? "#f87171"
            : `rgba(${r},${g},${b},0.9)`,
        );
        const ptRadii = displayVals.map((v, i) =>
          i === displayVals.length - 1
            ? 4
            : v != null && v > thr && CH_VIEW_MODE !== "delta"
              ? 5
              : 2.5,
        );

        const grad = ctx.createLinearGradient(0, 0, 0, 78);
        grad.addColorStop(0, `rgba(${r},${g},${b},0.28)`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0.0)`);

        // Y axis: hidden in abs mode, ticks in delta mode
        const yAxis =
          CH_VIEW_MODE === "abs"
            ? { display: false }
            : {
                display: true,
                position: "left",
                grid: {
                  color: "rgba(255,255,255,0.04)",
                  drawBorder: false,
                },
                ticks: {
                  color: "rgba(232,234,240,0.35)",
                  font: { size: 8, family: "'DM Mono'" },
                  maxTicksLimit: 4,
                  callback: (v) => (v > 0 ? "+" : "") + v + "%",
                },
                border: { display: false },
              };

        CH_DETAIL_CHARTS[canvasId] = new Chart(ctx, {
          type: CH_VIEW_MODE === "delta" ? "bar" : "line",
          data: {
            labels: annees,
            datasets: [
              ...extraDatasets,
              {
                label: poste,
                data: displayVals,
                borderColor:
                  CH_VIEW_MODE === "delta"
                    ? displayVals.map((v) =>
                        v == null
                          ? "transparent"
                          : v > 0
                            ? "rgba(248,113,113,0.8)"
                            : "rgba(52,211,153,0.8)",
                      )
                    : cat.color,
                backgroundColor:
                  CH_VIEW_MODE === "delta"
                    ? displayVals.map((v) =>
                        v == null
                          ? "transparent"
                          : v > 0
                            ? "rgba(248,113,113,0.55)"
                            : "rgba(52,211,153,0.45)",
                      )
                    : grad,
                fill: CH_VIEW_MODE !== "delta",
                tension: 0.4,
                borderWidth: CH_VIEW_MODE === "delta" ? 0 : 2,
                pointRadius: CH_VIEW_MODE === "delta" ? 0 : ptRadii,
                pointHoverRadius: 5,
                pointBackgroundColor: ptColors,
                spanGaps: true,
                borderRadius: CH_VIEW_MODE === "delta" ? 3 : 0,
                order: 1,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 500 },
            interaction: { mode: "index", intersect: false },
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: "rgba(5,6,18,0.96)",
                borderColor: "rgba(255,255,255,0.1)",
                borderWidth: 1,
                padding: 8,
                titleFont: { size: 10 },
                bodyFont: { size: 11, family: "'DM Mono'" },
                callbacks: {
                  title: (items) => items[0].label,
                  label: (ctx) => {
                    if (
                      ctx.dataset.label === "Moy." ||
                      ctx.dataset.label === "Seuil"
                    )
                      return null;
                    return tooltipCb(ctx);
                  },
                },
              },
            },
            scales: { x: { display: false }, y: yAxis },
          },
        });
      });
    });

    if (catIdx < CH_CATEGORIES.length - 1) {
      const div = document.createElement("div");
      div.className = "detail-section-divider";
      root.appendChild(div);
    }
  });

  const alertCountEl = document.getElementById("ch-alert-count");
  if (alertCountEl)
    alertCountEl.textContent =
      totalAlerts > 0
        ? `⚠ ${totalAlerts} dérapage${totalAlerts > 1 ? "s" : ""} détecté${totalAlerts > 1 ? "s" : ""} · `
        : "";
}

var _chNav = document.querySelector('[data-page="charges"]');
if (_chNav) _chNav.addEventListener("click", () => {
  if (!CH.charts.overview) setTimeout(chargesInit, 50);
});

// ══════════════════════════════════════════════════════
