import { Table } from '../../components/Table';
import { Chip } from '../../components/Chip';

export default {
  title: 'Components/Table',
  tags: ['autodocs'],
  component: Table,
  parameters: {
    docs: {
      description: {
        component: [
          'A semantic data table: real headers and cells, typed columns.',
          '',
          '**Rules.** Features keep their own words, chips and links in the cell renderers; the table owns only the structure. For a list that reads as simple rows, hide the header row (headerHidden) rather than dropping it.',
          '',
          '**Accessibility.** aria-label names the table; th elements carry scope="col" even when visually hidden.',
        ].join('\n'),
      },
    },
  },
};

const invoices = [
  { id: 'in_1', date: 'Nov 1, 2026', what: 'Flock — November', amount: '$58.00', chip: { tone: 'green', words: 'Paid' } },
  { id: 'in_2', date: 'Oct 1, 2026', what: 'Flock — October', amount: '$58.00', chip: { tone: 'green', words: 'Paid' } },
];

const columns = [
  { key: 'date', header: 'Date', width: '120px', cell: (row) => <span>{row.date}</span> },
  { key: 'what', header: 'What', cell: (row) => <span>{row.what}</span> },
  { key: 'amount', header: 'Amount', cell: (row) => <b>{row.amount}</b> },
  { key: 'status', header: 'Status', cell: (row) => <Chip tone={row.chip.tone}>{row.chip.words}</Chip> },
];

export const InvoiceList = {
  name: 'Invoice list, header hidden',
  render: () => (
    <div style={{ width: 480, padding: '16px', background: 'var(--surface)' }}>
      <Table columns={columns} rows={invoices} rowKey={(row) => row.id} label="Invoices" headerHidden />
    </div>
  ),
};

export const WithHeader = {
  name: 'With the header row visible',
  render: () => (
    <div style={{ width: 480, padding: '16px', background: 'var(--surface)' }}>
      <Table columns={columns} rows={invoices} rowKey={(row) => row.id} label="Invoices" />
    </div>
  ),
};

export const Empty = {
  name: 'No rows',
  render: () => (
    <div style={{ width: 480, padding: '16px', background: 'var(--surface)' }}>
      <Table columns={columns} rows={[]} rowKey={(row) => row.id} label="Invoices" />
    </div>
  ),
};
