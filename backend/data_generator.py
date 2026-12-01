"""
PharmaFlow DSS — Empirically Calibrated Synthetic Data Generator
Nilai University CS/Data Science FYP — Hamse Mohamed Ismail
Context: Somaliland (Berbera Port -> Hargeisa) Private Pharmaceutical Wholesale

Generates deterministic (seed=42) Odoo 16/17-aligned tables for exactly 50
finished oral formulations from the Somali Essential Medicines List (2019)
over 1,096 daily steps (2023-01-01 to 2025-12-31, including 2024 leap year).
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Dict, List, Tuple
import numpy as np
import pandas as pd

SEED = 42
START_DATE = date(2023, 1, 1)
END_DATE = date(2025, 12, 31)
N_DAYS = (END_DATE - START_DATE).days + 1  # 1,096 days (2024 leap year)

SUPPLIERS: Dict[str, List[str]] = {
    "Antibacterials": [
        "Cipla Regional Distribution (Mumbai)",
        "GulfMed Pharma Exports (Dubai)",
        "Anatolia Pharma Trading (Istanbul)",
    ],
    "Analgesics & Antipyretics": [
        "GulfMed Pharma Exports (Dubai)",
        "Al-Hikma Levant Exports (Amman)",
        "Red Sea MedSupply (Jeddah)",
    ],
    "Cardiovascular": [
        "Al-Hikma Levant Exports (Amman)",
        "Anatolia Pharma Trading (Istanbul)",
        "Cipla Regional Distribution (Mumbai)",
    ],
    "Antidiabetics": [
        "Cipla Regional Distribution (Mumbai)",
        "Al-Hikma Levant Exports (Amman)",
        "GulfMed Pharma Exports (Dubai)",
    ],
    "Gastrointestinal": [
        "Red Sea MedSupply (Jeddah)",
        "GulfMed Pharma Exports (Dubai)",
        "Cipla Regional Distribution (Mumbai)",
    ],
}

CUSTOMERS: List[str] = [
    "Hargeisa Group Pharmacy Network",
    "Burao Central Medical Stores",
    "Berbera Coastal Clinic Pharmacy",
    "Borama Regional Health Distributors",
    "Gabileh Community Dispensary",
    "Erigavo District Pharmacy",
    "Hargeisa Private Polyclinic",
    "Somaliland Red Crescent Supply",
]

# Exactly 50 oral formulations from the Somali Essential Medicines List (2019).
# Counts: Antibacterials=15, Analgesics & Antipyretics=10, Cardiovascular=10,
#         Antidiabetics=8, Gastrointestinal=7. (Total = 50, zero cold-chain/injectables)
# Archetype counts: smooth=16, erratic=12, chronic_ar1=12, intermittent_lumpy=10. (Total = 50)
SKU_CATALOG: List[Dict[str, Any]] = [
    # --- Antibacterials (15) ---
    {"sku_id": "SKU-001", "name": "Amoxicillin 500mg Capsules", "generic": "Amoxicillin", "form": "Capsule", "strength": "500mg", "cls": "Antibacterials", "ved": "V", "cost": 3.40, "arch": "smooth", "base_d": 88.0, "shelf": 730},
    {"sku_id": "SKU-002", "name": "Amoxicillin/Clavulanate 625mg Tablets", "generic": "Co-amoxiclav", "form": "Tablet", "strength": "625mg", "cls": "Antibacterials", "ved": "V", "cost": 8.90, "arch": "erratic", "base_d": 46.0, "shelf": 540},
    {"sku_id": "SKU-003", "name": "Azithromycin 500mg Tablets", "generic": "Azithromycin", "form": "Tablet", "strength": "500mg", "cls": "Antibacterials", "ved": "V", "cost": 6.20, "arch": "erratic", "base_d": 52.0, "shelf": 730},
    {"sku_id": "SKU-004", "name": "Ciprofloxacin 500mg Tablets", "generic": "Ciprofloxacin", "form": "Tablet", "strength": "500mg", "cls": "Antibacterials", "ved": "V", "cost": 4.10, "arch": "smooth", "base_d": 64.0, "shelf": 900},
    {"sku_id": "SKU-005", "name": "Doxycycline 100mg Capsules", "generic": "Doxycycline", "form": "Capsule", "strength": "100mg", "cls": "Antibacterials", "ved": "E", "cost": 2.85, "arch": "erratic", "base_d": 38.0, "shelf": 730},
    {"sku_id": "SKU-006", "name": "Metronidazole 400mg Tablets", "generic": "Metronidazole", "form": "Tablet", "strength": "400mg", "cls": "Antibacterials", "ved": "V", "cost": 1.95, "arch": "erratic", "base_d": 72.0, "shelf": 900},
    {"sku_id": "SKU-007", "name": "Sulfamethoxazole/Trimethoprim 480mg Tablets", "generic": "Co-trimoxazole", "form": "Tablet", "strength": "480mg", "cls": "Antibacterials", "ved": "E", "cost": 2.15, "arch": "smooth", "base_d": 54.0, "shelf": 730},
    {"sku_id": "SKU-008", "name": "Cefixime 400mg Capsules", "generic": "Cefixime", "form": "Capsule", "strength": "400mg", "cls": "Antibacterials", "ved": "V", "cost": 11.40, "arch": "erratic", "base_d": 28.0, "shelf": 540},
    {"sku_id": "SKU-009", "name": "Cephalexin 500mg Capsules", "generic": "Cephalexin", "form": "Capsule", "strength": "500mg", "cls": "Antibacterials", "ved": "E", "cost": 4.60, "arch": "smooth", "base_d": 41.0, "shelf": 730},
    {"sku_id": "SKU-010", "name": "Erythromycin 500mg Tablets", "generic": "Erythromycin", "form": "Tablet", "strength": "500mg", "cls": "Antibacterials", "ved": "E", "cost": 5.30, "arch": "erratic", "base_d": 30.0, "shelf": 730},
    {"sku_id": "SKU-011", "name": "Clarithromycin 500mg Tablets", "generic": "Clarithromycin", "form": "Tablet", "strength": "500mg", "cls": "Antibacterials", "ved": "D", "cost": 14.80, "arch": "intermittent_lumpy", "base_d": 8.5, "shelf": 730, "sub_il": "lumpy"},
    {"sku_id": "SKU-012", "name": "Nitrofurantoin 100mg Capsules", "generic": "Nitrofurantoin", "form": "Capsule", "strength": "100mg", "cls": "Antibacterials", "ved": "E", "cost": 5.90, "arch": "intermittent_lumpy", "base_d": 9.2, "shelf": 730, "sub_il": "intermittent"},
    {"sku_id": "SKU-013", "name": "Amoxicillin 250mg/5mL Oral Suspension", "generic": "Amoxicillin", "form": "Oral Suspension", "strength": "250mg/5mL", "cls": "Antibacterials", "ved": "V", "cost": 2.40, "arch": "erratic", "base_d": 62.0, "shelf": 540},
    {"sku_id": "SKU-014", "name": "Phenoxymethylpenicillin 250mg Tablets", "generic": "Penicillin V", "form": "Tablet", "strength": "250mg", "cls": "Antibacterials", "ved": "D", "cost": 2.60, "arch": "intermittent_lumpy", "base_d": 11.0, "shelf": 730, "sub_il": "intermittent"},
    {"sku_id": "SKU-015", "name": "Clindamycin 300mg Capsules", "generic": "Clindamycin", "form": "Capsule", "strength": "300mg", "cls": "Antibacterials", "ved": "D", "cost": 16.50, "arch": "intermittent_lumpy", "base_d": 6.4, "shelf": 730, "sub_il": "lumpy"},

    # --- Analgesics & Antipyretics (10) ---
    {"sku_id": "SKU-016", "name": "Paracetamol 500mg Tablets", "generic": "Paracetamol", "form": "Tablet", "strength": "500mg", "cls": "Analgesics & Antipyretics", "ved": "V", "cost": 0.85, "arch": "smooth", "base_d": 145.0, "shelf": 1095},
    {"sku_id": "SKU-017", "name": "Ibuprofen 400mg Tablets", "generic": "Ibuprofen", "form": "Tablet", "strength": "400mg", "cls": "Analgesics & Antipyretics", "ved": "E", "cost": 1.45, "arch": "smooth", "base_d": 96.0, "shelf": 900},
    {"sku_id": "SKU-018", "name": "Diclofenac Sodium 50mg Tablets", "generic": "Diclofenac", "form": "Tablet", "strength": "50mg", "cls": "Analgesics & Antipyretics", "ved": "E", "cost": 1.80, "arch": "smooth", "base_d": 74.0, "shelf": 900},
    {"sku_id": "SKU-019", "name": "Paracetamol 120mg/5mL Oral Suspension", "generic": "Paracetamol", "form": "Oral Suspension", "strength": "120mg/5mL", "cls": "Analgesics & Antipyretics", "ved": "V", "cost": 1.30, "arch": "erratic", "base_d": 68.0, "shelf": 540},
    {"sku_id": "SKU-020", "name": "Aspirin 300mg Tablets", "generic": "Acetylsalicylic Acid", "form": "Tablet", "strength": "300mg", "cls": "Analgesics & Antipyretics", "ved": "E", "cost": 0.95, "arch": "smooth", "base_d": 58.0, "shelf": 730},
    {"sku_id": "SKU-021", "name": "Naproxen 500mg Tablets", "generic": "Naproxen", "form": "Tablet", "strength": "500mg", "cls": "Analgesics & Antipyretics", "ved": "D", "cost": 4.25, "arch": "smooth", "base_d": 32.0, "shelf": 900},
    {"sku_id": "SKU-022", "name": "Mefenamic Acid 500mg Capsules", "generic": "Mefenamic Acid", "form": "Capsule", "strength": "500mg", "cls": "Analgesics & Antipyretics", "ved": "D", "cost": 3.10, "arch": "smooth", "base_d": 35.0, "shelf": 900},
    {"sku_id": "SKU-023", "name": "Meloxicam 15mg Tablets", "generic": "Meloxicam", "form": "Tablet", "strength": "15mg", "cls": "Analgesics & Antipyretics", "ved": "D", "cost": 5.40, "arch": "intermittent_lumpy", "base_d": 10.5, "shelf": 900, "sub_il": "intermittent"},
    {"sku_id": "SKU-024", "name": "Tramadol 50mg Capsules", "generic": "Tramadol", "form": "Capsule", "strength": "50mg", "cls": "Analgesics & Antipyretics", "ved": "E", "cost": 7.60, "arch": "intermittent_lumpy", "base_d": 7.8, "shelf": 730, "sub_il": "lumpy"},
    {"sku_id": "SKU-025", "name": "Piroxicam 20mg Capsules", "generic": "Piroxicam", "form": "Capsule", "strength": "20mg", "cls": "Analgesics & Antipyretics", "ved": "D", "cost": 2.90, "arch": "intermittent_lumpy", "base_d": 12.0, "shelf": 900, "sub_il": "intermittent"},

    # --- Cardiovascular (10) ---
    {"sku_id": "SKU-026", "name": "Amlodipine 5mg Tablets", "generic": "Amlodipine", "form": "Tablet", "strength": "5mg", "cls": "Cardiovascular", "ved": "V", "cost": 2.75, "arch": "chronic_ar1", "base_d": 76.0, "shelf": 900},
    {"sku_id": "SKU-027", "name": "Atenolol 50mg Tablets", "generic": "Atenolol", "form": "Tablet", "strength": "50mg", "cls": "Cardiovascular", "ved": "V", "cost": 2.20, "arch": "chronic_ar1", "base_d": 54.0, "shelf": 900},
    {"sku_id": "SKU-028", "name": "Enalapril 10mg Tablets", "generic": "Enalapril", "form": "Tablet", "strength": "10mg", "cls": "Cardiovascular", "ved": "V", "cost": 3.15, "arch": "chronic_ar1", "base_d": 62.0, "shelf": 730},
    {"sku_id": "SKU-029", "name": "Losartan 50mg Tablets", "generic": "Losartan", "form": "Tablet", "strength": "50mg", "cls": "Cardiovascular", "ved": "V", "cost": 5.80, "arch": "chronic_ar1", "base_d": 58.0, "shelf": 900},
    {"sku_id": "SKU-030", "name": "Hydrochlorothiazide 25mg Tablets", "generic": "Hydrochlorothiazide", "form": "Tablet", "strength": "25mg", "cls": "Cardiovascular", "ved": "E", "cost": 1.65, "arch": "chronic_ar1", "base_d": 49.0, "shelf": 900},
    {"sku_id": "SKU-031", "name": "Furosemide 40mg Tablets", "generic": "Furosemide", "form": "Tablet", "strength": "40mg", "cls": "Cardiovascular", "ved": "V", "cost": 1.90, "arch": "smooth", "base_d": 52.0, "shelf": 900},
    {"sku_id": "SKU-032", "name": "Atorvastatin 20mg Tablets", "generic": "Atorvastatin", "form": "Tablet", "strength": "20mg", "cls": "Cardiovascular", "ved": "E", "cost": 9.40, "arch": "chronic_ar1", "base_d": 44.0, "shelf": 730},
    {"sku_id": "SKU-033", "name": "Aspirin 75mg Enteric-Coated Tablets", "generic": "Aspirin Low-Dose", "form": "Tablet", "strength": "75mg", "cls": "Cardiovascular", "ved": "E", "cost": 1.50, "arch": "smooth", "base_d": 66.0, "shelf": 730},
    {"sku_id": "SKU-034", "name": "Nifedipine 20mg Retard Tablets", "generic": "Nifedipine", "form": "Tablet", "strength": "20mg", "cls": "Cardiovascular", "ved": "E", "cost": 4.85, "arch": "chronic_ar1", "base_d": 36.0, "shelf": 730},
    {"sku_id": "SKU-035", "name": "Methyldopa 250mg Tablets", "generic": "Methyldopa", "form": "Tablet", "strength": "250mg", "cls": "Cardiovascular", "ved": "V", "cost": 6.40, "arch": "intermittent_lumpy", "base_d": 13.5, "shelf": 730, "sub_il": "lumpy"},

    # --- Antidiabetics (8) ---
    {"sku_id": "SKU-036", "name": "Metformin 500mg Tablets", "generic": "Metformin", "form": "Tablet", "strength": "500mg", "cls": "Antidiabetics", "ved": "V", "cost": 2.95, "arch": "chronic_ar1", "base_d": 84.0, "shelf": 1095},
    {"sku_id": "SKU-037", "name": "Metformin 850mg Tablets", "generic": "Metformin", "form": "Tablet", "strength": "850mg", "cls": "Antidiabetics", "ved": "V", "cost": 3.85, "arch": "chronic_ar1", "base_d": 60.0, "shelf": 1095},
    {"sku_id": "SKU-038", "name": "Glibenclamide 5mg Tablets", "generic": "Glibenclamide", "form": "Tablet", "strength": "5mg", "cls": "Antidiabetics", "ved": "V", "cost": 2.30, "arch": "chronic_ar1", "base_d": 55.0, "shelf": 900},
    {"sku_id": "SKU-039", "name": "Gliclazide 80mg Tablets", "generic": "Gliclazide", "form": "Tablet", "strength": "80mg", "cls": "Antidiabetics", "ved": "E", "cost": 6.70, "arch": "chronic_ar1", "base_d": 42.0, "shelf": 900},
    {"sku_id": "SKU-040", "name": "Glimepiride 2mg Tablets", "generic": "Glimepiride", "form": "Tablet", "strength": "2mg", "cls": "Antidiabetics", "ved": "E", "cost": 7.90, "arch": "chronic_ar1", "base_d": 38.0, "shelf": 730},
    {"sku_id": "SKU-041", "name": "Sitagliptin 100mg Tablets", "generic": "Sitagliptin", "form": "Tablet", "strength": "100mg", "cls": "Antidiabetics", "ved": "D", "cost": 26.50, "arch": "intermittent_lumpy", "base_d": 6.8, "shelf": 730, "sub_il": "lumpy"},
    {"sku_id": "SKU-042", "name": "Pioglitazone 30mg Tablets", "generic": "Pioglitazone", "form": "Tablet", "strength": "30mg", "cls": "Antidiabetics", "ved": "D", "cost": 12.40, "arch": "intermittent_lumpy", "base_d": 8.4, "shelf": 730, "sub_il": "intermittent"},
    {"sku_id": "SKU-043", "name": "Acarbose 50mg Tablets", "generic": "Acarbose", "form": "Tablet", "strength": "50mg", "cls": "Antidiabetics", "ved": "D", "cost": 18.20, "arch": "smooth", "base_d": 22.0, "shelf": 730},

    # --- Gastrointestinal (7) ---
    {"sku_id": "SKU-044", "name": "Oral Rehydration Salts (ORS) Low-Osmolarity Sachets", "generic": "ORS", "form": "Oral Powder", "strength": "20.5g Sachet", "cls": "Gastrointestinal", "ved": "V", "cost": 0.55, "arch": "erratic", "base_d": 135.0, "shelf": 730},
    {"sku_id": "SKU-045", "name": "Omeprazole 20mg Capsules", "generic": "Omeprazole", "form": "Capsule", "strength": "20mg", "cls": "Gastrointestinal", "ved": "E", "cost": 3.60, "arch": "smooth", "base_d": 78.0, "shelf": 730},
    {"sku_id": "SKU-046", "name": "Zinc Sulfate 20mg Dispersible Tablets", "generic": "Zinc Sulfate", "form": "Tablet", "strength": "20mg", "cls": "Gastrointestinal", "ved": "V", "cost": 1.15, "arch": "erratic", "base_d": 82.0, "shelf": 730},
    {"sku_id": "SKU-047", "name": "Pantoprazole 40mg Tablets", "generic": "Pantoprazole", "form": "Tablet", "strength": "40mg", "cls": "Gastrointestinal", "ved": "E", "cost": 5.10, "arch": "smooth", "base_d": 48.0, "shelf": 730},
    {"sku_id": "SKU-048", "name": "Loperamide 2mg Capsules", "generic": "Loperamide", "form": "Capsule", "strength": "2mg", "cls": "Gastrointestinal", "ved": "E", "cost": 2.05, "arch": "erratic", "base_d": 45.0, "shelf": 900},
    {"sku_id": "SKU-049", "name": "Albendazole 400mg Chewable Tablets", "generic": "Albendazole", "form": "Tablet", "strength": "400mg", "cls": "Gastrointestinal", "ved": "E", "cost": 1.25, "arch": "erratic", "base_d": 54.0, "shelf": 900},
    {"sku_id": "SKU-050", "name": "Metoclopramide 10mg Tablets", "generic": "Metoclopramide", "form": "Tablet", "strength": "10mg", "cls": "Gastrointestinal", "ved": "D", "cost": 1.75, "arch": "smooth", "base_d": 34.0, "shelf": 900},
]

assert len(SKU_CATALOG) == 50, f"Expected 50 SKUs, got {len(SKU_CATALOG)}"


def _ramadan_eid_mask(dates: pd.DatetimeIndex) -> Tuple[np.ndarray, np.ndarray]:
    """Return boolean masks for Ramadan and Eid al-Fitr / al-Adha windows in 2023-2025."""
    ramadan_windows = [
        ("2023-03-23", "2023-04-20"),
        ("2024-03-11", "2024-04-09"),
        ("2025-03-01", "2025-03-30"),
    ]
    eid_windows = [
        ("2023-04-21", "2023-04-25"),
        ("2023-06-28", "2023-07-02"),
        ("2024-04-10", "2024-04-14"),
        ("2024-06-16", "2024-06-20"),
        ("2025-03-31", "2025-04-04"),
        ("2025-06-06", "2025-06-10"),
    ]
    ramadan = np.zeros(len(dates), dtype=bool)
    eid = np.zeros(len(dates), dtype=bool)
    for start, end in ramadan_windows:
        ramadan |= (dates >= pd.Timestamp(start)) & (dates <= pd.Timestamp(end))
    for start, end in eid_windows:
        eid |= (dates >= pd.Timestamp(start)) & (dates <= pd.Timestamp(end))
    return ramadan, eid


def _generate_sku_daily_demand(
    spec: Dict[str, Any],
    dates: pd.DatetimeIndex,
    ramadan_mask: np.ndarray,
    eid_mask: np.ndarray,
    rng: np.random.Generator,
) -> np.ndarray:
    """
    Generate 1,096 daily demand observations aligned to the 4 Somaliland
    wholesale demand archetypes so empirical Syntetos-Boylan ADI and CV^2
    land cleanly in their intended quadrants.
    """
    n = len(dates)
    t = np.arange(n, dtype=float)
    months = dates.month.to_numpy()
    dow = dates.dayofweek.to_numpy()  # Friday (4) lower wholesale dispatch in Somaliland

    # Mild secular growth ~4% per year + Friday dip
    growth = 1.0 + 0.04 * (t / 365.25)
    dow_factor = np.where(dow == 4, 0.72, np.where(dow == 5, 1.08, 1.02))
    base = spec["base_d"]
    arch = spec["arch"]

    if arch == "smooth":
        # Fast-moving Smooth: ADI ~ 1.00, CV^2 ~ 0.09 - 0.28
        seasonal = 1.0 + 0.12 * np.sin(2.0 * np.pi * (t - 40.0) / 365.25)
        ramadan_adj = np.where(ramadan_mask, 1.06 if spec["cls"] == "Gastrointestinal" else 0.96, 1.0)
        mu = base * growth * dow_factor * seasonal * ramadan_adj
        noise_cv = rng.uniform(0.24, 0.36)
        demand = rng.normal(loc=mu, scale=mu * noise_cv)
        demand = np.maximum(1.0, np.round(demand))
        return demand.astype(int)

    if arch == "chronic_ar1":
        # Chronic Maintenance AR(1): persistent clinic refill waves, ADI ~ 1.00, CV^2 ~ 0.12 - 0.32
        phi = rng.uniform(0.68, 0.80)
        sigma = base * rng.uniform(0.16, 0.24)
        # Monthly clinic refill cycle (peaks around day 1-5 of each month)
        dom = dates.day.to_numpy()
        refill_bump = np.where(dom <= 5, 1.18, 0.97)
        ramadan_adj = np.where(ramadan_mask, 1.08, 1.0)
        mu = base * growth * dow_factor * refill_bump * ramadan_adj
        eps = rng.normal(0.0, sigma, size=n)
        ar_dev = np.zeros(n, dtype=float)
        for i in range(1, n):
            ar_dev[i] = phi * ar_dev[i - 1] + eps[i]
        demand = np.maximum(1.0, np.round(mu + ar_dev))
        return demand.astype(int)

    if arch == "erratic":
        # Seasonal/Epidemic Erratic: Gu (Apr-Jun) & Deyr (Oct-Nov) surges + Ramadan/Eid
        # Frequent orders (ADI ~ 1.04 - 1.24 < 1.32), high size variance (CV^2 ~ 0.62 - 1.25 >= 0.49)
        gu = np.isin(months, [4, 5, 6])
        deyr = np.isin(months, [10, 11])
        season_mult = np.ones(n, dtype=float)
        season_mult[gu] = rng.uniform(1.65, 2.05)
        season_mult[deyr] = rng.uniform(1.45, 1.85)
        season_mult[ramadan_mask] *= 1.18
        season_mult[eid_mask] *= 0.68

        # Add 2-3 localized outbreak waves across the 3-year window
        for wave_center in (135, 315, 505, 685, 875, 1020):
            if rng.random() < 0.72:
                width = rng.uniform(14.0, 26.0)
                amp = rng.uniform(0.65, 1.35)
                season_mult += amp * np.exp(-0.5 * ((t - wave_center) / width) ** 2)

        mu = base * growth * dow_factor * season_mult
        # Gamma dispersion with shape k in [1.15, 1.55] -> CV^2 ~ 1/k + seasonal spread >= 0.60
        shape_k = rng.uniform(1.05, 1.45)
        scale_theta = mu / shape_k
        raw = rng.gamma(shape=shape_k, scale=scale_theta)

        # Occasional institutional bulk clinic tenders spike demand further
        spike_mask = rng.random(n) < 0.045
        raw[spike_mask] *= rng.uniform(2.2, 3.6, size=spike_mask.sum())

        # Small fraction of zero days (~6-14%) keeps ADI in [1.06, 1.20] (< 1.32)
        zero_prob = rng.uniform(0.06, 0.14)
        zero_mask = rng.random(n) < zero_prob
        raw[zero_mask] = 0.0
        return np.round(np.maximum(0.0, raw)).astype(int)

    # Slow-moving Intermittent / Lumpy (10 SKUs)
    sub_il = spec.get("sub_il", "intermittent")
    if sub_il == "intermittent":
        # ADI ~ 2.0 - 3.6 (>= 1.32), CV^2 ~ 0.18 - 0.38 (< 0.49)
        p_order = rng.uniform(0.28, 0.48)
        occurs = rng.random(n) < p_order
        mean_size = base / p_order
        # Tight gamma (shape ~ 4.2 -> CV^2 ~ 0.24)
        sizes = rng.gamma(shape=rng.uniform(3.6, 5.2), scale=mean_size / 4.3, size=n)
        demand = np.where(occurs, np.maximum(1.0, np.round(sizes * growth)), 0.0)
        return demand.astype(int)
    else:
        # Lumpy: ADI ~ 2.2 - 4.2 (>= 1.32), CV^2 ~ 0.75 - 1.65 (>= 0.49)
        p_order = rng.uniform(0.24, 0.42)
        occurs = rng.random(n) < p_order
        mean_size = base / p_order
        # Heavy-tailed gamma (shape ~ 0.9 - 1.2) + tender spikes -> CV^2 >= 0.75
        shape_k = rng.uniform(0.85, 1.15)
        sizes = rng.gamma(shape=shape_k, scale=mean_size / shape_k, size=n)
        tender_mask = occurs & (rng.random(n) < 0.14)
        sizes[tender_mask] *= rng.uniform(2.0, 3.2, size=tender_mask.sum())
        demand = np.where(occurs, np.maximum(1.0, np.round(sizes * growth)), 0.0)
        return demand.astype(int)


def generate_odoo_dataset(seed: int = SEED) -> Dict[str, Any]:
    """
    Generate all 5 Odoo 16/17 tables + dense daily demand matrix (50 x 1,096).
    Completely deterministic for a given seed.
    """
    rng = np.random.default_rng(seed)
    dates = pd.date_range(start=START_DATE, end=END_DATE, freq="D")
    assert len(dates) == 1096, f"Expected 1096 daily steps, got {len(dates)}"
    ramadan_mask, eid_mask = _ramadan_eid_mask(dates)

    # 1. product_template
    product_rows: List[Dict[str, Any]] = []
    sku_suppliers: Dict[str, str] = {}
    for idx, spec in enumerate(SKU_CATALOG, start=1):
        markup = float(np.round(rng.uniform(1.20, 1.40), 3))
        unit_cost = float(spec["cost"])
        sell_price = float(np.round(unit_cost * markup, 2))
        supplier_choices = SUPPLIERS[spec["cls"]]
        supplier = supplier_choices[idx % len(supplier_choices)]
        sku_suppliers[spec["sku_id"]] = supplier
        product_rows.append(
            {
                "id": idx,
                "sku_id": spec["sku_id"],
                "name": spec["name"],
                "generic_name": spec["generic"],
                "dosage_form": spec["form"],
                "strength": spec["strength"],
                "categ_name": spec["cls"],
                "x_ved_category": spec["ved"],
                "standard_price": unit_cost,
                "list_price": sell_price,
                "shelf_life_days": int(spec["shelf"]),
                "default_supplier": supplier,
                "x_demand_archetype": spec["arch"],
                "active": True,
            }
        )
    product_template = pd.DataFrame(product_rows)

    # 2. Generate dense daily demand (50 x 1096) & realistic fulfillment/stockout history
    demand_matrix = np.zeros((len(SKU_CATALOG), N_DAYS), dtype=int)
    fulfilled_matrix = np.zeros((len(SKU_CATALOG), N_DAYS), dtype=int)

    for i, spec in enumerate(SKU_CATALOG):
        d_series = _generate_sku_daily_demand(spec, dates, ramadan_mask, eid_mask, rng)
        demand_matrix[i] = d_series

        # Historical Somaliland wholesale heuristic had periodic fulfillment shortfalls
        # especially during erratic surges & port-delay windows (~94-96% overall fill rate)
        fill_prob = np.ones(N_DAYS, dtype=float)
        if spec["arch"] == "erratic":
            # Occasional partial fulfillment during Gu/Deyr peaks
            peak_days = d_series > np.percentile(d_series[d_series > 0], 88)
            fill_prob[peak_days] = rng.uniform(0.76, 0.94, size=peak_days.sum())
        elif spec["arch"] == "intermittent_lumpy":
            big_days = d_series > np.percentile(d_series[d_series > 0], 90)
            fill_prob[big_days] = rng.uniform(0.80, 0.96, size=big_days.sum())
        else:
            # Rare minor delays
            dip = rng.random(N_DAYS) < 0.03
            fill_prob[dip] = rng.uniform(0.82, 0.95, size=dip.sum())

        fulfilled_matrix[i] = np.round(d_series * fill_prob).astype(int)

    # 3. purchase_order (historical orders across 2023-2025 + open in-transit orders at 2025-12-31)
    # Lead times strictly calibrated to Berbera-Hargeisa corridor: L ~ U(45, 90) => L_bar=67.5, sigma_L=13.0
    po_rows: List[Dict[str, Any]] = []
    picking_rows: List[Dict[str, Any]] = []
    lot_rows: List[Dict[str, Any]] = []

    po_id = 1
    picking_id = 1
    lot_seq = 1001
    snapshot_ts = pd.Timestamp(END_DATE)

    # Pre-assign realistic ending stock regimes across the 50 SKUs for a vivid, realistic snapshot:
    # - 11 Low Stock / Critical reorder SKUs (including key Vital Category I items)
    # - 8 Watch SKUs
    # - 9 Expiring-focus SKUs (healthy volume overall, but an older lot near expiry)
    # - 22 Healthy SKUs
    low_stock_indices = {0, 1, 2, 5, 7, 12, 15, 25, 28, 35, 43}  # 11 SKUs (includes Vital antibacterials, ORS, Amlodipine, Metformin)
    watch_indices = {3, 6, 16, 18, 26, 27, 36, 44}  # 8 SKUs
    expiring_focus_indices = {4, 8, 9, 10, 14, 22, 31, 39, 45, 47}  # 10 SKUs with acute/high near-expiry batches

    on_order_by_sku: Dict[str, int] = {}

    for i, spec in enumerate(SKU_CATALOG):
        sku_id = spec["sku_id"]
        prod_id = i + 1
        d_mean = float(demand_matrix[i].mean())
        unit_cost = float(spec["cost"])
        supplier = sku_suppliers[sku_id]
        shelf_life = int(spec["shelf"])

        # Historical completed purchase orders (~9-12 per SKU over 3 years)
        n_hist_pos = int(rng.integers(9, 13))
        order_offsets = np.sort(rng.integers(10, N_DAYS - 95, size=n_hist_pos))
        for off in order_offsets:
            ord_date = START_DATE + timedelta(days=int(off))
            lt = float(rng.uniform(45.0, 90.0))
            lt_int = int(round(lt))
            exp_date = ord_date + timedelta(days=68)
            act_date = ord_date + timedelta(days=lt_int)
            qty = int(max(50, round(d_mean * rng.uniform(75.0, 115.0) / 10.0) * 10))
            po_name = f"PO-{ord_date.year}-{po_id:04d}"
            po_rows.append(
                {
                    "id": po_id,
                    "name": po_name,
                    "sku_id": sku_id,
                    "product_id": prod_id,
                    "partner_name": supplier,
                    "order_date": ord_date.isoformat(),
                    "expected_arrival_date": exp_date.isoformat(),
                    "actual_arrival_date": act_date.isoformat(),
                    "lead_time_days": round(lt, 1),
                    "order_qty": qty,
                    "unit_cost": unit_cost,
                    "total_cost_usd": round(qty * unit_cost, 2),
                    "state": "done",
                }
            )
            picking_rows.append(
                {
                    "id": picking_id,
                    "name": f"WH/IN/{picking_id:05d}",
                    "picking_type": "incoming",
                    "partner_name": supplier,
                    "scheduled_date": exp_date.isoformat(),
                    "date_done": act_date.isoformat(),
                    "origin": po_name,
                    "state": "done",
                }
            )
            po_id += 1
            picking_id += 1

        # Open / in-transit POs at snapshot date 2025-12-31 for ~42% of SKUs
        open_qty = 0
        if i in watch_indices or (i not in low_stock_indices and rng.random() < 0.45) or (i in {0, 2, 28}):
            days_ago = int(rng.integers(15, 58))
            ord_date = END_DATE - timedelta(days=days_ago)
            eta_days = int(rng.integers(12, 55))
            exp_date = END_DATE + timedelta(days=eta_days)
            open_qty = int(max(40, round(d_mean * rng.uniform(30.0, 65.0) / 10.0) * 10))
            if i in low_stock_indices:
                # Keep inventory position still below ROP for low-stock demonstration
                open_qty = int(max(20, round(d_mean * rng.uniform(12.0, 24.0) / 10.0) * 10))
            po_name = f"PO-2025-{po_id:04d}"
            po_rows.append(
                {
                    "id": po_id,
                    "name": po_name,
                    "sku_id": sku_id,
                    "product_id": prod_id,
                    "partner_name": supplier,
                    "order_date": ord_date.isoformat(),
                    "expected_arrival_date": exp_date.isoformat(),
                    "actual_arrival_date": None,
                    "lead_time_days": None,
                    "order_qty": open_qty,
                    "unit_cost": unit_cost,
                    "total_cost_usd": round(open_qty * unit_cost, 2),
                    "state": "purchase",
                }
            )
            picking_rows.append(
                {
                    "id": picking_id,
                    "name": f"WH/IN/{picking_id:05d}",
                    "picking_type": "incoming",
                    "partner_name": supplier,
                    "scheduled_date": exp_date.isoformat(),
                    "date_done": None,
                    "origin": po_name,
                    "state": "assigned",
                }
            )
            po_id += 1
            picking_id += 1
        on_order_by_sku[sku_id] = open_qty

        # 4. stock_production_lot (2-4 active batches per SKU as of 2025-12-31)
        if i in low_stock_indices:
            target_cover_days = float(rng.uniform(18.0, 42.0))
        elif i in watch_indices:
            target_cover_days = float(rng.uniform(52.0, 76.0))
        elif i in expiring_focus_indices:
            target_cover_days = float(rng.uniform(95.0, 155.0))
        else:
            target_cover_days = float(rng.uniform(82.0, 138.0))

        total_on_hand = int(max(30, round(d_mean * target_cover_days / 5.0) * 5))
        n_lots = 3 if (i in expiring_focus_indices or total_on_hand >= 400) else 2
        if i % 7 == 0:
            n_lots = 4

        # Split stock across batches with staggered expiration dates
        if i in expiring_focus_indices:
            # First lot is genuinely critical/high expiry with more units than demand before expiry
            rsl_days_list = [int(rng.integers(14, 48))]
            if n_lots >= 2:
                rsl_days_list.append(int(rng.integers(58, 108)))
            if n_lots >= 3:
                rsl_days_list.append(int(rng.integers(165, 340)))
            if n_lots >= 4:
                rsl_days_list.append(int(rng.integers(360, 560)))
            raw_weights = np.array([0.42, 0.28, 0.20, 0.10][:n_lots], dtype=float)
        elif i % 5 == 0:
            # Moderate expiry watch lot (45-88 days)
            rsl_days_list = [int(rng.integers(42, 85))]
            for k in range(1, n_lots):
                rsl_days_list.append(int(rng.integers(140 + k * 90, 260 + k * 120)))
            raw_weights = np.linspace(0.32, 0.50, n_lots)
        else:
            # Mostly healthy remaining shelf life, occasional 70-130d front batch
            rsl_days_list = [int(rng.integers(75, 190))]
            for k in range(1, n_lots):
                rsl_days_list.append(int(rng.integers(200 + k * 80, 340 + k * 110)))
            raw_weights = rng.uniform(0.25, 0.65, size=n_lots)

        rsl_days_list.sort()
        weights = raw_weights / raw_weights.sum()
        lot_qtys = [int(max(5, round(total_on_hand * w))) for w in weights]
        # Adjust last lot so sum matches total_on_hand
        diff = total_on_hand - sum(lot_qtys)
        lot_qtys[-1] = max(5, lot_qtys[-1] + diff)

        for b_idx, (rsl_d, qty) in enumerate(zip(rsl_days_list, lot_qtys)):
            exp_d = END_DATE + timedelta(days=int(rsl_d))
            mfg_d = exp_d - timedelta(days=shelf_life)
            lot_code = f"LOT-{mfg_d.year}-{lot_seq:04d}"
            lot_seq += 1
            init_qty = int(round(qty * rng.uniform(1.15, 2.40)))
            lot_rows.append(
                {
                    "id": len(lot_rows) + 1,
                    "name": lot_code,
                    "sku_id": sku_id,
                    "product_id": prod_id,
                    "manufacture_date": mfg_d.isoformat(),
                    "expiration_date": exp_d.isoformat(),
                    "initial_qty": init_qty,
                    "available_qty": int(qty),
                    "unit_cost": unit_cost,
                    "warehouse_location": f"HRG-WH/Rack-{(i % 6) + 1}/Bin-{b_idx + 1}",
                }
            )

    # 5. Outgoing stock_picking (aggregated weekly wholesale dispatches for realistic ERP volume)
    # and stock_move (all non-zero daily demand moves across 2023-2025)
    # Build stock_move vectorized for speed!
    sku_ids = [s["sku_id"] for s in SKU_CATALOG]
    nz_sku_idx, nz_day_idx = np.nonzero(demand_matrix)
    n_moves = len(nz_sku_idx)

    # Create weekly outgoing picking headers (157 weeks x ~4 customers)
    out_pick_map: Dict[Tuple[int, int], int] = {}
    for wk in range(0, N_DAYS, 7):
        wk_date = START_DATE + timedelta(days=wk)
        for c_idx in range(4):
            cust = CUSTOMERS[(wk // 7 + c_idx) % len(CUSTOMERS)]
            out_pick_map[(wk // 7, c_idx)] = picking_id
            picking_rows.append(
                {
                    "id": picking_id,
                    "name": f"WH/OUT/{picking_id:05d}",
                    "picking_type": "outgoing",
                    "partner_name": cust,
                    "scheduled_date": wk_date.isoformat(),
                    "date_done": wk_date.isoformat(),
                    "origin": f"SO-{wk_date.year}-{(wk // 7) * 4 + c_idx + 1:04d}",
                    "state": "done",
                }
            )
            picking_id += 1

    date_strs = dates.strftime("%Y-%m-%d").to_numpy()
    sku_id_arr = np.array(sku_ids)

    # Representative lot_id per SKU (first active lot) for relational linkage
    first_lot_by_sku = {}
    for lr in lot_rows:
        if lr["sku_id"] not in first_lot_by_sku:
            first_lot_by_sku[lr["sku_id"]] = lr["name"]
    first_lot_arr = np.array([first_lot_by_sku[sid] for sid in sku_ids])

    move_pick_ids = np.array(
        [out_pick_map[(int(d) // 7, int(s) % 4)] for s, d in zip(nz_sku_idx, nz_day_idx)],
        dtype=int,
    )
    dem_vals = demand_matrix[nz_sku_idx, nz_day_idx]
    ful_vals = fulfilled_matrix[nz_sku_idx, nz_day_idx]
    unful_vals = np.maximum(0, dem_vals - ful_vals)

    stock_move = pd.DataFrame(
        {
            "id": np.arange(1, n_moves + 1, dtype=int),
            "date": date_strs[nz_day_idx],
            "sku_id": sku_id_arr[nz_sku_idx],
            "product_id": nz_sku_idx + 1,
            "lot_id": first_lot_arr[nz_sku_idx],
            "picking_id": move_pick_ids,
            "move_type": "outgoing",
            "product_uom_qty": dem_vals,
            "quantity_done": ful_vals,
            "unfulfilled_qty": unful_vals,
            "state": "done",
            "location_src": "HRG-WH/Stock",
            "location_dest": "Partner Locations/Customers",
        }
    )

    stock_production_lot = pd.DataFrame(lot_rows)
    stock_picking = pd.DataFrame(picking_rows)
    purchase_order = pd.DataFrame(po_rows)

    return {
        "tables": {
            "product_template": product_template,
            "stock_move": stock_move,
            "stock_production_lot": stock_production_lot,
            "stock_picking": stock_picking,
            "purchase_order": purchase_order,
        },
        "dates": dates,
        "demand_matrix": demand_matrix,
        "fulfilled_matrix": fulfilled_matrix,
        "snapshot_date": snapshot_ts,
        "seed": seed,
    }
