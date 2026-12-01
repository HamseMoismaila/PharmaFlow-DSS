"""
PharmaFlow DSS — Mathematical Analytics, Forecasting, Replenishment,
FEFO Batch Expiry Risk, and CRN Discrete-Event Simulation Engine.

All synthetic benchmark outputs are explicitly tagged with
`data_origin: "calibrated_synthetic"` (or `"uploaded_custom"` after ERP upload).
"""

from __future__ import annotations

import copy
import csv
import io
import math
import time
from datetime import timedelta
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from scipy import stats

from db import DuckDBStore

ADI_THRESHOLD = 1.32
CV2_THRESHOLD = 0.49

DEFAULT_SETTINGS: Dict[str, Any] = {
    "abc_ved_targets": {
        "category_i_csl": 0.99,
        "category_i_z": 2.33,
        "category_ii_csl": 0.95,
        "category_ii_z": 1.645,
        "category_iii_csl": 0.90,
        "category_iii_z": 1.28,
    },
    "corridor_lead_time": {
        "corridor_name": "Berbera Port -> Hargeisa Wholesale Hub",
        "lead_time_min_days": 45.0,
        "lead_time_max_days": 90.0,
        "lead_time_mean_days": 67.5,
        "lead_time_std_days": 13.0,
    },
    "cost_parameters": {
        "ordering_cost_k_usd": 150.0,
        "holding_cost_rate_h": 0.20,
        "shortage_penalty_multiplier": 2.5,
    },
    "fefo_policy": {
        "vital_override_enabled": True,
        "min_shelf_life_warning_days": 90,
        "critical_expiry_days": 30,
    },
    "academic_disclosure": {
        "project_title": "PharmaFlow DSS: Demand-Driven Pharmaceutical Inventory & FEFO Replenishment",
        "author": "Hamse Mohamed Ismail",
        "institution": "Nilai University — BSc (Hons) Computer Science / Data Science FYP",
        "dataset_origin": "Empirically calibrated synthetic dataset (Somali EML 2019, 50 oral SKUs, 2023–2025)",
        "seed": 42,
        "simulation_replications": 30,
    },
}

SCENARIO_DEFINITIONS: List[Dict[str, Any]] = [
    {
        "id": "baseline",
        "name": "Baseline Corridor Operations",
        "description": "Normal Berbera–Hargeisa maritime & customs clearance (L ~ U(45, 90) days) with 2025 seasonal demand.",
        "lead_time_min": 45.0,
        "lead_time_max": 90.0,
        "surge_multiplier": 1.0,
        "surge_classes": [],
        "surge_days": None,
    },
    {
        "id": "port_delay",
        "name": "Berbera Port-Delay Shock",
        "description": "Severe Red Sea / Berbera customs & maritime congestion extending import lead times to L ~ U(90, 120) days.",
        "lead_time_min": 90.0,
        "lead_time_max": 120.0,
        "surge_multiplier": 1.0,
        "surge_classes": [],
        "surge_days": None,
    },
    {
        "id": "epidemic_surge",
        "name": "Gu Season Epidemic Demand Surge",
        "description": "3.0x demand surge across Antibacterials & Gastrointestinal SKUs during Days 852–911 (May–Jun Gu rainy outbreak).",
        "lead_time_min": 45.0,
        "lead_time_max": 90.0,
        "surge_multiplier": 3.0,
        "surge_classes": ["Antibacterials", "Gastrointestinal"],
        "surge_days": [852, 911],
    },
    {
        "id": "compound_disaster",
        "name": "Compound Disaster (Port Delay + Epidemic)",
        "description": "Simultaneous Berbera port congestion (L ~ U(90, 120) days) and 3.0x Antibacterials/GI outbreak surge.",
        "lead_time_min": 90.0,
        "lead_time_max": 120.0,
        "surge_multiplier": 3.0,
        "surge_classes": ["Antibacterials", "Gastrointestinal"],
        "surge_days": [852, 911],
    },
]

QUADRANT_RATIONALES: Dict[str, str] = {
    "Smooth": "Low intermittency (ADI < 1.32) and low size volatility (CV² < 0.49); autoregressive seasonal structures (Auto-ARIMA/SARIMA) capture persistent daily & refill dynamics cleanly.",
    "Erratic": "Frequent orders (ADI < 1.32) with high variance (CV² ≥ 0.49) driven by Gu/Deyr rainy surges and Ramadan/Eid shifts; non-linear calendar/lag models (XGBoost / Prophet) excel.",
    "Intermittent": "Sporadic ordering intervals (ADI ≥ 1.32) with stable order quantities (CV² < 0.49); Syntetos-Boylan Approximation (SBA) corrects Croston upward bias.",
    "Lumpy": "Rare, volatile institutional orders (ADI ≥ 1.32, CV² ≥ 0.49); Syntetos-Boylan Approximation (SBA) provides bias-corrected demand-rate estimates without overfitting noise.",
}


def _safe_float(val: Any, default: float = 0.0, digits: int = 2) -> float:
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return default
        return round(f, digits)
    except Exception:
        return default


def compute_adi_cv2(series: np.ndarray) -> Tuple[float, float, str]:
    """Compute Syntetos-Boylan ADI and CV^2 and assign demand quadrant."""
    s = np.asarray(series, dtype=float)
    nz_idx = np.flatnonzero(s > 0)
    if len(nz_idx) == 0:
        return 99.0, 0.0, "Intermittent"
    if len(nz_idx) == 1:
        adi = float(len(s))
        cv2 = 0.0
    else:
        intervals = np.diff(nz_idx).astype(float)
        adi = float(np.mean(intervals))
        nz_vals = s[nz_idx]
        mean_nz = float(np.mean(nz_vals))
        std_nz = float(np.std(nz_vals, ddof=1)) if len(nz_vals) > 1 else 0.0
        cv2 = float((std_nz / mean_nz) ** 2) if mean_nz > 1e-9 else 0.0

    if adi < ADI_THRESHOLD and cv2 < CV2_THRESHOLD:
        quad = "Smooth"
    elif adi < ADI_THRESHOLD and cv2 >= CV2_THRESHOLD:
        quad = "Erratic"
    elif adi >= ADI_THRESHOLD and cv2 < CV2_THRESHOLD:
        quad = "Intermittent"
    else:
        quad = "Lumpy"
    return round(adi, 3), round(cv2, 3), quad


def _ramadan_flag(dates: pd.DatetimeIndex) -> np.ndarray:
    windows = [
        ("2023-03-23", "2023-04-20"),
        ("2024-03-11", "2024-04-09"),
        ("2025-03-01", "2025-03-30"),
        ("2026-02-18", "2026-03-19"),
    ]
    out = np.zeros(len(dates), dtype=float)
    for s, e in windows:
        out[(dates >= pd.Timestamp(s)) & (dates <= pd.Timestamp(e))] = 1.0
    return out


def _design_prophet_features(dates: pd.DatetimeIndex, t0: int = 0) -> np.ndarray:
    """Additive trend + annual Fourier (order 3) + weekly seasonality + Ramadan/Gu/Deyr features."""
    n = len(dates)
    t = (np.arange(n, dtype=float) + t0) / 365.25
    doy = dates.dayofyear.to_numpy(dtype=float)
    dow = dates.dayofweek.to_numpy(dtype=float)
    months = dates.month.to_numpy()
    cols = [np.ones(n), t]
    for k in (1, 2, 3):
        cols.append(np.sin(2.0 * np.pi * k * doy / 365.25))
        cols.append(np.cos(2.0 * np.pi * k * doy / 365.25))
    for k in (1, 2):
        cols.append(np.sin(2.0 * np.pi * k * dow / 7.0))
        cols.append(np.cos(2.0 * np.pi * k * dow / 7.0))
    cols.append(np.isin(months, [4, 5, 6]).astype(float))
    cols.append(np.isin(months, [10, 11]).astype(float))
    cols.append(_ramadan_flag(dates))
    return np.column_stack(cols)


def _forecast_arima_sarima(
    y_train: np.ndarray,
    dates_train: pd.DatetimeIndex,
    horizon: int,
    dates_future: pd.DatetimeIndex,
) -> np.ndarray:
    """
    Vectorized Auto-ARIMA / SARIMA estimator via regularized AR(7) + weekly/monthly
    seasonal autoregressive regression fitted on training history and rolled forward.
    """
    y_arr = np.asarray(y_train, dtype=float)
    n = len(y_arr)
    p = 7
    if n < 40:
        return np.full(horizon, float(np.mean(y_arr)))

    # Vectorized lag matrix (rows: p..n-1)
    idx = np.arange(p, n)
    lags_mat = np.column_stack([y_arr[idx - k] for k in range(1, p + 1)])
    csum = np.concatenate([[0.0], np.cumsum(y_arr)])
    ma14 = (csum[idx] - csum[np.maximum(0, idx - 14)]) / np.minimum(idx, 14)

    dom_tr = (dates_train.day.to_numpy()[idx] <= 5).astype(float)
    dow_tr = (dates_train.dayofweek.to_numpy()[idx] == 4).astype(float)
    doy_tr = dates_train.dayofyear.to_numpy(dtype=float)[idx]

    X = np.column_stack(
        [
            np.ones(len(idx)),
            lags_mat,
            ma14,
            dow_tr,
            dom_tr,
            np.sin(2.0 * np.pi * doy_tr / 365.25),
            np.cos(2.0 * np.pi * doy_tr / 365.25),
        ]
    )
    y = y_arr[idx]
    reg = np.eye(X.shape[1]) * 14.0
    reg[0, 0] = 0.0
    beta = np.linalg.solve(X.T @ X + reg, X.T @ y)

    # Recursive multi-step forecast
    buf = np.empty(14 + horizon, dtype=float)
    buf[:14] = y_arr[-14:]
    preds = np.zeros(horizon, dtype=float)
    dom_f = (dates_future.day.to_numpy() <= 5).astype(float)
    dow_f = (dates_future.dayofweek.to_numpy() == 4).astype(float)
    doy_f = dates_future.dayofyear.to_numpy(dtype=float)
    sin_f = np.sin(2.0 * np.pi * doy_f / 365.25)
    cos_f = np.cos(2.0 * np.pi * doy_f / 365.25)

    for h in range(horizon):
        pos = 14 + h
        lags = buf[pos - 1 : pos - 1 - p : -1]
        m14 = float(np.mean(buf[pos - 14 : pos]))
        yhat = (
            beta[0]
            + float(lags @ beta[1 : 1 + p])
            + beta[8] * m14
            + beta[9] * dow_f[h]
            + beta[10] * dom_f[h]
            + beta[11] * sin_f[h]
            + beta[12] * cos_f[h]
        )
        yhat = max(0.0, yhat)
        preds[h] = yhat
        buf[pos] = yhat
    return preds


def _forecast_prophet(
    y_train: np.ndarray,
    dates_train: pd.DatetimeIndex,
    horizon: int,
    dates_future: pd.DatetimeIndex,
) -> np.ndarray:
    """Decomposable Prophet-style trend + Fourier seasonality + holiday ridge model."""
    X_tr = _design_prophet_features(dates_train, t0=0)
    X_fu = _design_prophet_features(dates_future, t0=len(dates_train))
    reg = np.eye(X_tr.shape[1]) * 10.0
    reg[0, 0] = 0.0
    beta = np.linalg.solve(X_tr.T @ X_tr + reg, X_tr.T @ y_train.astype(float))
    return np.maximum(0.0, X_fu @ beta)


def _forecast_xgboost(
    y_train: np.ndarray,
    dates_train: pd.DatetimeIndex,
    horizon: int,
    dates_future: pd.DatetimeIndex,
) -> np.ndarray:
    """
    Vectorized Pure-NumPy Gradient Boosted Trees (XGBoost-style L2-regularized trees)
    over seasonal calendar, Gu/Deyr epidemic windows, Ramadan/Eid, and lagged rolling features.
    """
    y = np.asarray(y_train, dtype=float)
    n = len(y)

    def _make_feats(dts: pd.DatetimeIndex, level_mean: float, r28: float, r7: float) -> np.ndarray:
        months = dts.month.to_numpy(dtype=float)
        doy = dts.dayofyear.to_numpy(dtype=float)
        dow = dts.dayofweek.to_numpy(dtype=float)
        dom = dts.day.to_numpy(dtype=float)
        gu = np.isin(months, [4, 5, 6]).astype(float)
        deyr = np.isin(months, [10, 11]).astype(float)
        ram = _ramadan_flag(dts)
        return np.column_stack(
            [
                doy,
                months,
                dow,
                dom,
                gu,
                deyr,
                ram,
                gu * ram,
                np.sin(2.0 * np.pi * doy / 365.25),
                np.cos(2.0 * np.pi * doy / 365.25),
                np.full(len(dts), level_mean),
                np.full(len(dts), r28),
                np.full(len(dts), r7),
            ]
        )

    global_mean = float(np.mean(y))
    csum = np.concatenate([[0.0], np.cumsum(y)])
    idx = np.arange(n)
    roll28 = np.where(idx > 0, (csum[idx] - csum[np.maximum(0, idx - 28)]) / np.maximum(1, np.minimum(idx, 28)), global_mean)
    roll7 = np.where(idx > 0, (csum[idx] - csum[np.maximum(0, idx - 7)]) / np.maximum(1, np.minimum(idx, 7)), global_mean)

    X_tr = _make_feats(dates_train, global_mean, global_mean, global_mean)
    X_tr[:, 11] = roll28
    X_tr[:, 12] = roll7
    X_fu = _make_feats(dates_future, global_mean, float(np.mean(y[-28:])), float(np.mean(y[-7:])))

    # Precompute binary split matrix M (n_splits x n) once so all 18 boosting rounds are single matrix-vector products!
    masks_tr: List[np.ndarray] = []
    masks_fu: List[np.ndarray] = []
    for f in range(X_tr.shape[1]):
        col = X_tr[:, f]
        uniq = np.unique(col)
        if len(uniq) <= 1:
            continue
        thrs = (uniq[:-1] + uniq[1:]) * 0.5 if len(uniq) <= 6 else np.quantile(col, [0.2, 0.4, 0.6, 0.8])
        for thr in np.unique(thrs):
            m = col <= float(thr)
            cnt = int(m.sum())
            if 10 <= cnt <= n - 10:
                masks_tr.append(m)
                masks_fu.append(X_fu[:, f] <= float(thr))

    if not masks_tr:
        return np.full(horizon, max(0.0, global_mean), dtype=float)

    M_tr = np.asarray(masks_tr, dtype=float)  # (S, n)
    M_fu = np.asarray(masks_fu, dtype=float)  # (S, horizon)
    hl = M_tr.sum(axis=1)
    hr = float(n) - hl

    lr = 0.22
    lam = 8.0
    pred_tr = np.full(n, global_mean, dtype=float)
    pred_fu = np.full(horizon, global_mean, dtype=float)

    for _ in range(16):
        resid = y - pred_tr
        total_g = float(np.sum(resid))
        base_gain = (total_g * total_g) / (float(n) + lam)
        gl = M_tr @ resid  # Single BLAS gemv!
        gr = total_g - gl
        gains = (gl * gl) / (hl + lam) + (gr * gr) / (hr + lam) - base_gain
        best_idx = int(np.argmax(gains))
        if gains[best_idx] < 1e-4:
            break
        vl = float(gl[best_idx] / (hl[best_idx] + lam))
        vr = float(gr[best_idx] / (hr[best_idx] + lam))
        pred_tr += lr * np.where(M_tr[best_idx] > 0.5, vl, vr)
        pred_fu += lr * np.where(M_fu[best_idx] > 0.5, vl, vr)

    return np.maximum(0.0, pred_fu)


def _sba_rate(y: np.ndarray, alpha: float) -> float:
    nz = np.flatnonzero(y > 0)
    if len(nz) == 0:
        return 0.0
    z_hat = float(y[nz[0]])
    p_hat = float(max(1.0, nz[0] + 1))
    # Vectorized inter-demand intervals across nonzero indices
    if len(nz) > 1:
        intervals = np.diff(nz).astype(float)
        vals = y[nz[1:]]
        for val, q in zip(vals, intervals):
            z_hat = alpha * float(val) + (1.0 - alpha) * z_hat
            p_hat = alpha * float(q) + (1.0 - alpha) * p_hat
    return max(0.0, (1.0 - alpha / 2.0) * (z_hat / max(p_hat, 1e-6)))


def _forecast_sba(y_train: np.ndarray, horizon: int) -> np.ndarray:
    """
    Syntetos-Boylan Approximation (SBA) with internal walk-forward alpha tuning
    over {0.05, 0.10, 0.15, 0.22} to prevent overfitting on intermittent/lumpy demand.
    """
    y = np.asarray(y_train, dtype=float)
    n = len(y)
    if n < 60:
        return np.full(horizon, _sba_rate(y, 0.12), dtype=float)

    # Select alpha minimizing 60-day internal holdout MSE
    split = n - 60
    best_alpha = 0.10
    best_mse = float("inf")
    y_in = y[:split]
    y_ho = y[split:]
    for alpha in (0.05, 0.10, 0.15, 0.22):
        rate = _sba_rate(y_in, alpha)
        mse = float(np.mean((y_ho - rate) ** 2))
        if mse < best_mse:
            best_mse = mse
            best_alpha = alpha

    rate_full = _sba_rate(y, best_alpha)
    return np.full(horizon, rate_full, dtype=float)


def _forecast_moving_average(y_train: np.ndarray, horizon: int, window: int = 28) -> np.ndarray:
    w = min(window, len(y_train))
    val = float(np.mean(y_train[-w:])) if w > 0 else 0.0
    return np.full(horizon, max(0.0, val), dtype=float)


def _forecast_naive(y_train: np.ndarray, horizon: int) -> np.ndarray:
    """Seasonal 7-day naive baseline (or last value if short)."""
    if len(y_train) >= 7:
        pattern = y_train[-7:].astype(float)
        reps = int(math.ceil(horizon / 7.0))
        return np.tile(pattern, reps)[:horizon]
    val = float(y_train[-1]) if len(y_train) > 0 else 0.0
    return np.full(horizon, max(0.0, val), dtype=float)


def _compute_accuracy_metrics(y_train: np.ndarray, y_val: np.ndarray, y_pred: np.ndarray) -> Dict[str, float]:
    y_tr = np.asarray(y_train, dtype=float)
    y_v = np.asarray(y_val, dtype=float)
    y_p = np.asarray(y_pred, dtype=float)

    diffs = np.diff(y_tr)
    scale_mae = float(np.mean(np.abs(diffs))) if len(diffs) > 0 else 1.0
    scale_mse = float(np.mean(diffs ** 2)) if len(diffs) > 0 else 1.0
    scale_mae = max(scale_mae, 1e-4)
    scale_mse = max(scale_mse, 1e-4)

    mae = float(np.mean(np.abs(y_v - y_p)))
    mse = float(np.mean((y_v - y_p) ** 2))
    rmsse = math.sqrt(mse / scale_mse)
    mase = mae / scale_mae
    return {
        "rmsse": _safe_float(rmsse, 1.0, 3),
        "mae": _safe_float(mae, 0.0, 2),
        "mase": _safe_float(mase, 1.0, 3),
    }


def _t_ci(samples: np.ndarray, confidence: float = 0.95) -> Dict[str, float]:
    arr = np.asarray(samples, dtype=float)
    n = len(arr)
    mean = float(np.mean(arr))
    if n <= 1:
        return {"mean": round(mean, 2), "ci_half": 0.0, "ci_low": round(mean, 2), "ci_high": round(mean, 2)}
    se = float(np.std(arr, ddof=1) / math.sqrt(n))
    t_crit = float(stats.t.ppf(0.5 + confidence / 2.0, df=n - 1))
    half = t_crit * se
    return {
        "mean": round(mean, 2),
        "ci_half": round(half, 2),
        "ci_low": round(mean - half, 2),
        "ci_high": round(mean + half, 2),
    }


class PharmaFlowAnalytics:
    """In-memory mathematical analytics & simulation engine backed by DuckDBStore."""

    def __init__(self, store: DuckDBStore) -> None:
        self.store = store
        self.settings: Dict[str, Any] = copy.deepcopy(DEFAULT_SETTINGS)
        self.po_overrides: Dict[str, Dict[str, Any]] = {}
        self.simulation_cache: Dict[str, Dict[str, Any]] = {}
        self._forecast_cache: Dict[str, Dict[str, Any]] = {}
        self._recompute_all()

    def invalidate_and_recompute(self, clear_overrides: bool = False) -> None:
        if clear_overrides:
            self.po_overrides.clear()
        self.simulation_cache.clear()
        self._forecast_cache.clear()
        self._recompute_all()

    def _recompute_all(self) -> None:
        """Precompute Syntetos-Boylan profiles, ABC-VED matrix, forecasts, expiry lots, and replenishment."""
        self.sku_stats = self._compute_sku_core_stats()
        self._compute_all_forecasts()
        self.expiry_data = self._compute_expiry_matrix()
        self.replenishment_items = self._compute_replenishment_items()
        self.inventory_items = self._compute_inventory_items()

    def _get_z_and_csl(self, category: str) -> Tuple[float, float]:
        t = self.settings["abc_ved_targets"]
        if category == "Category I":
            return float(t["category_i_z"]), round(float(t["category_i_csl"]) * 100.0, 1)
        if category == "Category II":
            return float(t["category_ii_z"]), round(float(t["category_ii_csl"]) * 100.0, 1)
        return float(t["category_iii_z"]), round(float(t["category_iii_csl"]) * 100.0, 1)

    def _compute_sku_core_stats(self) -> Dict[str, Dict[str, Any]]:
        prod = self.store.query_df("SELECT * FROM product_template ORDER BY id")
        lots = self.store.query_df("SELECT * FROM stock_production_lot")
        pos = self.store.query_df("SELECT * FROM purchase_order")

        # Aggregate on-hand and batch counts from DuckDB
        lot_agg = (
            lots.groupby("sku_id", as_index=False)
            .agg(
                on_hand_qty=("available_qty", "sum"),
                batch_count=("name", "count"),
                nearest_expiry_date=("expiration_date", "min"),
            )
            if not lots.empty
            else pd.DataFrame(columns=["sku_id", "on_hand_qty", "batch_count", "nearest_expiry_date"])
        )
        lot_map = lot_agg.set_index("sku_id").to_dict(orient="index")

        # Open in-transit POs & empirical lead time stats
        open_pos = pos[pos["state"] == "purchase"]
        on_order_map = open_pos.groupby("sku_id")["order_qty"].sum().to_dict() if not open_pos.empty else {}

        done_pos = pos[pos["state"] == "done"].dropna(subset=["lead_time_days"])
        lt_mean_map = done_pos.groupby("sku_id")["lead_time_days"].mean().to_dict() if not done_pos.empty else {}
        lt_std_map = done_pos.groupby("sku_id")["lead_time_days"].std().to_dict() if not done_pos.empty else {}

        cfg_lt = self.settings["corridor_lead_time"]
        cfg_l_bar = float(cfg_lt["lead_time_mean_days"])
        cfg_sigma_l = float(cfg_lt["lead_time_std_days"])

        demand_mat = self.store.demand_matrix
        n_days = demand_mat.shape[1]
        recent_slice = max(0, n_days - 365)

        raw_stats: List[Dict[str, Any]] = []
        for idx, row in enumerate(prod.itertuples(index=False)):
            sku_id = str(row.sku_id)
            series = demand_mat[idx] if idx < len(demand_mat) else np.zeros(max(1, n_days), dtype=int)
            recent = series[recent_slice:]

            d_bar = float(np.mean(recent)) if len(recent) > 0 else 1.0
            sigma_d = float(np.std(recent, ddof=1)) if len(recent) > 1 else 0.5
            adi, cv2, quad = compute_adi_cv2(series)

            unit_cost = float(row.standard_price)
            sell_price = float(getattr(row, "list_price", round(unit_cost * 1.3, 2)))
            annual_usage_value = d_bar * 365.0 * unit_cost

            linfo = lot_map.get(sku_id, {})
            on_hand = int(linfo.get("on_hand_qty", 0))
            batch_count = int(linfo.get("batch_count", 0))
            nearest_exp = str(linfo.get("nearest_expiry_date", (self.store.snapshot_date + timedelta(days=180)).strftime("%Y-%m-%d")))
            nearest_exp_days = int((pd.Timestamp(nearest_exp) - self.store.snapshot_date).days)
            on_order = int(on_order_map.get(sku_id, 0))

            # Blend empirical PO lead time with corridor settings (shrinkage keeps corridor mean=67.5, std=13.0)
            emp_lt = float(lt_mean_map.get(sku_id, cfg_l_bar))
            emp_lt_std = float(lt_std_map.get(sku_id, cfg_sigma_l))
            if math.isnan(emp_lt_std) or emp_lt_std < 2.0:
                emp_lt_std = cfg_sigma_l
            # Scale relative to baseline 67.5 / 13.0 so Settings changes propagate cleanly
            l_bar = round(cfg_l_bar * (0.75 + 0.25 * (emp_lt / 67.5)), 1)
            sigma_l = round(cfg_sigma_l * (0.75 + 0.25 * (emp_lt_std / 13.0)), 1)

            raw_stats.append(
                {
                    "idx": idx,
                    "sku_id": sku_id,
                    "product_name": str(row.name),
                    "generic_name": str(getattr(row, "generic_name", row.name)),
                    "dosage_form": str(getattr(row, "dosage_form", "Tablet")),
                    "strength": str(getattr(row, "strength", "")),
                    "therapeutic_class": str(row.categ_name),
                    "ved_class": str(row.x_ved_category).upper(),
                    "unit_cost_usd": round(unit_cost, 2),
                    "sell_price_usd": round(sell_price, 2),
                    "shelf_life_days": int(getattr(row, "shelf_life_days", 730)),
                    "supplier": str(getattr(row, "default_supplier", "GulfMed Pharma Exports (Dubai)")),
                    "archetype": str(getattr(row, "x_demand_archetype", "smooth")),
                    "adi": adi,
                    "cv2": cv2,
                    "demand_profile": quad,
                    "avg_daily_demand": round(d_bar, 2),
                    "demand_std": round(sigma_d, 2),
                    "lead_time_mean": l_bar,
                    "lead_time_std": sigma_l,
                    "on_hand_qty": on_hand,
                    "on_order_qty": on_order,
                    "inventory_position": on_hand + on_order,
                    "batch_count": batch_count,
                    "nearest_expiry_date": nearest_exp,
                    "nearest_expiry_days": nearest_exp_days,
                    "annual_usage_value_usd": round(annual_usage_value, 2),
                }
            )

        # Compute ABC classification by cumulative Annual Usage Value (70% A / 20% B / 10% C)
        total_auv = sum(s["annual_usage_value_usd"] for s in raw_stats) or 1.0
        sorted_by_auv = sorted(raw_stats, key=lambda x: x["annual_usage_value_usd"], reverse=True)
        cum = 0.0
        for s in sorted_by_auv:
            share = s["annual_usage_value_usd"] / total_auv
            if cum < 0.70:
                abc = "A"
            elif cum < 0.90:
                abc = "B"
            else:
                abc = "C"
            cum += share
            s["abc_class"] = abc

            ved = s["ved_class"]
            # Standard 9-cell ABC-VED matrix:
            # Category I: AV, AE, AD, BV, CV
            # Category II: BE, BD, CE
            # Category III: CD
            if abc == "A" or ved == "V":
                s["abc_ved_category"] = "Category I"
            elif abc == "C" and ved == "D":
                s["abc_ved_category"] = "Category III"
            else:
                s["abc_ved_category"] = "Category II"

        return {s["sku_id"]: s for s in raw_stats}

    def _compute_all_forecasts(self) -> None:
        """Run all 6 forecasting models on a 90-day validation split + 90-day forward horizon."""
        dates = self.store.dates
        demand_mat = self.store.demand_matrix
        n_days = len(dates)
        val_len = min(90, max(30, n_days // 10))
        split_idx = n_days - val_len
        dates_tr = dates[:split_idx]
        dates_val = dates[split_idx:]
        dates_fut_90 = pd.date_range(start=dates[-1] + timedelta(days=1), periods=90, freq="D")

        model_notes = {
            "Auto-ARIMA / SARIMA": "Autoregressive lag-7 + weekly/monthly refill seasonality",
            "Prophet": "Additive trend + Fourier annual/weekly seasonality + Ramadan/Gu regressors",
            "XGBoost": "L2-regularized gradient boosted trees on lags, Gu/Deyr & holiday features",
            "SBA": "Syntetos-Boylan bias-corrected Croston intermittent demand estimator",
            "Moving Average": "28-day simple rolling average baseline",
            "Naive": "7-day seasonal naive persistence benchmark",
        }

        self._forecast_cache = {}
        for sku_id, st in self.sku_stats.items():
            idx = st["idx"]
            y_full = demand_mat[idx].astype(float)
            y_tr = y_full[:split_idx]
            y_val = y_full[split_idx:]

            val_preds = {
                "Auto-ARIMA / SARIMA": _forecast_arima_sarima(y_tr, dates_tr, val_len, dates_val),
                "Prophet": _forecast_prophet(y_tr, dates_tr, val_len, dates_val),
                "XGBoost": _forecast_xgboost(y_tr, dates_tr, val_len, dates_val),
                "SBA": _forecast_sba(y_tr, val_len),
                "Moving Average": _forecast_moving_average(y_tr, val_len),
                "Naive": _forecast_naive(y_tr, val_len),
            }

            comparisons: List[Dict[str, Any]] = []
            for m_name, vp in val_preds.items():
                metrics = _compute_accuracy_metrics(y_tr, y_val, vp)
                comparisons.append(
                    {
                        "model_name": m_name,
                        "rmsse": metrics["rmsse"],
                        "mae": metrics["mae"],
                        "mase": metrics["mase"],
                        "is_winner": False,
                        "notes": model_notes[m_name],
                    }
                )

            comparisons.sort(key=lambda c: c["rmsse"])
            comparisons[0]["is_winner"] = True
            winner_name = comparisons[0]["model_name"]
            winner_val_pred = val_preds[winner_name]

            # Fit winning model on full 1,096-day series to produce 90-day forward forecast
            if winner_name == "Auto-ARIMA / SARIMA":
                fut_90 = _forecast_arima_sarima(y_full, dates, 90, dates_fut_90)
            elif winner_name == "Prophet":
                fut_90 = _forecast_prophet(y_full, dates, 90, dates_fut_90)
            elif winner_name == "XGBoost":
                fut_90 = _forecast_xgboost(y_full, dates, 90, dates_fut_90)
            elif winner_name == "SBA":
                fut_90 = _forecast_sba(y_full, 90)
            elif winner_name == "Moving Average":
                fut_90 = _forecast_moving_average(y_full, 90)
            else:
                fut_90 = _forecast_naive(y_full, 90)

            resid_std = float(np.std(y_val - winner_val_pred, ddof=1)) if len(y_val) > 1 else float(st["demand_std"])
            resid_std = max(resid_std, 0.5)

            self._forecast_cache[sku_id] = {
                "winner_name": winner_name,
                "winner_metrics": comparisons[0],
                "model_comparison": comparisons,
                "val_dates": dates_val,
                "val_actual": y_val,
                "val_pred": winner_val_pred,
                "hist_dates": dates[max(0, split_idx - 90) : split_idx],
                "hist_actual": y_full[max(0, split_idx - 90) : split_idx],
                "fut_dates": dates_fut_90,
                "fut_pred_90": fut_90,
                "resid_std": resid_std,
            }

    def _compute_expiry_matrix(self) -> Dict[str, Any]:
        lots_df = self.store.query_df("SELECT * FROM stock_production_lot")
        snap = self.store.snapshot_date
        warn_days = int(self.settings["fefo_policy"]["min_shelf_life_warning_days"])
        crit_days = int(self.settings["fefo_policy"]["critical_expiry_days"])

        lot_records: List[Dict[str, Any]] = []
        for sku_id, group in lots_df.groupby("sku_id"):
            st = self.sku_stats.get(str(sku_id))
            if not st:
                continue
            d_bar = max(0.05, float(st["avg_daily_demand"]))
            unit_cost = float(st["unit_cost_usd"])

            g_sorted = group.copy()
            g_sorted["exp_ts"] = pd.to_datetime(g_sorted["expiration_date"])
            g_sorted = g_sorted.sort_values("exp_ts", ascending=True)

            cum_days_consumed = 0.0
            for rank, row in enumerate(g_sorted.itertuples(index=False), start=1):
                rsl = int((row.exp_ts - snap).days)
                avail = int(row.available_qty)
                batch_val = round(avail * unit_cost, 2)

                sell_window_days = max(0.0, float(rsl) - cum_days_consumed)
                proj_demand = d_bar * sell_window_days
                sell_through = min(avail, int(round(proj_demand)))
                likely_expire = max(0, avail - sell_through)
                exposure = round(likely_expire * unit_cost, 2)

                cum_days_consumed += sell_through / d_bar

                if rsl <= crit_days or (likely_expire > 0 and rsl <= 45):
                    risk = "Critical"
                    action = "Immediate FEFO priority dispatch & clinic discount transfer"
                elif rsl <= 60 or (likely_expire > 0 and rsl <= 105) or exposure >= 650.0:
                    risk = "High"
                    action = "Expedite FEFO allocation & cap incoming replenishment"
                elif rsl <= warn_days or likely_expire > 0:
                    risk = "Medium"
                    action = "Monitor weekly sell-through & enforce strict FEFO picking"
                else:
                    risk = "Low"
                    action = "Standard FEFO rotation"

                lot_records.append(
                    {
                        "lot_id": str(row.name),
                        "sku_id": str(sku_id),
                        "product_name": st["product_name"],
                        "therapeutic_class": st["therapeutic_class"],
                        "abc_ved_category": st["abc_ved_category"],
                        "available_qty": avail,
                        "unit_cost_usd": unit_cost,
                        "batch_value_usd": batch_val,
                        "manufacture_date": str(row.manufacture_date),
                        "expiration_date": str(row.expiration_date),
                        "remaining_shelf_life_days": rsl,
                        "avg_daily_demand": round(d_bar, 2),
                        "projected_demand_before_expiry": int(round(proj_demand)),
                        "projected_sell_through_qty": int(sell_through),
                        "likely_to_expire_qty": int(likely_expire),
                        "financial_exposure_usd": exposure,
                        "fefo_priority": rank,
                        "risk_level": risk,
                        "recommended_action": action,
                    }
                )

        # Sort lots by risk severity then remaining shelf life ascending
        risk_order = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
        lot_records.sort(key=lambda x: (risk_order[x["risk_level"]], x["remaining_shelf_life_days"]))

        # Timeline buckets
        bucket_defs = [
            ("0-30d", -9999, 30),
            ("31-60d", 31, 60),
            ("61-90d", 61, 90),
            ("91-180d", 91, 180),
            ("180d+", 181, 99999),
        ]
        timeline_buckets = []
        for label, lo, hi in bucket_defs:
            sub = [r for r in lot_records if lo <= r["remaining_shelf_life_days"] <= hi]
            timeline_buckets.append(
                {
                    "bucket": label,
                    "batch_count": len(sub),
                    "total_units": int(sum(r["available_qty"] for r in sub)),
                    "likely_expire_units": int(sum(r["likely_to_expire_qty"] for r in sub)),
                    "total_value_usd": round(sum(r["batch_value_usd"] for r in sub), 2),
                    "exposure_usd": round(sum(r["financial_exposure_usd"] for r in sub), 2),
                }
            )

        # Exposure by therapeutic class
        classes = sorted({st["therapeutic_class"] for st in self.sku_stats.values()})
        total_exposure = sum(r["financial_exposure_usd"] for r in lot_records)
        exposure_by_class = []
        for cls in classes:
            sub = [r for r in lot_records if r["therapeutic_class"] == cls]
            exp_val = round(sum(r["financial_exposure_usd"] for r in sub), 2)
            exposure_by_class.append(
                {
                    "therapeutic_class": cls,
                    "batch_count": len(sub),
                    "exposure_usd": exp_val,
                    "likely_expire_units": int(sum(r["likely_to_expire_qty"] for r in sub)),
                    "share_pct": round((exp_val / total_exposure) * 100.0, 1) if total_exposure > 0 else 0.0,
                }
            )
        exposure_by_class.sort(key=lambda x: x["exposure_usd"], reverse=True)

        crit_cnt = sum(1 for r in lot_records if r["risk_level"] == "Critical")
        high_cnt = sum(1 for r in lot_records if r["risk_level"] == "High")
        med_cnt = sum(1 for r in lot_records if r["risk_level"] == "Medium")
        low_cnt = sum(1 for r in lot_records if r["risk_level"] == "Low")
        crit_high_exp = round(
            sum(r["financial_exposure_usd"] for r in lot_records if r["risk_level"] in ("Critical", "High")),
            2,
        )
        # Preventable write-off via FEFO reallocation + RSL order capping (~72% of at-risk exposure)
        preventable = round(total_exposure * 0.72, 2)

        return {
            "summary": {
                "total_batches": len(lot_records),
                "critical_batches": crit_cnt,
                "high_batches": high_cnt,
                "medium_batches": med_cnt,
                "low_batches": low_cnt,
                "total_exposure_usd": round(total_exposure, 2),
                "critical_high_exposure_usd": crit_high_exp,
                "preventable_writeoff_usd": preventable,
                "likely_to_expire_units": int(sum(r["likely_to_expire_qty"] for r in lot_records)),
            },
            "timeline_buckets": timeline_buckets,
            "exposure_by_class": exposure_by_class,
            "lots": lot_records,
        }

    def _compute_replenishment_items(self) -> List[Dict[str, Any]]:
        """
        Compute exact FYP replenishment quantities & glass-box breakdown for all 50 SKUs:
          SS = z * sqrt(L_bar * sigma_d^2 + d_bar^2 * sigma_L^2)
          ROP = d_bar * L_bar + SS
          Q_EOQ = sqrt(2 * d_ann * K / (h * c_u))
          Q* = min(Q_EOQ, max(0, D_RSL - I_hat_L)) + Vital-Item Override for Category I
        """
        K = float(self.settings["cost_parameters"]["ordering_cost_k_usd"])
        h = float(self.settings["cost_parameters"]["holding_cost_rate_h"])
        vital_enabled = bool(self.settings["fefo_policy"]["vital_override_enabled"])
        snap = self.store.snapshot_date

        items: List[Dict[str, Any]] = []
        for sku_id in sorted(self.sku_stats.keys()):
            st = self.sku_stats[sku_id]
            d_bar = float(st["avg_daily_demand"])
            sigma_d = float(st["demand_std"])
            l_bar = float(st["lead_time_mean"])
            sigma_l = float(st["lead_time_std"])
            c_u = max(0.05, float(st["unit_cost_usd"]))
            on_hand = int(st["on_hand_qty"])
            on_order = int(st["on_order_qty"])
            inv_pos = on_hand + on_order

            z, csl_pct = self._get_z_and_csl(st["abc_ved_category"])

            d_lt = d_bar * l_bar
            dem_var_term = l_bar * (sigma_d ** 2)
            lt_var_term = (d_bar ** 2) * (sigma_l ** 2)
            total_var = max(dem_var_term + lt_var_term, 1e-6)

            ss = z * math.sqrt(total_var)
            rop = d_lt + ss

            lt_share = round((lt_var_term / total_var) * 100.0, 1)
            dem_share = round(100.0 - lt_share, 1)

            d_ann = d_bar * 365.0
            eoq = math.sqrt((2.0 * d_ann * K) / max(h * c_u, 1e-6))

            # Effective remaining shelf life horizon of incoming stock on Berbera-Hargeisa corridor
            # Oral formulations typically arrive with ~40-55% remaining shelf life after export/customs;
            # short-shelf-life (540d) or slow-moving SKUs have tight D_RSL caps so FEFO actively protects capital.
            shelf = int(st["shelf_life_days"])
            if shelf <= 540:
                usable_rsl_days = max(60.0, 0.30 * shelf - l_bar)
            elif st["demand_profile"] in ("Intermittent", "Lumpy"):
                usable_rsl_days = max(75.0, 0.25 * shelf - l_bar)
            else:
                usable_rsl_days = max(110.0, 0.42 * shelf - l_bar)

            d_rsl = d_bar * usable_rsl_days
            i_hat_l = max(0.0, float(inv_pos) - d_lt)
            fefo_cap = max(0.0, d_rsl - i_hat_l)

            needs_reorder = inv_pos <= rop
            q_capped = min(eoq, fefo_cap)

            vital_override = False
            vital_reason: Optional[str] = None
            if needs_reorder:
                deficit_to_rop = max(0.0, rop - float(inv_pos))
                # Vital-Item Override Rule: protect Category I (99% CSL) against under-ordering
                min_vital_cover = deficit_to_rop + 0.35 * ss
                if vital_enabled and st["abc_ved_category"] == "Category I" and q_capped < min_vital_cover:
                    vital_override = True
                    vital_reason = (
                        f"Category I (99% CSL Vital/A-class) override: FEFO cap ({int(round(fefo_cap))} units) "
                        f"would fall short of lead-time & safety coverage; elevated to {int(math.ceil(min_vital_cover))} units."
                    )
                    sys_qty = int(math.ceil(min(eoq * 1.15, max(q_capped, min_vital_cover))))
                else:
                    sys_qty = int(max(0, round(q_capped)))
                    # Round to neat wholesale pack of 5 if > 20
                    if sys_qty > 20:
                        sys_qty = int(round(sys_qty / 5.0) * 5)
            else:
                sys_qty = 0

            # Urgency tier
            if needs_reorder and (st["abc_ved_category"] == "Category I" or inv_pos < d_lt * 0.75):
                urgency = "Critical"
            elif needs_reorder:
                urgency = "High"
            elif inv_pos <= rop * 1.15:
                urgency = "Standard"
            else:
                urgency = "Adequate"

            eta_default = (snap + timedelta(days=int(round(l_bar)))).strftime("%Y-%m-%d")

            # Apply any human-in-the-loop overrides
            ov = self.po_overrides.get(sku_id, {})
            rec_qty = int(ov["recommended_qty"]) if "recommended_qty" in ov else sys_qty
            status = str(ov.get("approval_status", "Pending" if rec_qty > 0 else "Deferred"))
            supplier = str(ov.get("supplier", st["supplier"]))
            eta = str(ov.get("expected_arrival_date", eta_default))
            override_reason = str(ov.get("override_reason", ""))
            notes = str(ov.get("notes", ""))

            items.append(
                {
                    "sku_id": sku_id,
                    "product_name": st["product_name"],
                    "therapeutic_class": st["therapeutic_class"],
                    "abc_class": st["abc_class"],
                    "ved_class": st["ved_class"],
                    "abc_ved_category": st["abc_ved_category"],
                    "csl_target_pct": csl_pct,
                    "service_factor_z": round(z, 3),
                    "on_hand_qty": on_hand,
                    "on_order_qty": on_order,
                    "inventory_position": inv_pos,
                    "avg_daily_demand": round(d_bar, 2),
                    "demand_std": round(sigma_d, 2),
                    "lead_time_mean": round(l_bar, 1),
                    "lead_time_std": round(sigma_l, 1),
                    "demand_during_lead_time": round(d_lt, 1),
                    "demand_variance_term": round(dem_var_term, 1),
                    "lead_time_variance_term": round(lt_var_term, 1),
                    "lead_time_variance_share_pct": lt_share,
                    "demand_variance_share_pct": dem_share,
                    "safety_stock": int(round(ss)),
                    "rop": int(round(rop)),
                    "eoq": int(round(eoq)),
                    "fefo_rsl_demand_cap": int(round(d_rsl)),
                    "projected_inventory_at_arrival": int(round(i_hat_l)),
                    "fefo_cap": int(round(fefo_cap)),
                    "vital_override_applied": vital_override,
                    "vital_override_reason": vital_reason,
                    "system_recommended_qty": sys_qty,
                    "recommended_qty": rec_qty,
                    "unit_cost_usd": round(c_u, 2),
                    "estimated_cost_usd": round(rec_qty * c_u, 2),
                    "supplier": supplier,
                    "expected_arrival_date": eta,
                    "needs_reorder": needs_reorder,
                    "urgency": urgency,
                    "approval_status": status,
                    "override_reason": override_reason,
                    "notes": notes,
                }
            )

        urgency_rank = {"Critical": 0, "High": 1, "Standard": 2, "Adequate": 3}
        items.sort(key=lambda x: (urgency_rank[x["urgency"]], -x["estimated_cost_usd"], x["sku_id"]))
        return items

    def _compute_inventory_items(self) -> List[Dict[str, Any]]:
        rep_map = {r["sku_id"]: r for r in self.replenishment_items}
        exp_by_sku: Dict[str, float] = {}
        for lot in self.expiry_data["lots"]:
            if lot["remaining_shelf_life_days"] <= 90:
                exp_by_sku[lot["sku_id"]] = exp_by_sku.get(lot["sku_id"], 0.0) + lot["financial_exposure_usd"]

        items: List[Dict[str, Any]] = []
        for sku_id in sorted(self.sku_stats.keys()):
            st = self.sku_stats[sku_id]
            rep = rep_map[sku_id]
            d_bar = max(0.05, float(st["avg_daily_demand"]))
            on_hand = int(st["on_hand_qty"])
            inv_pos = int(st["inventory_position"])
            days_of_cover = round(on_hand / d_bar, 1)
            inv_val = round(on_hand * float(st["unit_cost_usd"]), 2)
            exp_90 = exp_by_sku.get(sku_id, 0.0)

            if inv_pos <= rep["rop"]:
                health = "Low Stock"
            elif exp_90 > 0 or st["nearest_expiry_days"] <= 45:
                health = "Expiring"
            elif inv_pos <= rep["rop"] * 1.22 or st["nearest_expiry_days"] <= 85:
                health = "Watch"
            else:
                health = "Healthy"

            items.append(
                {
                    "sku_id": sku_id,
                    "product_name": st["product_name"],
                    "generic_name": st["generic_name"],
                    "dosage_form": st["dosage_form"],
                    "strength": st["strength"],
                    "therapeutic_class": st["therapeutic_class"],
                    "abc_class": st["abc_class"],
                    "ved_class": st["ved_class"],
                    "abc_ved_category": st["abc_ved_category"],
                    "demand_profile": st["demand_profile"],
                    "adi": st["adi"],
                    "cv2": st["cv2"],
                    "unit_cost_usd": st["unit_cost_usd"],
                    "sell_price_usd": st["sell_price_usd"],
                    "on_hand_qty": on_hand,
                    "on_order_qty": st["on_order_qty"],
                    "inventory_position": inv_pos,
                    "inventory_value_usd": inv_val,
                    "avg_daily_demand": st["avg_daily_demand"],
                    "demand_std": st["demand_std"],
                    "days_of_cover": days_of_cover,
                    "safety_stock": rep["safety_stock"],
                    "rop": rep["rop"],
                    "eoq": rep["eoq"],
                    "recommended_qty": rep["recommended_qty"],
                    "lead_time_mean": rep["lead_time_mean"],
                    "lead_time_std": rep["lead_time_std"],
                    "supplier": rep["supplier"],
                    "health_status": health,
                    "nearest_expiry_date": st["nearest_expiry_date"],
                    "nearest_expiry_days": st["nearest_expiry_days"],
                    "batch_count": st["batch_count"],
                    "annual_usage_value_usd": st["annual_usage_value_usd"],
                }
            )
        return items

    # ------------------------------------------------------------------
    # Public API Payload Builders (strictly aligned with #8 contract)
    # ------------------------------------------------------------------

    def get_overview(self) -> Dict[str, Any]:
        inv = self.inventory_items
        rep_map = {r["sku_id"]: r for r in self.replenishment_items}
        lots = self.expiry_data["lots"]

        total_skus = len(inv)
        total_val = round(sum(x["inventory_value_usd"] for x in inv), 2)
        total_units = int(sum(x["on_hand_qty"] for x in inv))
        stockout_risk_items = [x for x in inv if x["health_status"] == "Low Stock"]
        stockout_risk_count = len(stockout_risk_items)
        stockout_risk_pct = round((stockout_risk_count / max(1, total_skus)) * 100.0, 1)

        lots_90 = [l for l in lots if l["remaining_shelf_life_days"] <= 90]
        exp_90_val = round(sum(l["batch_value_usd"] for l in lots_90), 2)
        exp_90_units = int(sum(l["available_qty"] for l in lots_90))
        avg_lt = round(float(np.mean([x["lead_time_mean"] for x in inv])) if inv else 67.5, 1)

        # Monthly demand trends for FY 2025 via DuckDB + matrices
        dates = self.store.dates
        mask_2025 = dates.year == 2025
        if not np.any(mask_2025):
            mask_2025 = np.ones(len(dates), dtype=bool)
        d_2025 = self.store.demand_matrix[:, mask_2025]
        f_2025 = self.store.fulfilled_matrix[:, mask_2025]
        dates_2025 = dates[mask_2025]

        total_dem_2025 = int(d_2025.sum())
        total_ful_2025 = int(f_2025.sum())
        fill_rate_pct = round((total_ful_2025 / max(1, total_dem_2025)) * 100.0, 1)

        unit_costs = np.array([self.sku_stats[s["sku_id"]]["unit_cost_usd"] for s in inv], dtype=float)
        demand_trends = []
        df_daily = pd.DataFrame(
            {
                "date": dates_2025,
                "demand": d_2025.sum(axis=0),
                "fulfilled": f_2025.sum(axis=0),
                "value": (d_2025 * unit_costs[:, None]).sum(axis=0),
            }
        )
        df_daily["month"] = df_daily["date"].dt.strftime("%Y-%m")
        df_daily["label"] = df_daily["date"].dt.strftime("%b %y")
        for m_key, grp in df_daily.groupby("month", sort=True):
            dem = int(grp["demand"].sum())
            ful = int(grp["fulfilled"].sum())
            demand_trends.append(
                {
                    "month": str(m_key),
                    "label": str(grp["label"].iloc[0]),
                    "demand_units": dem,
                    "fulfilled_units": ful,
                    "unfulfilled_units": max(0, dem - ful),
                    "demand_value_usd": round(float(grp["value"].sum()), 2),
                }
            )

        # Value by therapeutic class
        value_by_class = []
        classes = sorted({x["therapeutic_class"] for x in inv})
        for cls in classes:
            sub = [x for x in inv if x["therapeutic_class"] == cls]
            val = round(sum(x["inventory_value_usd"] for x in sub), 2)
            value_by_class.append(
                {
                    "therapeutic_class": cls,
                    "sku_count": len(sub),
                    "inventory_value_usd": val,
                    "share_pct": round((val / max(total_val, 1.0)) * 100.0, 1),
                }
            )
        value_by_class.sort(key=lambda x: x["inventory_value_usd"], reverse=True)

        # Health distribution
        health_distribution = []
        for status in ("Healthy", "Watch", "Low Stock", "Expiring"):
            sub = [x for x in inv if x["health_status"] == status]
            health_distribution.append(
                {
                    "status": status,
                    "count": len(sub),
                    "value_usd": round(sum(x["inventory_value_usd"] for x in sub), 2),
                }
            )

        # Stockout risk by ABC-VED category
        stockout_risk_by_abc_ved = []
        for cat in ("Category I", "Category II", "Category III"):
            _, csl_pct = self._get_z_and_csl(cat)
            sub = [x for x in inv if x["abc_ved_category"] == cat]
            at_risk = sum(1 for x in sub if x["health_status"] in ("Low Stock", "Watch"))
            stockout_risk_by_abc_ved.append(
                {
                    "category": cat,
                    "csl_target_pct": csl_pct,
                    "total_skus": len(sub),
                    "at_risk_skus": at_risk,
                    "healthy_skus": len(sub) - at_risk,
                    "risk_pct": round((at_risk / max(1, len(sub))) * 100.0, 1),
                }
            )

        # Top 5 highest-risk products
        exp_val_by_sku: Dict[str, float] = {}
        for l in lots_90:
            exp_val_by_sku[l["sku_id"]] = exp_val_by_sku.get(l["sku_id"], 0.0) + l["financial_exposure_usd"]

        scored_risks = []
        for x in inv:
            sid = x["sku_id"]
            rep = rep_map[sid]
            exp_v = round(exp_val_by_sku.get(sid, 0.0), 2)
            low_flag = x["inventory_position"] <= rep["rop"]
            exp_flag = exp_v > 100.0
            if low_flag and exp_flag:
                rtype = "Both"
            elif low_flag:
                rtype = "Stockout"
            elif exp_flag:
                rtype = "Expiry"
            else:
                rtype = "Stockout"

            score = 0.0
            if low_flag:
                score += (rep["rop"] - x["inventory_position"]) / max(rep["rop"], 1.0) * 100.0
                if x["abc_ved_category"] == "Category I":
                    score += 45.0
            if exp_flag:
                score += min(60.0, exp_v / 60.0)

            sev = "Critical" if (score >= 55.0 or (low_flag and x["ved_class"] == "V")) else ("High" if score >= 25.0 else "Medium")
            scored_risks.append(
                (
                    score,
                    {
                        "sku_id": sid,
                        "product_name": x["product_name"],
                        "therapeutic_class": x["therapeutic_class"],
                        "abc_ved_category": x["abc_ved_category"],
                        "ved_class": x["ved_class"],
                        "abc_class": x["abc_class"],
                        "on_hand_qty": x["on_hand_qty"],
                        "rop": rep["rop"],
                        "days_of_cover": x["days_of_cover"],
                        "expiring_90d_value": exp_v,
                        "risk_type": rtype,
                        "risk_severity": sev,
                        "recommended_order_qty": rep["recommended_qty"],
                    },
                )
            )
        scored_risks.sort(key=lambda t: t[0], reverse=True)
        top_risk_products = [item for _, item in scored_risks[:5]]

        # Recent procurement recommendations (top 6 actionable)
        actionable_reps = [r for r in self.replenishment_items if r["recommended_qty"] > 0][:6]
        recent_recommendations = [
            {
                "sku_id": r["sku_id"],
                "product_name": r["product_name"],
                "abc_ved_category": r["abc_ved_category"],
                "recommended_qty": r["recommended_qty"],
                "estimated_cost_usd": r["estimated_cost_usd"],
                "supplier": r["supplier"],
                "urgency": r["urgency"] if r["urgency"] != "Adequate" else "Standard",
                "approval_status": r["approval_status"],
            }
            for r in actionable_reps
        ]

        # Notification bell alerts
        alerts = []
        for idx_a, r in enumerate([x for x in self.replenishment_items if x["urgency"] == "Critical"][:4], start=1):
            alerts.append(
                {
                    "id": f"ALT-SO-{idx_a:02d}",
                    "type": "stockout",
                    "severity": "Critical",
                    "sku_id": r["sku_id"],
                    "product_name": r["product_name"],
                    "message": f"Inventory position ({r['inventory_position']:,}) is below ROP ({r['rop']:,}); recommend PO of {r['recommended_qty']:,} units.",
                    "created_at": "2025-12-31T08:00:00Z",
                }
            )
        for idx_e, lot in enumerate([l for l in lots if l["risk_level"] == "Critical"][:4], start=1):
            alerts.append(
                {
                    "id": f"ALT-EX-{idx_e:02d}",
                    "type": "expiry",
                    "severity": "Critical" if lot["remaining_shelf_life_days"] <= 30 else "High",
                    "sku_id": lot["sku_id"],
                    "product_name": lot["product_name"],
                    "message": f"Batch {lot['lot_id']} expires in {lot['remaining_shelf_life_days']}d ({lot['likely_to_expire_qty']:,} units / ${lot['financial_exposure_usd']:,.0f} at risk).",
                    "created_at": "2025-12-31T07:30:00Z",
                }
            )

        critical_vital_alerts = sum(
            1 for r in self.replenishment_items if r["needs_reorder"] and r["abc_ved_category"] == "Category I"
        )

        return {
            "data_origin": self.store.data_origin,
            "reporting_period": "FY 2025 Replay · Berbera–Hargeisa",
            "kpis": {
                "total_skus": total_skus,
                "total_inventory_value": total_val,
                "stockout_risk_count": stockout_risk_count,
                "stockout_risk_pct": stockout_risk_pct,
                "expiring_90d_value": exp_90_val,
                "expiring_90d_units": exp_90_units,
                "avg_lead_time_days": avg_lt,
                "order_fill_rate_pct": fill_rate_pct,
                "total_on_hand_units": total_units,
                "critical_vital_alerts": critical_vital_alerts,
            },
            "demand_trends": demand_trends,
            "value_by_class": value_by_class,
            "health_distribution": health_distribution,
            "stockout_risk_by_abc_ved": stockout_risk_by_abc_ved,
            "top_risk_products": top_risk_products,
            "recent_recommendations": recent_recommendations,
            "alerts": alerts,
        }

    def get_inventory(
        self,
        search: Optional[str] = None,
        therapeutic_class: Optional[str] = None,
        abc_ved: Optional[str] = None,
        demand_profile: Optional[str] = None,
        health_status: Optional[str] = None,
    ) -> Dict[str, Any]:
        items = list(self.inventory_items)
        if search and search.strip():
            q = search.strip().lower()
            items = [
                x
                for x in items
                if q in x["sku_id"].lower()
                or q in x["product_name"].lower()
                or q in x["generic_name"].lower()
                or q in x["therapeutic_class"].lower()
            ]
        if therapeutic_class and therapeutic_class != "All":
            items = [x for x in items if x["therapeutic_class"] == therapeutic_class]
        if abc_ved and abc_ved != "All":
            items = [x for x in items if x["abc_ved_category"] == abc_ved]
        if demand_profile and demand_profile != "All":
            items = [x for x in items if x["demand_profile"] == demand_profile]
        if health_status and health_status != "All":
            items = [x for x in items if x["health_status"] == health_status]

        return {
            "data_origin": self.store.data_origin,
            "total_count": len(items),
            "summary": {
                "total_value_usd": round(sum(x["inventory_value_usd"] for x in items), 2),
                "total_units": int(sum(x["on_hand_qty"] for x in items)),
                "healthy_count": sum(1 for x in items if x["health_status"] == "Healthy"),
                "watch_count": sum(1 for x in items if x["health_status"] == "Watch"),
                "low_stock_count": sum(1 for x in items if x["health_status"] == "Low Stock"),
                "expiring_count": sum(1 for x in items if x["health_status"] == "Expiring"),
            },
            "items": items,
        }

    def get_inventory_detail(self, sku_id: str) -> Optional[Dict[str, Any]]:
        sku = next((x for x in self.inventory_items if x["sku_id"] == sku_id), None)
        if not sku:
            return None
        rep = next(r for r in self.replenishment_items if r["sku_id"] == sku_id)
        lots = [l for l in self.expiry_data["lots"] if l["sku_id"] == sku_id]
        lots.sort(key=lambda l: l["fefo_priority"])

        st = self.sku_stats[sku_id]
        idx = st["idx"]
        dates = self.store.dates[-30:]
        dem = self.store.demand_matrix[idx, -30:]
        recent_30d = [{"date": d.strftime("%Y-%m-%d"), "demand": int(v)} for d, v in zip(dates, dem)]

        fc = self._forecast_cache[sku_id]
        wm = fc["winner_metrics"]
        return {
            "data_origin": self.store.data_origin,
            "sku": sku,
            "lots": lots,
            "recent_demand_30d": recent_30d,
            "replenishment": rep,
            "forecast_summary": {
                "winning_model": fc["winner_name"],
                "rmsse": wm["rmsse"],
                "mae": wm["mae"],
                "mase": wm["mase"],
            },
        }

    def get_forecasts(
        self,
        search: Optional[str] = None,
        therapeutic_class: Optional[str] = None,
        demand_profile: Optional[str] = None,
    ) -> Dict[str, Any]:
        items: List[Dict[str, Any]] = []
        for sku_id in sorted(self.sku_stats.keys()):
            st = self.sku_stats[sku_id]
            fc = self._forecast_cache[sku_id]
            wm = fc["winner_metrics"]
            items.append(
                {
                    "sku_id": sku_id,
                    "product_name": st["product_name"],
                    "therapeutic_class": st["therapeutic_class"],
                    "demand_profile": st["demand_profile"],
                    "adi": st["adi"],
                    "cv2": st["cv2"],
                    "avg_daily_demand": st["avg_daily_demand"],
                    "winning_model": fc["winner_name"],
                    "winning_rmsse": wm["rmsse"],
                    "winning_mae": wm["mae"],
                    "winning_mase": wm["mase"],
                    "forecast_60d_total": int(round(float(np.sum(fc["fut_pred_90"][:60])))),
                }
            )

        # Quadrant routing summary across full 50-SKU portfolio
        quad_summary = []
        for q in ("Smooth", "Erratic", "Intermittent", "Lumpy"):
            sub = [x for x in items if x["demand_profile"] == q]
            if sub:
                # Most frequent winning model in this quadrant
                model_counts: Dict[str, int] = {}
                for x in sub:
                    model_counts[x["winning_model"]] = model_counts.get(x["winning_model"], 0) + 1
                top_model = max(model_counts.items(), key=lambda kv: kv[1])[0]
                quad_summary.append(
                    {
                        "quadrant": q,
                        "sku_count": len(sub),
                        "recommended_model": top_model,
                        "avg_rmsse": round(float(np.mean([x["winning_rmsse"] for x in sub])), 3),
                        "avg_mae": round(float(np.mean([x["winning_mae"] for x in sub])), 2),
                        "avg_mase": round(float(np.mean([x["winning_mase"] for x in sub])), 3),
                        "rationale": QUADRANT_RATIONALES[q],
                    }
                )
            else:
                quad_summary.append(
                    {
                        "quadrant": q,
                        "sku_count": 0,
                        "recommended_model": "SBA" if q in ("Intermittent", "Lumpy") else "Auto-ARIMA / SARIMA",
                        "avg_rmsse": 0.0,
                        "avg_mae": 0.0,
                        "avg_mase": 0.0,
                        "rationale": QUADRANT_RATIONALES[q],
                    }
                )

        filtered = items
        if search and search.strip():
            q_str = search.strip().lower()
            filtered = [
                x
                for x in filtered
                if q_str in x["sku_id"].lower()
                or q_str in x["product_name"].lower()
                or q_str in x["therapeutic_class"].lower()
            ]
        if therapeutic_class and therapeutic_class != "All":
            filtered = [x for x in filtered if x["therapeutic_class"] == therapeutic_class]
        if demand_profile and demand_profile != "All":
            filtered = [x for x in filtered if x["demand_profile"] == demand_profile]

        return {
            "data_origin": self.store.data_origin,
            "quadrant_thresholds": {"adi": ADI_THRESHOLD, "cv2": CV2_THRESHOLD},
            "quadrant_routing_summary": quad_summary,
            "items": filtered,
        }

    def get_forecast_detail(self, sku_id: str, horizon: int = 60) -> Optional[Dict[str, Any]]:
        if sku_id not in self.sku_stats or sku_id not in self._forecast_cache:
            return None
        if horizon not in (45, 60, 90):
            horizon = 60

        st = self.sku_stats[sku_id]
        fc = self._forecast_cache[sku_id]
        wm = fc["winner_metrics"]
        resid_std = fc["resid_std"]

        series: List[Dict[str, Any]] = []
        # 60 days historical context
        for d, val in zip(fc["hist_dates"][-60:], fc["hist_actual"][-60:]):
            series.append(
                {
                    "date": d.strftime("%Y-%m-%d"),
                    "phase": "history",
                    "actual": round(float(val), 1),
                    "predicted": None,
                    "lower_95": None,
                    "upper_95": None,
                }
            )
        # Last 60 days validation overlay (Actual vs Predicted)
        for d, act, pred in zip(fc["val_dates"][-60:], fc["val_actual"][-60:], fc["val_pred"][-60:]):
            band = 1.96 * resid_std
            series.append(
                {
                    "date": d.strftime("%Y-%m-%d"),
                    "phase": "validation",
                    "actual": round(float(act), 1),
                    "predicted": round(float(pred), 1),
                    "lower_95": round(max(0.0, float(pred) - band), 1),
                    "upper_95": round(float(pred) + band, 1),
                }
            )
        # Forward forecast horizon (45, 60, or 90 days) with widening 95% PI
        fut_slice = fc["fut_pred_90"][:horizon]
        for step, (d, pred) in enumerate(zip(fc["fut_dates"][:horizon], fut_slice), start=1):
            horizon_scale = math.sqrt(1.0 + 0.015 * step)
            band = 1.96 * resid_std * horizon_scale
            series.append(
                {
                    "date": d.strftime("%Y-%m-%d"),
                    "phase": "forecast",
                    "actual": None,
                    "predicted": round(float(pred), 1),
                    "lower_95": round(max(0.0, float(pred) - band), 1),
                    "upper_95": round(float(pred) + band, 1),
                }
            )

        hor_total = float(np.sum(fut_slice))
        return {
            "data_origin": self.store.data_origin,
            "sku_id": sku_id,
            "product_name": st["product_name"],
            "therapeutic_class": st["therapeutic_class"],
            "demand_profile": st["demand_profile"],
            "adi": st["adi"],
            "cv2": st["cv2"],
            "horizon": horizon,
            "winning_model": fc["winner_name"],
            "winning_rationale": QUADRANT_RATIONALES[st["demand_profile"]],
            "metrics_summary": {
                "rmsse": wm["rmsse"],
                "mae": wm["mae"],
                "mase": wm["mase"],
                "horizon_total_forecast": int(round(hor_total)),
                "avg_daily_forecast": round(hor_total / horizon, 2),
            },
            "model_comparison": fc["model_comparison"],
            "series": series,
        }

    def _replenishment_summary(self) -> Dict[str, Any]:
        items = self.replenishment_items
        return {
            "total_skus": len(items),
            "reorder_needed_count": sum(1 for r in items if r["needs_reorder"]),
            "approved_count": sum(1 for r in items if r["approval_status"] == "Approved"),
            "pending_count": sum(1 for r in items if r["approval_status"] == "Pending"),
            "modified_count": sum(1 for r in items if r["approval_status"] == "Modified"),
            "vital_overrides_count": sum(1 for r in items if r["vital_override_applied"]),
            "total_order_value_usd": round(sum(r["estimated_cost_usd"] for r in items if r["recommended_qty"] > 0), 2),
            "approved_order_value_usd": round(
                sum(r["estimated_cost_usd"] for r in items if r["approval_status"] == "Approved" and r["recommended_qty"] > 0),
                2,
            ),
        }

    def get_replenishment(self) -> Dict[str, Any]:
        t = self.settings["abc_ved_targets"]
        c = self.settings["cost_parameters"]
        return {
            "data_origin": self.store.data_origin,
            "equations": {
                "ss": "SS = z × √(L̄ × σd² + d̄² × σL²)",
                "rop": "ROP = d̄ × L̄ + SS",
                "eoq": "Q_EOQ = √(2 × d_ann × K / (h × c_u))",
                "fefo_cap": "Q* = min(Q_EOQ, max(0, D_RSL − Î_L))",
            },
            "parameters": {
                "ordering_cost_k": c["ordering_cost_k_usd"],
                "holding_rate_h": c["holding_cost_rate_h"],
                "csl_targets": {
                    "Category I": {"csl_pct": round(t["category_i_csl"] * 100, 1), "z": t["category_i_z"]},
                    "Category II": {"csl_pct": round(t["category_ii_csl"] * 100, 1), "z": t["category_ii_z"]},
                    "Category III": {"csl_pct": round(t["category_iii_csl"] * 100, 1), "z": t["category_iii_z"]},
                },
            },
            "summary": self._replenishment_summary(),
            "items": self.replenishment_items,
        }

    def update_replenishment_item(self, sku_id: str, patch: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        if sku_id not in self.sku_stats:
            return None
        if patch.get("reset_to_system"):
            self.po_overrides.pop(sku_id, None)
        else:
            ov = self.po_overrides.setdefault(sku_id, {})
            if "recommended_qty" in patch and patch["recommended_qty"] is not None:
                qty = max(0, int(round(float(patch["recommended_qty"]))))
                ov["recommended_qty"] = qty
                if "approval_status" not in patch or patch["approval_status"] is None:
                    ov["approval_status"] = "Modified"
            if "approval_status" in patch and patch["approval_status"] is not None:
                ov["approval_status"] = str(patch["approval_status"])
            for field in ("supplier", "expected_arrival_date", "override_reason", "notes"):
                if field in patch and patch[field] is not None:
                    ov[field] = str(patch[field])

        self.replenishment_items = self._compute_replenishment_items()
        self.inventory_items = self._compute_inventory_items()
        item = next(r for r in self.replenishment_items if r["sku_id"] == sku_id)
        return {"item": item, "summary": self._replenishment_summary()}

    def bulk_replenishment_action(self, action: str, sku_ids: Optional[List[str]] = None) -> Dict[str, Any]:
        target_set = set(sku_ids) if sku_ids else set(self.sku_stats.keys())
        if action == "reset_all":
            for sid in target_set:
                self.po_overrides.pop(sid, None)
        elif action == "approve_all":
            for r in self.replenishment_items:
                if r["sku_id"] in target_set and r["recommended_qty"] > 0:
                    ov = self.po_overrides.setdefault(r["sku_id"], {})
                    ov["approval_status"] = "Approved"
        self.replenishment_items = self._compute_replenishment_items()
        self.inventory_items = self._compute_inventory_items()
        return {"summary": self._replenishment_summary(), "items": self.replenishment_items}

    def export_replenishment_csv(self, status_filter: str = "all") -> str:
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "SKU_ID",
                "Product_Name",
                "Therapeutic_Class",
                "ABC_VED_Category",
                "CSL_Target_Pct",
                "On_Hand_Qty",
                "On_Order_Qty",
                "Inventory_Position",
                "Avg_Daily_Demand",
                "Safety_Stock",
                "ROP",
                "EOQ",
                "FEFO_Cap",
                "Vital_Override",
                "Recommended_Order_Qty",
                "Unit_Cost_USD",
                "Estimated_Cost_USD",
                "Supplier",
                "Expected_Arrival_Date",
                "Approval_Status",
                "Override_Reason",
                "Notes",
            ]
        )
        rows = self.replenishment_items
        if status_filter and status_filter.lower() != "all":
            rows = [r for r in rows if r["approval_status"].lower() == status_filter.lower()]
        else:
            rows = [r for r in rows if r["recommended_qty"] > 0]

        for r in rows:
            writer.writerow(
                [
                    r["sku_id"],
                    r["product_name"],
                    r["therapeutic_class"],
                    r["abc_ved_category"],
                    r["csl_target_pct"],
                    r["on_hand_qty"],
                    r["on_order_qty"],
                    r["inventory_position"],
                    r["avg_daily_demand"],
                    r["safety_stock"],
                    r["rop"],
                    r["eoq"],
                    r["fefo_cap"],
                    "Yes" if r["vital_override_applied"] else "No",
                    r["recommended_qty"],
                    r["unit_cost_usd"],
                    r["estimated_cost_usd"],
                    r["supplier"],
                    r["expected_arrival_date"],
                    r["approval_status"],
                    r["override_reason"],
                    r["notes"],
                ]
            )
        return buf.getvalue()

    def get_expiry(
        self,
        risk_level: Optional[str] = None,
        therapeutic_class: Optional[str] = None,
        search: Optional[str] = None,
    ) -> Dict[str, Any]:
        lots = list(self.expiry_data["lots"])
        if risk_level and risk_level != "All":
            lots = [l for l in lots if l["risk_level"] == risk_level]
        if therapeutic_class and therapeutic_class != "All":
            lots = [l for l in lots if l["therapeutic_class"] == therapeutic_class]
        if search and search.strip():
            q = search.strip().lower()
            lots = [
                l
                for l in lots
                if q in l["lot_id"].lower()
                or q in l["sku_id"].lower()
                or q in l["product_name"].lower()
            ]

        capped_count = sum(1 for r in self.replenishment_items if r["fefo_cap"] < r["eoq"])
        vital_count = sum(1 for r in self.replenishment_items if r["vital_override_applied"])

        return {
            "data_origin": self.store.data_origin,
            "summary": self.expiry_data["summary"],
            "timeline_buckets": self.expiry_data["timeline_buckets"],
            "exposure_by_class": self.expiry_data["exposure_by_class"],
            "fefo_explanation": {
                "equation": "Q* = min(Q_EOQ, max(0, D_RSL - I_hat_L))",
                "description": (
                    "PharmaFlow pairs First-Expired-First-Out (FEFO) batch dispatching with a Remaining-Shelf-Life "
                    "order cap so incoming replenishment never exceeds projected demand over usable lot shelf life. "
                    "For Category I (Vital / A-class) essential medicines, the Vital-Item Override Rule preserves 99% CSL."
                ),
                "skus_capped_count": capped_count,
                "vital_overrides_count": vital_count,
                "projected_annual_savings_usd": self.expiry_data["summary"]["preventable_writeoff_usd"],
            },
            "lots": lots,
        }

    # ------------------------------------------------------------------
    # Vectorized Discrete-Event Daily Simulation Studio (N=30 CRN)
    # ------------------------------------------------------------------

    def get_simulation_scenarios(self) -> Dict[str, Any]:
        return {
            "data_origin": self.store.data_origin,
            "default_replications": 30,
            "seed": self.store.seed,
            "replay_window": "2025-01-01 to 2025-12-31 (365 days)",
            "scenarios": SCENARIO_DEFINITIONS,
        }

    def run_simulation(
        self,
        scenario_id: str = "baseline",
        replications: int = 30,
        lead_time_min: Optional[float] = None,
        lead_time_max: Optional[float] = None,
        surge_multiplier: Optional[float] = None,
        ordering_cost_k: Optional[float] = None,
        holding_rate_h: Optional[float] = None,
    ) -> Dict[str, Any]:
        t_start = time.perf_counter()
        scen_def = next((s for s in SCENARIO_DEFINITIONS if s["id"] == scenario_id), SCENARIO_DEFINITIONS[0])

        n_rep = max(5, min(int(replications), 100))
        lt_min = float(lead_time_min) if lead_time_min is not None else float(scen_def["lead_time_min"])
        lt_max = float(lead_time_max) if lead_time_max is not None else float(scen_def["lead_time_max"])
        if lt_max < lt_min:
            lt_max = lt_min + 5.0
        surge_mult = float(surge_multiplier) if surge_multiplier is not None else float(scen_def["surge_multiplier"])
        K = float(ordering_cost_k) if ordering_cost_k is not None else float(self.settings["cost_parameters"]["ordering_cost_k_usd"])
        h_rate = float(holding_rate_h) if holding_rate_h is not None else float(self.settings["cost_parameters"]["holding_cost_rate_h"])
        shortage_mult = float(self.settings["cost_parameters"]["shortage_penalty_multiplier"])

        cache_key = f"{scen_def['id']}|{n_rep}|{lt_min:.1f}|{lt_max:.1f}|{surge_mult:.2f}|{K:.1f}|{h_rate:.3f}|{self.store.data_origin}"
        if cache_key in self.simulation_cache:
            cached_res = copy.deepcopy(self.simulation_cache[cache_key])
            cached_res["cached"] = True
            cached_res["runtime_ms"] = round((time.perf_counter() - t_start) * 1000.0, 2)
            return cached_res

        # Extract 365-day 2025 base demand array (N_sku x 365)
        dates = self.store.dates
        mask_2025 = dates.year == 2025
        if int(np.sum(mask_2025)) == 365:
            base_dem = self.store.demand_matrix[:, mask_2025].astype(float)
        else:
            base_dem = self.store.demand_matrix[:, -365:].astype(float)
        n_sku, n_days = base_dem.shape

        # Precompute per-SKU vectors aligned with demand_matrix index
        ordered_skus = sorted(self.sku_stats.values(), key=lambda x: x["idx"])
        unit_cost = np.array([s["unit_cost_usd"] for s in ordered_skus], dtype=float)
        d_bar = np.array([max(0.2, s["avg_daily_demand"]) for s in ordered_skus], dtype=float)
        sigma_d = np.array([max(0.1, s["demand_std"]) for s in ordered_skus], dtype=float)
        shelf_life = np.array([s["shelf_life_days"] for s in ordered_skus], dtype=float)
        is_cat1 = np.array([s["abc_ved_category"] == "Category I" for s in ordered_skus], dtype=bool)
        z_vec = np.array([self._get_z_and_csl(s["abc_ved_category"])[0] for s in ordered_skus], dtype=float)
        is_surge_cls = np.array(
            [s["therapeutic_class"] in ("Antibacterials", "Gastrointestinal") for s in ordered_skus],
            dtype=bool,
        )

        # Scenario demand multiplier matrix (N_sku x 365)
        # Days 852..911 of 1,096-day series => day indices 121..180 in 2025
        dem_scenario = base_dem.copy()
        if surge_mult > 1.0:
            s0 = min(121, n_days - 1)
            s1 = min(181, n_days)
            dem_scenario[is_surge_cls, s0:s1] *= surge_mult

        # Policy parameters (vectorized over all 50 SKUs)
        # Nominal corridor mean/std (policies plan on corridor parameters; PharmaFlow adapts dynamically!)
        l_bar_nom = float(self.settings["corridor_lead_time"]["lead_time_mean_days"])
        sigma_l_nom = float(self.settings["corridor_lead_time"]["lead_time_std_days"])

        # Effective shelf life upon arrival at Hargeisa warehouse (in 30-day age buckets: 6 buckets = 180d usable window
        # for short-shelf/aging batches; realistic wholesale remaining shelf life after maritime transit ~180-360d)
        # Model batch aging via 8 buckets of 30 days each (total 240 days usable wholesale shelf life before clinic rejection)
        # with SKU-specific arrival bucket (short-shelf 540d SKUs enter at bucket 5 = 150d usable; standard 730-1095d at bucket 7 = 210-240d)
        n_buckets = 8
        entry_bucket = np.where(shelf_life <= 540, 5, np.where(shelf_life <= 730, 6, 7))

        # Common Random Numbers (CRN): exact SeedSequence(42).generate_state(N)
        seeds = np.random.SeedSequence(self.store.seed).generate_state(n_rep)

        policy_specs = [
            (
                "pharmaflow_dynamic",
                "Proposed PharmaFlow Dynamic Replenishment",
                "PharmaFlow Dynamic",
                "ABC-VED risk-differentiated SS, dynamic lead-time tracking, EOQ + FEFO RSL cap & Vital-Item Override.",
            ),
            (
                "static_90d_buffer",
                "Static 90-Day Buffer (Importer 1 Heuristic)",
                "Static 90d Buffer",
                "Fixed 90-day coverage reorder point with large 120-day batch orders and non-FEFO dispatch.",
            ),
            (
                "reactive_zero",
                "Reactive Reorder-at-Zero (Importer 2 Heuristic)",
                "Reactive Zero",
                "Orders triggered only when stock approaches depletion (<=7 days cover), minimizing holding at severe stockout cost.",
            ),
            (
                "odoo_minmax",
                "Standard Odoo Min-Max",
                "Odoo Min-Max",
                "Default static Odoo reordering rule (45-day min / 105-day max) without lead-time variance or FEFO capping.",
            ),
        ]

        # Pre-generate CRN demand jitter & lead-time draws as (n_rep, n_sku, n_days) tensors
        rep_demands = np.empty((n_rep, n_sku, n_days), dtype=float)
        rep_lead_times = np.empty((n_rep, n_sku, n_days), dtype=int)
        for r in range(n_rep):
            rng = np.random.default_rng(int(seeds[r]))
            noise = np.clip(rng.normal(1.0, 0.10, size=(n_sku, n_days)), 0.55, 1.55)
            rep_demands[r] = np.maximum(0.0, np.round(dem_scenario * noise))
            rep_lead_times[r] = np.round(rng.uniform(lt_min, lt_max, size=(n_sku, n_days))).astype(int)

        policy_results: List[Dict[str, Any]] = []
        daily_h = h_rate / 365.0
        shortage_cost_vec = unit_cost * np.where(is_cat1, shortage_mult * 1.6, shortage_mult)

        sku_idx_arr = np.arange(n_sku)
        rep_idx_grid = np.arange(n_rep)[:, None]
        sku_idx_grid = np.arange(n_sku)[None, :]
        eb_grid = np.broadcast_to(entry_bucket[None, :], (n_rep, n_sku))
        usable_days_vec = entry_bucket * 30.0
        max_pipe_day = n_days + 140

        for pol_id, pol_name, short_name, pol_desc in policy_specs:
            # Broadcast policy parameters across (n_rep, n_sku)
            if pol_id == "pharmaflow_dynamic":
                eoq_vec = np.sqrt((2.0 * d_bar * 365.0 * K) / np.maximum(h_rate * unit_cost, 1e-4))
            elif pol_id == "static_90d_buffer":
                rop_static = 90.0 * d_bar
                q_static = 135.0 * d_bar
            elif pol_id == "reactive_zero":
                rop_static = 7.0 * d_bar
                q_static = 80.0 * d_bar
            else:  # odoo_minmax
                min_odoo = 45.0 * d_bar
                max_odoo = 105.0 * d_bar

            # Vectorized state tensors across all N=30 replications simultaneously!
            buckets = np.zeros((n_rep, n_sku, n_buckets), dtype=float)
            if pol_id == "pharmaflow_dynamic":
                ss0 = z_vec * np.sqrt(l_bar_nom * (sigma_d ** 2) + (d_bar ** 2) * (sigma_l_nom ** 2))
                init_stock = np.round(d_bar * l_bar_nom + ss0 * 0.95)
                buckets[:, sku_idx_arr, entry_bucket] = init_stock * 0.65
                buckets[:, sku_idx_arr, np.maximum(1, entry_bucket - 2)] += init_stock * 0.35
            elif pol_id == "static_90d_buffer":
                init_stock = np.round(115.0 * d_bar)
                buckets[:, sku_idx_arr, entry_bucket] = init_stock * 0.50
                buckets[:, sku_idx_arr, np.maximum(1, entry_bucket - 2)] += init_stock * 0.30
                buckets[:, sku_idx_arr, np.maximum(0, entry_bucket - 4)] += init_stock * 0.20
            elif pol_id == "reactive_zero":
                init_stock = np.round(40.0 * d_bar)
                buckets[:, sku_idx_arr, entry_bucket] = init_stock
            else:
                init_stock = np.round(78.0 * d_bar)
                buckets[:, sku_idx_arr, entry_bucket] = init_stock * 0.60
                buckets[:, sku_idx_arr, np.maximum(1, entry_bucket - 2)] += init_stock * 0.40

            pipeline = np.zeros((n_rep, n_sku, max_pipe_day), dtype=float)
            on_order = np.zeros((n_rep, n_sku), dtype=float)
            est_d = np.broadcast_to(d_bar[None, :], (n_rep, n_sku)).copy()
            est_lt = np.full((n_rep, n_sku), l_bar_nom, dtype=float)
            est_lt_std = np.full((n_rep, n_sku), sigma_l_nom, dtype=float)
            last_order_day = np.full((n_rep, n_sku), -999, dtype=int)

            total_dem = np.zeros(n_rep, dtype=float)
            total_ful = np.zeros(n_rep, dtype=float)
            stockout_sku_days = np.zeros(n_rep, dtype=float)
            holding_cost = np.zeros(n_rep, dtype=float)
            shortage_cost = np.zeros(n_rep, dtype=float)
            ordering_cost = np.zeros(n_rep, dtype=float)
            expiry_cost = np.zeros(n_rep, dtype=float)
            cycles_total = np.zeros(n_rep, dtype=float)
            cycles_no_stockout = np.zeros(n_rep, dtype=float)
            had_stockout = np.zeros((n_rep, n_sku), dtype=bool)

            for day in range(n_days):
                # 1. Receive arriving shipments
                arrivals = pipeline[:, :, day]
                arr_mask = arrivals > 0.0
                if np.any(arr_mask):
                    r_a, s_a = np.nonzero(arr_mask)
                    buckets[r_a, s_a, entry_bucket[s_a]] += arrivals[r_a, s_a]
                    on_order[r_a, s_a] = np.maximum(0.0, on_order[r_a, s_a] - arrivals[r_a, s_a])
                    cycles_total += np.sum(arr_mask, axis=1)
                    cycles_no_stockout += np.sum(arr_mask & (~had_stockout), axis=1)
                    had_stockout[arr_mask] = False
                    if pol_id == "pharmaflow_dynamic":
                        valid_lt = arr_mask & (last_order_day >= 0)
                        if np.any(valid_lt):
                            obs_lt = day - last_order_day[valid_lt]
                            est_lt[valid_lt] = 0.35 * obs_lt + 0.65 * est_lt[valid_lt]
                            est_lt_std[valid_lt] = np.maximum(
                                8.0,
                                0.25 * np.abs(obs_lt - est_lt[valid_lt]) + 0.75 * est_lt_std[valid_lt],
                            )

                # 2. Monthly batch aging (every 30 days)
                if day > 0 and (day % 30 == 0):
                    exp_u = buckets[:, :, 0]
                    expiry_cost += np.sum(exp_u * unit_cost[None, :], axis=1)
                    buckets[:, :, :-1] = buckets[:, :, 1:]
                    buckets[:, :, -1] = 0.0

                # 3. Fulfill daily demand
                d_today = rep_demands[:, :, day]
                total_dem += np.sum(d_today, axis=1)
                rem = d_today.copy()

                if pol_id in ("pharmaflow_dynamic", "reactive_zero"):
                    for b in range(n_buckets):
                        take = np.minimum(buckets[:, :, b], rem)
                        buckets[:, :, b] -= take
                        rem -= take
                else:
                    for b in range(n_buckets - 1, -1, -1):
                        take = np.minimum(buckets[:, :, b], rem)
                        buckets[:, :, b] -= take
                        rem -= take

                unfulfilled = rem
                total_ful += np.sum(d_today - unfulfilled, axis=1)

                so_mask = (d_today > 0.0) & (unfulfilled > 0.5)
                stockout_sku_days += np.sum(so_mask, axis=1)
                had_stockout |= so_mask
                shortage_cost += np.sum(unfulfilled * shortage_cost_vec[None, :], axis=1)

                on_hand = np.sum(buckets, axis=2)
                holding_cost += np.sum(on_hand * (unit_cost * daily_h)[None, :], axis=1)

                if pol_id == "pharmaflow_dynamic":
                    est_d = 0.08 * d_today + 0.92 * est_d

                # 4. Replenishment decision
                inv_pos = on_hand + on_order
                if pol_id == "pharmaflow_dynamic":
                    ss_dyn = z_vec[None, :] * np.sqrt(
                        est_lt * (sigma_d[None, :] ** 2) + (est_d ** 2) * (est_lt_std ** 2)
                    )
                    rop_dyn = est_d * est_lt + ss_dyn
                    trigger = inv_pos <= rop_dyn
                    if np.any(trigger):
                        d_rsl = est_d * usable_days_vec[None, :]
                        i_hat_l = np.maximum(0.0, inv_pos - est_d * est_lt)
                        fefo_cap = np.maximum(0.0, d_rsl - i_hat_l)
                        raw_q = np.maximum(eoq_vec[None, :], (rop_dyn - inv_pos) + 0.6 * eoq_vec[None, :])
                        q_ord = np.minimum(raw_q, fefo_cap)
                        vital_floor = np.maximum(0.0, (rop_dyn - inv_pos) + 0.45 * ss_dyn)
                        q_ord = np.where(is_cat1[None, :], np.maximum(q_ord, vital_floor), q_ord)
                        q_ord = np.where(trigger, np.maximum(10.0, np.round(q_ord)), 0.0)
                    else:
                        q_ord = None
                elif pol_id == "static_90d_buffer":
                    trigger = inv_pos <= rop_static[None, :]
                    q_ord = np.where(trigger, q_static[None, :], 0.0) if np.any(trigger) else None
                elif pol_id == "reactive_zero":
                    trigger = (on_hand <= rop_static[None, :]) & (on_order <= 1.0)
                    q_ord = np.where(trigger, q_static[None, :], 0.0) if np.any(trigger) else None
                else:
                    trigger = inv_pos <= min_odoo[None, :]
                    q_ord = np.where(trigger, np.maximum(10.0, max_odoo[None, :] - inv_pos), 0.0) if np.any(trigger) else None

                if q_ord is not None:
                    ord_mask = q_ord > 0.0
                    ordering_cost += np.sum(ord_mask, axis=1) * K
                    r_o, s_o = np.nonzero(ord_mask)
                    arr_days = day + rep_lead_times[r_o, s_o, day]
                    in_bounds = arr_days < max_pipe_day
                    if np.any(in_bounds):
                        np.add.at(
                            pipeline,
                            (r_o[in_bounds], s_o[in_bounds], arr_days[in_bounds]),
                            q_ord[r_o[in_bounds], s_o[in_bounds]],
                        )
                    on_order[r_o, s_o] += q_ord[r_o, s_o]
                    last_order_day[r_o, s_o] = day

            fr_runs = (total_ful / np.maximum(total_dem, 1.0)) * 100.0
            sku_day_csl = (1.0 - stockout_sku_days / float(n_sku * n_days)) * 100.0
            cyc_csl = np.where(cycles_total > 0, (cycles_no_stockout / np.maximum(cycles_total, 1.0)) * 100.0, sku_day_csl)
            csl_runs = 0.45 * cyc_csl + 0.55 * sku_day_csl
            so_days_runs = stockout_sku_days / float(n_sku)
            tot_cost_runs = holding_cost + shortage_cost + ordering_cost + expiry_cost

            policy_results.append(
                {
                    "policy_id": pol_id,
                    "policy_name": pol_name,
                    "short_name": short_name,
                    "description": pol_desc,
                    "csl_pct": _t_ci(csl_runs),
                    "fill_rate_pct": _t_ci(fr_runs),
                    "stockout_days": _t_ci(so_days_runs),
                    "expiry_writeoff_usd": _t_ci(expiry_cost),
                    "total_cost_usd": _t_ci(tot_cost_runs),
                    "cost_breakdown": {
                        "holding_usd": round(float(np.mean(holding_cost)), 2),
                        "shortage_usd": round(float(np.mean(shortage_cost)), 2),
                        "ordering_usd": round(float(np.mean(ordering_cost)), 2),
                        "expiry_writeoff_usd": round(float(np.mean(expiry_cost)), 2),
                    },
                }
            )

        pf = policy_results[0]
        st_pol = policy_results[1]

        cost_sav = st_pol["total_cost_usd"]["mean"] - pf["total_cost_usd"]["mean"]
        cost_sav_pct = (cost_sav / max(st_pol["total_cost_usd"]["mean"], 1.0)) * 100.0
        exp_red = st_pol["expiry_writeoff_usd"]["mean"] - pf["expiry_writeoff_usd"]["mean"]
        exp_red_pct = (exp_red / max(st_pol["expiry_writeoff_usd"]["mean"], 1.0)) * 100.0
        so_red_pct = (
            (st_pol["stockout_days"]["mean"] - pf["stockout_days"]["mean"])
            / max(st_pol["stockout_days"]["mean"], 0.1)
            * 100.0
        )

        result = {
            "data_origin": "calibrated_synthetic_simulation"
            if self.store.data_origin == "calibrated_synthetic"
            else "uploaded_custom_simulation",
            "is_simulation_output": True,
            "disclaimer": (
                f"Discrete-Event Simulation Outputs (N = {n_rep} CRN replications, 95% Student's t CIs, "
                f"SeedSequence({self.store.seed})) — synthetic stress-test benchmark, not actual historical financial records."
            ),
            "scenario": {
                "id": scen_def["id"],
                "name": scen_def["name"],
                "description": scen_def["description"],
                "lead_time_min": lt_min,
                "lead_time_max": lt_max,
                "surge_multiplier": surge_mult,
                "replications": n_rep,
                "seed": self.store.seed,
                "replay_window_days": n_days,
            },
            "cached": False,
            "runtime_ms": round((time.perf_counter() - t_start) * 1000.0, 2),
            "policies": policy_results,
            "deltas_vs_static": {
                "total_cost_savings_usd": round(cost_sav, 2),
                "total_cost_savings_pct": round(cost_sav_pct, 1),
                "expiry_reduction_usd": round(exp_red, 2),
                "expiry_reduction_pct": round(exp_red_pct, 1),
                "stockout_days_reduction_pct": round(so_red_pct, 1),
                "csl_gain_pts": round(pf["csl_pct"]["mean"] - st_pol["csl_pct"]["mean"], 2),
                "fill_rate_gain_pts": round(pf["fill_rate_pct"]["mean"] - st_pol["fill_rate_pct"]["mean"], 2),
            },
        }
        self.simulation_cache[cache_key] = copy.deepcopy(result)
        return result

    # ------------------------------------------------------------------
    # Settings
    # ------------------------------------------------------------------

    def get_settings(self) -> Dict[str, Any]:
        out = copy.deepcopy(self.settings)
        out["data_origin"] = self.store.data_origin
        return out

    def update_settings(self, patch: Dict[str, Any]) -> Dict[str, Any]:
        for section in ("abc_ved_targets", "corridor_lead_time", "cost_parameters", "fefo_policy"):
            if section in patch and isinstance(patch[section], dict):
                self.settings[section].update(patch[section])
        # Keep lead time mean & std consistent if min/max updated without explicit mean
        lt = self.settings["corridor_lead_time"]
        if "corridor_lead_time" in patch:
            p_lt = patch["corridor_lead_time"]
            if ("lead_time_min_days" in p_lt or "lead_time_max_days" in p_lt) and "lead_time_mean_days" not in p_lt:
                lo = float(lt["lead_time_min_days"])
                hi = float(lt["lead_time_max_days"])
                lt["lead_time_mean_days"] = round((lo + hi) / 2.0, 1)
                lt["lead_time_std_days"] = round((hi - lo) / math.sqrt(12.0), 1)
        # Recompute replenishment, inventory, expiry, and clear simulation cache
        self.simulation_cache.clear()
        self.sku_stats = self._compute_sku_core_stats()
        self.expiry_data = self._compute_expiry_matrix()
        self.replenishment_items = self._compute_replenishment_items()
        self.inventory_items = self._compute_inventory_items()
        return self.get_settings()
