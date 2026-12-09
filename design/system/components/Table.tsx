import type { ReactNode } from 'react';
import './table.css';

export type TableColumnAlign = 'start' | 'end';

export interface TableColumn<Row> {
  key: string;
  header: string;
  /** CSS width for the column, e.g. '120px'. */
  width?: string;
  align?: TableColumnAlign;
  /** One row's cell content for this column. */
  cell: (row: Row) => ReactNode;
}

export interface TableProps<Row> {
  columns: TableColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  /** The table's name for assistive tech; the prototypes show no visible caption. */
  label: string;
  /** Hide the header row (visually hidden but still announced) — for tables
   * that read as simple rows, like the billing invoice list. */
  headerHidden?: boolean;
  className?: string;
}

/**
 * A semantic data table: real th/td with scoped headers, typed columns.
 * Cell content comes from the caller's `cell` renderers, so features keep
 * their own words, chips and links while the structure stays one thing.
 */
export function Table<Row>({ columns, rows, rowKey, label, headerHidden, className }: TableProps<Row>) {
  return (
    <table className={className ? `pg-table ${className}` : 'pg-table'} aria-label={label}>
      <thead className={headerHidden ? 'pg-table-sr' : undefined}>
        <tr>
          {columns.map((column) => (
            <th
              key={column.key}
              scope="col"
              style={{ width: column.width, textAlign: column.align === 'end' ? 'right' : undefined }}
            >
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={rowKey(row)}>
            {columns.map((column) => (
              <td key={column.key} style={{ textAlign: column.align === 'end' ? 'right' : undefined }}>
                {column.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
