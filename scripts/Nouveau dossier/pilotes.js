// Pilotes processus (E) - extrait depuis index.html

// ══════════════════════════════════════════════════════
// PILOTES PROCESSUS
// ══════════════════════════════════════════════════════
let PILOTES = JSON.parse(localStorage.getItem("bioxa_pilotes") || "[]");
let _piloteEditId = null;
let _piloteSelectedColor = "#6c8fff";

function piloteSavStorage() {
  localStorage.setItem("bioxa_pilotes", JSON.stringify(PILOTES));
}

function piloteInitials(nom) {
  const parts = nom.trim().split(/\s+/);
  if (parts.length >= 2)
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return nom.slice(0, 2).toUpperCase();
}

function piloteRender() {
  const grid = document.getElementById("pilotes-grid");
  const empty = document.getElementById("pilotes-empty");
  const sub = document.getElementById("pilotes-sub");
  if (!grid) return;

  sub.textContent =
    PILOTES.length === 0
      ? "Aucun pilote enregistré"
      : `${PILOTES.length} pilote${PILOTES.length > 1 ? "s" : ""} · cliquez sur une carte pour modifier`;

  if (PILOTES.length === 0) {
    grid.innerHTML = "";
    empty.style.display = "flex";
    return;
  }
  empty.style.display = "none";
  grid.innerHTML = "";

  PILOTES.forEach((p) => {
    const initials = piloteInitials(p.nom);
    const col = p.color || "#6c8fff";
    const colRgb = col.replace("#", "");
    const r = parseInt(colRgb.slice(0, 2), 16),
      g = parseInt(colRgb.slice(2, 4), 16),
      b = parseInt(colRgb.slice(4, 6), 16);
    const card = document.createElement("div");
    card.className = "glass pilote-card anim";
    card.innerHTML = `
<div style="display:flex;align-items:flex-start;gap:14px;">
  <div class="pilote-avatar" style="background:rgba(${r},${g},${b},0.18);color:${col}">${initials}</div>
  <div style="flex:1;min-width:0;">
    <div class="pilote-name">${p.nom}</div>
    <div class="pilote-processus" style="background:rgba(${r},${g},${b},0.14);color:${col}">${p.processus}</div>
    ${p.fonction ? `<div class="pilote-fonction">📋 ${p.fonction}</div>` : ""}
    ${p.email ? `<div class="pilote-email">✉ ${p.email}</div>` : ""}
  </div>
</div>
<div class="pilote-actions">
  ${p.email ? `<div class="pilote-btn send" onclick="piloteOpenSend('${p.id}')">✉ Envoyer rapport</div>` : ""}
  <div class="pilote-btn" onclick="piloteOpenModal('${p.id}')">✏ Modifier</div>
  <div class="pilote-btn danger" onclick="piloteDelete('${p.id}')">🗑</div>
</div>
    `;
    grid.appendChild(card);
  });
}

function piloteOpenModal(id) {
  _piloteEditId = id || null;
  const overlay = document.getElementById("pilote-modal-overlay");
  const title = document.getElementById("pilote-modal-title");
  const saveBtn = document.getElementById("pilote-save-btn");
  document.getElementById("pf-error").style.display = "none";

  if (id) {
    const p = PILOTES.find((x) => x.id === id);
    if (!p) return;
    title.textContent = "Modifier le pilote";
    saveBtn.textContent = "Enregistrer";
    document.getElementById("pf-nom").value = p.nom;
    document.getElementById("pf-processus").value = p.processus;
    document.getElementById("pf-fonction").value = p.fonction || "";
    document.getElementById("pf-email").value = p.email || "";
    _piloteSelectedColor = p.color || "#6c8fff";
  } else {
    title.textContent = "Nouveau pilote";
    saveBtn.textContent = "Enregistrer";
    document.getElementById("pf-nom").value = "";
    document.getElementById("pf-processus").value = "";
    document.getElementById("pf-fonction").value = "";
    document.getElementById("pf-email").value = "";
    _piloteSelectedColor = "#6c8fff";
  }

  // Update color dots
  document.querySelectorAll(".pf-color-dot").forEach((d) => {
    d.classList.toggle(
      "active",
      d.dataset.color === _piloteSelectedColor,
    );
  });

  overlay.style.display = "flex";
  setTimeout(() => document.getElementById("pf-nom").focus(), 80);
}

function piloteCloseModal() {
  document.getElementById("pilote-modal-overlay").style.display = "none";
  _piloteEditId = null;
}

function piloteSelectColor(dot) {
  _piloteSelectedColor = dot.dataset.color;
  document
    .querySelectorAll(".pf-color-dot")
    .forEach((d) => d.classList.remove("active"));
  dot.classList.add("active");
}

function piloteSave() {
  const nom = document.getElementById("pf-nom").value.trim();
  const processus = document.getElementById("pf-processus").value.trim();
  const fonction = document.getElementById("pf-fonction").value.trim();
  const email = document.getElementById("pf-email").value.trim();
  const errEl = document.getElementById("pf-error");

  if (!nom) {
    errEl.textContent = "Le nom est obligatoire.";
    errEl.style.display = "block";
    return;
  }
  if (!processus) {
    errEl.textContent = "Le processus est obligatoire.";
    errEl.style.display = "block";
    return;
  }

  if (_piloteEditId) {
    const idx = PILOTES.findIndex((x) => x.id === _piloteEditId);
    if (idx >= 0)
      PILOTES[idx] = {
        ...PILOTES[idx],
        nom,
        processus,
        fonction,
        email,
        color: _piloteSelectedColor,
      };
  } else {
    PILOTES.push({
      id: "p_" + Date.now(),
      nom,
      processus,
      fonction,
      email,
      color: _piloteSelectedColor,
    });
  }

  piloteSavStorage();
  piloteCloseModal();
  piloteRender();
}

function piloteDelete(id) {
  const p = PILOTES.find((x) => x.id === id);
  if (!p) return;
  if (!confirm(`Supprimer le pilote "${p.nom}" ?`)) return;
  PILOTES = PILOTES.filter((x) => x.id !== id);
  piloteSavStorage();
  piloteRender();
}

// ── Send report modal ─────────────────────────────────────────────────────
function piloteGetAvailableCharts() {
  const charts = [];
  charts.push({
    id: "chart-main",
    label: "Dashboard \u2014 CA & Dossiers",
  });
  charts.push({
    id: "chart-panier",
    label: "Dashboard \u2014 Panier moyen",
  });
  if (
    typeof CHARGES_DATA_LIVE !== "undefined" &&
    CHARGES_DATA_LIVE.annees.length
  ) {
    charts.push({
      id: "ch-chart-overview",
      label: "Charges \u2014 Vue d\u2019ensemble",
    });
    charts.push({
      id: "ch-chart-energie",
      label: "Charges \u2014 \u00c9nergie & Eau",
    });
    charts.push({
      id: "ch-chart-structure",
      label: "Charges \u2014 Structure",
    });
    charts.push({
      id: "ch-chart-zoom",
      label: "Charges \u2014 Zoom poste actif",
    });
    if (typeof CH_CATEGORIES !== "undefined") {
      CH_CATEGORIES.forEach((cat) => {
        cat.postes.forEach((p, idx) => {
          const cid = `chd-${cat.id}-${idx}`;
          if (document.getElementById(cid))
            charts.push({ id: cid, label: `Charges \u2014 ${p}` });
        });
      });
    }
  }
  charts.push({
    id: "indic-chart-ist",
    label: "Indicateurs \u2014 Tests IST",
  });
  charts.push({
    id: "indic-chart-dom",
    label: "Indicateurs \u2014 DOM Moy/Jr",
  });
  charts.push({
    id: "indic-chart-camp",
    label: "Indicateurs \u2014 Campagnes",
  });
  charts.push({
    id: "indic-chart-partoo",
    label: "Indicateurs \u2014 PARTOO",
  });
  // only keep charts with existing canvas
  return charts.filter((c) => document.getElementById(c.id));
}

async function piloteCaptureChart(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  try {
    return canvas.toDataURL("image/png");
  } catch (e) {
    return null;
  }
}

function piloteOpenSend(id) {
  const p = PILOTES.find((x) => x.id === id);
  if (!p || !p.email) return;

  const charts = piloteGetAvailableCharts();
  const colHex = (p.color || "#6c8fff").replace("#", "");
  const cr = parseInt(colHex.slice(0, 2), 16);
  const cg = parseInt(colHex.slice(2, 4), 16);
  const cb = parseInt(colHex.slice(4, 6), 16);

  const optionsHtml = charts.length
    ? charts
        .map(
          (
            c,
          ) => `<label class="pil-chart-opt" style="display:flex;align-items:center;gap:10px;padding:7px 10px;border-radius:8px;cursor:pointer;border:1px solid transparent;transition:all 0.13s;" data-canvas="${c.id}">
  <input type="checkbox" class="pil-chart-cb" value="${c.id}" style="accent-color:var(--accent);width:14px;height:14px;">
  <span style="font-size:0.78rem;">${c.label}</span>
</label>`,
        )
        .join("")
    : '<div style="font-size:0.75rem;color:var(--muted);padding:8px">Aucun graphique disponible — naviguez vers les pages pour les activer.</div>';

  const defaultMsg = `Bonjour ${p.nom},\n\nVeuillez trouver ci-joint les indicateurs de votre processus "${p.processus}".\n\nMerci pour votre retour sur le pilotage de ces indicateurs.\n\nCordialement,\nBioxa Analytics`;

  const overlay = document.createElement("div");
  overlay.id = "pilote-send-overlay";
  overlay.style.cssText =
    "position:fixed;inset:0;background:rgba(0,0,0,0.72);z-index:1100;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(5px)";
  overlay.innerHTML = `
    <div class="glass" style="width:560px;max-width:95vw;padding:26px 28px 22px;border-radius:18px;max-height:88vh;display:flex;flex-direction:column;gap:14px;overflow-y:auto;">
<div style="display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
  <div>
    <div style="font-size:0.95rem;font-weight:700;">\u2709 Rapport \u2014 ${p.nom}</div>
    <div style="font-size:0.72rem;color:var(--muted);margin-top:2px;font-family:var(--mono)">${p.email} \u00b7 ${p.processus}</div>
  </div>
  <button id="pil-send-close" style="background:rgba(255,255,255,0.07);border:1px solid var(--border);border-radius:8px;color:var(--muted);padding:4px 10px;cursor:pointer;font-size:1rem;">\u2715</button>
</div>

<div style="flex-shrink:0;">
  <div style="font-size:0.72rem;font-weight:600;color:var(--muted);margin-bottom:7px;letter-spacing:.04em;text-transform:uppercase;">Graphiques \u00e0 joindre</div>
  <div id="pil-chart-list" style="display:flex;flex-direction:column;gap:2px;max-height:180px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:6px;">${optionsHtml}</div>
</div>

<div style="flex-shrink:0;">
  <div style="font-size:0.72rem;font-weight:600;color:var(--muted);margin-bottom:6px;letter-spacing:.04em;text-transform:uppercase;">Message</div>
  <textarea id="pil-msg" style="background:rgba(255,255,255,0.06);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:0.8rem;padding:10px 12px;outline:none;resize:vertical;min-height:100px;width:100%;box-sizing:border-box;font-family:var(--font);">${defaultMsg}</textarea>
</div>

<div id="pil-preview-zone" style="display:none;flex-wrap:wrap;gap:8px;"></div>

<div id="pil-send-note" style="display:none;font-size:0.7rem;color:var(--muted);text-align:center;background:rgba(108,143,255,0.08);border:1px solid rgba(108,143,255,0.2);border-radius:8px;padding:8px 12px;">
  \ud83d\udca1 Les graphiques s\u2019ouvrent dans des onglets s\u00e9par\u00e9s. Faites un clic droit \u2192 <strong>Enregistrer l\u2019image</strong> puis joignez-les au mail.
</div>

<div style="display:flex;gap:8px;justify-content:flex-end;flex-shrink:0;">
  <button id="pil-preview-btn" class="drp-btn" style="padding:7px 16px;font-size:0.8rem;">\ud83d\udc41 Aper\u00e7u</button>
  <button id="pil-send-btn" class="drp-apply" style="padding:7px 20px;font-size:0.8rem;">\u2709 Pr\u00e9parer le mail</button>
</div>
    </div>
  `;
  document.body.appendChild(overlay);

  document.getElementById("pil-send-close").onclick = () =>
    overlay.remove();
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });

  // Highlight selected rows
  document.querySelectorAll(".pil-chart-opt").forEach((opt) => {
    const cb2 = opt.querySelector(".pil-chart-cb");
    cb2.addEventListener("change", () => {
      opt.style.background = cb2.checked
        ? `rgba(${cr},${cg},${cb},0.12)`
        : "";
      opt.style.borderColor = cb2.checked
        ? `rgba(${cr},${cg},${cb},0.3)`
        : "transparent";
    });
  });

  document.getElementById("pil-preview-btn").onclick = async () => {
    const selected = [
      ...document.querySelectorAll(".pil-chart-cb:checked"),
    ].map((c) => c.value);
    const zone = document.getElementById("pil-preview-zone");
    zone.innerHTML = "";
    if (!selected.length) {
      zone.style.display = "none";
      return;
    }
    zone.style.display = "flex";
    for (const cid of selected) {
      const dataUrl = await piloteCaptureChart(cid);
      if (dataUrl) {
        const wrap = document.createElement("div");
        wrap.style.cssText = "flex:1;min-width:200px;";
        const lbl = charts.find((c) => c.id === cid)?.label || cid;
        wrap.innerHTML = `<div style="font-size:0.65rem;color:var(--muted);margin-bottom:4px;">${lbl}</div>`;
        const img = document.createElement("img");
        img.src = dataUrl;
        img.style.cssText =
          "width:100%;border-radius:8px;border:1px solid var(--border);cursor:pointer;";
        img.title = "Cliquer pour agrandir";
        img.onclick = () => {
          const w = window.open();
          w.document.write(
            `<img src="${dataUrl}" style="max-width:100%;display:block;margin:auto">`,
          );
        };
        wrap.appendChild(img);
        zone.appendChild(wrap);
      } else {
        const msg = document.createElement("div");
        msg.style.cssText =
          "font-size:0.72rem;color:#f87171;padding:4px;";
        msg.textContent = `\u26a0 Non disponible (page non visit\u00e9e ?)`;
        zone.appendChild(msg);
      }
    }
  };

  document.getElementById("pil-send-btn").onclick = async () => {
    const selected = [
      ...document.querySelectorAll(".pil-chart-cb:checked"),
    ].map((c) => c.value);
    const msg = document.getElementById("pil-msg").value;
    if (selected.length) {
      document.getElementById("pil-send-note").style.display = "block";
      for (const cid of selected) {
        const dataUrl = await piloteCaptureChart(cid);
        if (dataUrl) {
          const lbl = charts.find((c) => c.id === cid)?.label || cid;
          const w = window.open();
          w.document.write(
            `<html><head><title>${lbl}</title></head><body style="margin:16px;background:#111;color:#ccc;font-family:sans-serif"><h3>${lbl}</h3><img src="${dataUrl}" style="max-width:100%;border-radius:8px;display:block"></body></html>`,
          );
        }
      }
    }
    const subject = encodeURIComponent(
      `[Bioxa] Indicateurs \u2014 Processus ${p.processus}`,
    );
    const body = encodeURIComponent(
      msg +
        (selected.length
          ? `\n\n[\u2192 ${selected.length} graphique(s) ouverts dans des onglets \u2014 \u00e0 enregistrer et joindre]`
          : ""),
    );
    setTimeout(
      () =>
        window.open(`mailto:${p.email}?subject=${subject}&body=${body}`),
      350,
    );
  };
}
// Close modal on overlay click
document.addEventListener("click", (e) => {
  const overlay = document.getElementById("pilote-modal-overlay");
  if (overlay && e.target === overlay) piloteCloseModal();
});

// ESC to close
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") piloteCloseModal();
});

// Nav click listener
var _pilNav = document.querySelector('[data-page="pilotes"]');
if (_pilNav) _pilNav.addEventListener("click", () => { piloteRender(); });
