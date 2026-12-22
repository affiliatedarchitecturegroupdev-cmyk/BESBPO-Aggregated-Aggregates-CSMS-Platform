# Analytics and forecasting

`GET /v1/admin/analytics?days=30` returns the operating picture for the selected window (7 to 180 days, clamped). Staff with the `view` action can read it; customers cannot.

## What it returns

- **KPIs**: orders, order value, average order, delivered and lost orders, credit approval rate, funds received, supplier payments, return rate, open support tickets and active suppliers.
- **Funnel**: quotes → orders → credit approved → funds received → delivered.
- **Daily series**: orders, order value, approvals and declines for every day in the window, including zero days.
- **Forecast**: a least-squares trend on daily orders and order value for the next seven days, with a 95% residual range and a confidence label based on active trading days.
- **Demand**: order value by product department.
- **Supplier performance**: order count, value, on-time confirmation and average confirmation hours.

## Method and limits

The forecast is a straight-line fit over daily observations. It is a planning estimate, not a promise. It does not model promotions, paydays, seasonality, weather or lender decisions, and it should not be used for credit or cash-flow commitments. Confidence is `low` below 14 active days, `medium` from 14 to 29 and `high` from 30.

Queries return aggregate counts and money only. They do not return customer names, email addresses or other personal data.

## Console

`/analytics` in the console shows the same data with a daily bar chart, a funnel, the seven-day forecast and the department and supplier tables. The window selector writes `?days=` so a view can be bookmarked.

## Verification

`apps/api/test/api.test.ts` creates an order and a funded loan, then checks the funnel, daily series length, forecast bounds, window clamping and customer denial. `e2e/staff.spec.ts` opens the console page and switches the window.
