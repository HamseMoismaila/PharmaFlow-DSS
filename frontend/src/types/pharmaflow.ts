/**
 * PharmaFlow DSS — shared TypeScript contract for every module.
 * Mirrors the FastAPI backend contract (board #8) 1:1 — snake_case fields.
 *
 * Every top-level response carries `data_origin` so the UI can always label
 * synthetic / illustrative data honestly.
 */

// ───────────────────────── Enumerations ─────────────────────────
/** `mock_fallback` is set client-side when the API is unreachable and in-browser synthetic data is used. */
export type DataOrigin = 'calibrated_synthetic' | 'uploaded_custom' | 'mock_fallback';

export type TherapeuticClass =
  | 'Antibacterials'
  | 'Analgesics & Antipyretics'
  | 'Cardiovascular'
  | 'Antidiabetics'
  | 'Gastrointestinal';

export const THERAPEUTIC_CLASSES: TherapeuticClass[] = [
  'Antibacterials',
  'Analgesics & Antipyretics',
  'Cardiovascular',
  'Antidiabetics',
  'Gastrointestinal',
];

/** Syntetos–Boylan demand quadrant (backend may use longer descriptive labels — treat as string). */
export type DemandProfile = 'Smooth' | 'Erratic' | 'Intermittent' | 'Lumpy' | (string & {});
export const DEMAND_PROFILES = ['Smooth', 'Erratic', 'Intermittent', 'Lumpy'] as const;

export type AbcClass = 'A' | 'B' | 'C';
export type VedClass = 'V' | 'E' | 'D';
/** ABC-VED service category label, e.g. "Category I" / "I". Cat I = 99% CSL, II = 95%, III = 90%. */
export type AbcVedCategory = string;

export type InventoryHealth = 'Healthy' | 'Watch' | 'Low Stock' | 'Expiring' | (string & {});
export type RiskLevel = 'Critical' | 'High' | 'Medium' | 'Low';
export type ApprovalStatus = 'Pending' | 'Approved' | 'Modified' | 'Deferred';
export type ForecastHorizon = 45 | 60 | 90;
export type ScenarioKey = 'baseline' | 'port_delay' | 'epidemic_surge' | 'compound_disaster';

// ───────────────────────── Health ─────────────────────────
export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  engine: string;
  sku_count: number;
  data_origin: DataOrigin;
  seed: number;
  timestamp: string;
}

// ───────────────────────── Module 1 — Executive overview ─────────────────────────
export interface OverviewKpis {
  total_skus: number;
  total_inventory_value: number;
  stockout_risk_count: number;
  stockout_risk_pct: number;
  expiring_90d_value: number;
  expiring_90d_units: number;
  avg_lead_time_days: number;
  order_fill_rate_pct: number;
  total_on_hand_units: number;
  critical_vital_alerts: number;
}

export interface DemandTrendPoint {
  month: string; // "2025-01"
  label: string; // "Jan 2025"
  demand_units: number;
  fulfilled_units: number;
  unfulfilled_units: number;
  demand_value_usd: number;
}

export interface ClassValue {
  therapeutic_class: TherapeuticClass;
  sku_count: number;
  inventory_value_usd: number;
  share_pct: number;
}

export interface HealthBucket {
  status: InventoryHealth;
  count: number;
  value_usd: number;
}

export interface CategoryRisk {
  category: string;
  csl_target_pct: number;
  total_skus: number;
  at_risk_skus: number;
  healthy_skus: number;
  risk_pct: number;
}

export interface RiskProduct {
  sku_id: string;
  product_name: string;
  therapeutic_class: TherapeuticClass;
  abc_ved_category: AbcVedCategory;
  ved_class: VedClass;
  abc_class: AbcClass;
  on_hand_qty: number;
  rop: number;
  days_of_cover: number;
  expiring_90d_value: number;
  risk_type: string;
  risk_severity: RiskLevel | string;
  recommended_order_qty: number;
}

export interface RecommendationSummary {
  sku_id: string;
  product_name: string;
  abc_ved_category: AbcVedCategory;
  recommended_qty: number;
  estimated_cost_usd: number;
  supplier: string;
  urgency: string;
  approval_status: ApprovalStatus;
}

export interface Alert {
  id: string;
  type: string; // "stockout" | "expiry" | ...
  severity: RiskLevel | string;
  sku_id: string;
  product_name: string;
  message: string;
  created_at: string;
}

export interface OverviewResponse {
  data_origin: DataOrigin;
  reporting_period: string;
  kpis: OverviewKpis;
  demand_trends: DemandTrendPoint[];
  value_by_class: ClassValue[];
  health_distribution: HealthBucket[];
  stockout_risk_by_abc_ved: CategoryRisk[];
  top_risk_products: RiskProduct[];
  recent_recommendations: RecommendationSummary[];
  alerts: Alert[];
}

// ───────────────────────── Inventory ─────────────────────────
export interface InventorySku {
  sku_id: string;
  product_name: string;
  generic_name: string;
  dosage_form: string;
  strength: string;
  therapeutic_class: TherapeuticClass;
  abc_class: AbcClass;
  ved_class: VedClass;
  abc_ved_category: AbcVedCategory;
  demand_profile: DemandProfile;
  adi: number;
  cv2: number;
  unit_cost_usd: number;
  sell_price_usd: number;
  on_hand_qty: number;
  on_order_qty: number;
  inventory_position: number;
  inventory_value_usd: number;
  avg_daily_demand: number;
  demand_std: number;
  days_of_cover: number;
  safety_stock: number;
  rop: number;
  eoq: number;
  recommended_qty: number;
  lead_time_mean: number;
  lead_time_std: number;
  supplier: string;
  health_status: InventoryHealth;
  nearest_expiry_date: string | null;
  nearest_expiry_days: number | null;
  batch_count: number;
  annual_usage_value_usd: number;
}

export interface InventorySummary {
  total_value_usd: number;
  total_units: number;
  healthy_count: number;
  watch_count: number;
  low_stock_count: number;
  expiring_count: number;
}

export interface InventoryResponse {
  data_origin: DataOrigin;
  total_count: number;
  summary: InventorySummary;
  items: InventorySku[];
}

export interface InventoryFilters {
  search?: string;
  therapeutic_class?: string;
  abc_ved?: string;
  demand_profile?: string;
  health_status?: string;
}

export interface InventoryDetailResponse {
  data_origin: DataOrigin;
  sku: InventorySku;
  lots: ExpiryLot[];
  recent_demand_30d: { date: string; demand: number }[];
  replenishment: ReplenishmentItem;
  forecast_summary: { winning_model: string; rmsse: number; mae: number; mase: number };
}

// ───────────────────────── Module 2 — Forecasting ─────────────────────────
export interface QuadrantRouting {
  quadrant: string;
  sku_count: number;
  recommended_model: string;
  avg_rmsse: number;
  avg_mae: number;
  avg_mase: number;
  rationale: string;
}

export interface ForecastSummary {
  sku_id: string;
  product_name: string;
  therapeutic_class: TherapeuticClass;
  demand_profile: DemandProfile;
  adi: number;
  cv2: number;
  avg_daily_demand: number;
  winning_model: string;
  winning_rmsse: number;
  winning_mae: number;
  winning_mase: number;
  forecast_60d_total: number;
}

export interface ForecastsResponse {
  data_origin: DataOrigin;
  quadrant_thresholds: { adi: number; cv2: number };
  quadrant_routing_summary: QuadrantRouting[];
  items: ForecastSummary[];
}

export interface ForecastSeriesPoint {
  date: string;
  phase: 'history' | 'validation' | 'forecast';
  actual: number | null;
  predicted: number | null;
  lower_95: number | null;
  upper_95: number | null;
}

export interface ModelComparisonRow {
  model_name: string;
  rmsse: number;
  mae: number;
  mase: number;
  is_winner: boolean;
  notes: string;
}

export interface ForecastDetailResponse {
  data_origin: DataOrigin;
  sku_id: string;
  product_name: string;
  therapeutic_class: TherapeuticClass;
  demand_profile: DemandProfile;
  adi: number;
  cv2: number;
  horizon: ForecastHorizon;
  winning_model: string;
  winning_rationale: string;
  metrics_summary: {
    rmsse: number;
    mae: number;
    mase: number;
    horizon_total_forecast: number;
    avg_daily_forecast: number;
  };
  model_comparison: ModelComparisonRow[];
  series: ForecastSeriesPoint[];
}

// ───────────────────────── Module 3 — Replenishment ─────────────────────────
export interface ReplenishmentItem {
  sku_id: string;
  product_name: string;
  therapeutic_class: TherapeuticClass;
  abc_class: AbcClass;
  ved_class: VedClass;
  abc_ved_category: AbcVedCategory;
  csl_target_pct: number;
  service_factor_z: number;
  on_hand_qty: number;
  on_order_qty: number;
  inventory_position: number;
  avg_daily_demand: number;
  demand_std: number;
  lead_time_mean: number;
  lead_time_std: number;
  demand_during_lead_time: number;
  demand_variance_term: number;
  lead_time_variance_term: number;
  lead_time_variance_share_pct: number;
  demand_variance_share_pct: number;
  safety_stock: number;
  rop: number;
  eoq: number;
  fefo_rsl_demand_cap: number;
  projected_inventory_at_arrival: number;
  fefo_cap: number;
  vital_override_applied: boolean;
  vital_override_reason: string | null;
  system_recommended_qty: number;
  recommended_qty: number;
  unit_cost_usd: number;
  estimated_cost_usd: number;
  supplier: string;
  expected_arrival_date: string | null;
  needs_reorder: boolean;
  urgency: string;
  approval_status: ApprovalStatus;
  override_reason: string | null;
  notes: string | null;
}

export interface ReplenishmentSummary {
  total_skus: number;
  reorder_needed_count: number;
  approved_count: number;
  pending_count: number;
  modified_count: number;
  vital_overrides_count: number;
  total_order_value_usd: number;
  approved_order_value_usd: number;
}

export interface ReplenishmentResponse {
  data_origin: DataOrigin;
  equations: { ss: string; rop: string; eoq: string; fefo_cap: string };
  parameters: {
    ordering_cost_k: number;
    holding_rate_h: number;
    csl_targets: Record<string, number> | unknown;
  };
  summary: ReplenishmentSummary;
  items: ReplenishmentItem[];
}

export interface ReplenishmentPatch {
  recommended_qty?: number;
  approval_status?: ApprovalStatus;
  supplier?: string;
  expected_arrival_date?: string;
  override_reason?: string;
  notes?: string;
  reset_to_system?: boolean;
}

export interface ReplenishmentPatchResponse {
  item: ReplenishmentItem;
  summary: ReplenishmentSummary;
}

export interface BulkActionRequest {
  action: 'approve_all' | 'reset_all';
  sku_ids?: string[];
}

export interface BulkActionResponse {
  summary: ReplenishmentSummary;
  items: ReplenishmentItem[];
}

// ───────────────────────── Module 4 — Expiry ─────────────────────────
export interface ExpiryLot {
  lot_id: string; // LOT-YYYY-XXXX
  sku_id: string;
  product_name: string;
  therapeutic_class: TherapeuticClass;
  abc_ved_category: AbcVedCategory;
  available_qty: number;
  unit_cost_usd: number;
  batch_value_usd: number;
  manufacture_date: string;
  expiration_date: string;
  remaining_shelf_life_days: number;
  avg_daily_demand: number;
  projected_demand_before_expiry: number;
  projected_sell_through_qty: number;
  likely_to_expire_qty: number;
  financial_exposure_usd: number;
  fefo_priority: number;
  risk_level: RiskLevel;
  recommended_action: string;
}

export interface ExpiryTimelineBucket {
  bucket: '0-30d' | '31-60d' | '61-90d' | '91-180d' | '180d+' | (string & {});
  batch_count: number;
  total_units: number;
  likely_expire_units: number;
  total_value_usd: number;
  exposure_usd: number;
}

export interface ExpiryResponse {
  data_origin: DataOrigin;
  summary: {
    total_batches: number;
    critical_batches: number;
    high_batches: number;
    medium_batches: number;
    low_batches: number;
    total_exposure_usd: number;
    critical_high_exposure_usd: number;
    preventable_writeoff_usd: number;
    likely_to_expire_units: number;
  };
  timeline_buckets: ExpiryTimelineBucket[];
  exposure_by_class: {
    therapeutic_class: TherapeuticClass;
    batch_count: number;
    exposure_usd: number;
    likely_expire_units: number;
    share_pct: number;
  }[];
  fefo_explanation: {
    equation: string;
    description: string;
    skus_capped_count: number;
    vital_overrides_count: number;
    projected_annual_savings_usd: number;
  };
  lots: ExpiryLot[];
}

export interface ExpiryFilters {
  risk_level?: string;
  therapeutic_class?: string;
  search?: string;
}

// ───────────────────────── Module 5 — Simulation ─────────────────────────
export interface MetricCI {
  mean: number;
  ci_half: number;
  ci_low: number;
  ci_high: number;
}

export interface SimulationScenario {
  id: ScenarioKey;
  name: string;
  description: string;
  lead_time_min: number;
  lead_time_max: number;
  surge_multiplier: number;
  surge_classes: string[];
  surge_days: number[] | string | null;
}

export interface SimulationScenariosResponse {
  data_origin: DataOrigin;
  default_replications: number;
  seed: number;
  replay_window: string;
  scenarios: SimulationScenario[];
}

export interface SimulationRunRequest {
  scenario: ScenarioKey;
  replications?: number;
  lead_time_min?: number;
  lead_time_max?: number;
  surge_multiplier?: number;
}

export interface PolicyResult {
  policy_id: string;
  policy_name: string;
  short_name: string;
  description: string;
  csl_pct: MetricCI;
  fill_rate_pct: MetricCI;
  stockout_days: MetricCI;
  expiry_writeoff_usd: MetricCI;
  total_cost_usd: MetricCI;
  cost_breakdown: {
    holding_usd: number;
    shortage_usd: number;
    ordering_usd: number;
    expiry_writeoff_usd: number;
  };
}

export interface SimulationResult {
  data_origin: DataOrigin;
  is_simulation_output: true;
  disclaimer: string;
  scenario: ScenarioKey;
  cached: boolean;
  runtime_ms: number;
  policies: PolicyResult[];
  deltas_vs_static: {
    total_cost_savings_usd: number;
    total_cost_savings_pct: number;
    expiry_reduction_usd: number;
    expiry_reduction_pct: number;
    stockout_days_reduction_pct: number;
    csl_gain_pts: number;
    fill_rate_gain_pts: number;
  };
}

// ───────────────────────── Data management ─────────────────────────
export type OdooTable =
  | 'product_template'
  | 'stock_move'
  | 'stock_production_lot'
  | 'stock_picking'
  | 'purchase_order';

export const ODOO_TABLES: OdooTable[] = [
  'product_template',
  'stock_move',
  'stock_production_lot',
  'stock_picking',
  'purchase_order',
];

export interface TableStatus {
  table_name: OdooTable | string;
  display_name: string;
  row_count: number;
  column_count: number;
  columns: string[];
  schema_valid: boolean;
  missing_values_count: number;
  duplicate_rows_count: number;
  quality_score: number;
}

export interface ImportRecord {
  id: string | number;
  timestamp: string;
  filename: string;
  target_table: string;
  source_type: string;
  rows_loaded: number;
  validation_status: string;
  notes: string;
}

export interface DataStatus {
  data_origin: DataOrigin;
  engine: string;
  overall_quality_score: number;
  total_rows: number;
  tables: TableStatus[];
  import_history: ImportRecord[];
}

export interface DataPreview {
  data_origin: DataOrigin;
  table_name: string;
  total_rows: number;
  returned_rows: number;
  columns: string[];
  rows: Record<string, string | number | boolean | null>[];
}

export interface UploadResult {
  status: string;
  message: string;
  table_name: string;
  rows_loaded: number;
  missing_values_count: number;
  duplicate_rows_count: number;
  schema_valid: boolean;
  data_status: DataStatus;
}

export interface ResetResult {
  status: string;
  message: string;
  data_status: DataStatus;
}

// ───────────────────────── Settings ─────────────────────────
export interface SettingsResponse {
  data_origin: DataOrigin;
  abc_ved_targets: {
    category_i_csl: number;
    category_i_z: number;
    category_ii_csl: number;
    category_ii_z: number;
    category_iii_csl: number;
    category_iii_z: number;
  };
  corridor_lead_time: {
    corridor_name: string;
    lead_time_min_days: number;
    lead_time_max_days: number;
    lead_time_mean_days: number;
    lead_time_std_days: number;
  };
  cost_parameters: {
    ordering_cost_k_usd: number;
    holding_cost_rate_h: number;
    shortage_penalty_multiplier: number;
  };
  fefo_policy: {
    vital_override_enabled: boolean;
    min_shelf_life_warning_days: number;
    critical_expiry_days: number;
  };
  academic_disclosure: {
    project_title: string;
    author: string;
    institution: string;
    dataset_origin: string;
    seed: number;
    simulation_replications: number;
  };
}

export type SettingsPatch = {
  [K in keyof Omit<SettingsResponse, 'data_origin' | 'academic_disclosure'>]?: Partial<SettingsResponse[K]>;
};

// ───────────────────────── Client helpers ─────────────────────────
/** Where a response came from: the live FastAPI/DuckDB backend, or the in-browser deterministic fallback. */
export type ResponseSource = 'api' | 'fallback';
