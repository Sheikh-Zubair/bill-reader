import type { BillFacts } from '@bill-reader/contracts';
import { AlertIcon } from '../../components/icons';
import { Badge, Card, Tip, cn } from '../../components/ui';
import {
  daysUntil,
  formatDate,
  formatNumber,
  formatPkr,
  NOT_SHOWN,
} from '../../lib/format';

export function VerifyBadge({
  field,
  facts,
}: {
  field: string;
  facts: BillFacts;
}) {
  if (!facts.validation.flaggedFields.includes(field)) return null;
  const reasons = facts.validation.checks
    .filter((c) => c.status === 'fail' && c.fields.includes(field))
    .map((c) => c.detail)
    .join(' ');
  return (
    <Tip
      content={`These printed numbers do not agree: ${reasons} Please check this value on the bill.`}
    >
      <button
        type="button"
        className="inline-flex"
        aria-label={`Verify ${field.replace(/_/g, ' ')}: ${reasons}`}
      >
        <Badge tone="warn">
          <AlertIcon width={12} height={12} /> Verify
        </Badge>
      </button>
    </Tip>
  );
}

function Stat({
  label,
  value,
  sub,
  field,
  facts,
  big,
  className,
}: {
  label: string;
  value: string;
  sub?: string;
  field?: string;
  facts: BillFacts;
  big?: boolean;
  className?: string;
}) {
  const missing = value === NOT_SHOWN;
  return (
    <Card
      className={cn(
        'flex flex-col justify-between gap-3 p-5 animate-rise',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-muted">
          {label}
        </span>
        {field && <VerifyBadge field={field} facts={facts} />}
      </div>
      <div>
        <p
          className={cn(
            'tabular tracking-tight',
            big ? 'font-serif text-4xl' : 'text-xl font-medium',
            missing && 'text-base font-normal text-muted',
          )}
        >
          {value}
        </p>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
    </Card>
  );
}

function dueLabel(due: string | null): string | undefined {
  if (!due) return undefined;
  const days = daysUntil(due);
  if (days > 1) return `Due ${formatDate(due)} · ${days} days left`;
  if (days === 1) return `Due tomorrow, ${formatDate(due)}`;
  if (days === 0) return `Due today, ${formatDate(due)}`;
  return `Was due ${formatDate(due)}`;
}

export function SummaryCards({ facts }: { facts: BillFacts }) {
  const l = facts.level1;
  const readings =
    l.previous_reading !== null && l.current_reading !== null
      ? `Meter ${formatNumber(l.previous_reading)} → ${formatNumber(l.current_reading)}`
      : facts.meters.length > 1
        ? `${facts.meters.length} meter rows printed`
        : undefined;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
      <Stat
        big
        className="sm:col-span-4"
        label="Payable within due date"
        value={formatPkr(l.payable_within_due_date)}
        sub={dueLabel(l.due_date)}
        field="payable_within_due_date"
        facts={facts}
      />
      <Stat
        className="sm:col-span-2"
        label="After due date"
        value={formatPkr(l.payable_after_due_date)}
        sub={
          l.payable_after_due_date !== null &&
          l.payable_within_due_date !== null &&
          l.payable_within_due_date > 0
            ? `${formatPkr(l.payable_after_due_date - l.payable_within_due_date)} more if late`
            : undefined
        }
        field="payable_after_due_date"
        facts={facts}
      />
      <Stat
        className="sm:col-span-2"
        label="This month's bill"
        value={formatPkr(l.current_bill)}
        sub={l.arrears ? `Arrears ${formatPkr(l.arrears)}` : undefined}
        field="current_bill"
        facts={facts}
      />
      <Stat
        className="sm:col-span-2"
        label="Units used"
        value={formatNumber(l.units_consumed, 'units')}
        sub={readings}
        field="units_consumed"
        facts={facts}
      />
      <Stat
        className="sm:col-span-2"
        label="Taxes"
        value={formatPkr(l.total_taxes)}
        sub={
          facts.printedSplit
            ? `${facts.printedSplit.taxPct}% of the bill (printed)`
            : undefined
        }
        field="total_taxes"
        facts={facts}
      />
      <Stat
        className="sm:col-span-2"
        label="Tariff"
        value={l.tariff ?? NOT_SHOWN}
        facts={facts}
      />
      <Stat
        className="sm:col-span-2"
        label="Sanctioned load"
        value={formatNumber(l.sanctioned_load_kw, 'kW')}
        facts={facts}
      />
      <Stat
        className="sm:col-span-2"
        label="Dates"
        value={formatDate(l.issue_date)}
        sub={`Read ${formatDate(l.reading_date)}`}
        field="issue_date"
        facts={facts}
      />
    </div>
  );
}
