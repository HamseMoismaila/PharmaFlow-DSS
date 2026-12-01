import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  History,
  RefreshCw,
  Search,
  ShieldCheck,
  Table2,
  Upload,
  XCircle,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import {
  cn,
  downloadText,
  fmtDateTime,
  fmtNum,
  fmtPct,
  toCSV,
} from '@/lib/utils';
import { ODOO_TABLES, type OdooTable } from '@/types/pharmaflow';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  KpiCard,
  KpiRowSkeleton,
  Select,
  SyntheticBanner,
  TableSkeleton,
  Tabs,
  statusVariant,
  useToast,
} from '@/components/ui';

const TABLE_LABELS: Record<OdooTable, string> = {
  product_template: 'Products (product_template)',
  stock_move: 'Stock Moves (stock_move)',
  stock_production_lot: 'Batches / Lots (stock_production_lot)',
  stock_picking: 'Pickings (stock_picking)',
  purchase_order: 'Purchase Orders (purchase_order)',
};

export default function DataManagement() {
  const {
    data: status,
    loading: statusLoading,
    error: statusError,
    reload: reloadStatus,
    setData: setStatus,
  } = useApi(() => api.dataStatus(), []);

  const [activeTable, setActiveTable] = useState<OdooTable>('product_template');
  const [previewSearch, setPreviewSearch] = useState('');

  const {
    data: preview,
    loading: previewLoading,
    reload: reloadPreview,
  } = useApi(() => api.dataPreview(activeTable, 100, previewSearch), [activeTable, previewSearch]);

  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetTable, setTargetTable] = useState<string>('auto');
  const [uploading, setUploading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileChosen = (file: File | null) => {
    setUploadError(null);
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['csv', 'xlsx', 'xls'].includes(ext)) {
      setUploadError('Unsupported file format. Please upload an Odoo .csv or .xlsx export.');
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    handleFileChosen(file);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setUploadError(null);
    try {
      const tableArg = targetTable === 'auto' ? undefined : targetTable;
      const res = await api.uploadData(selectedFile, tableArg);
      setStatus(res.data.data_status);
      if (ODOO_TABLES.includes(res.data.table_name as OdooTable)) {
        setActiveTable(res.data.table_name as OdooTable);
      }
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await reloadPreview();
      toast({
        title: `Imported ${res.data.table_name}`,
        description: `${fmtNum(res.data.rows_loaded)} rows loaded (${res.data.schema_valid ? 'schema valid' : 'schema warnings'}).`,
        tone: res.data.schema_valid ? 'success' : 'warning',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import file';
      setUploadError(msg);
      toast({
        title: 'Import failed',
        description: msg,
        tone: 'error',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleResetSynthetic = async () => {
    setResetting(true);
    setUploadError(null);
    try {
      const res = await api.resetSynthetic();
      setStatus(res.data.data_status);
      await reloadPreview();
      toast({
        title: 'Synthetic dataset regenerated',
        description: 'Restored 50 Somali EML 2019 SKUs across 5 Odoo 16/17 tables (seed = 42).',
        tone: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to regenerate dataset';
      toast({
        title: 'Regeneration failed',
        description: msg,
        tone: 'error',
      });
    } finally {
      setResetting(false);
    }
  };

  const handleExportPreview = () => {
    if (!preview?.rows?.length) return;
    downloadText(`pharmaflow-${preview.table_name}-preview.csv`, toCSV(preview.rows, preview.columns));
    toast({
      title: 'Table preview exported',
      description: `Downloaded ${preview.rows.length} rows from ${preview.table_name}.`,
      tone: 'success',
    });
  };

  const qualityTotals = useMemo(() => {
    const tables = status?.tables ?? [];
    const validTables = tables.filter((t) => t.schema_valid).length;
    const totalMissing = tables.reduce((acc, t) => acc + t.missing_values_count, 0);
    const totalDupes = tables.reduce((acc, t) => acc + t.duplicate_rows_count, 0);
    return { validTables, totalTables: tables.length || 5, totalMissing, totalDupes };
  }, [status?.tables]);

  if (statusLoading && !status) {
    return (
      <div className="space-y-5">
        <KpiRowSkeleton count={4} />
        <TableSkeleton rows={5} cols={6} />
        <TableSkeleton rows={6} cols={6} />
      </div>
    );
  }

  if (statusError || !status) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            icon={<Database className="h-5 w-5" />}
            title="Unable to load Data Management status"
            description={statusError ?? 'Could not connect to the DuckDB analytical engine.'}
            action={<Button onClick={() => void reloadStatus()}>Retry</Button>}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <SyntheticBanner dataOrigin={status.data_origin} />

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Overall Data Quality Score"
          value={fmtPct(status.overall_quality_score, 1)}
          delta={status.overall_quality_score >= 95 ? 'Production Ready' : 'Review Needed'}
          deltaType={status.overall_quality_score >= 95 ? 'positive' : 'negative'}
          subtitle="Composite schema, completeness & uniqueness"
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="brand"
        />
        <KpiCard
          label="Total Analytical Rows"
          value={fmtNum(status.total_rows)}
          subtitle={status.engine || 'DuckDB In-Memory Analytical Cache'}
          icon={<Database className="h-4 w-4" />}
          tone="info"
        />
        <KpiCard
          label="Odoo 16/17 Schema Validation"
          value={`${qualityTotals.validTables} / ${qualityTotals.totalTables}`}
          delta={qualityTotals.validTables === qualityTotals.totalTables ? 'All Valid' : 'Schema Alert'}
          deltaType={qualityTotals.validTables === qualityTotals.totalTables ? 'positive' : 'negative'}
          subtitle="5 canonical ERP tables verified"
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="teal"
        />
        <KpiCard
          label="Missing & Duplicate Records"
          value={fmtNum(qualityTotals.totalMissing + qualityTotals.totalDupes)}
          subtitle={`${fmtNum(qualityTotals.totalMissing)} missing values · ${fmtNum(qualityTotals.totalDupes)} duplicate rows`}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone={qualityTotals.totalMissing + qualityTotals.totalDupes > 0 ? 'warning' : 'teal'}
        />
      </div>

      {/* Import Zone + Calibrated Synthetic Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Drag-and-Drop Odoo Import */}
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Odoo 16/17 ERP Data Import</CardTitle>
            <CardDescription>
              Upload CSV or Excel (.xlsx) exports from Odoo Inventory & Purchase modules to validate and load into DuckDB
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={cn(
                'flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-7 text-center cursor-pointer transition-colors',
                dragActive
                  ? 'border-[#0C3B66] bg-[#EEF4F9]'
                  : 'border-[#CBD5E1] bg-[#F6F8FA] hover:border-[#0C3B66]/60 hover:bg-[#EEF4F9]/45',
              )}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => handleFileChosen(e.target.files?.[0] ?? null)}
              />
              <div className="h-10 w-10 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center text-[#0C3B66] mb-2.5 shadow-sm">
                <Upload className="h-5 w-5" />
              </div>
              {selectedFile ? (
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 rounded-md bg-[#EEF4F9] border border-[#CFE0EE] px-3 py-1 text-xs font-semibold text-[#0C3B66]">
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>{selectedFile.name}</span>
                    <span className="text-[#64748B] font-normal">
                      ({(selectedFile.size / 1024).toFixed(1)} KB)
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B]">
                    Click to choose a different file, or press “Validate & Import” below
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Drop Odoo CSV or Excel (.xlsx) file here, or click to browse
                  </p>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Supports `product_template`, `stock_move`, `stock_production_lot`, `stock_picking`, and `purchase_order`
                  </p>
                </>
              )}
            </div>

            {uploadError && (
              <div className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#DC2626]">
                <XCircle className="h-4 w-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[#64748B]">Target Table:</span>
                <Select
                  aria-label="Target Odoo Table"
                  value={targetTable}
                  onChange={(e) => setTargetTable(e.target.value)}
                  containerClassName="w-60"
                  options={[
                    { value: 'auto', label: 'Auto-detect from filename / columns' },
                    ...ODOO_TABLES.map((t) => ({ value: t, label: TABLE_LABELS[t] })),
                  ]}
                />
              </div>
              <div className="flex items-center gap-2">
                {selectedFile && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedFile(null);
                      setUploadError(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                  >
                    Clear
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="md"
                  loading={uploading}
                  disabled={!selectedFile}
                  icon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => void handleUpload()}
                >
                  {uploading ? 'Validating & Importing...' : 'Validate & Import'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Synthetic Dataset Control */}
        <Card className="lg:col-span-4 flex flex-col justify-between">
          <div>
            <CardHeader>
              <CardTitle>Calibrated Synthetic Dataset</CardTitle>
              <CardDescription>
                Deterministic Somaliland Berbera–Hargeisa benchmark
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FA] p-3 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Catalog Scope</span>
                  <span className="font-semibold text-[#0F172A]">50 Somali EML SKUs</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Time Horizon</span>
                  <span className="font-semibold text-[#0F172A] tabular-nums">1,096 days (2023–2025)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Deterministic Seed</span>
                  <span className="font-mono font-semibold text-[#0C3B66]">seed = 42</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Corridor Lead Time</span>
                  <span className="font-mono text-[#1E293B]">L ~ U(45, 90)d</span>
                </div>
              </div>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Regenerating restores all 5 Odoo tables cleanly in DuckDB and recomputes forecasts, safety stocks, FEFO expiry exposure, and simulation baselines.
              </p>
            </CardContent>
          </div>
          <div className="px-5 pb-5">
            <Button
              variant="secondary"
              size="md"
              loading={resetting}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void handleResetSynthetic()}
              className="w-full"
            >
              {resetting ? 'Regenerating 50-SKU Dataset...' : 'Regenerate Synthetic Dataset'}
            </Button>
          </div>
        </Card>
      </div>

      {/* Dataset Validation & Data Quality Panel (5 Odoo Tables) */}
      <Card>
        <CardHeader>
          <CardTitle>Dataset Validation & Odoo 16/17 Schema Health</CardTitle>
          <CardDescription>
            Click any table card to inspect its live DuckDB records below
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
            {status.tables.map((t) => {
              const selected = activeTable === t.table_name;
              const pct = Math.min(100, Math.max(0, t.quality_score <= 1 ? t.quality_score * 100 : t.quality_score));
              return (
                <button
                  key={t.table_name}
                  type="button"
                  onClick={() => {
                    if (ODOO_TABLES.includes(t.table_name as OdooTable)) {
                      setActiveTable(t.table_name as OdooTable);
                    }
                  }}
                  className={cn(
                    'text-left rounded-lg border p-3.5 transition-all',
                    selected
                      ? 'border-[#0C3B66] bg-[#EEF4F9]/65 shadow-sm'
                      : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1] hover:bg-[#F6F8FA]',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-semibold text-[#0C3B66] truncate">
                        {t.table_name}
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                        {t.display_name}
                      </div>
                    </div>
                    <Badge variant={t.schema_valid ? 'success' : 'critical'} dot>
                      {t.schema_valid ? 'Valid' : 'Error'}
                    </Badge>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] tabular-nums">
                    <div>
                      <span className="text-[#64748B] block text-[10px]">Rows</span>
                      <span className="font-semibold text-[#0F172A]">{fmtNum(t.row_count)}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B] block text-[10px]">Columns</span>
                      <span className="font-semibold text-[#0F172A]">{fmtNum(t.column_count)}</span>
                    </div>
                    <div>
                      <span className="text-[#64748B] block text-[10px]">Missing</span>
                      <span
                        className={cn(
                          'font-semibold',
                          t.missing_values_count > 0 ? 'text-[#B45309]' : 'text-[#1F7A63]',
                        )}
                      >
                        {fmtNum(t.missing_values_count)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748B] block text-[10px]">Duplicates</span>
                      <span
                        className={cn(
                          'font-semibold',
                          t.duplicate_rows_count > 0 ? 'text-[#B91C1C]' : 'text-[#1F7A63]',
                        )}
                      >
                        {fmtNum(t.duplicate_rows_count)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[10px] tabular-nums mb-1">
                      <span className="text-[#64748B]">Quality Score</span>
                      <span className="font-semibold text-[#0F172A]">{pct.toFixed(1)}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          pct >= 95 ? 'bg-[#2F8F7F]' : pct >= 85 ? 'bg-[#D97706]' : 'bg-[#DC2626]',
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Interactive Data Preview Table */}
      <Card>
        <CardHeader
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExportPreview}
              disabled={!preview?.rows?.length}
            >
              Export Preview
            </Button>
          }
        >
          <CardTitle>Interactive Odoo Table Preview</CardTitle>
          <CardDescription>
            {preview
              ? `Showing ${fmtNum(preview.returned_rows)} of ${fmtNum(preview.total_rows)} rows in ${preview.table_name}`
              : 'Inspecting active analytical table'}
          </CardDescription>
        </CardHeader>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-5 py-3 border-b border-[#F1F5F9] bg-[#F6F8FA]/70">
          <div className="overflow-x-auto pb-0.5">
            <Tabs
              value={activeTable}
              onChange={(val) => {
                setActiveTable(val);
                setPreviewSearch('');
              }}
              items={ODOO_TABLES.map((tbl) => {
                const match = status.tables.find((t) => t.table_name === tbl);
                return {
                  value: tbl,
                  label: tbl,
                  badge: match ? fmtNum(match.row_count) : undefined,
                };
              })}
            />
          </div>
          <Input
            value={previewSearch}
            onChange={(e) => setPreviewSearch(e.target.value)}
            placeholder={`Search ${activeTable} rows...`}
            icon={<Search className="h-3.5 w-3.5" />}
            containerClassName="w-full lg:w-64 shrink-0"
          />
        </div>

        <div className="overflow-x-auto max-h-[380px]">
          {previewLoading && !preview ? (
            <div className="p-4">
              <TableSkeleton rows={6} cols={6} />
            </div>
          ) : !preview || preview.rows.length === 0 ? (
            <EmptyState
              icon={<Table2 className="h-5 w-5" />}
              title="No rows matched your filter"
              description={`Try clearing the search query for ${activeTable}.`}
            />
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-[#E2E8F0] bg-[#F6F8FA] text-[11px] font-medium text-[#64748B]">
                  {preview.columns.map((col) => (
                    <th key={col} className="px-4 py-2.5 whitespace-nowrap font-mono text-[11px]">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-xs">
                {preview.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#F6F8FA] transition-colors">
                    {preview.columns.map((col) => {
                      const val = row[col];
                      const isNum = typeof val === 'number';
                      return (
                        <td
                          key={col}
                          className={cn(
                            'px-4 py-2 whitespace-nowrap max-w-[240px] truncate',
                            isNum ? 'tabular-nums text-right font-medium text-[#0F172A]' : 'text-[#1E293B]',
                          )}
                          title={val === null || val === undefined ? '' : String(val)}
                        >
                          {val === null || val === undefined || val === '' ? (
                            <span className="text-[#CBD5E1]">—</span>
                          ) : typeof val === 'boolean' ? (
                            val ? 'true' : 'false'
                          ) : (
                            String(val)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Import History Log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#0C3B66]" />
            <span>Import & Validation History Log</span>
          </CardTitle>
          <CardDescription>
            Audit trail of synthetic generations and Odoo ERP file imports
          </CardDescription>
        </CardHeader>
        <div className="overflow-x-auto">
          {status.import_history.length === 0 ? (
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="No import events recorded yet"
              description="Upload an Odoo CSV/Excel file or regenerate the synthetic dataset to record an entry."
            />
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F6F8FA] text-[11px] font-medium text-[#64748B]">
                  <th className="px-5 py-2.5 whitespace-nowrap">Timestamp</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Filename / Source</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Target table</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Source type</th>
                  <th className="px-4 py-2.5 text-right whitespace-nowrap">Rows loaded</th>
                  <th className="px-4 py-2.5 whitespace-nowrap">Validation status</th>
                  <th className="px-5 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-xs">
                {status.import_history.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F6F8FA] transition-colors">
                    <td className="px-5 py-3 whitespace-nowrap tabular-nums text-[#64748B]">
                      {fmtDateTime(rec.timestamp)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium text-[#0F172A]">
                      {rec.filename}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-[#0C3B66]">
                      {rec.target_table}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge variant="outline">{rec.source_type}</Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right tabular-nums font-semibold text-[#0F172A]">
                      {fmtNum(rec.rows_loaded)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge variant={statusVariant(rec.validation_status)} dot>
                        {rec.validation_status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-[#64748B] max-w-xs truncate" title={rec.notes}>
                      {rec.notes || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}
