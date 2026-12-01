"""
PharmaFlow DSS — DuckDB In-Memory Analytical Cache & ERP Import Engine

Loads all 5 Odoo 16/17 tables into an in-memory DuckDB instance, supports SQL
analytical queries, CSV / Excel (.xlsx) upload parsing, schema validation,
missing-value and duplicate detection, data quality scoring, and import history.
"""

from __future__ import annotations

import io
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import duckdb
import numpy as np
import pandas as pd

from data_generator import END_DATE, SEED, START_DATE, generate_odoo_dataset

TABLE_METADATA: Dict[str, Dict[str, Any]] = {
    "product_template": {
        "display_name": "Product Master (product.template)",
        "required_columns": ["sku_id", "name", "categ_name", "x_ved_category", "standard_price"],
        "nullable_columns": [],
    },
    "stock_move": {
        "display_name": "Stock Movements (stock.move)",
        "required_columns": ["date", "sku_id", "move_type", "product_uom_qty", "quantity_done"],
        "nullable_columns": ["lot_id", "picking_id"],
    },
    "stock_production_lot": {
        "display_name": "Batch / Lot Master (stock.production.lot)",
        "required_columns": ["name", "sku_id", "expiration_date", "available_qty"],
        "nullable_columns": ["manufacture_date", "warehouse_location"],
    },
    "stock_picking": {
        "display_name": "Warehouse Pickings (stock.picking)",
        "required_columns": ["name", "picking_type", "partner_name", "scheduled_date", "state"],
        "nullable_columns": ["date_done", "origin"],
    },
    "purchase_order": {
        "display_name": "Purchase Orders (purchase.order)",
        "required_columns": ["name", "sku_id", "partner_name", "order_date", "order_qty", "state"],
        "nullable_columns": ["actual_arrival_date", "lead_time_days"],
    },
}

TABLE_ORDER = list(TABLE_METADATA.keys())


class DuckDBStore:
    """Thread-safe DuckDB analytical cache for PharmaFlow DSS."""

    def __init__(self, seed: int = SEED) -> None:
        self._lock = threading.RLock()
        self.conn = duckdb.connect(database=":memory:")
        self.seed = seed
        self.data_origin = "calibrated_synthetic"
        self.tables: Dict[str, pd.DataFrame] = {}
        self.dates: pd.DatetimeIndex = pd.date_range(start=START_DATE, end=END_DATE, freq="D")
        self.demand_matrix: np.ndarray = np.zeros((0, 0), dtype=int)
        self.fulfilled_matrix: np.ndarray = np.zeros((0, 0), dtype=int)
        self.snapshot_date: pd.Timestamp = pd.Timestamp(END_DATE)
        self.import_history: List[Dict[str, Any]] = []
        self.load_synthetic(seed=seed)

    def _register_table(self, table_name: str, df: pd.DataFrame) -> None:
        self.tables[table_name] = df.copy()
        view_name = f"_tmp_{table_name}"
        self.conn.register(view_name, df)
        self.conn.execute(f"CREATE OR REPLACE TABLE {table_name} AS SELECT * FROM {view_name}")
        self.conn.unregister(view_name)

    def load_synthetic(self, seed: int = SEED) -> None:
        with self._lock:
            generated = generate_odoo_dataset(seed=seed)
            self.seed = seed
            self.data_origin = "calibrated_synthetic"
            self.dates = generated["dates"]
            self.demand_matrix = generated["demand_matrix"]
            self.fulfilled_matrix = generated["fulfilled_matrix"]
            self.snapshot_date = generated["snapshot_date"]

            total_rows = 0
            for tname in TABLE_ORDER:
                df = generated["tables"][tname]
                self._register_table(tname, df)
                total_rows += len(df)

            now_iso = datetime.now(timezone.utc).isoformat()
            self.import_history.insert(
                0,
                {
                    "id": f"IMP-{uuid.uuid4().hex[:8].upper()}",
                    "timestamp": now_iso,
                    "filename": f"somaliland_eml_50sku_seed{seed}.synthetic",
                    "target_table": "all_5_odoo_tables",
                    "source_type": "Calibrated Synthetic",
                    "rows_loaded": total_rows,
                    "validation_status": "Passed",
                    "notes": "Deterministic 50-SKU Somali EML (2019) dataset across 1,096 days (2023–2025).",
                },
            )
            self.import_history = self.import_history[:25]

    def query_df(self, sql: str, params: Optional[List[Any]] = None) -> pd.DataFrame:
        with self._lock:
            if params:
                return self.conn.execute(sql, params).df()
            return self.conn.execute(sql).df()

    def get_table(self, table_name: str) -> pd.DataFrame:
        with self._lock:
            if table_name not in self.tables:
                raise ValueError(f"Unknown table: {table_name}")
            return self.tables[table_name].copy()

    def _validate_dataframe(self, table_name: str, df: pd.DataFrame) -> Dict[str, Any]:
        meta = TABLE_METADATA[table_name]
        req_cols = meta["required_columns"]
        nullable_cols = set(meta["nullable_columns"])
        present_cols = set(df.columns.tolist())
        missing_req = [c for c in req_cols if c not in present_cols]
        schema_valid = len(missing_req) == 0

        # Count unexpected missing values (excluding legitimately nullable columns for open orders/pickings)
        non_nullable = [c for c in df.columns if c not in nullable_cols]
        missing_values_count = int(df[non_nullable].isna().sum().sum()) if non_nullable and len(df) > 0 else 0
        duplicate_rows_count = int(df.duplicated().sum()) if len(df) > 0 else 0

        total_cells = max(1, len(df) * max(1, len(non_nullable)))
        missing_penalty = min(40.0, (missing_values_count / total_cells) * 100.0 * 4.0)
        dup_penalty = min(30.0, (duplicate_rows_count / max(1, len(df))) * 100.0 * 2.0)
        schema_penalty = 0.0 if schema_valid else 35.0
        quality_score = round(max(0.0, 100.0 - missing_penalty - dup_penalty - schema_penalty), 1)

        return {
            "table_name": table_name,
            "display_name": meta["display_name"],
            "row_count": int(len(df)),
            "column_count": int(len(df.columns)),
            "columns": df.columns.tolist(),
            "schema_valid": schema_valid,
            "missing_required_columns": missing_req,
            "missing_values_count": missing_values_count,
            "duplicate_rows_count": duplicate_rows_count,
            "quality_score": quality_score,
        }

    def get_status(self) -> Dict[str, Any]:
        with self._lock:
            table_reports: List[Dict[str, Any]] = []
            total_rows = 0
            scores: List[float] = []
            for tname in TABLE_ORDER:
                df = self.tables[tname]
                rep = self._validate_dataframe(tname, df)
                table_reports.append(
                    {
                        "table_name": rep["table_name"],
                        "display_name": rep["display_name"],
                        "row_count": rep["row_count"],
                        "column_count": rep["column_count"],
                        "columns": rep["columns"],
                        "schema_valid": rep["schema_valid"],
                        "missing_values_count": rep["missing_values_count"],
                        "duplicate_rows_count": rep["duplicate_rows_count"],
                        "quality_score": rep["quality_score"],
                    }
                )
                total_rows += rep["row_count"]
                scores.append(rep["quality_score"])

            overall_score = round(float(np.mean(scores)) if scores else 100.0, 1)
            return {
                "data_origin": self.data_origin,
                "engine": "DuckDB In-Memory Analytical Cache",
                "overall_quality_score": overall_score,
                "total_rows": total_rows,
                "tables": table_reports,
                "import_history": list(self.import_history),
            }

    def preview_table(
        self,
        table_name: str = "product_template",
        limit: int = 100,
        search: str = "",
    ) -> Dict[str, Any]:
        with self._lock:
            if table_name not in TABLE_METADATA:
                raise ValueError(f"Unsupported table '{table_name}'. Must be one of {TABLE_ORDER}.")
            limit = max(1, min(int(limit), 500))
            df = self.query_df(f"SELECT * FROM {table_name}")
            total_rows = len(df)

            if search and search.strip():
                q = search.strip().lower()
                mask = df.astype(str).apply(lambda col: col.str.lower().str.contains(q, regex=False)).any(axis=1)
                df = df[mask]

            sliced = df.head(limit).copy()
            # Replace NaN/NaT with None for clean JSON serialization
            sliced = sliced.where(pd.notnull(sliced), None)
            rows = sliced.to_dict(orient="records")
            # Normalize numpy scalars
            clean_rows: List[Dict[str, Any]] = []
            for r in rows:
                clean_rows.append(
                    {
                        k: (
                            v.item()
                            if isinstance(v, np.generic)
                            else (None if (isinstance(v, float) and np.isnan(v)) else v)
                        )
                        for k, v in r.items()
                    }
                )

            return {
                "data_origin": self.data_origin,
                "table_name": table_name,
                "total_rows": int(total_rows),
                "returned_rows": int(len(clean_rows)),
                "columns": df.columns.tolist(),
                "rows": clean_rows,
            }

    def _infer_target_table(self, filename: str, df: pd.DataFrame) -> str:
        lower = filename.lower()
        for tname in TABLE_ORDER:
            if tname in lower:
                return tname
        if "product" in lower:
            return "product_template"
        if "move" in lower or "demand" in lower or "sale" in lower:
            return "stock_move"
        if "lot" in lower or "batch" in lower or "expir" in lower:
            return "stock_production_lot"
        if "pick" in lower:
            return "stock_picking"
        if "purchase" in lower or "po_" in lower or "order" in lower:
            return "purchase_order"

        # Fallback: best column overlap
        cols = set(df.columns)
        best_table = "product_template"
        best_score = -1
        for tname, meta in TABLE_METADATA.items():
            overlap = len(cols.intersection(meta["required_columns"]))
            if overlap > best_score:
                best_score = overlap
                best_table = tname
        return best_table

    def _rebuild_matrices_from_duckdb(self) -> None:
        """Rebuild dense (N_sku x N_days) demand and fulfilled arrays after custom upload."""
        prod = self.tables["product_template"]
        moves = self.tables["stock_move"]
        sku_ids = prod["sku_id"].astype(str).tolist()
        sku_to_idx = {s: i for i, s in enumerate(sku_ids)}

        out_moves = moves[moves["move_type"].astype(str).str.lower() == "outgoing"].copy()
        if out_moves.empty:
            return

        out_moves["date_ts"] = pd.to_datetime(out_moves["date"], errors="coerce")
        out_moves = out_moves.dropna(subset=["date_ts"])
        if out_moves.empty:
            return

        min_d = out_moves["date_ts"].min()
        max_d = out_moves["date_ts"].max()
        dates = pd.date_range(start=min_d, end=max_d, freq="D")
        date_to_idx = {d: j for j, d in enumerate(dates)}

        dem_mat = np.zeros((len(sku_ids), len(dates)), dtype=int)
        ful_mat = np.zeros((len(sku_ids), len(dates)), dtype=int)

        for row in out_moves.itertuples(index=False):
            s_idx = sku_to_idx.get(str(row.sku_id))
            d_idx = date_to_idx.get(row.date_ts)
            if s_idx is not None and d_idx is not None:
                q_dem = int(round(float(row.product_uom_qty or 0)))
                q_ful = int(round(float(row.quantity_done or q_dem)))
                dem_mat[s_idx, d_idx] += max(0, q_dem)
                ful_mat[s_idx, d_idx] += max(0, q_ful)

        self.dates = dates
        self.demand_matrix = dem_mat
        self.fulfilled_matrix = ful_mat
        self.snapshot_date = max_d

    def upload_file(
        self,
        filename: str,
        file_bytes: bytes,
        target_table: Optional[str] = None,
    ) -> Tuple[Dict[str, Any], bool]:
        """
        Parse CSV or Excel upload, validate schema, load into DuckDB if valid.
        Returns (response_payload, data_changed_flag).
        """
        with self._lock:
            lower = filename.lower()
            is_excel = lower.endswith(".xlsx") or lower.endswith(".xls")
            source_type = "Excel (.xlsx)" if is_excel else "Odoo CSV"

            try:
                if is_excel:
                    df = pd.read_excel(io.BytesIO(file_bytes))
                else:
                    df = pd.read_csv(io.BytesIO(file_bytes))
            except Exception as exc:
                now_iso = datetime.now(timezone.utc).isoformat()
                self.import_history.insert(
                    0,
                    {
                        "id": f"IMP-{uuid.uuid4().hex[:8].upper()}",
                        "timestamp": now_iso,
                        "filename": filename,
                        "target_table": target_table or "unknown",
                        "source_type": source_type,
                        "rows_loaded": 0,
                        "validation_status": "Failed",
                        "notes": f"Parse error: {exc}",
                    },
                )
                return (
                    {
                        "status": "warning",
                        "message": f"Failed to parse file '{filename}': {exc}",
                        "table_name": target_table or "unknown",
                        "rows_loaded": 0,
                        "missing_values_count": 0,
                        "duplicate_rows_count": 0,
                        "schema_valid": False,
                        "data_status": self.get_status(),
                    },
                    False,
                )

            df.columns = [str(c).strip() for c in df.columns]
            resolved_table = (
                target_table
                if (target_table and target_table in TABLE_METADATA)
                else self._infer_target_table(filename, df)
            )
            val = self._validate_dataframe(resolved_table, df)
            now_iso = datetime.now(timezone.utc).isoformat()
            data_changed = False

            if val["schema_valid"] and len(df) > 0:
                self._register_table(resolved_table, df)
                self.data_origin = "uploaded_custom"
                data_changed = True
                if resolved_table in ("product_template", "stock_move"):
                    try:
                        self._rebuild_matrices_from_duckdb()
                    except Exception:
                        pass
                status_label = "Passed" if val["missing_values_count"] == 0 and val["duplicate_rows_count"] == 0 else "Warning"
                note = f"Loaded {len(df)} rows into {resolved_table}."
                if status_label == "Warning":
                    note += f" Detected {val['missing_values_count']} missing cells and {val['duplicate_rows_count']} duplicate rows."
                resp_status = "success" if status_label == "Passed" else "warning"
                msg = f"Successfully loaded {len(df)} rows into '{resolved_table}'."
            else:
                status_label = "Failed"
                missing_cols = ", ".join(val["missing_required_columns"]) or "empty dataset"
                note = f"Schema mismatch for {resolved_table}: missing {missing_cols}."
                resp_status = "warning"
                msg = f"Validation failed for '{resolved_table}'. Missing required columns: {missing_cols}."

            self.import_history.insert(
                0,
                {
                    "id": f"IMP-{uuid.uuid4().hex[:8].upper()}",
                    "timestamp": now_iso,
                    "filename": filename,
                    "target_table": resolved_table,
                    "source_type": source_type,
                    "rows_loaded": int(len(df)) if data_changed else 0,
                    "validation_status": status_label,
                    "notes": note,
                },
            )
            self.import_history = self.import_history[:25]

            return (
                {
                    "status": resp_status,
                    "message": msg,
                    "table_name": resolved_table,
                    "rows_loaded": int(len(df)) if data_changed else 0,
                    "missing_values_count": val["missing_values_count"],
                    "duplicate_rows_count": val["duplicate_rows_count"],
                    "schema_valid": val["schema_valid"],
                    "data_status": self.get_status(),
                },
                data_changed,
            )
