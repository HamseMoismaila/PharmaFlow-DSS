<p align="center">
  <img src="frontend/public/pharmaflow-logo.jpg" alt="PharmaFlow DSS Logo" width="380" />
</p>

<h1 align="center">PharmaFlow DSS</h1>
<p align="center">
  <strong>A Predictive Analytics & Inventory Optimization Decision Support System for Pharmaceutical Supply Chains in Emerging Markets</strong>
</p>
<p align="center">
  Nilai University · Bachelor of Computer Science (Data Science) (Hons) Final Year Project<br/>
  Author: <strong>Hamse Mohamed Ismail</strong> · Supervisor: <strong>Mr. Izrulfizal Saufihamizal Bin Ibrahim</strong>
</p>

---

## Overview

**PharmaFlow DSS** is a local-first, glass-box analytical decision support system designed for private pharmaceutical wholesale importers in **Somaliland** operating across the **45–90 day Berbera–Hargeisa maritime logistics corridor**.

Sitting on top of existing **Odoo 16/17 ERP** exports, PharmaFlow bridges the *"ERP Utilization Gap"* — transforming passive transactional ledgers into forward-looking demand forecasts, dynamic safety stock & reorder points, FEFO batch expiry controls, human-in-the-loop purchase order recommendations, and $N = 30$ Common Random Numbers (CRN) policy benchmarking simulations.

> **Academic Disclosure:** This is an academic decision-support prototype evaluated on an empirically calibrated synthetic dataset (`seed = 42`, 50 oral formulations from the Somali Essential Medicines List, 2019).

---

## Core Modules

1. **Executive Portfolio Health (`/`)** — Portfolio KPIs, demand trends, inventory value by therapeutic class, health distribution, ABC–VED stockout risk, top 5 high-risk SKUs, and recent procurement recommendations.
2. **SKU Forecast Explorer (`/forecasting`)** — Syntetos–Boylan $\text{ADI}/CV^2$ demand quadrant routing (`Smooth`, `Erratic`, `Intermittent`, `Lumpy`) and 6-model comparison (*Auto-ARIMA/SARIMA*, *Prophet*, *XGBoost*, *SBA*, *Moving Average*, *Naive*) over 45-, 60-, and 90-day horizons with 95% confidence ribbons, RMSSE, MAE, and MASE.
3. **Replenishment & Purchase Order Workbench (`/replenishment`)** — Glass-box procurement interface exposing exact substituted equations:
   - Combined-Variance Safety Stock: $SS = z \sqrt{\bar{L}\sigma_d^2 + \bar{d}^2\sigma_L^2}$
   - Dynamic Reorder Point: $ROP = \bar{d}\bar{L} + SS$
   - ABC–VED service targets: Category I (**99% CSL**, $z=2.33$), Category II (**95% CSL**, $z=1.645$), Category III (**90% CSL**, $z=1.28$)
   - FEFO Remaining-Shelf-Life Order Cap ($Q^*$) with **Vital-Item Override Rule**
   - Inline editable order quantities, approval workflow, and CSV / Excel PO export.
4. **Batch Expiry Risk Matrix (`/expiry`)** — Lot-level (`LOT-YYYY-XXXX`) FEFO tracking, expiry horizon timeline, therapeutic class exposure donut, sell-through vs. likely-to-expire analysis, and Critical/High/Medium/Low risk triage.
5. **Simulation Studio (`/simulation`)** — Vectorized 365-day replay ($N = 30$ CRN replications, 95% Student's $t$ CIs) benchmarking *PharmaFlow Dynamic* against *Static 90-Day Buffer*, *Reactive Reorder-at-Zero*, and *Standard Odoo Min-Max* across *Baseline*, *Port-Delay Shock*, *Epidemic Demand Surge*, and *Compound Disaster* scenarios.
6. **Inventory Management (`/inventory`)**, **Data Management (`/data`)** (Odoo CSV/Excel ingestion & 5-table schema validation), and **Settings (`/settings`)**.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons
- **Backend:** Python 3.10+, FastAPI, Uvicorn, DuckDB (embedded OLAP), Pandas, NumPy, SciPy

---

## Quick Start

### 1. Run Backend (FastAPI + DuckDB)
```bash
cd backend
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```
API docs available at `http://127.0.0.1:8000/docs`.

### 2. Run Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173/`.

---

## License

MIT License — open-source academic prototype for reproducible research.
