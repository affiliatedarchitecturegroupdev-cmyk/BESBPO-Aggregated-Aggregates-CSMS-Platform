# Headline ranking and price alerts

## Headline ranking

- A headline is a product placement inside one product class. The console ranks up to three products per class; the API accepts up to ten.
- Rank 1 is the strongest placement. The storefront rail reads active ranks in order and limits the home rail to eight items.
- `source` is a label only: `manual`, `research` or `sales`. No score is calculated and no feed is required. A person still chooses the order.
- Every save replaces the class ranking atomically and writes a `catalogue.headlines_updated` audit row.
- The Stats SA index feed is optional and not wired. When it arrives it can inform the `research` label, but it must not write ranks without a person.
- Product images and specs remain owned by the product record. Ranking never changes price, stock or specs.

## Price changes and alerts

- Only management can change a card price. Managers and agents can curate images, specs and headlines, but not price.
- A price change writes the old and new price, reason, actor and time to `product_price_changes` and an audit row.
- A customer sets one active alert per product. The target is optional; an empty target means any drop.
- On a price decrease, the API notifies each active alert whose target is empty or at or above the new price. Notifications are in-app only; WhatsApp and email are not sent for price alerts in this increment.
- Each price change notifies at most 500 matching alerts. A larger run needs a queued job before launch.
- Customers cancel an alert instead of deleting it, so the history stays available. Account export includes alerts and account deletion removes them.

## Limits

- The home rail shows one rank-1 product per class, up to eight classes. Department and class name break ties between rank-1 products.
- Headline ranks are not a search boost. Search order and sponsored cards are separate controls.
- Price alerts do not reserve stock or lock a price. Checkout still uses the quote lock.
