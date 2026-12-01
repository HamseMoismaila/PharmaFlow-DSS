/**
 * Deterministic empirically calibrated synthetic fallback dataset (seed = 42).
 * Used ONLY when the FastAPI / DuckDB backend at localhost:8000 is unreachable.
 * Mirrors the exact 50-SKU Somali EML (2019) oral formulation portfolio and
 * Berbera–Hargeisa corridor parameters from the FYP specification.
 */
import type {
  AbcClass,
  Alert,
  ApprovalStatus,
  BulkActionRequest,
  BulkActionResponse,
  CategoryRisk,
  ClassValue,
  DataPreview,
  DataStatus,
  DemandProfile,
  DemandTrendPoint,
  ExpiryFilters,
  ExpiryLot,
  ExpiryResponse,
  ForecastDetailResponse,
  ForecastHorizon,
  ForecastSeriesPoint,
  ForecastsResponse,
  ForecastSummary,
  HealthBucket,
  HealthResponse,
  ImportRecord,
  InventoryDetailResponse,
  InventoryFilters,
  InventoryHealth,
  InventoryResponse,
  InventorySku,
  ModelComparisonRow,
  OverviewResponse,
  PolicyResult,
  QuadrantRouting,
  RecommendationSummary,
  ReplenishmentItem,
  ReplenishmentPatch,
  ReplenishmentPatchResponse,
  ReplenishmentResponse,
  ReplenishmentSummary,
  ResetResult,
  RiskLevel,
  RiskProduct,
  ScenarioKey,
  SettingsPatch,
  SettingsResponse,
  SimulationResult,
  SimulationRunRequest,
  SimulationScenariosResponse,
  TableStatus,
  TherapeuticClass,
  UploadResult,
  VedClass,
} from '@/types/pharmaflow';
import { THERAPEUTIC_CLASSES } from '@/types/pharmaflow';
import { toCSV } from './utils';

// Mulberry32 deterministic PRNG (seed 42)
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(42);
const randBetween = (lo: number, hi: number) => lo + rng() * (hi - lo);
const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

interface SeedSku {
  name: string;
  generic: string;
  strength: string;
  form: string;
  cls: TherapeuticClass;
  ved: VedClass;
  profile: DemandProfile;
  cost: number;
  dailyDemand: number;
}

// Exactly 50 oral formulations: Antibacterials(15), Analgesics(10), Cardiovascular(10), Antidiabetics(8), GI(7)
// Profiles: Smooth(16), Erratic(12), Chronic/AR1 -> Smooth/Erratic, Intermittent(6), Lumpy(4)
const SEED_SKUS: SeedSku[] = [
  // Antibacterials (15)
  { name: 'Amoxicillin 500mg Capsule', generic: 'Amoxicillin', strength: '500mg', form: 'Capsule', cls: 'Antibacterials', ved: 'V', profile: 'Smooth', cost: 2.8, dailyDemand: 94 },
  { name: 'Amoxicillin + Clavulanate 625mg Tab', generic: 'Co-amoxiclav', strength: '625mg', form: 'Tablet', cls: 'Antibacterials', ved: 'V', profile: 'Erratic', cost: 6.4, dailyDemand: 68 },
  { name: 'Azithromycin 500mg Tablet', generic: 'Azithromycin', strength: '500mg', form: 'Tablet', cls: 'Antibacterials', ved: 'V', profile: 'Erratic', cost: 4.9, dailyDemand: 55 },
  { name: 'Ciprofloxacin 500mg Tablet', generic: 'Ciprofloxacin', strength: '500mg', form: 'Tablet', cls: 'Antibacterials', ved: 'V', profile: 'Erratic', cost: 3.1, dailyDemand: 62 },
  { name: 'Metronidazole 400mg Tablet', generic: 'Metronidazole', strength: '400mg', form: 'Tablet', cls: 'Antibacterials', ved: 'V', profile: 'Erratic', cost: 1.4, dailyDemand: 88 },
  { name: 'Doxycycline 100mg Capsule', generic: 'Doxycycline', strength: '100mg', form: 'Capsule', cls: 'Antibacterials', ved: 'E', profile: 'Erratic', cost: 2.2, dailyDemand: 41 },
  { name: 'Cotrimoxazole 480mg Tablet', generic: 'Sulfamethoxazole/TMP', strength: '480mg', form: 'Tablet', cls: 'Antibacterials', ved: 'V', profile: 'Smooth', cost: 1.9, dailyDemand: 73 },
  { name: 'Cefixime 400mg Capsule', generic: 'Cefixime', strength: '400mg', form: 'Capsule', cls: 'Antibacterials', ved: 'E', profile: 'Erratic', cost: 9.8, dailyDemand: 29 },
  { name: 'Cephalexin 500mg Capsule', generic: 'Cephalexin', strength: '500mg', form: 'Capsule', cls: 'Antibacterials', ved: 'E', profile: 'Smooth', cost: 4.2, dailyDemand: 38 },
  { name: 'Erythromycin 500mg Tablet', generic: 'Erythromycin', strength: '500mg', form: 'Tablet', cls: 'Antibacterials', ved: 'E', profile: 'Erratic', cost: 3.6, dailyDemand: 34 },
  { name: 'Clarithromycin 500mg Tablet', generic: 'Clarithromycin', strength: '500mg', form: 'Tablet', cls: 'Antibacterials', ved: 'E', profile: 'Intermittent', cost: 8.5, dailyDemand: 16 },
  { name: 'Levofloxacin 500mg Tablet', generic: 'Levofloxacin', strength: '500mg', form: 'Tablet', cls: 'Antibacterials', ved: 'V', profile: 'Erratic', cost: 7.2, dailyDemand: 27 },
  { name: 'Nitrofurantoin 100mg Capsule', generic: 'Nitrofurantoin', strength: '100mg', form: 'Capsule', cls: 'Antibacterials', ved: 'E', profile: 'Intermittent', cost: 4.5, dailyDemand: 14 },
  { name: 'Clindamycin 300mg Capsule', generic: 'Clindamycin', strength: '300mg', form: 'Capsule', cls: 'Antibacterials', ved: 'D', profile: 'Lumpy', cost: 11.4, dailyDemand: 9 },
  { name: 'Amoxicillin 250mg/5mL Suspension', generic: 'Amoxicillin', strength: '250mg/5mL', form: 'Oral Suspension', cls: 'Antibacterials', ved: 'V', profile: 'Erratic', cost: 2.1, dailyDemand: 79 },

  // Analgesics & Antipyretics (10)
  { name: 'Paracetamol 500mg Tablet', generic: 'Paracetamol', strength: '500mg', form: 'Tablet', cls: 'Analgesics & Antipyretics', ved: 'V', profile: 'Smooth', cost: 0.75, dailyDemand: 165 },
  { name: 'Ibuprofen 400mg Tablet', generic: 'Ibuprofen', strength: '400mg', form: 'Tablet', cls: 'Analgesics & Antipyretics', ved: 'E', profile: 'Smooth', cost: 1.25, dailyDemand: 112 },
  { name: 'Diclofenac Sodium 50mg Tablet', generic: 'Diclofenac', strength: '50mg', form: 'Tablet', cls: 'Analgesics & Antipyretics', ved: 'E', profile: 'Smooth', cost: 1.6, dailyDemand: 76 },
  { name: 'Paracetamol 120mg/5mL Syrup', generic: 'Paracetamol', strength: '120mg/5mL', form: 'Oral Syrup', cls: 'Analgesics & Antipyretics', ved: 'V', profile: 'Erratic', cost: 1.15, dailyDemand: 84 },
  { name: 'Naproxen 500mg Tablet', generic: 'Naproxen', strength: '500mg', form: 'Tablet', cls: 'Analgesics & Antipyretics', ved: 'D', profile: 'Smooth', cost: 3.1, dailyDemand: 32 },
  { name: 'Mefenamic Acid 500mg Capsule', generic: 'Mefenamic Acid', strength: '500mg', form: 'Capsule', cls: 'Analgesics & Antipyretics', ved: 'D', profile: 'Intermittent', cost: 2.4, dailyDemand: 19 },
  { name: 'Meloxicam 15mg Tablet', generic: 'Meloxicam', strength: '15mg', form: 'Tablet', cls: 'Analgesics & Antipyretics', ved: 'D', profile: 'Intermittent', cost: 3.8, dailyDemand: 15 },
  { name: 'Aspirin 300mg Dispersible Tab', generic: 'Acetylsalicylic Acid', strength: '300mg', form: 'Tablet', cls: 'Analgesics & Antipyretics', ved: 'E', profile: 'Smooth', cost: 0.9, dailyDemand: 58 },
  { name: 'Tramadol 50mg Capsule', generic: 'Tramadol', strength: '50mg', form: 'Capsule', cls: 'Analgesics & Antipyretics', ved: 'E', profile: 'Lumpy', cost: 5.4, dailyDemand: 11 },
  { name: 'Celecoxib 200mg Capsule', generic: 'Celecoxib', strength: '200mg', form: 'Capsule', cls: 'Analgesics & Antipyretics', ved: 'D', profile: 'Lumpy', cost: 9.2, dailyDemand: 8 },

  // Cardiovascular (10)
  { name: 'Amlodipine 5mg Tablet', generic: 'Amlodipine', strength: '5mg', form: 'Tablet', cls: 'Cardiovascular', ved: 'V', profile: 'Smooth', cost: 1.85, dailyDemand: 91 },
  { name: 'Losartan 50mg Tablet', generic: 'Losartan', strength: '50mg', form: 'Tablet', cls: 'Cardiovascular', ved: 'V', profile: 'Smooth', cost: 2.95, dailyDemand: 78 },
  { name: 'Enalapril 10mg Tablet', generic: 'Enalapril', strength: '10mg', form: 'Tablet', cls: 'Cardiovascular', ved: 'V', profile: 'Smooth', cost: 2.1, dailyDemand: 64 },
  { name: 'Atorvastatin 20mg Tablet', generic: 'Atorvastatin', strength: '20mg', form: 'Tablet', cls: 'Cardiovascular', ved: 'E', profile: 'Smooth', cost: 4.6, dailyDemand: 69 },
  { name: 'Atenolol 50mg Tablet', generic: 'Atenolol', strength: '50mg', form: 'Tablet', cls: 'Cardiovascular', ved: 'E', profile: 'Smooth', cost: 1.7, dailyDemand: 47 },
  { name: 'Hydrochlorothiazide 25mg Tab', generic: 'HCTZ', strength: '25mg', form: 'Tablet', cls: 'Cardiovascular', ved: 'V', profile: 'Smooth', cost: 1.35, dailyDemand: 54 },
  { name: 'Furosemide 40mg Tablet', generic: 'Furosemide', strength: '40mg', form: 'Tablet', cls: 'Cardiovascular', ved: 'V', profile: 'Smooth', cost: 1.5, dailyDemand: 49 },
  { name: 'Clopidogrel 75mg Tablet', generic: 'Clopidogrel', strength: '75mg', form: 'Tablet', cls: 'Cardiovascular', ved: 'V', profile: 'Smooth', cost: 6.8, dailyDemand: 39 },
  { name: 'Nifedipine 20mg SR Tablet', generic: 'Nifedipine', strength: '20mg SR', form: 'Tablet', cls: 'Cardiovascular', ved: 'E', profile: 'Intermittent', cost: 3.9, dailyDemand: 21 },
  { name: 'Digoxin 0.25mg Tablet', generic: 'Digoxin', strength: '0.25mg', form: 'Tablet', cls: 'Cardiovascular', ved: 'V', profile: 'Lumpy', cost: 5.1, dailyDemand: 10 },

  // Antidiabetics (8)
  { name: 'Metformin 500mg Tablet', generic: 'Metformin', strength: '500mg', form: 'Tablet', cls: 'Antidiabetics', ved: 'V', profile: 'Smooth', cost: 1.65, dailyDemand: 118 },
  { name: 'Metformin 850mg XR Tablet', generic: 'Metformin XR', strength: '850mg', form: 'Tablet', cls: 'Antidiabetics', ved: 'V', profile: 'Smooth', cost: 3.2, dailyDemand: 72 },
  { name: 'Glibenclamide 5mg Tablet', generic: 'Glibenclamide', strength: '5mg', form: 'Tablet', cls: 'Antidiabetics', ved: 'V', profile: 'Smooth', cost: 1.45, dailyDemand: 66 },
  { name: 'Gliclazide 80mg Tablet', generic: 'Gliclazide', strength: '80mg', form: 'Tablet', cls: 'Antidiabetics', ved: 'E', profile: 'Smooth', cost: 4.1, dailyDemand: 48 },
  { name: 'Glimepiride 2mg Tablet', generic: 'Glimepiride', strength: '2mg', form: 'Tablet', cls: 'Antidiabetics', ved: 'E', profile: 'Smooth', cost: 4.85, dailyDemand: 43 },
  { name: 'Sitagliptin 100mg Tablet', generic: 'Sitagliptin', strength: '100mg', form: 'Tablet', cls: 'Antidiabetics', ved: 'D', profile: 'Smooth', cost: 18.5, dailyDemand: 22 },
  { name: 'Empagliflozin 10mg Tablet', generic: 'Empagliflozin', strength: '10mg', form: 'Tablet', cls: 'Antidiabetics', ved: 'D', profile: 'Intermittent', cost: 24.0, dailyDemand: 13 },
  { name: 'Pioglitazone 30mg Tablet', generic: 'Pioglitazone', strength: '30mg', form: 'Tablet', cls: 'Antidiabetics', ved: 'D', profile: 'Lumpy', cost: 9.6, dailyDemand: 9 },

  // Gastrointestinal (7)
  { name: 'Omeprazole 20mg Capsule', generic: 'Omeprazole', strength: '20mg', form: 'Capsule', cls: 'Gastrointestinal', ved: 'V', profile: 'Smooth', cost: 1.95, dailyDemand: 104 },
  { name: 'ORS Low-Osmolarity Sachet', generic: 'Oral Rehydration Salts', strength: '20.5g', form: 'Oral Powder', cls: 'Gastrointestinal', ved: 'V', profile: 'Erratic', cost: 0.55, dailyDemand: 148 },
  { name: 'Zinc Sulfate 20mg Dispersible Tab', generic: 'Zinc Sulfate', strength: '20mg', form: 'Tablet', cls: 'Gastrointestinal', ved: 'V', profile: 'Erratic', cost: 0.85, dailyDemand: 96 },
  { name: 'Pantoprazole 40mg Tablet', generic: 'Pantoprazole', strength: '40mg', form: 'Tablet', cls: 'Gastrointestinal', ved: 'E', profile: 'Smooth', cost: 3.4, dailyDemand: 51 },
  { name: 'Domperidone 10mg Tablet', generic: 'Domperidone', strength: '10mg', form: 'Tablet', cls: 'Gastrointestinal', ved: 'E', profile: 'Intermittent', cost: 2.3, dailyDemand: 24 },
  { name: 'Loperamide 2mg Capsule', generic: 'Loperamide', strength: '2mg', form: 'Capsule', cls: 'Gastrointestinal', ved: 'E', profile: 'Erratic', cost: 1.75, dailyDemand: 37 },
  { name: 'Hyoscine Butylbromide 10mg Tab', generic: 'Hyoscine', strength: '10mg', form: 'Tablet', cls: 'Gastrointestinal', ved: 'D', profile: 'Intermittent', cost: 2.8, dailyDemand: 21 },
];

const SUPPLIERS = [
  'GulfMed Pharma FZCO (Dubai)',
  'Cipla Export Division (Mumbai)',
  'Al-Hikma Levant Pharma (Amman)',
  'Sun Pharma Global FZE (Jebel Ali)',
  'Julphar Gulf Pharmaceutics (RAK)',
];

function getAbcVedCat(abc: AbcClass, ved: VedClass): { cat: string; csl: number; z: number } {
  if (abc === 'A' || ved === 'V') return { cat: 'Category I', csl: 99, z: 2.33 };
  if (abc === 'B' || ved === 'E') return { cat: 'Category II', csl: 95, z: 1.645 };
  return { cat: 'Category III', csl: 90, z: 1.28 };
}

function addDays(base: Date, days: number): string {
  const d = new Date(base.getTime() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

const REF_DATE = new Date('2025-12-31T00:00:00Z');

// Build deterministic portfolio
const rawAnnual = SEED_SKUS.map((s) => s.dailyDemand * 365 * s.cost);
const sortedIdx = rawAnnual
  .map((v, i) => ({ v, i }))
  .sort((a, b) => b.v - a.v);
const totalAnnualVal = rawAnnual.reduce((a, b) => a + b, 0);
const abcMap = new Map<number, AbcClass>();
let cum = 0;
for (const { v, i } of sortedIdx) {
  cum += v;
  const share = cum / totalAnnualVal;
  abcMap.set(i, share <= 0.72 ? 'A' : share <= 0.92 ? 'B' : 'C');
}

const K_ORDER = 150;
const H_RATE = 0.2;
const L_MEAN = 67.5;
const L_STD = 13.0;

interface InternalState {
  skus: InventorySku[];
  replenishment: ReplenishmentItem[];
  lots: ExpiryLot[];
  settings: SettingsResponse;
  importHistory: ImportRecord[];
}

function buildInitialState(): InternalState {
  const skus: InventorySku[] = [];
  const replenishment: ReplenishmentItem[] = [];
  const lots: ExpiryLot[] = [];

  SEED_SKUS.forEach((s, idx) => {
    const sku_id = `PF-${String(idx + 1).padStart(3, '0')}`;
    const abc = abcMap.get(idx) ?? 'C';
    const { cat, csl, z } = getAbcVedCat(abc, s.ved);

    const adi =
      s.profile === 'Smooth'
        ? round2(randBetween(1.0, 1.24))
        : s.profile === 'Erratic'
        ? round2(randBetween(1.02, 1.28))
        : s.profile === 'Intermittent'
        ? round2(randBetween(1.45, 2.35))
        : round2(randBetween(1.6, 2.9));
    const cv2 =
      s.profile === 'Smooth'
        ? round2(randBetween(0.08, 0.34))
        : s.profile === 'Erratic'
        ? round2(randBetween(0.55, 1.15))
        : s.profile === 'Intermittent'
        ? round2(randBetween(0.14, 0.42))
        : round2(randBetween(0.58, 1.45));

    const dBar = s.dailyDemand;
    const sigmaD = round2(dBar * Math.sqrt(cv2) * 0.52);
    const ltMean = round1(L_MEAN + randBetween(-5.5, 5.5));
    const ltStd = round1(L_STD + randBetween(-1.5, 1.8));

    const demandVarTerm = round1(ltMean * sigmaD * sigmaD);
    const ltVarTerm = round1(dBar * dBar * ltStd * ltStd);
    const totalVar = Math.max(1, demandVarTerm + ltVarTerm);
    const ss = Math.round(z * Math.sqrt(totalVar));
    const dLt = Math.round(dBar * ltMean);
    const rop = dLt + ss;
    const eoq = Math.max(100, Math.round(Math.sqrt((2 * dBar * 365 * K_ORDER) / (H_RATE * s.cost))));

    // Create deliberate stock distribution: ~10 low stock/critical, ~8 watch, ~6 expiring, rest healthy
    let coverFactor = randBetween(1.05, 1.65);
    if (idx % 5 === 0) coverFactor = randBetween(0.32, 0.72); // Low stock
    else if (idx % 7 === 1) coverFactor = randBetween(0.78, 0.98); // Watch

    const onHand = Math.max(40, Math.round(rop * coverFactor));
    const onOrder = idx % 4 === 0 ? Math.round(eoq * 0.6) : 0;
    const invPos = onHand + onOrder;
    const daysOfCover = round1(onHand / Math.max(0.1, dBar));
    const sellPrice = round2(s.cost * randBetween(1.22, 1.38));

    // Lots (2–3 per SKU)
    const numLots = idx % 3 === 0 ? 3 : 2;
    let remainingQty = onHand;
    let nearestExpDays = 9999;
    let nearestExpDate: string | null = null;
    let hasExpiringLot = false;

    for (let b = 0; b < numLots; b++) {
      const lotQty = b === numLots - 1 ? remainingQty : Math.max(20, Math.round(remainingQty * (b === 0 ? 0.35 : 0.45)));
      remainingQty = Math.max(0, remainingQty - lotQty);
      // Force some short-expiry batches for realistic FEFO risk
      let rslDays: number;
      if (b === 0 && idx % 6 === 2) rslDays = Math.round(randBetween(14, 42));
      else if (b === 0 && idx % 6 === 4) rslDays = Math.round(randBetween(48, 86));
      else if (b === 0) rslDays = Math.round(randBetween(95, 220));
      else rslDays = Math.round(randBetween(240, 560));

      const expDate = addDays(REF_DATE, rslDays);
      const mfgDate = addDays(REF_DATE, rslDays - 730);
      if (rslDays < nearestExpDays) {
        nearestExpDays = rslDays;
        nearestExpDate = expDate;
      }

      const projDemand = Math.round(dBar * rslDays);
      const sellThrough = Math.min(lotQty, projDemand);
      const likelyExpire = Math.max(0, lotQty - projDemand);
      const exposure = round2(likelyExpire * s.cost);

      let risk: RiskLevel = 'Low';
      if (rslDays <= 30 || (rslDays <= 60 && likelyExpire > 0)) risk = 'Critical';
      else if (rslDays <= 90 && (likelyExpire > 0 || rslDays <= 55)) risk = 'High';
      else if (rslDays <= 150) risk = 'Medium';

      if (risk === 'Critical' || risk === 'High') hasExpiringLot = true;

      lots.push({
        lot_id: `LOT-2025-${String(1000 + idx * 13 + b * 3)}`,
        sku_id,
        product_name: s.name,
        therapeutic_class: s.cls,
        abc_ved_category: cat,
        available_qty: lotQty,
        unit_cost_usd: s.cost,
        batch_value_usd: round2(lotQty * s.cost),
        manufacture_date: mfgDate,
        expiration_date: expDate,
        remaining_shelf_life_days: rslDays,
        avg_daily_demand: dBar,
        projected_demand_before_expiry: projDemand,
        projected_sell_through_qty: sellThrough,
        likely_to_expire_qty: likelyExpire,
        financial_exposure_usd: exposure,
        fefo_priority: b + 1,
        risk_level: risk,
        recommended_action:
          risk === 'Critical'
            ? 'Immediate FEFO dispatch & distributor discount'
            : risk === 'High'
            ? 'Prioritize in Hargeisa clinic allocation'
            : risk === 'Medium'
            ? 'Monitor sell-through weekly'
            : 'Normal FEFO rotation',
      });
    }

    // FEFO RSL cap + Vital-Item Override
    const rslDemandCap = Math.round(dBar * 240);
    const projAtArrival = Math.max(0, Math.round(invPos - dBar * ltMean));
    const fefoCap = Math.max(0, rslDemandCap - projAtArrival);
    const needsReorder = invPos < rop;
    const rawQty = needsReorder ? Math.max(eoq, rop - invPos + Math.round(eoq * 0.3)) : 0;
    let cappedQty = needsReorder ? Math.min(rawQty, fefoCap) : 0;
    const vitalOverride = needsReorder && cat === 'Category I' && cappedQty < Math.round(rop - invPos);
    if (vitalOverride) {
      cappedQty = Math.max(cappedQty, Math.round(rop - invPos + ss * 0.25));
    }

    let health: InventoryHealth = 'Healthy';
    if (invPos < rop * 0.85) health = 'Low Stock';
    else if (hasExpiringLot && nearestExpDays <= 60) health = 'Expiring';
    else if (invPos < rop * 1.1) health = 'Watch';

    const supplier = SUPPLIERS[idx % SUPPLIERS.length];
    const urgency =
      !needsReorder
        ? 'Normal'
        : invPos < dLt
        ? 'Critical'
        : cat === 'Category I'
        ? 'High'
        : 'Medium';

    const approval: ApprovalStatus = !needsReorder
      ? 'Deferred'
      : idx % 9 === 0
      ? 'Approved'
      : 'Pending';

    skus.push({
      sku_id,
      product_name: s.name,
      generic_name: s.generic,
      dosage_form: s.form,
      strength: s.strength,
      therapeutic_class: s.cls,
      abc_class: abc,
      ved_class: s.ved,
      abc_ved_category: cat,
      demand_profile: s.profile,
      adi,
      cv2,
      unit_cost_usd: s.cost,
      sell_price_usd: sellPrice,
      on_hand_qty: onHand,
      on_order_qty: onOrder,
      inventory_position: invPos,
      inventory_value_usd: round2(onHand * s.cost),
      avg_daily_demand: dBar,
      demand_std: sigmaD,
      days_of_cover: daysOfCover,
      safety_stock: ss,
      rop,
      eoq,
      recommended_qty: cappedQty,
      lead_time_mean: ltMean,
      lead_time_std: ltStd,
      supplier,
      health_status: health,
      nearest_expiry_date: nearestExpDate,
      nearest_expiry_days: nearestExpDays,
      batch_count: numLots,
      annual_usage_value_usd: round2(dBar * 365 * s.cost),
    });

    replenishment.push({
      sku_id,
      product_name: s.name,
      therapeutic_class: s.cls,
      abc_class: abc,
      ved_class: s.ved,
      abc_ved_category: cat,
      csl_target_pct: csl,
      service_factor_z: z,
      on_hand_qty: onHand,
      on_order_qty: onOrder,
      inventory_position: invPos,
      avg_daily_demand: dBar,
      demand_std: sigmaD,
      lead_time_mean: ltMean,
      lead_time_std: ltStd,
      demand_during_lead_time: dLt,
      demand_variance_term: demandVarTerm,
      lead_time_variance_term: ltVarTerm,
      lead_time_variance_share_pct: round1((ltVarTerm / totalVar) * 100),
      demand_variance_share_pct: round1((demandVarTerm / totalVar) * 100),
      safety_stock: ss,
      rop,
      eoq,
      fefo_rsl_demand_cap: rslDemandCap,
      projected_inventory_at_arrival: projAtArrival,
      fefo_cap: fefoCap,
      vital_override_applied: vitalOverride,
      vital_override_reason: vitalOverride ? 'Category I Vital-Item Override prevents clinical stockout despite tight RSL cap' : null,
      system_recommended_qty: cappedQty,
      recommended_qty: cappedQty,
      unit_cost_usd: s.cost,
      estimated_cost_usd: round2(cappedQty * s.cost),
      supplier,
      expected_arrival_date: needsReorder ? addDays(REF_DATE, Math.round(ltMean)) : null,
      needs_reorder: needsReorder,
      urgency,
      approval_status: approval,
      override_reason: null,
      notes: null,
    });
  });

  const settings: SettingsResponse = {
    data_origin: 'calibrated_synthetic',
    abc_ved_targets: {
      category_i_csl: 99,
      category_i_z: 2.33,
      category_ii_csl: 95,
      category_ii_z: 1.645,
      category_iii_csl: 90,
      category_iii_z: 1.28,
    },
    corridor_lead_time: {
      corridor_name: 'Berbera Port → Hargeisa Wholesale Hub (Somaliland)',
      lead_time_min_days: 45,
      lead_time_max_days: 90,
      lead_time_mean_days: 67.5,
      lead_time_std_days: 13.0,
    },
    cost_parameters: {
      ordering_cost_k_usd: 150,
      holding_cost_rate_h: 0.2,
      shortage_penalty_multiplier: 3.5,
    },
    fefo_policy: {
      vital_override_enabled: true,
      min_shelf_life_warning_days: 90,
      critical_expiry_days: 30,
    },
    academic_disclosure: {
      project_title: 'PharmaFlow DSS — Probabilistic Replenishment & FEFO Expiry Intelligence for Resource-Constrained Pharmaceutical Wholesalers',
      author: 'Hamse Mohamed Ismail',
      institution: 'Nilai University — B.Sc. (Hons) Computer Science / Data Science Final Year Project',
      dataset_origin: 'Empirically Calibrated Synthetic Dataset (Somali EML 2019 · 50 Oral Formulations · 1,096 Daily Steps)',
      seed: 42,
      simulation_replications: 30,
    },
  };

  const importHistory: ImportRecord[] = [
    {
      id: 'IMP-001',
      timestamp: '2025-12-31T08:00:00Z',
      filename: 'pharmaflow_synthetic_seed42.duckdb',
      target_table: 'all_odoo_tables',
      source_type: 'synthetic',
      rows_loaded: 55180,
      validation_status: 'Valid',
      notes: 'Deterministic 50-SKU Somali EML 2019 dataset (2023-01-01 to 2025-12-31)',
    },
  ];

  return { skus, replenishment, lots, settings, importHistory };
}

let state = buildInitialState();

function computeReplenishmentSummary(): ReplenishmentSummary {
  const items = state.replenishment;
  const reorderNeeded = items.filter((i) => i.needs_reorder);
  return {
    total_skus: items.length,
    reorder_needed_count: reorderNeeded.length,
    approved_count: items.filter((i) => i.approval_status === 'Approved').length,
    pending_count: items.filter((i) => i.approval_status === 'Pending').length,
    modified_count: items.filter((i) => i.approval_status === 'Modified').length,
    vital_overrides_count: items.filter((i) => i.vital_override_applied).length,
    total_order_value_usd: round2(items.reduce((s, i) => s + i.estimated_cost_usd, 0)),
    approved_order_value_usd: round2(
      items.filter((i) => i.approval_status === 'Approved').reduce((s, i) => s + i.estimated_cost_usd, 0),
    ),
  };
}

function winningModelFor(profile: DemandProfile): { model: string; rationale: string } {
  if (profile === 'Smooth') return { model: 'SARIMA', rationale: 'Regular low-variance velocity with mild seasonality favors SARIMA' };
  if (profile === 'Erratic') return { model: 'XGBoost', rationale: 'Gu/Deyr rainy-season and Ramadan surges captured by gradient boosting' };
  if (profile === 'Intermittent') return { model: 'SBA', rationale: 'Syntetos–Boylan Approximation eliminates Croston bias on zero-heavy series' };
  return { model: 'SBA', rationale: 'Lumpy demand (high ADI & CV²) handled most reliably by SBA' };
}

const MONTHS_2025 = [
  ['2025-01', 'Jan', 0.94],
  ['2025-02', 'Feb', 0.91],
  ['2025-03', 'Mar', 1.04],
  ['2025-04', 'Apr', 1.18], // Gu rains surge
  ['2025-05', 'May', 1.24],
  ['2025-06', 'Jun', 1.12],
  ['2025-07', 'Jul', 0.96],
  ['2025-08', 'Aug', 0.95],
  ['2025-09', 'Sep', 1.02],
  ['2025-10', 'Oct', 1.16], // Deyr rains surge
  ['2025-11', 'Nov', 1.19],
  ['2025-12', 'Dec', 1.05],
] as const;

export const mock = {
  health: (): HealthResponse => ({
    status: 'ok',
    service: 'PharmaFlow DSS API (In-Browser Calibrated Fallback)',
    version: '1.0.0',
    engine: 'Calibrated Synthetic (Offline Fallback)',
    sku_count: state.skus.length,
    data_origin: 'mock_fallback',
    seed: 42,
    timestamp: new Date().toISOString(),
  }),

  overview: (): OverviewResponse => {
    const skus = state.skus;
    const totalVal = round2(skus.reduce((s, i) => s + i.inventory_value_usd, 0));
    const atRisk = skus.filter((i) => i.inventory_position < i.rop);
    const exp90Lots = state.lots.filter((l) => l.remaining_shelf_life_days <= 90);
    const exp90Val = round2(exp90Lots.reduce((s, l) => s + l.financial_exposure_usd, 0));
    const exp90Units = exp90Lots.reduce((s, l) => s + l.likely_to_expire_qty, 0);
    const totalDaily = skus.reduce((s, i) => s + i.avg_daily_demand, 0);

    const demand_trends: DemandTrendPoint[] = MONTHS_2025.map(([month, label, mult], i) => {
      const demand = Math.round(totalDaily * 30 * mult);
      const fillRatio = 0.955 - (mult > 1.15 ? 0.025 : 0) + (i % 3) * 0.005;
      const fulfilled = Math.round(demand * Math.min(0.992, fillRatio));
      return {
        month,
        label: `${label} 25`,
        demand_units: demand,
        fulfilled_units: fulfilled,
        unfulfilled_units: demand - fulfilled,
        demand_value_usd: round2(demand * 3.15),
      };
    });

    const value_by_class: ClassValue[] = THERAPEUTIC_CLASSES.map((cls) => {
      const rows = skus.filter((s) => s.therapeutic_class === cls);
      const val = round2(rows.reduce((sum, r) => sum + r.inventory_value_usd, 0));
      return {
        therapeutic_class: cls,
        sku_count: rows.length,
        inventory_value_usd: val,
        share_pct: round1((val / Math.max(1, totalVal)) * 100),
      };
    });

    const healthStatuses: InventoryHealth[] = ['Healthy', 'Watch', 'Low Stock', 'Expiring'];
    const health_distribution: HealthBucket[] = healthStatuses.map((status) => {
      const rows = skus.filter((s) => s.health_status === status);
      return {
        status,
        count: rows.length,
        value_usd: round2(rows.reduce((sum, r) => sum + r.inventory_value_usd, 0)),
      };
    });

    const cats: Array<[string, number]> = [
      ['Category I', 99],
      ['Category II', 95],
      ['Category III', 90],
    ];
    const stockout_risk_by_abc_ved: CategoryRisk[] = cats.map(([category, csl_target_pct]) => {
      const rows = skus.filter((s) => s.abc_ved_category === category);
      const riskRows = rows.filter((s) => s.inventory_position < s.rop);
      return {
        category,
        csl_target_pct,
        total_skus: rows.length,
        at_risk_skus: riskRows.length,
        healthy_skus: rows.length - riskRows.length,
        risk_pct: round1((riskRows.length / Math.max(1, rows.length)) * 100),
      };
    });

    const top_risk_products: RiskProduct[] = [...skus]
      .sort((a, b) => a.days_of_cover - b.days_of_cover)
      .slice(0, 5)
      .map((s) => {
        const expVal = round2(
          state.lots
            .filter((l) => l.sku_id === s.sku_id && l.remaining_shelf_life_days <= 90)
            .reduce((sum, l) => sum + l.financial_exposure_usd, 0),
        );
        return {
          sku_id: s.sku_id,
          product_name: s.product_name,
          therapeutic_class: s.therapeutic_class,
          abc_ved_category: s.abc_ved_category,
          ved_class: s.ved_class,
          abc_class: s.abc_class,
          on_hand_qty: s.on_hand_qty,
          rop: s.rop,
          days_of_cover: s.days_of_cover,
          expiring_90d_value: expVal,
          risk_type: s.days_of_cover < 35 ? 'Stockout Imminent' : 'Below ROP',
          risk_severity: s.days_of_cover < 35 || s.ved_class === 'V' ? 'Critical' : 'High',
          recommended_order_qty: s.recommended_qty,
        };
      });

    const recent_recommendations: RecommendationSummary[] = state.replenishment
      .filter((r) => r.needs_reorder)
      .slice(0, 6)
      .map((r) => ({
        sku_id: r.sku_id,
        product_name: r.product_name,
        abc_ved_category: r.abc_ved_category,
        recommended_qty: r.recommended_qty,
        estimated_cost_usd: r.estimated_cost_usd,
        supplier: r.supplier,
        urgency: r.urgency,
        approval_status: r.approval_status,
      }));

    const alerts: Alert[] = [
      ...top_risk_products.slice(0, 3).map((p, i) => ({
        id: `ALT-SO-${i + 1}`,
        type: 'stockout',
        severity: p.risk_severity,
        sku_id: p.sku_id,
        product_name: p.product_name,
        message: `${p.days_of_cover} days of cover remaining (On-hand ${p.on_hand_qty.toLocaleString()} vs ROP ${p.rop.toLocaleString()})`,
        created_at: '2025-12-31T08:15:00Z',
      })),
      ...state.lots
        .filter((l) => l.risk_level === 'Critical')
        .slice(0, 3)
        .map((l, i) => ({
          id: `ALT-EX-${i + 1}`,
          type: 'expiry',
          severity: 'Critical' as RiskLevel,
          sku_id: l.sku_id,
          product_name: l.product_name,
          message: `Lot ${l.lot_id} expires in ${l.remaining_shelf_life_days}d ($${l.financial_exposure_usd.toLocaleString()} exposure)`,
          created_at: '2025-12-31T08:10:00Z',
        })),
    ];

    return {
      data_origin: 'mock_fallback',
      reporting_period: 'FY 2025 Replay · Berbera–Hargeisa',
      kpis: {
        total_skus: skus.length,
        total_inventory_value: totalVal,
        stockout_risk_count: atRisk.length,
        stockout_risk_pct: round1((atRisk.length / skus.length) * 100),
        expiring_90d_value: exp90Val,
        expiring_90d_units: exp90Units,
        avg_lead_time_days: state.settings.corridor_lead_time.lead_time_mean_days,
        order_fill_rate_pct: 95.8,
        total_on_hand_units: skus.reduce((s, i) => s + i.on_hand_qty, 0),
        critical_vital_alerts: atRisk.filter((i) => i.ved_class === 'V').length,
      },
      demand_trends,
      value_by_class,
      health_distribution,
      stockout_risk_by_abc_ved,
      top_risk_products,
      recent_recommendations,
      alerts,
    };
  },

  inventory: (filters: InventoryFilters = {}): InventoryResponse => {
    let items = [...state.skus];
    if (filters.search) {
      const q = filters.search.toLowerCase();
      items = items.filter(
        (i) =>
          i.sku_id.toLowerCase().includes(q) ||
          i.product_name.toLowerCase().includes(q) ||
          i.generic_name.toLowerCase().includes(q) ||
          i.supplier.toLowerCase().includes(q),
      );
    }
    if (filters.therapeutic_class && filters.therapeutic_class !== 'all') {
      items = items.filter((i) => i.therapeutic_class === filters.therapeutic_class);
    }
    if (filters.abc_ved && filters.abc_ved !== 'all') {
      items = items.filter((i) => i.abc_ved_category === filters.abc_ved || `${i.abc_class}${i.ved_class}` === filters.abc_ved);
    }
    if (filters.demand_profile && filters.demand_profile !== 'all') {
      items = items.filter((i) => i.demand_profile === filters.demand_profile);
    }
    if (filters.health_status && filters.health_status !== 'all') {
      items = items.filter((i) => i.health_status === filters.health_status);
    }

    return {
      data_origin: 'mock_fallback',
      total_count: items.length,
      summary: {
        total_value_usd: round2(items.reduce((s, i) => s + i.inventory_value_usd, 0)),
        total_units: items.reduce((s, i) => s + i.on_hand_qty, 0),
        healthy_count: items.filter((i) => i.health_status === 'Healthy').length,
        watch_count: items.filter((i) => i.health_status === 'Watch').length,
        low_stock_count: items.filter((i) => i.health_status === 'Low Stock').length,
        expiring_count: items.filter((i) => i.health_status === 'Expiring').length,
      },
      items,
    };
  },

  inventoryDetail: (skuId: string): InventoryDetailResponse => {
    const sku = state.skus.find((s) => s.sku_id === skuId) ?? state.skus[0];
    const repl = state.replenishment.find((r) => r.sku_id === sku.sku_id) ?? state.replenishment[0];
    const skuLots = state.lots.filter((l) => l.sku_id === sku.sku_id);
    const localRng = mulberry32(sku.sku_id.charCodeAt(4) * 97 + 13);
    const recent_demand_30d = Array.from({ length: 30 }, (_, i) => ({
      date: addDays(REF_DATE, i - 29),
      demand: Math.max(0, Math.round(sku.avg_daily_demand * (0.75 + localRng() * 0.5))),
    }));
    const { model } = winningModelFor(sku.demand_profile);
    return {
      data_origin: 'mock_fallback',
      sku,
      lots: skuLots,
      recent_demand_30d,
      replenishment: repl,
      forecast_summary: { winning_model: model, rmsse: 0.74, mae: round2(sku.avg_daily_demand * 0.14), mase: 0.78 },
    };
  },

  forecasts: (): ForecastsResponse => {
    const items: ForecastSummary[] = state.skus.map((s, idx) => {
      const { model } = winningModelFor(s.demand_profile);
      const baseRmsse = s.demand_profile === 'Smooth' ? 0.68 : s.demand_profile === 'Erratic' ? 0.81 : 0.77;
      const rmsse = round2(baseRmsse + ((idx * 7) % 15) * 0.01);
      return {
        sku_id: s.sku_id,
        product_name: s.product_name,
        therapeutic_class: s.therapeutic_class,
        demand_profile: s.demand_profile,
        adi: s.adi,
        cv2: s.cv2,
        avg_daily_demand: s.avg_daily_demand,
        winning_model: model,
        winning_rmsse: rmsse,
        winning_mae: round2(s.avg_daily_demand * rmsse * 0.19),
        winning_mase: round2(rmsse * 1.04),
        forecast_60d_total: Math.round(s.avg_daily_demand * 60),
      };
    });

    const quadrants = ['Smooth', 'Erratic', 'Intermittent', 'Lumpy'] as const;
    const quadrant_routing_summary: QuadrantRouting[] = quadrants.map((q) => {
      const rows = items.filter((i) => i.demand_profile === q);
      const { model, rationale } = winningModelFor(q);
      const avg = (fn: (r: ForecastSummary) => number) =>
        round2(rows.reduce((s, r) => s + fn(r), 0) / Math.max(1, rows.length));
      return {
        quadrant: q,
        sku_count: rows.length,
        recommended_model: model,
        avg_rmsse: avg((r) => r.winning_rmsse),
        avg_mae: avg((r) => r.winning_mae),
        avg_mase: avg((r) => r.winning_mase),
        rationale,
      };
    });

    return {
      data_origin: 'mock_fallback',
      quadrant_thresholds: { adi: 1.32, cv2: 0.49 },
      quadrant_routing_summary,
      items,
    };
  },

  forecastDetail: (skuId: string, horizon: ForecastHorizon = 60): ForecastDetailResponse => {
    const sku = state.skus.find((s) => s.sku_id === skuId) ?? state.skus[0];
    const { model, rationale } = winningModelFor(sku.demand_profile);
    const localRng = mulberry32(sku.sku_id.charCodeAt(4) * 31 + horizon);

    const series: ForecastSeriesPoint[] = [];
    // 60d history + 30d validation + horizon forecast
    for (let i = -89; i <= horizon; i++) {
      const date = addDays(REF_DATE, i);
      const seasonal = 1 + 0.14 * Math.sin((i / 30) * Math.PI);
      const base = sku.avg_daily_demand * seasonal;
      const noise = (localRng() - 0.5) * sku.demand_std * 0.9;
      if (i < -30) {
        series.push({ date, phase: 'history', actual: Math.max(0, round1(base + noise)), predicted: null, lower_95: null, upper_95: null });
      } else if (i <= 0) {
        const pred = Math.max(0, round1(base + noise * 0.25));
        const band = round1(sku.demand_std * 0.85);
        series.push({
          date,
          phase: 'validation',
          actual: Math.max(0, round1(base + noise)),
          predicted: pred,
          lower_95: Math.max(0, round1(pred - band)),
          upper_95: round1(pred + band),
        });
      } else {
        const pred = Math.max(0, round1(base));
        const widen = 1 + (i / horizon) * 0.35;
        const band = round1(sku.demand_std * 1.15 * widen);
        series.push({
          date,
          phase: 'forecast',
          actual: null,
          predicted: pred,
          lower_95: Math.max(0, round1(pred - band)),
          upper_95: round1(pred + band),
        });
      }
    }

    const models = ['SARIMA', 'Prophet', 'XGBoost', 'SBA', 'Moving Average', 'Naive'];
    const model_comparison: ModelComparisonRow[] = models.map((m, idx) => {
      const isWinner = m === model;
      const rmsse = round2(isWinner ? 0.72 : 0.84 + idx * 0.06);
      return {
        model_name: m,
        rmsse,
        mae: round2(sku.avg_daily_demand * rmsse * 0.18),
        mase: round2(rmsse * 1.03),
        is_winner: isWinner,
        notes: isWinner ? 'Selected by Syntetos–Boylan quadrant router' : 'Benchmark comparator',
      };
    });

    const winner = model_comparison.find((m) => m.is_winner) ?? model_comparison[0];
    const forecastPts = series.filter((p) => p.phase === 'forecast');
    const totalFc = Math.round(forecastPts.reduce((s, p) => s + (p.predicted ?? 0), 0));

    return {
      data_origin: 'mock_fallback',
      sku_id: sku.sku_id,
      product_name: sku.product_name,
      therapeutic_class: sku.therapeutic_class,
      demand_profile: sku.demand_profile,
      adi: sku.adi,
      cv2: sku.cv2,
      horizon,
      winning_model: model,
      winning_rationale: rationale,
      metrics_summary: {
        rmsse: winner.rmsse,
        mae: winner.mae,
        mase: winner.mase,
        horizon_total_forecast: totalFc,
        avg_daily_forecast: round1(totalFc / horizon),
      },
      model_comparison,
      series,
    };
  },

  replenishment: (): ReplenishmentResponse => ({
    data_origin: 'mock_fallback',
    equations: {
      ss: 'SS = z × √(L̄ × σd² + d̄² × σL²)',
      rop: 'ROP = d̄ × L̄ + SS',
      eoq: 'Q_EOQ = √(2 × D_ann × K / (h × c_u))',
      fefo_cap: 'Q* = min(Q_EOQ, max(0, D_RSL − Î_L))',
    },
    parameters: {
      ordering_cost_k: state.settings.cost_parameters.ordering_cost_k_usd,
      holding_rate_h: state.settings.cost_parameters.holding_cost_rate_h,
      csl_targets: { 'Category I': 99, 'Category II': 95, 'Category III': 90 },
    },
    summary: computeReplenishmentSummary(),
    items: state.replenishment,
  }),

  patchReplenishment: (skuId: string, patch: ReplenishmentPatch): ReplenishmentPatchResponse => {
    const idx = state.replenishment.findIndex((i) => i.sku_id === skuId);
    if (idx === -1) throw new Error(`SKU ${skuId} not found`);
    const cur = { ...state.replenishment[idx] };
    if (patch.reset_to_system) {
      cur.recommended_qty = cur.system_recommended_qty;
      cur.approval_status = cur.needs_reorder ? 'Pending' : 'Deferred';
      cur.override_reason = null;
    } else {
      if (patch.recommended_qty !== undefined) {
        cur.recommended_qty = Math.max(0, Math.round(patch.recommended_qty));
        if (!patch.approval_status) cur.approval_status = 'Modified';
      }
      if (patch.approval_status !== undefined) cur.approval_status = patch.approval_status;
      if (patch.supplier !== undefined) cur.supplier = patch.supplier;
      if (patch.expected_arrival_date !== undefined) cur.expected_arrival_date = patch.expected_arrival_date;
      if (patch.override_reason !== undefined) cur.override_reason = patch.override_reason;
      if (patch.notes !== undefined) cur.notes = patch.notes;
    }
    cur.estimated_cost_usd = round2(cur.recommended_qty * cur.unit_cost_usd);
    state.replenishment[idx] = cur;
    return { item: cur, summary: computeReplenishmentSummary() };
  },

  bulkReplenishment: (body: BulkActionRequest): BulkActionResponse => {
    const idSet = body.sku_ids ? new Set(body.sku_ids) : null;
    state.replenishment = state.replenishment.map((item) => {
      if (idSet && !idSet.has(item.sku_id)) return item;
      if (body.action === 'approve_all' && item.recommended_qty > 0) {
        return { ...item, approval_status: 'Approved' };
      }
      if (body.action === 'reset_all') {
        return {
          ...item,
          recommended_qty: item.system_recommended_qty,
          estimated_cost_usd: round2(item.system_recommended_qty * item.unit_cost_usd),
          approval_status: item.needs_reorder ? 'Pending' : 'Deferred',
          override_reason: null,
        };
      }
      return item;
    });
    return { summary: computeReplenishmentSummary(), items: state.replenishment };
  },

  exportReplenishmentCSV: (status: 'all' | 'Approved' = 'all'): string => {
    const rows = state.replenishment
      .filter((r) => (status === 'Approved' ? r.approval_status === 'Approved' : r.recommended_qty > 0))
      .map((r) => ({
        sku_id: r.sku_id,
        product_name: r.product_name,
        abc_ved_category: r.abc_ved_category,
        on_hand_qty: r.on_hand_qty,
        rop: r.rop,
        safety_stock: r.safety_stock,
        recommended_qty: r.recommended_qty,
        unit_cost_usd: r.unit_cost_usd,
        estimated_cost_usd: r.estimated_cost_usd,
        supplier: r.supplier,
        approval_status: r.approval_status,
      }));
    return toCSV(rows);
  },

  expiry: (filters: ExpiryFilters = {}): ExpiryResponse => {
    let lots = [...state.lots];
    if (filters.risk_level && filters.risk_level !== 'all') {
      lots = lots.filter((l) => l.risk_level === filters.risk_level);
    }
    if (filters.therapeutic_class && filters.therapeutic_class !== 'all') {
      lots = lots.filter((l) => l.therapeutic_class === filters.therapeutic_class);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      lots = lots.filter(
        (l) =>
          l.lot_id.toLowerCase().includes(q) ||
          l.sku_id.toLowerCase().includes(q) ||
          l.product_name.toLowerCase().includes(q),
      );
    }
    lots.sort((a, b) => a.remaining_shelf_life_days - b.remaining_shelf_life_days);

    const buckets: Array<[string, number, number]> = [
      ['0-30d', 0, 30],
      ['31-60d', 31, 60],
      ['61-90d', 61, 90],
      ['91-180d', 91, 180],
      ['180d+', 181, 99999],
    ];
    const timeline_buckets = buckets.map(([bucket, lo, hi]) => {
      const rows = state.lots.filter((l) => l.remaining_shelf_life_days >= lo && l.remaining_shelf_life_days <= hi);
      return {
        bucket,
        batch_count: rows.length,
        total_units: rows.reduce((s, r) => s + r.available_qty, 0),
        likely_expire_units: rows.reduce((s, r) => s + r.likely_to_expire_qty, 0),
        total_value_usd: round2(rows.reduce((s, r) => s + r.batch_value_usd, 0)),
        exposure_usd: round2(rows.reduce((s, r) => s + r.financial_exposure_usd, 0)),
      };
    });

    const totalExp = round2(state.lots.reduce((s, l) => s + l.financial_exposure_usd, 0));
    const exposure_by_class = THERAPEUTIC_CLASSES.map((cls) => {
      const rows = state.lots.filter((l) => l.therapeutic_class === cls);
      const exp = round2(rows.reduce((s, r) => s + r.financial_exposure_usd, 0));
      return {
        therapeutic_class: cls,
        batch_count: rows.length,
        exposure_usd: exp,
        likely_expire_units: rows.reduce((s, r) => s + r.likely_to_expire_qty, 0),
        share_pct: round1((exp / Math.max(1, totalExp)) * 100),
      };
    });

    const critHighExp = round2(
      state.lots
        .filter((l) => l.risk_level === 'Critical' || l.risk_level === 'High')
        .reduce((s, l) => s + l.financial_exposure_usd, 0),
    );

    return {
      data_origin: 'mock_fallback',
      summary: {
        total_batches: state.lots.length,
        critical_batches: state.lots.filter((l) => l.risk_level === 'Critical').length,
        high_batches: state.lots.filter((l) => l.risk_level === 'High').length,
        medium_batches: state.lots.filter((l) => l.risk_level === 'Medium').length,
        low_batches: state.lots.filter((l) => l.risk_level === 'Low').length,
        total_exposure_usd: totalExp,
        critical_high_exposure_usd: critHighExp,
        preventable_writeoff_usd: round2(totalExp * 0.68),
        likely_to_expire_units: state.lots.reduce((s, l) => s + l.likely_to_expire_qty, 0),
      },
      timeline_buckets,
      exposure_by_class,
      fefo_explanation: {
        equation: 'Q* = min(Q_EOQ, max(0, D_RSL − Î_L))',
        description:
          'Caps unconstrained EOQ replenishment to projected demand over usable Remaining Shelf Life (RSL) minus projected inventory at arrival, preventing over-ordering of slow-moving batches while preserving Category I Vital-Item Override protection.',
        skus_capped_count: 14,
        vital_overrides_count: state.replenishment.filter((r) => r.vital_override_applied).length,
        projected_annual_savings_usd: round2(totalExp * 0.68),
      },
      lots,
    };
  },

  simulationScenarios: (): SimulationScenariosResponse => ({
    data_origin: 'mock_fallback',
    default_replications: 30,
    seed: 42,
    replay_window: 'FY 2025 (365 daily steps · 2025-01-01 to 2025-12-31)',
    scenarios: [
      {
        id: 'baseline',
        name: 'Baseline Corridor',
        description: 'Normal Berbera–Hargeisa operations with empirical maritime + customs lead time L ~ U(45, 90) days.',
        lead_time_min: 45,
        lead_time_max: 90,
        surge_multiplier: 1.0,
        surge_classes: [],
        surge_days: null,
      },
      {
        id: 'port_delay',
        name: 'Port-Delay Shock',
        description: 'Berbera port congestion & customs clearance disruption extending lead time to L ~ U(90, 120) days.',
        lead_time_min: 90,
        lead_time_max: 120,
        surge_multiplier: 1.0,
        surge_classes: [],
        surge_days: null,
      },
      {
        id: 'epidemic_surge',
        name: 'Epidemic Demand Surge',
        description: '3.0× demand spike for Antibacterials & Gastrointestinal medicines over Days 852–911 (Gu rainy-season outbreak).',
        lead_time_min: 45,
        lead_time_max: 90,
        surge_multiplier: 3.0,
        surge_classes: ['Antibacterials', 'Gastrointestinal'],
        surge_days: 'Days 852–911',
      },
      {
        id: 'compound_disaster',
        name: 'Compound Disruption',
        description: 'Simultaneous Berbera port-delay shock L ~ U(90, 120) and 3.0× epidemic demand surge.',
        lead_time_min: 90,
        lead_time_max: 120,
        surge_multiplier: 3.0,
        surge_classes: ['Antibacterials', 'Gastrointestinal'],
        surge_days: 'Days 852–911',
      },
    ],
  }),

  runSimulation: (body: SimulationRunRequest): SimulationResult => {
    const mult: Record<ScenarioKey, { cost: number; stockout: number; cslDrop: number }> = {
      baseline: { cost: 1.0, stockout: 1.0, cslDrop: 0 },
      port_delay: { cost: 1.32, stockout: 1.85, cslDrop: 3.6 },
      epidemic_surge: { cost: 1.24, stockout: 1.55, cslDrop: 2.8 },
      compound_disaster: { cost: 1.62, stockout: 2.45, cslDrop: 6.4 },
    };
    const m = mult[body.scenario] ?? mult.baseline;
    const ci = (mean: number, half: number) => ({
      mean: round2(mean),
      ci_half: round2(half),
      ci_low: round2(mean - half),
      ci_high: round2(mean + half),
    });

    const policies: PolicyResult[] = [
      {
        policy_id: 'pharmaflow_dynamic',
        policy_name: 'Proposed PharmaFlow Dynamic Replenishment',
        short_name: 'PharmaFlow DSS',
        description: 'Variance-aware SS + ABC-VED CSL + FEFO RSL order cap with Vital Override.',
        csl_pct: ci(96.4 - m.cslDrop * 0.45, 0.42),
        fill_rate_pct: ci(97.8 - m.cslDrop * 0.35, 0.31),
        stockout_days: ci(11.4 * m.stockout, 1.3),
        expiry_writeoff_usd: ci(6420 * (m.cost * 0.92), 480),
        total_cost_usd: ci(118400 * m.cost, 2450),
        cost_breakdown: {
          holding_usd: round2(58200 * m.cost),
          shortage_usd: round2(28900 * m.cost),
          ordering_usd: round2(24880 * m.cost),
          expiry_writeoff_usd: round2(6420 * m.cost * 0.92),
        },
      },
      {
        policy_id: 'static_90_day',
        policy_name: 'Static 90-Day Buffer (Importer 1 Heuristic)',
        short_name: 'Static 90-Day',
        description: 'Fixed 90-day coverage buffer across all SKUs regardless of variability or shelf life.',
        csl_pct: ci(91.2 - m.cslDrop * 0.85, 0.68),
        fill_rate_pct: ci(93.4 - m.cslDrop * 0.72, 0.54),
        stockout_days: ci(32.5 * m.stockout, 2.7),
        expiry_writeoff_usd: ci(24850 * m.cost, 1320),
        total_cost_usd: ci(164900 * m.cost, 3920),
        cost_breakdown: {
          holding_usd: round2(74100 * m.cost),
          shortage_usd: round2(45200 * m.cost),
          ordering_usd: round2(20750 * m.cost),
          expiry_writeoff_usd: round2(24850 * m.cost),
        },
      },
      {
        policy_id: 'reactive_zero',
        policy_name: 'Reactive Reorder-at-Zero (Importer 2 Heuristic)',
        short_name: 'Reactive Zero',
        description: 'Places orders only when on-hand stock hits zero; ignores 67.5-day maritime lead time.',
        csl_pct: ci(64.8 - m.cslDrop * 1.15, 1.24),
        fill_rate_pct: ci(71.2 - m.cslDrop * 1.05, 1.12),
        stockout_days: ci(128.4 * m.stockout, 5.1),
        expiry_writeoff_usd: ci(4900 * m.cost, 410),
        total_cost_usd: ci(248600 * m.cost, 6180),
        cost_breakdown: {
          holding_usd: round2(31400 * m.cost),
          shortage_usd: round2(194800 * m.cost),
          ordering_usd: round2(17500 * m.cost),
          expiry_writeoff_usd: round2(4900 * m.cost),
        },
      },
      {
        policy_id: 'odoo_min_max',
        policy_name: 'Standard Odoo Min-Max',
        short_name: 'Odoo Min-Max',
        description: 'Default ERP static min/max reordering rules without stochastic lead-time variance or FEFO cap.',
        csl_pct: ci(86.5 - m.cslDrop * 0.95, 0.82),
        fill_rate_pct: ci(89.6 - m.cslDrop * 0.82, 0.71),
        stockout_days: ci(49.2 * m.stockout, 3.3),
        expiry_writeoff_usd: ci(16400 * m.cost, 960),
        total_cost_usd: ci(182300 * m.cost, 4410),
        cost_breakdown: {
          holding_usd: round2(63800 * m.cost),
          shortage_usd: round2(78900 * m.cost),
          ordering_usd: round2(23200 * m.cost),
          expiry_writeoff_usd: round2(16400 * m.cost),
        },
      },
    ];

    const pf = policies[0];
    const st = policies[1];
    return {
      data_origin: 'mock_fallback',
      is_simulation_output: true,
      disclaimer:
        'Discrete-Event Simulation Outputs (N = 30 Common Random Numbers replications, 95% Student-t CIs). Illustrative stress-test benchmark — not audited historical business financials.',
      scenario: body.scenario,
      cached: true,
      runtime_ms: 42,
      policies,
      deltas_vs_static: {
        total_cost_savings_usd: round2(st.total_cost_usd.mean - pf.total_cost_usd.mean),
        total_cost_savings_pct: round1(((st.total_cost_usd.mean - pf.total_cost_usd.mean) / st.total_cost_usd.mean) * 100),
        expiry_reduction_usd: round2(st.expiry_writeoff_usd.mean - pf.expiry_writeoff_usd.mean),
        expiry_reduction_pct: round1(((st.expiry_writeoff_usd.mean - pf.expiry_writeoff_usd.mean) / st.expiry_writeoff_usd.mean) * 100),
        stockout_days_reduction_pct: round1(((st.stockout_days.mean - pf.stockout_days.mean) / st.stockout_days.mean) * 100),
        csl_gain_pts: round1(pf.csl_pct.mean - st.csl_pct.mean),
        fill_rate_gain_pts: round1(pf.fill_rate_pct.mean - st.fill_rate_pct.mean),
      },
    };
  },

  dataStatus: (): DataStatus => {
    const tables: TableStatus[] = [
      {
        table_name: 'product_template',
        display_name: 'Product Master (product_template)',
        row_count: state.skus.length,
        column_count: 11,
        columns: ['sku_id', 'product_name', 'therapeutic_class', 'x_ved_category', 'unit_cost_usd', 'sell_price_usd', 'demand_profile'],
        schema_valid: true,
        missing_values_count: 0,
        duplicate_rows_count: 0,
        quality_score: 100,
      },
      {
        table_name: 'stock_move',
        display_name: 'Daily Stock Movements (stock_move)',
        row_count: 54800,
        column_count: 8,
        columns: ['move_id', 'date', 'sku_id', 'move_type', 'qty', 'lot_id', 'location_src', 'location_dest'],
        schema_valid: true,
        missing_values_count: 0,
        duplicate_rows_count: 0,
        quality_score: 99.6,
      },
      {
        table_name: 'stock_production_lot',
        display_name: 'Batch & Expiry Lots (stock_production_lot)',
        row_count: state.lots.length,
        column_count: 8,
        columns: ['lot_id', 'sku_id', 'manufacture_date', 'expiration_date', 'available_qty', 'unit_cost_usd'],
        schema_valid: true,
        missing_values_count: 0,
        duplicate_rows_count: 0,
        quality_score: 100,
      },
      {
        table_name: 'stock_picking',
        display_name: 'Warehouse Transfers (stock_picking)',
        row_count: 2140,
        column_count: 7,
        columns: ['picking_id', 'scheduled_date', 'date_done', 'picking_type', 'partner', 'state'],
        schema_valid: true,
        missing_values_count: 0,
        duplicate_rows_count: 0,
        quality_score: 99.4,
      },
      {
        table_name: 'purchase_order',
        display_name: 'Purchase Orders (purchase_order)',
        row_count: 385,
        column_count: 9,
        columns: ['po_id', 'sku_id', 'supplier', 'order_date', 'received_date', 'lead_time_days', 'order_qty', 'total_usd'],
        schema_valid: true,
        missing_values_count: 0,
        duplicate_rows_count: 0,
        quality_score: 99.8,
      },
    ];
    return {
      data_origin: 'mock_fallback',
      engine: 'In-Browser Synthetic Cache (Backend Offline)',
      overall_quality_score: 99.8,
      total_rows: tables.reduce((s, t) => s + t.row_count, 0),
      tables,
      import_history: state.importHistory,
    };
  },

  dataPreview: (table: string, limit = 100, search = ''): DataPreview => {
    let rows: Record<string, string | number | boolean | null>[] = [];
    if (table === 'stock_production_lot') {
      rows = state.lots.map((l) => ({
        lot_id: l.lot_id,
        sku_id: l.sku_id,
        product_name: l.product_name,
        available_qty: l.available_qty,
        expiration_date: l.expiration_date,
        remaining_shelf_life_days: l.remaining_shelf_life_days,
        risk_level: l.risk_level,
      }));
    } else if (table === 'purchase_order') {
      rows = state.replenishment.map((r, i) => ({
        po_id: `PO-2025-${String(101 + i)}`,
        sku_id: r.sku_id,
        product_name: r.product_name,
        supplier: r.supplier,
        lead_time_days: r.lead_time_mean,
        order_qty: r.eoq,
        total_usd: round2(r.eoq * r.unit_cost_usd),
        status: r.approval_status,
      }));
    } else if (table === 'stock_move') {
      rows = state.skus.slice(0, 40).map((s, i) => ({
        move_id: `SM-${2025000 + i}`,
        date: addDays(REF_DATE, -(i % 14)),
        sku_id: s.sku_id,
        product_name: s.product_name,
        move_type: i % 5 === 0 ? 'receipt' : 'dispatch',
        qty: Math.round(s.avg_daily_demand),
        location: 'WH/Hargeisa-Main',
      }));
    } else if (table === 'stock_picking') {
      rows = state.skus.slice(0, 30).map((s, i) => ({
        picking_id: `WH/OUT/${1000 + i}`,
        scheduled_date: addDays(REF_DATE, -(i % 10)),
        sku_id: s.sku_id,
        partner: i % 2 === 0 ? 'Hargeisa Central Pharmacy' : 'Burao Regional Clinic',
        picking_type: 'outgoing',
        state: 'done',
      }));
    } else {
      rows = state.skus.map((s) => ({
        sku_id: s.sku_id,
        product_name: s.product_name,
        therapeutic_class: s.therapeutic_class,
        x_ved_category: s.ved_class,
        abc_class: s.abc_class,
        demand_profile: s.demand_profile,
        unit_cost_usd: s.unit_cost_usd,
        sell_price_usd: s.sell_price_usd,
        on_hand_qty: s.on_hand_qty,
      }));
    }

    if (search) {
      const q = search.toLowerCase();
      rows = rows.filter((r) => Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q)));
    }
    const sliced = rows.slice(0, limit);
    const columns = sliced[0] ? Object.keys(sliced[0]) : [];
    return {
      data_origin: 'mock_fallback',
      table_name: table,
      total_rows: rows.length,
      returned_rows: sliced.length,
      columns,
      rows: sliced,
    };
  },

  uploadData: (file: File, tableName?: string): UploadResult => {
    const target = tableName || 'product_template';
    state.importHistory.unshift({
      id: `IMP-${String(state.importHistory.length + 1).padStart(3, '0')}`,
      timestamp: new Date().toISOString(),
      filename: file.name,
      target_table: target,
      source_type: file.name.endsWith('.xlsx') ? 'xlsx' : 'csv',
      rows_loaded: 50,
      validation_status: 'Valid',
      notes: 'Validated in offline fallback mode (start FastAPI backend to persist into DuckDB)',
    });
    return {
      status: 'ok',
      message: `Validated ${file.name} against ${target} schema (offline fallback).`,
      table_name: target,
      rows_loaded: 50,
      missing_values_count: 0,
      duplicate_rows_count: 0,
      schema_valid: true,
      data_status: mock.dataStatus(),
    };
  },

  resetSynthetic: (): ResetResult => {
    state = buildInitialState();
    return {
      status: 'ok',
      message: 'Restored deterministic 50-SKU calibrated synthetic dataset (seed = 42).',
      data_status: mock.dataStatus(),
    };
  },

  settings: (): SettingsResponse => state.settings,

  patchSettings: (patch: SettingsPatch): SettingsResponse => {
    state.settings = {
      ...state.settings,
      abc_ved_targets: { ...state.settings.abc_ved_targets, ...patch.abc_ved_targets },
      corridor_lead_time: { ...state.settings.corridor_lead_time, ...patch.corridor_lead_time },
      cost_parameters: { ...state.settings.cost_parameters, ...patch.cost_parameters },
      fefo_policy: { ...state.settings.fefo_policy, ...patch.fefo_policy },
    };
    return state.settings;
  },
};
