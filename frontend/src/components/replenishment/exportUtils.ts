import { downloadText, toCSV } from '@/lib/utils';
import type { ReplenishmentItem } from '@/types/pharmaflow';

const EXPORT_COLUMNS = [
  { key: 'sku_id', label: 'SKU ID', type: 'String' },
  { key: 'product_name', label: 'Product Name', type: 'String' },
  { key: 'therapeutic_class', label: 'Therapeutic Class', type: 'String' },
  { key: 'abc_ved_category', label: 'ABC-VED Category', type: 'String' },
  { key: 'csl_target_pct', label: 'CSL Target (%)', type: 'Number' },
  { key: 'on_hand_qty', label: 'On-Hand', type: 'Number' },
  { key: 'on_order_qty', label: 'Outstanding Orders', type: 'Number' },
  { key: 'inventory_position', label: 'Inventory Position', type: 'Number' },
  { key: 'avg_daily_demand', label: 'Avg Daily Demand (d_bar)', type: 'Number' },
  { key: 'demand_std', label: 'Demand Std (sigma_d)', type: 'Number' },
  { key: 'lead_time_mean', label: 'Avg Lead Time (days)', type: 'Number' },
  { key: 'safety_stock', label: 'Safety Stock (SS)', type: 'Number' },
  { key: 'rop', label: 'Reorder Point (ROP)', type: 'Number' },
  { key: 'eoq', label: 'Unconstrained EOQ', type: 'Number' },
  { key: 'fefo_cap', label: 'FEFO RSL Cap', type: 'Number' },
  { key: 'vital_override_applied', label: 'Vital Override', type: 'String' },
  { key: 'system_recommended_qty', label: 'System Q*', type: 'Number' },
  { key: 'recommended_qty', label: 'Approved/Active Order Qty', type: 'Number' },
  { key: 'unit_cost_usd', label: 'Unit Cost (USD)', type: 'Number' },
  { key: 'estimated_cost_usd', label: 'Estimated PO Cost (USD)', type: 'Number' },
  { key: 'supplier', label: 'Supplier', type: 'String' },
  { key: 'expected_arrival_date', label: 'Expected Arrival', type: 'String' },
  { key: 'approval_status', label: 'Approval Status', type: 'String' },
  { key: 'override_reason', label: 'Override Reason', type: 'String' },
  { key: 'notes', label: 'Notes', type: 'String' },
] as const;

function mapRow(item: ReplenishmentItem): Record<string, unknown> {
  return {
    sku_id: item.sku_id,
    product_name: item.product_name,
    therapeutic_class: item.therapeutic_class,
    abc_ved_category: `${item.abc_ved_category} (${item.abc_class}${item.ved_class})`,
    csl_target_pct: item.csl_target_pct,
    on_hand_qty: item.on_hand_qty,
    on_order_qty: item.on_order_qty,
    inventory_position: item.inventory_position,
    avg_daily_demand: item.avg_daily_demand,
    demand_std: item.demand_std,
    lead_time_mean: item.lead_time_mean,
    safety_stock: item.safety_stock,
    rop: item.rop,
    eoq: item.eoq,
    fefo_cap: item.fefo_cap,
    vital_override_applied: item.vital_override_applied ? 'Yes' : 'No',
    system_recommended_qty: item.system_recommended_qty,
    recommended_qty: item.recommended_qty,
    unit_cost_usd: item.unit_cost_usd,
    estimated_cost_usd: item.estimated_cost_usd,
    supplier: item.supplier,
    expected_arrival_date: item.expected_arrival_date ?? '',
    approval_status: item.approval_status,
    override_reason: item.override_reason ?? '',
    notes: item.notes ?? '',
  };
}

export function exportItemsToCSV(items: ReplenishmentItem[], filename: string) {
  const rows = items.map(mapRow);
  const cols = EXPORT_COLUMNS.map((c) => c.key);
  // Prepend UTF-8 BOM for clean Excel opening
  const csv = `\uFEFF${toCSV(rows, cols)}`;
  downloadText(filename, csv, 'text/csv;charset=utf-8');
}

function escapeXml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Generates a Microsoft Excel SpreadsheetML (.xls) file with typed numeric cells and styled header row. */
export function exportItemsToExcel(items: ReplenishmentItem[], filename: string) {
  const headerCells = EXPORT_COLUMNS.map(
    (c) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(c.label)}</Data></Cell>`,
  ).join('');

  const dataRows = items
    .map((item) => {
      const mapped = mapRow(item);
      const cells = EXPORT_COLUMNS.map((c) => {
        const raw = mapped[c.key];
        const isNum = c.type === 'Number' && typeof raw === 'number' && Number.isFinite(raw);
        return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(isNum ? raw : raw ?? '')}</Data></Cell>`;
      }).join('');
      return `<Row>${cells}</Row>`;
    })
    .join('\n');

  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0C3B66" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="PharmaFlow Purchase Orders">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;

  downloadText(filename, workbookXml, 'application/vnd.ms-excel;charset=utf-8');
}
