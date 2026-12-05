import type { BillFacts } from '@bill-reader/contracts';
import { Card } from '../../components/ui';
import { formatPkr, humanize } from '../../lib/format';
import { VerifyBadge } from './summary-cards';

type Line = { type: string; amount: number };

function LinesTable({
  title,
  lines,
  total,
  totalField,
  facts,
  emptyNote,
}: {
  title: string;
  lines: Line[];
  total: number | null;
  totalField: string;
  facts: BillFacts;
  emptyNote: string;
}) {
  const sum = Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100;
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-serif text-xl">{title}</h3>
        <VerifyBadge field={totalField} facts={facts} />
      </div>
      {lines.length === 0 ? (
        <p className="text-sm text-muted">{emptyNote}</p>
      ) : (
        <table className="w-full text-sm">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
              <th scope="col" className="py-2 font-medium">
                Item
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, i) => (
              <tr key={i} className="border-b border-line/60">
                <td className="py-2">{humanize(line.type)}</td>
                <td
                  className={`tabular py-2 text-right ${line.amount < 0 ? 'text-good' : ''}`}
                >
                  {formatPkr(line.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-3 flex items-center justify-between text-sm">
        <span className="font-medium">Printed total</span>
        <span className="tabular font-medium">
          {total === null ? 'No subtotal printed' : formatPkr(total)}
        </span>
      </div>
      {lines.length > 1 && total !== null && Math.abs(sum - total) > 1 && (
        <p className="mt-1 text-xs text-warn">
          Lines add up to {formatPkr(sum)}, which differs from the printed
          total.
        </p>
      )}
    </Card>
  );
}

export function BillDetails({ facts }: { facts: BillFacts }) {
  const l = facts.level1;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <LinesTable
        title="Charges"
        lines={l.charges}
        total={l.total_charges}
        totalField="total_charges"
        facts={facts}
        emptyNote="No itemised charges are printed on this bill."
      />
      <LinesTable
        title="Taxes"
        lines={l.taxes}
        total={l.total_taxes}
        totalField="total_taxes"
        facts={facts}
        emptyNote={
          l.total_taxes !== null
            ? 'Only a combined tax amount is printed.'
            : 'No taxes are printed on this bill.'
        }
      />
    </div>
  );
}
