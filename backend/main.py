"""
PharmaFlow DSS — FastAPI Backend Server
Nilai University CS/Data Science FYP — Hamse Mohamed Ismail
Somaliland (Berbera Port -> Hargeisa) Private Pharmaceutical Wholesale DSS

Run with:
    uvicorn main:app --host 0.0.0.0 --port 8000 --reload
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field

from analytics import PharmaFlowAnalytics
from db import DuckDBStore

app = FastAPI(
    title="PharmaFlow DSS API",
    description="Demand-Driven Pharmaceutical Inventory & FEFO Replenishment Decision Support System",
    version="1.0.0",
)

# Allow all localhost / 127.0.0.1 origins (Vite 5173, preview 4173, etc.)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize DuckDB in-memory analytical cache & mathematical engine
store = DuckDBStore(seed=42)
engine = PharmaFlowAnalytics(store)


# ------------------------------------------------------------------
# Request Schemas
# ------------------------------------------------------------------


class ReplenishmentPatch(BaseModel):
    recommended_qty: Optional[int] = Field(default=None, ge=0)
    approval_status: Optional[str] = Field(default=None)
    supplier: Optional[str] = Field(default=None)
    expected_arrival_date: Optional[str] = Field(default=None)
    override_reason: Optional[str] = Field(default=None)
    notes: Optional[str] = Field(default=None)
    reset_to_system: Optional[bool] = Field(default=False)


class BulkReplenishmentRequest(BaseModel):
    action: str = Field(..., description="'approve_all' or 'reset_all'")
    sku_ids: Optional[List[str]] = Field(default=None)


class SimulationRunRequest(BaseModel):
    scenario: str = Field(default="baseline")
    replications: int = Field(default=30, ge=5, le=100)
    lead_time_min: Optional[float] = Field(default=None, ge=5.0, le=240.0)
    lead_time_max: Optional[float] = Field(default=None, ge=10.0, le=300.0)
    surge_multiplier: Optional[float] = Field(default=None, ge=0.5, le=10.0)
    ordering_cost_k: Optional[float] = Field(default=None, ge=10.0, le=5000.0)
    holding_rate_h: Optional[float] = Field(default=None, ge=0.02, le=1.0)


class SettingsPatch(BaseModel):
    abc_ved_targets: Optional[Dict[str, Any]] = None
    corridor_lead_time: Optional[Dict[str, Any]] = None
    cost_parameters: Optional[Dict[str, Any]] = None
    fefo_policy: Optional[Dict[str, Any]] = None


# ------------------------------------------------------------------
# Endpoints
# ------------------------------------------------------------------


@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "PharmaFlow DSS API",
        "version": "1.0.0",
        "engine": "FastAPI + DuckDB",
        "sku_count": len(engine.sku_stats),
        "data_origin": store.data_origin,
        "seed": store.seed,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/overview")
def get_overview() -> Dict[str, Any]:
    return engine.get_overview()


@app.get("/api/inventory")
def get_inventory(
    search: Optional[str] = Query(default=None),
    therapeutic_class: Optional[str] = Query(default=None),
    abc_ved: Optional[str] = Query(default=None),
    demand_profile: Optional[str] = Query(default=None),
    health_status: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    return engine.get_inventory(
        search=search,
        therapeutic_class=therapeutic_class,
        abc_ved=abc_ved,
        demand_profile=demand_profile,
        health_status=health_status,
    )


@app.get("/api/inventory/{sku_id}")
def get_inventory_detail(sku_id: str) -> Dict[str, Any]:
    detail = engine.get_inventory_detail(sku_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"SKU '{sku_id}' not found")
    return detail


@app.get("/api/forecasts")
def get_forecasts(
    search: Optional[str] = Query(default=None),
    therapeutic_class: Optional[str] = Query(default=None),
    demand_profile: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    return engine.get_forecasts(
        search=search,
        therapeutic_class=therapeutic_class,
        demand_profile=demand_profile,
    )


@app.get("/api/forecasts/{sku_id}")
def get_forecast_detail(
    sku_id: str,
    horizon: int = Query(default=60, description="Forecast horizon in days (45, 60, or 90)"),
) -> Dict[str, Any]:
    detail = engine.get_forecast_detail(sku_id, horizon=horizon)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"Forecast for SKU '{sku_id}' not found")
    return detail


@app.get("/api/replenishment")
def get_replenishment() -> Dict[str, Any]:
    return engine.get_replenishment()


@app.get("/api/replenishment/export")
def export_replenishment_csv(
    status: str = Query(default="all", description="Filter by status ('all' or 'Approved')"),
) -> Response:
    csv_text = engine.export_replenishment_csv(status_filter=status)
    filename = f"pharmaflow_purchase_orders_{status.lower()}.csv"
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.post("/api/replenishment/bulk-action")
def bulk_replenishment_action(req: BulkReplenishmentRequest) -> Dict[str, Any]:
    if req.action not in ("approve_all", "reset_all"):
        raise HTTPException(status_code=400, detail="action must be 'approve_all' or 'reset_all'")
    return engine.bulk_replenishment_action(action=req.action, sku_ids=req.sku_ids)


@app.patch("/api/replenishment/{sku_id}")
def patch_replenishment_item(sku_id: str, patch: ReplenishmentPatch) -> Dict[str, Any]:
    if patch.approval_status and patch.approval_status not in ("Pending", "Approved", "Modified", "Deferred"):
        raise HTTPException(status_code=400, detail="Invalid approval_status")
    updated = engine.update_replenishment_item(sku_id, patch.model_dump(exclude_unset=True))
    if updated is None:
        raise HTTPException(status_code=404, detail=f"SKU '{sku_id}' not found")
    return updated


@app.get("/api/expiry")
def get_expiry(
    risk_level: Optional[str] = Query(default=None),
    therapeutic_class: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
) -> Dict[str, Any]:
    return engine.get_expiry(
        risk_level=risk_level,
        therapeutic_class=therapeutic_class,
        search=search,
    )


@app.get("/api/simulation/scenarios")
def get_simulation_scenarios() -> Dict[str, Any]:
    return engine.get_simulation_scenarios()


@app.post("/api/simulation/run")
def run_simulation(req: SimulationRunRequest) -> Dict[str, Any]:
    return engine.run_simulation(
        scenario_id=req.scenario,
        replications=req.replications,
        lead_time_min=req.lead_time_min,
        lead_time_max=req.lead_time_max,
        surge_multiplier=req.surge_multiplier,
        ordering_cost_k=req.ordering_cost_k,
        holding_rate_h=req.holding_rate_h,
    )


@app.get("/api/data/status")
def get_data_status() -> Dict[str, Any]:
    return store.get_status()


@app.get("/api/data/preview")
def preview_data(
    table: str = Query(default="product_template"),
    limit: int = Query(default=100, ge=1, le=500),
    search: str = Query(default=""),
) -> Dict[str, Any]:
    try:
        return store.preview_table(table_name=table, limit=limit, search=search)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/data/upload")
async def upload_data(
    file: UploadFile = File(...),
    table_name: Optional[str] = Form(default=None),
) -> Dict[str, Any]:
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    result, changed = store.upload_file(
        filename=file.filename or "upload.csv",
        file_bytes=content,
        target_table=table_name,
    )
    if changed:
        engine.invalidate_and_recompute(clear_overrides=False)
    return result


@app.post("/api/data/reset-synthetic")
def reset_synthetic() -> Dict[str, Any]:
    store.load_synthetic(seed=42)
    engine.invalidate_and_recompute(clear_overrides=True)
    return {
        "status": "ok",
        "message": "Regenerated deterministic 50-SKU calibrated synthetic dataset (seed=42).",
        "data_status": store.get_status(),
    }


@app.get("/api/settings")
def get_settings() -> Dict[str, Any]:
    return engine.get_settings()


@app.patch("/api/settings")
def patch_settings(patch: SettingsPatch) -> Dict[str, Any]:
    return engine.update_settings(patch.model_dump(exclude_none=True))
