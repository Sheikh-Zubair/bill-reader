import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BillFacts } from '@bill-reader/contracts';
import { Button, Card } from '../../components/ui';
import {
  formatMonth,
  formatNumber,
  formatPkr,
  NOT_SHOWN,
} from '../../lib/format';

export function HistoryPanel({ facts }: { facts: BillFacts }) {
  const [asTable, setAsTable] = useState(false);
  const current = facts.level1.bill_month;
  const data = facts.history
    .filter((h) => h.units !== null)
    .map((h) => ({
      month: formatMonth(h.month).replace(/ (\d{2})(\d{2})$/, ' ’$2'),
      units: h.units as number,
      current: h.month === current,
    }));
  const payments = facts.history.filter(
    (h) => h.billed !== null || h.paid !== null,
  );

  if (!facts.history.length) {
    return (
      <Card className="p-5 text-sm text-muted">
        No billing history table is printed on this bill.
      </Card>
    );
  }
  return (
    <div className="grid gap-3">
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-serif text-xl">Units by month</h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAsTable(!asTable)}
            aria-pressed={asTable}
          >
            {asTable ? 'Show chart' : 'Show as table'}
          </Button>
        </div>
        {asTable ? (
          <table className="w-full text-sm">
            <caption className="sr-only">Units consumed by month</caption>
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
                <th scope="col" className="py-2 font-medium">
                  Month
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Units
                </th>
              </tr>
            </thead>
            <tbody>
              {facts.history.map((h) => (
                <tr key={h.month} className="border-b border-line/60">
                  <td className="py-1.5">{formatMonth(h.month)}</td>
                  <td className="tabular py-1.5 text-right">
                    {formatNumber(h.units)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div
            className="h-64"
            role="img"
            aria-label={`Bar chart of units for ${data.length} months. Use "Show as table" for values.`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ left: -16, right: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--color-line)" />
                <XAxis
                  dataKey="month"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'var(--color-muted)', fontSize: 11 }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'var(--color-muted)', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: 'var(--color-sunken)' }}
                  contentStyle={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-line)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  formatter={(v) => [`${v} units`, 'Used']}
                />
                <Bar dataKey="units" radius={[4, 4, 0, 0]}>
                  {data.map((d) => (
                    <Cell
                      key={d.month}
                      fill={
                        d.current ? 'var(--color-accent)' : 'var(--color-line)'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
      {payments.length > 0 && (
        <Card className="p-5">
          <h3 className="mb-3 font-serif text-xl">Bills and payments</h3>
          <table className="w-full text-sm">
            <caption className="sr-only">
              Billed and paid amounts by month
            </caption>
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
                <th scope="col" className="py-2 font-medium">
                  Month
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Billed
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Paid
                </th>
              </tr>
            </thead>
            <tbody>
              {payments.map((h) => (
                <tr key={h.month} className="border-b border-line/60">
                  <td className="py-1.5">{formatMonth(h.month)}</td>
                  <td className="tabular py-1.5 text-right">
                    {formatPkr(h.billed)}
                  </td>
                  <td
                    className={`tabular py-1.5 text-right ${h.paid === null ? 'text-muted' : ''}`}
                  >
                    {h.paid === null ? NOT_SHOWN : formatPkr(h.paid)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
