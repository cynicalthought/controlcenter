// UK Airbnb figures for the Overview. All amounts are whole pence.
const monthNames = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];

// The report's years run from April to March, so January to March belong to the year before.
export function reportYear(now = new Date()) {
  return now.getMonth() < 3 ? now.getFullYear() - 1 : now.getFullYear();
}

export function yearLabel(year) {
  return `${year}–${String(year + 1).slice(-2)}`;
}

// Amounts edited on the report replace the imported ones.
export function airbnbTotals(report, overrides, year) {
  const imported = report[yearLabel(year)]?.months ?? [];
  const edited = new Map(overrides.filter(row => row.year === year).map(row => [`${row.month}/${row.metric}`, row.cents]));
  let income = 0;
  let expense = 0;
  let through = "";
  monthNames.forEach((name, index) => {
    const month = (index + 3) % 12 + 1;
    const monthIncome = edited.get(`${month}/income`) ?? imported[index]?.income;
    const monthExpense = edited.get(`${month}/expense`) ?? imported[index]?.expense;
    if (monthIncome === undefined && monthExpense === undefined) return;
    income += monthIncome ?? 0;
    expense += monthExpense ?? 0;
    through = `${name} ${index < 9 ? year : year + 1}`;
  });
  return through ? { income, expense, profit: income - expense, through } : null;
}
