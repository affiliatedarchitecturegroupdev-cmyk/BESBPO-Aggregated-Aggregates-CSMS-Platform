# Nedbank: open questions and findings

Source: https://apim.nedbank.africa/find-the-right-api/loans-api.html (read 2026-12-15); the page body says up to R400 000 while its meta description and an older marketplace page say R300 000. Terms 6 to 72 months; real-time disbursement; three routes (pre-approved for Nedbank main-account customers, full application for any bank, portal link); OAuth 2.0; Authorisation and Subscription APIs must be subscribed; sandbox via the contact page; fees, interest, merchant fees and eligibility are not public.

| # | Question | Our assumption | Status |
|---|---|---|---|
| N1 | Maximum amount R300 000 or R400 000, and by route? | R400 000 | CONFIRM in writing |
| N2 | Funds to AA or customer? | AA | CONFIRM, critical |
| N3 | Can we pass our order reference; webhook or polling only? | own reference; polling | ask |
| N4 | Can AA's fees sit in the loan and appear on the agreement? | yes | lawyer + Nedbank |
| N5 | Interest, initiation, service fees, insurance price | shown in Nedbank offer | unknown |
| N6 | Eligibility criteria, average decline rate | unknown | research |
| N7 | Cancellation, early settlement, cooling-off after disbursement | policy draft | ask |
| N8 | Merchant fee or commission; sandbox timeline | unknown | ask |
| N9 | Which terms are available at which amounts (6 months at R400 000 is a very large instalment) | all 7 terms displayed, Nedbank confirms | ask |
