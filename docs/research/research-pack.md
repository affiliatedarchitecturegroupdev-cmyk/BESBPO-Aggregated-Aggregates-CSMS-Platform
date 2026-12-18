# CSMS Research Pack

Dec 15, 2026 · @Fortune Ndaba, You Can Call Me Fortune.

Four research tasks from the blueprint (1.17.3-1.17.4, 14.7.4-14.7.5, 35.5, 27.4), each with sources and what the prototype should do with it.

## Labour rates by trade (1.17.3-1.17.4)

Public sources give wage floors, not contractor prices, so they cannot confirm or replace the 35% labour rule; a quantity surveyor's trade rate sheet is still needed.

What the sources show:

| Source | Category | Rate | Note |
| --- | --- | --- | --- |
| [Bargaining council wage schedule](https://www.acts.co.za/labour/r6498_18__minimum_basic_wages) | Labourer | R41.33 per hour | Valid to 31 Oct 2026 |
| Same | General worker | R53.73 per hour |  |
| Same | Tradesman class 4 to class 2 | R58.49 to R87.95 per hour |  |
| Same | Artisan | R117.23 per hour | Next year's rates rise 5.5% from 1 Nov 2026 |
| [WageIndicator, civil engineering sector](https://wageindicator.org/en-za/work-in-south-africa/minimum-wage/6228-civil-engineering-sector) | General worker | R41.72 per hour | Valid March 2026 |
| Same | Supervisor grade 1 | R75.19 per hour |  |
| Same | Artisan (fitter, auto electrician) | R84.98 per hour |  |
| [WageIndicator, building labourers](https://wageindicator.org/en-za/work-in-south-africa/role-and-pay/south-africa-building-construction-labourers) | Building labourer | R7 927 to R19 271 per month | Majority range, 2026 |

Two of these tables come from different agreements and do not match each other, so treat them as a range of floors, not a price list. Survey sites such as Payscale report labourer averages near R26 per hour, which sits below the legal floors above and should not be used.

**What the prototype should do.** Keep 35% as the default. Add a trade rate table (bricklayer, plasterer, plumber, electrician, painter, roofer, tiler) in the console, filled by the contract quantity surveyor, with a low and high rate per unit and a review date. Show labour as a range once the table exists.

## Research-led product placement (14.7.4-14.7.5)

Demand sits in small repair, extension and maintenance work, so headline products should be cement, bricks, sand, roofing and paint, with complete small-project templates. No public source gives sales volumes by product, so product ranking still needs the group's own sales data.

- Stats SA building plans for 2025: additions and alterations rose 5.8% to about R30.2 billion while new residential fell 3.1% to about R47.0 billion ([Stats SA building statistics 2025](https://www.statssa.gov.za/publications/P50413/P504132025.pdf)).
- Monthly additions and alterations swing a lot in 2026: down 14.2% year on year in May, then up 8.9% in June ([Trading Economics, from Stats SA](https://tradingeconomics.com/south-africa/building-permits/news/576867)).
- Cashbuild, the JSE-listed materials retailer, says demand follows household affordability, repairs and small community building, with cement central to its offering ([Business Day, 26 Oct 2026](https://www.businessday.co.za/companies/2026-10-26-cashbuild-expects-tough-trading-conditions-to-persist-into-2027/)).
- Cashbuild half-year revenue grew 3% to R6.3 billion across 322 stores ([Business Report, Mar 2026](https://iol.co.za/business-report/companies/2026-03-04-cashbuild-reports-21-increase-in-interim-dividend-amid-challenging-trading-conditions/)).

**What the prototype should do.** Rank headline products per class by group sales and margin once the data exists; until then keep the sample scores. Put extension, roof, paving and bathroom templates first, since they match small-project demand and fit the R30 000 to R400 000 band. Stats SA also publishes a [construction material price index](https://www.statssa.gov.za/publications/P01511/P01511September2026.pdf) monthly, which can drive price-change alerts in the console.

## Delivery partners (35.5)

Parcel couriers and pickup networks suit small items; bricks, cement, sand and 6 m roof sheets need supplier fleets or bulk haulage, and no public source prices that. Get written quotes before committing.

| Partner | Best for | What sources say |
| --- | --- | --- |
| The Courier Guy | Door-to-door parcels nationally | 75.5% of surveyed small sellers use it, far ahead of RAM at 18.6% ([Float 2025 survey](https://www.float.co.za/?p=5273)); about 200 kiosks, 22 depots and 1 200 lockers ([SME South Africa](https://smesouthafrica.co.za/what-courier-companies-in-south-africa-to-partner-with/)) |
| Pargo | Pickup points for small orders | More than 4 000 points ([Pargo](https://pargo.co.za/?p=1624)); oversized points take up to 15 kg and 60 cm but coverage is patchy ([Evetech](https://www.evetech.co.za/ship-heavy-tech-south-africa/e/3920)) |
| Fastway | Low-cost regional parcels | Next-day parcels from R70 excluding VAT, account holders only ([Fastway](https://www.fastway.co.za/pretoria/services-and-prices)) |
| RAM and DSV | Larger B2B parcels and freight | DSV offers economy delivery in 1 to 5 working days nationally ([DSV](https://www.dsv.com/en-za/our-solutions/modes-of-transport/local-courier)) |
| Supplier fleets | Heavy and bulky materials | No public source; confirm per supplier in the supplier agreement |

**What the prototype should do.** Treat Pargo as a checkout option only for qualifying small products (the blueprint's 34), with an eligibility flag on each product for weight and size. Use courier partners for electronics and small appliances, supplier fleets for heavy materials, and show the delivery method on each order line. A shipping aggregator such as [Bob Go](https://www.bobgo.co.za/post/introducing-our-bob-go-delivery-partners) already connects The Courier Guy, RAM, Internet Express, SkyNet and Fastway and could simplify integration.

## Turnkey case studies (27.4)

Public sources describe repeated patterns, not named cases we can reuse. The turnkey slides should use these patterns, labelled as such, until real group projects can be shown with the owner's permission.

| Pattern | What sources say | How the managed model answers it |
| --- | --- | --- |
| Builder disappears after payment | Government's Vuk'uzenzele magazine describes builders who vanish after payment and urges checking registration first ([June 2026](https://www.vukuzenzele.gov.za/how-protect-your-home-investment-rogue-builders)) | Only Aggregated Aggregates pays contractors, against phase sign-off |
| Large deposits upfront | Master Builders advice is to be wary of anyone demanding full payment upfront ([Private Property](https://www.privateproperty.co.za/advice/lifestyle/articles/tips-for-finding-a-good-honest-contractor/3279)) | No customer deposit to a contractor; funds sit with the platform |
| Weak recourse on renovations | The NHBRC covers new homes, not renovations; recourse is a Master Builders member or the Consumer Protection Act ([The Citizen](https://citizen.co.za/business/personal-finance/protect-yourself-building-nightmares/amp)) | Recognised contract forms and a documented project file |
| Unclear contracts | Master Builders sell standard contracts that protect both parties ([The Citizen](https://citizen.co.za/business/personal-finance/protect-yourself-building-nightmares/amp)) | JBCC, GCC, NEC or FIDIC as fits the size |
| Subcontractor payment delays | Main contractors often delay or default on paying subcontractors ([Sowetan, 2019](https://www.sowetanlive.co.za/amp/opinion/columnists/2019-11-18-paving-contractor-hits-bumpy-ride/)) | Supplier and contractor payments within 24 hours of funds, two-person approval |

Complaint counts are old (813 complaints to the NHBRC in 2016/17, [Fin24](https://www.fin24.com/Money/Home/beware-of-cowboy-builders-20170512)) and should not appear on slides as current statistics.

**What the prototype should do.** Keep the case-study slide as a placeholder and add a console form to record real project results (cost, time, defects, customer quote) with a consent flag.

## Sources

All pages below were returned by search on 15 December 2026; snippets were read, not full documents, so check figures before quoting them externally.

- [Bargaining council wage schedule](https://www.acts.co.za/labour/r6498_18__minimum_basic_wages)
- [WageIndicator: civil engineering minimum wage](https://wageindicator.org/en-za/work-in-south-africa/minimum-wage/6228-civil-engineering-sector)
- [WageIndicator: building construction labourers](https://wageindicator.org/en-za/work-in-south-africa/role-and-pay/south-africa-building-construction-labourers)
- [Stats SA building statistics 2025](https://www.statssa.gov.za/publications/P50413/P504132025.pdf)
- [Stats SA construction material price index](https://www.statssa.gov.za/publications/P01511/P01511September2026.pdf)
- [Trading Economics: South Africa building permits](https://tradingeconomics.com/south-africa/building-permits/news/576867)
- [Business Day: Cashbuild outlook](https://www.businessday.co.za/companies/2026-10-26-cashbuild-expects-tough-trading-conditions-to-persist-into-2027/)
- [Business Report: Cashbuild interim results](https://iol.co.za/business-report/companies/2026-03-04-cashbuild-reports-21-increase-in-interim-dividend-amid-challenging-trading-conditions/)
- [Float courier survey](https://www.float.co.za/?p=5273), [Pargo](https://pargo.co.za/?p=1624), [Fastway](https://www.fastway.co.za/pretoria/services-and-prices), [DSV](https://www.dsv.com/en-za/our-solutions/modes-of-transport/local-courier), [Bob Go](https://www.bobgo.co.za/post/introducing-our-bob-go-delivery-partners)
- [Vuk'uzenzele on rogue builders](https://www.vukuzenzele.gov.za/how-protect-your-home-investment-rogue-builders), [The Citizen](https://citizen.co.za/business/personal-finance/protect-yourself-building-nightmares/amp), [Private Property](https://www.privateproperty.co.za/advice/lifestyle/articles/tips-for-finding-a-good-honest-contractor/3279), [Sowetan](https://www.sowetanlive.co.za/amp/opinion/columnists/2019-11-18-paving-contractor-hits-bumpy-ride/), [Fin24](https://www.fin24.com/Money/Home/beware-of-cowboy-builders-20170512)
