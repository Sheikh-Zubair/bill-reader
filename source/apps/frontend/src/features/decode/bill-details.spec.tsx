import { render, screen, within } from '@testing-library/react';
import { kescFacts, withFlag } from '../../test/fixtures';
import { BillDetails } from './bill-details';
import { SummaryCards } from './summary-cards';

describe('SummaryCards', () => {
  it('shows key amounts in PKR', () => {
    render(<SummaryCards facts={kescFacts} />);
    expect(screen.getByText('PKR 3,430')).toBeInTheDocument();
    expect(screen.getByText('PKR 3,716')).toBeInTheDocument();
    expect(screen.getByText('PKR 286 more if late')).toBeInTheDocument();
    expect(screen.getByText('151 units')).toBeInTheDocument();
  });

  it('shows missing values as not shown on bill', () => {
    render(
      <SummaryCards
        facts={{
          ...kescFacts,
          level1: { ...kescFacts.level1, tariff: null, current_bill: null },
        }}
      />,
    );
    expect(
      screen.getAllByText('Not shown on bill').length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('shows credits with a minus sign and CR', () => {
    render(
      <SummaryCards
        facts={{
          ...kescFacts,
          level1: { ...kescFacts.level1, payable_within_due_date: -54770 },
        }}
      />,
    );
    expect(screen.getByText('−PKR 54,770 CR')).toBeInTheDocument();
  });

  it('marks flagged fields with a verify badge that explains why', () => {
    render(
      <SummaryCards
        facts={withFlag(
          kescFacts,
          'payable_within_due_date',
          'current bill + arrears = 3429.71, printed payable 9999',
        )}
      />,
    );
    expect(
      screen.getByRole('button', {
        name: /Verify payable within due date: current bill/,
      }),
    ).toBeInTheDocument();
  });
});

describe('BillDetails', () => {
  it('lists charges and taxes with printed totals', () => {
    render(<BillDetails facts={kescFacts} />);
    const charges = screen.getByRole('table', { name: 'Charges' });
    expect(within(charges).getAllByRole('row')).toHaveLength(7);
    expect(
      within(charges).getByText('Fuel price adjustment'),
    ).toBeInTheDocument();
    expect(screen.getByText('PKR 2,860.62')).toBeInTheDocument();
    expect(screen.getByText('PKR 569.62')).toBeInTheDocument();
  });

  it('explains a combined tax amount and missing subtotals', () => {
    render(
      <BillDetails
        facts={{
          ...kescFacts,
          level1: {
            ...kescFacts.level1,
            taxes: [],
            total_charges: null,
            total_taxes: 1723.51,
          },
        }}
      />,
    );
    expect(
      screen.getByText('Only a combined tax amount is printed.'),
    ).toBeInTheDocument();
    expect(screen.getByText('No subtotal printed')).toBeInTheDocument();
  });

  it('warns when lines do not add up to the printed total', () => {
    render(
      <BillDetails
        facts={{
          ...kescFacts,
          level1: { ...kescFacts.level1, total_charges: 9999 },
        }}
      />,
    );
    expect(
      screen.getByText(/Lines add up to PKR 2,860.62/),
    ).toBeInTheDocument();
  });
});
