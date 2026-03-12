#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import json, re
from pathlib import Path
import pandas as pd
from string import Template

IN_CSV = "mensuel.csv"
OUT_HTML = "dashboard_mensuel.html"
CSS_REL = "finkit.css"
JS_REL  = "finkit.js"
CARRY_FORWARD = True  # passe à False si tu ne veux pas d’imputation

NBSP = "\u00A0"  # espace insécable

# ---------- Nettoyage ----------
def clean_kpi(name: str) -> str:
    if name is None:
        return ""
    s = str(name).strip().replace(NBSP, " ")
    s = re.sub(r"\s+", " ", s)
    key = s.upper()
    aliases = {
        "DOM MOY/JR": "DOM Moy/Jr",
        "PARAGON TTC": "PARAGON TTC",
        "JOURS OUVRABLES": "JOURS OUVRABLES",
        "PANIER MOYEN": "PANIER MOYEN",
        "DOSSIERS": "DOSSIERS",
        "CA": "CA",
        "PARTOO": "PARTOO",
    }
    return aliases.get(key, s)

def to_num(x):
    if x is None:
        return None
    s = str(x).strip()
    if s == "" or s.upper() == "NA":
        return None
    s = s.replace(NBSP, " ")
    s = s.replace("%", "")
    s = s.replace(" ", "")
    s = s.replace(",", ".")
    try:
        return float(s)
    except Exception:
        return None

def pct_change(series):
    s = series.dropna()
    if len(s) >= 2 and s.iloc[-2] not in (0, None):
        return (s.iloc[-1] - s.iloc[-2]) / s.iloc[-2] * 100.0
    return None

def nan_to_none(obj):
    if isinstance(obj, float):
        if pd.isna(obj):
            return None
        return obj
    if isinstance(obj, dict):
        return {k: nan_to_none(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [nan_to_none(v) for v in obj]
    return obj

# ---------- Build data ----------
def build_data(csv_in: str):
    # accepte ; ou tabulations
    raw = pd.read_csv(
        csv_in,
        sep=r"[;\t]",
        engine="python",
        decimal=",",
        header=None,
        names=["date","kpi","val"],
        dtype=str,
        encoding="utf-8",
        skip_blank_lines=True
    )

    raw["date"] = pd.to_datetime(raw["date"], dayfirst=True, errors="coerce")
    raw["kpi"]  = raw["kpi"].apply(clean_kpi)
    raw["val_num"] = raw["val"].apply(to_num)

    # on enlève les lignes sans date ni kpi
    raw = raw[raw["date"].notna() & raw["kpi"].astype(bool)]

    # PIVOT (un enregistrement par mois)
    wide = raw.pivot_table(index="date", columns="kpi", values="val_num", aggfunc="first").sort_index()

    # Option: imputer la dernière valeur connue (carry-forward) par KPI
    if CARRY_FORWARD:
        wide = wide.ffill()

    # clé "mois" lisible
    wide["mois"] = wide.index.strftime("%Y-%m")
    wide = wide.reset_index(drop=True)

    # dernier mois (pour cartes)
    last = wide.iloc[-1]

    def getf(name):
        v = last.get(name, None)
        try:
            return None if pd.isna(v) else float(v)
        except Exception:
            return None

    kpis = {
        "mois": last["mois"],
        "CA": getf("CA"),
        "DOSSIERS": getf("DOSSIERS"),
        "PARAGON_TTC": getf("PARAGON TTC"),
        "PANIER_MOYEN": getf("PANIER MOYEN"),
        "JOURS_OUVRABLES": getf("JOURS OUVRABLES"),
        "DOM_MOY_JR": getf("DOM Moy/Jr"),
        "PARTOO": getf("PARTOO"),
    }

    # variations (sur valeurs NON imputées pour éviter biais)
    base = raw.pivot_table(index="date", columns="kpi", values="val_num", aggfunc="first").sort_index()
    changes = {
        "CA_pct": pct_change(base["CA"]) if "CA" in base.columns else None,
        "DOSSIERS_pct": pct_change(base["DOSSIERS"]) if "DOSSIERS" in base.columns else None,
        "PANIER_MOYEN_pct": pct_change(base["PANIER MOYEN"]) if "PANIER MOYEN" in base.columns else None,
    }

    series = {
        "mois": wide["mois"].dropna().tolist(),
        "CA": (wide["CA"].tolist() if "CA" in wide.columns else []),
        "DOSSIERS": (wide["DOSSIERS"].tolist() if "DOSSIERS" in wide.columns else []),
        "PANIER_MOYEN": (wide["PANIER MOYEN"].tolist() if "PANIER MOYEN" in wide.columns else []),
    }

    wanted = ["mois","CA","DOSSIERS","PARAGON TTC","PANIER MOYEN","JOURS OUVRABLES","DOM Moy/Jr","PARTOO"]
    keep_cols = [c for c in wanted if c=="mois" or c in wide.columns]
    table = wide[keep_cols].to_dict(orient="records")

    data = {"kpis": kpis, "changes": changes, "series": series, "table": table}
    return nan_to_none(data)

# ---------- Template ----------
HTML_TEMPLATE = Template(r"""<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Dashboard — Données mensuelles</title>
<link rel="stylesheet" href="$CSS" />
</head>
<body class="fk fk-theme-graphite">
  <header class="fk-navbar fk-container">
    <div class="fk-navbrand">FinKit</div>
    <div class="fk-actions">
      <button class="fk-btn fk-btn--secondary fk-btn--sm" data-fk-theme="graphite" aria-pressed="true">Graphite</button>
      <button class="fk-btn fk-btn--secondary fk-btn--sm" data-fk-theme="flat">Flat</button>
      <button class="fk-btn fk-btn--secondary fk-btn--sm" data-fk-theme="slate">Slate</button>
      <button class="fk-btn fk-btn--secondary fk-btn--sm" data-fk-theme="swiss">Swiss</button>
    </div>
  </header>

  <main class="fk-container">
    <section class="fk-grid" style="margin-top:12px">
      <article class="fk-card fk-col-4">
        <header class="fk-card__header"><h2 class="fk-card__title">CA (dernier mois)</h2><span class="fk-tag" id="kpi-mois"></span></header>
        <div class="fk-card__body"><div style="font-size:1.8rem;font-weight:800" id="kpi-ca">—</div>
          <div class="fk-muted">vs mois précédent: <span id="kpi-ca-pct">—</span></div>
        </div>
      </article>

      <article class="fk-card fk-col-4">
        <header class="fk-card__header"><h2 class="fk-card__title">Dossiers (dernier mois)</h2><span class="fk-tag" id="kpi-mois2"></span></header>
        <div class="fk-card__body"><div style="font-size:1.8rem;font-weight:800" id="kpi-dossiers">—</div>
          <div class="fk-muted">vs mois précédent: <span id="kpi-dossiers-pct">—</span></div>
        </div>
      </article>

      <article class="fk-card fk-col-4">
        <header class="fk-card__header"><h2 class="fk-card__title">Panier moyen</h2><span class="fk-tag" id="kpi-mois3"></span></header>
        <div class="fk-card__body"><div style="font-size:1.8rem;font-weight:800" id="kpi-panier">—</div>
          <div class="fk-muted">vs mois précédent: <span id="kpi-panier-pct">—</span></div>
        </div>
      </article>
    </section>

    <section style="margin-top:18px" class="fk-grid">
      <article class="fk-card fk-col-4">
        <header class="fk-card__header"><h2 class="fk-card__title">Paragon TTC</h2></header>
        <div class="fk-card__body"><div style="font-size:1.6rem;font-weight:800" id="kpi-paragon">—</div></div>
      </article>
      <article class="fk-card fk-col-4">
        <header class="fk-card__header"><h2 class="fk-card__title">Jours ouvrables</h2></header>
        <div class="fk-card__body"><div style="font-size:1.6rem;font-weight:800" id="kpi-jo">—</div></div>
      </article>
      <article class="fk-card fk-col-4">
        <header class="fk-card__header"><h2 class="fk-card__title">DOM Moy/Jr</h2></header>
        <div class="fk-card__body"><div style="font-size:1.6rem;font-weight:800" id="kpi-dom">—</div></div>
      </article>
    </section>

    <section style="margin-top:24px" aria-label="Table récap mensuelle" class="fk-space-y">
      <h3 class="fk-hide" id="tbl-t">Récap</h3>
      <table class="fk-table is-compact" aria-labelledby="tbl-t">
        <thead>
          <tr><th>Mois</th><th>CA</th><th>Dossiers</th><th>Paragon TTC</th><th>Panier moyen</th><th>Jours ouvrables</th><th>DOM Moy/Jr</th><th>PARTOO</th></tr>
        </thead>
        <tbody id="tbody-recap"></tbody>
      </table>
    </section>
  </main>

  <script src="$JS" defer></script>
  <script>
    const data = $DATA;

    const fmt = (n, opts={})=> (isFinite(n) ? n.toLocaleString('fr-FR', opts) : '—');
    const percent = p => (p===null || isNaN(p) ? '—' : (p>=0? '▲ ' : '▼ ') + Math.abs(p).toFixed(1).replace('.',',') + ' %');

    window.addEventListener('DOMContentLoaded', ()=>{
      const k = data.kpis, ch = data.changes;
      document.getElementById('kpi-mois').textContent = k.mois || '';
      document.getElementById('kpi-mois2').textContent = k.mois || '';
      document.getElementById('kpi-mois3').textContent = k.mois || '';

      document.getElementById('kpi-ca').textContent = '€ ' + fmt(k.CA);
      document.getElementById('kpi-ca-pct').textContent = percent(ch.CA_pct);

      document.getElementById('kpi-dossiers').textContent = fmt(k.DOSSIERS);
      document.getElementById('kpi-dossiers-pct').textContent = percent(ch.DOSSIERS_pct);

      document.getElementById('kpi-panier').textContent = '€ ' + fmt(k.PANIER_MOYEN, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      document.getElementById('kpi-panier-pct').textContent = percent(ch.PANIER_MOYEN_pct);

      document.getElementById('kpi-paragon').textContent = '€ ' + fmt(k.PARAGON_TTC, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      document.getElementById('kpi-jo').textContent = fmt(k.JOURS_OUVRABLES);
      document.getElementById('kpi-dom').textContent = fmt(k.DOM_MOY_JR, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

      const tbody = document.getElementById('tbody-recap');
      tbody.innerHTML = '';
      const keys = ['mois','CA','DOSSIERS','PARAGON TTC','PANIER MOYEN','JOURS OUVRABLES','DOM Moy/Jr','PARTOO'];
      (data.table || []).forEach(row=>{
        const tr = document.createElement('tr');
        keys.forEach(key=>{
          const td = document.createElement('td');
          let v = row[key];
          if(key!=='mois' && v!=null && !Number.isNaN(v)) {
            if(['PANIER MOYEN','PARAGON TTC'].includes(key)) td.textContent = '€ ' + fmt(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            else td.textContent = fmt(v);
          } else {
            td.textContent = v ?? '—';
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    });
  </script>
</body>
</html>
""")

def main():
    data = build_data(IN_CSV)
    data_json = json.dumps(data, ensure_ascii=False)
    html = HTML_TEMPLATE.substitute(CSS=CSS_REL, JS=JS_REL, DATA=data_json)
    Path(OUT_HTML).write_text(html, encoding="utf-8")
    print(f"OK -> {OUT_HTML}")

if __name__ == "__main__":
    main()

