# Cost Register Tool – master data and mapping

Exported 2026-12-18 from the tool's built-in lists. Same content as `Cost_Register_master_data.xlsx`. SAP names and codes only – no project data.

## How a CJI3 line gets its bucket

1. **Document type first** – SC (subcontract), WA (goods issue), AF (depreciation), RV (billing), ZY (accrual reversal, takes the bucket of the line it reverses); UE / ZB / MD / HT are opening balances and keep their bucket.
2. **Then the GL name** – the list in *Bucket rules*, first match wins.
3. **Then the WBS** – payroll GLs (Salaries, Wages, Bonus) on a WBS ending `.IN-02-1` go to G&A › Other labour / payroll.
4. A line with a **material number** is Material; Spare Parts and Main / Consumable material **without** a material number are Other direct cost.
5. Equipment, Fleet and House rent hold internal-order settlements only; a line there without an internal order goes to G&A.
6. Nothing fits → Unclassified.

CJI3 is the single source of truth; the difference to CJI3 must be 0.

## Document types

The 54 SAP document types (SAP master list) and how the tool uses them.

| Type | SAP description | Used by the tool as | Bucket the tool gives it |
|---|---|---|---|
| AA | Asset Posting |  |  |
| AB | Journal Entry |  |  |
| AD | Accruals/Deferrals |  |  |
| AF | Depreciation Pstngs | depreciation | Asset depreciation |
| AP | Periodic asset post |  |  |
| CC | Sec. Cost CrossComp. |  |  |
| CL | CL/OP FY Postings |  |  |
| CO | Secondary Cost |  |  |
| DA | Customer document |  |  |
| DG | Customer credit memo |  |  |
| DR | Customer invoice |  |  |
| DV | Customer interests |  |  |
| DZ | Customer Payment |  |  |
| HR | HR Payroll Posting |  |  |
| HT | Historical data | opening balance | keeps its bucket · Opening column |
| KA | Vendor Document |  |  |
| KG | Vendor Credit Memo |  |  |
| KR | Vendor Invoice |  |  |
| KZ | Vendor payment |  |  |
| M3 | P&L Lock |  |  |
| M4 | P&L Close |  |  |
| M5 | P&L Transformation |  |  |
| M9 | Reversal |  |  |
| MD | Data Load | opening balance | keeps its bucket · Opening column |
| ML | ML Settlement |  |  |
| PR | Price Change |  |  |
| RA | Sub.Cred.Memo Stlmt |  |  |
| RB | Reserve for Bad Debt |  |  |
| RE | Invoice - Gross |  |  |
| RV | Billing doc.transfer | client invoice | a positive amount → Revenue › Client deductions |
| SA | G/L Account Document |  |  |
| SB | G/L Account Posting |  |  |
| SC | Transfer P&L to B/S | subcontractor invoice | Subcontractor (deductions: Subcontractor deductions) |
| SE | Inventory Postings |  |  |
| SK | Cash Document |  |  |
| SU | Intercomp./Clearing |  |  |
| UE | Data Transfer | opening balance | keeps its bucket · Opening column |
| WA | Goods Issue | goods issue | Material |
| WE | Goods Receipt |  |  |
| WH | Withholding Tax Doc |  |  |
| WI | Inventory Document |  |  |
| WL | Goods Issue/Delivery |  |  |
| WP | Warranty Credit |  |  |
| WR | Warranty Debit |  |  |
| Z1 | Settlement Document |  |  |
| ZB | Opening Balance DT | opening balance | keeps its bucket · Opening column |
| ZF | FC Valuation |  |  |
| ZO | Asset Legacy Upload |  |  |
| ZP | Payment Posting |  |  |
| ZR | Bank reconciliation |  |  |
| ZS | Payment by Check |  |  |
| ZV | Payment Clearing |  |  |
| ZY | Reversal Document | accrual reversal | the bucket of the line it reverses |
| ZZ | Billing doc.transfer |  |  |

## Bucket rules

In order – the first rule that fits a line decides its bucket.

| Order | Bucket | G&A group | A line goes there when… (first match wins) |
|---|---|---|---|
| 1 | Revenue |  | GL number starts with 4 |
| 2 | Revenue | client deductions | GL number starts with 30402 Client-Deductions, Liquid Damage LDFD, Poor workmanship, Utilites, penalty · or GL name starts with Client-Deduction · or Document type is RV with a positive amount (GL not starting with 4) |
| 3 | Subcontractor deductions |  | Document type is SC and GL name is Other Deduction, Main Material |
| 4 | Subcontractor |  | Document type is SC (subcontract) – any GL not listed in # 3 |
| 5 | Subcontractor deductions |  | GL name is Other Deduction |
| 6 | Material |  | Document type is WA (goods issue) |
| 7 | Asset depreciation |  | Document type is AF · or GL name starts with DC- |
| 8 | Equipment / fuel |  | GL name is Inhouse Charge EQ, Inhouse Charge Fuel |
| 9 | Fleet / transportation |  | GL name is Inhouse Charge Fleet |
| 10 | House rent |  | GL name is Housing Rent, Housing expenses, Housing Commission, HO-Housing Rent |
| 11 | Labor |  | GL name is Casual Labour |
| 12 | Subcontractor |  | GL name is Subcontractor Cost, Equip Rent - Outside |
| 13 | Material |  | The line has a material number (any document type) |
| 14 | Equipment / fuel |  | GL name is Fuel, Diesel, Oil and Lubricant, Other Equip Exp., Maintenace & repairs, Insurance For Equip |
| 15 | Other direct cost |  | GL name is Spare Parts – and the line has no material number |
| 16 | Fleet / transportation |  | GL name is Transp & Car Allow, Transp.of Material |
| 17 | Other direct cost |  | GL name is Main Material, Consumables Material, Material Damages – and the line has no material number |
| 18 | G&A | Other labour / payroll | GL name is Outside Hire manp. · or GL name is Salaries, Wages, Bonus and the WBS ends with .IN-02-1 |
| 19 | G&A | Staff payroll | GL name is Salaries, Wages, Bonus |
| 20 | G&A | Social insurance and levy | GL name is Contra insurance exp, Manpower cost, General Expenses |
| 21 | G&A | Finance charges | GL name is LG Comm charges, Debit interes, Debit interest, Bank Charges, Bank Charges&comm. · or GL name starts with Debit inter |
| 22 | G&A | CAR insurance | GL name is Insurance Charges |
| 23 | G&A | Taxes and government fees | GL name is Stamp Taxes, Governmental Charges |
| 24 | G&A | Site running costs | GL name is Meals Night Staff, Miscel. allowances, Buffet & hosp allow, Buffet & Cleaning, Consultant fees, Consultant Fees, Tech Consul & Insp, Utilities Wat & Elec, Location service, Location treatment, Donations, Stationary &supplies, Others, Other Expenses, Miscel consultancy, Miscel. consultancy, Cash consultancy, Security expenses, Utilities, Advertising |
| 25 | G&A | Equipment, fleet, housing – not an order | A line the rules put in Equipment, Fleet or House rent – and it has no internal order (not an order settlement) |
| 26 | Unclassified |  | None of the conditions above |

## GL list

The 260 cost and revenue GLs of the chart of accounts, with the bucket the built-in rules give each GL by itself and its indirect cost element.

| GL | Account group | Group name | Short text (as CJI3) | Long text | Status | Bucket (built-in rule) | G&A group | Indirect cost element | Cost element name |
|---|---|---|---|---|---|---|---|---|---|
| 30101100 | 3010 | Equipment Cost | Salary driv. & mech. | Salaries for drivers & mechanics |  | (by document type / line) |  |  |  |
| 30101200 | 3010 | Equipment Cost | Spare Parts | Spare Parts |  | Other direct cost |  | SE-19 | Spare Parts & Maintenance Costs |
| 30101300 | 3010 | Equipment Cost | Oil and Lubricant | Oil and Lubricant |  | Equipment / fuel |  | SE-18 | Fuel & Oils |
| 30101310 | 3010 | Equipment Cost | Fuel | Fuel |  | Equipment / fuel |  | SE-18 | Fuel & Oils |
| 30101320 | 3010 | Equipment Cost | Diesel | Diesel |  | Equipment / fuel |  | SE-18 | Fuel & Oils |
| 30101400 | 3010 | Equipment Cost | Equip Maintenance SE | Equipmnet Maintenance Services External |  | (by document type / line) |  |  |  |
| 30101500 | 3010 | Equipment Cost | Equip Rent - Outside | Equipment Rent - Outside |  | Subcontractor |  |  |  |
| 30101600 | 3010 | Equipment Cost | Insurance For Equip | Insurance For Equipment |  | Equipment / fuel |  | SE-19 | Spare Parts & Maintenance Costs |
| 30101700 | 3010 | Equipment Cost | License- Penal Equip | License Expenses & Penalties For Equip |  | (by document type / line) |  | TR-01 | Transportation Expenses |
| 30101800 | 3010 | Equipment Cost | Other Equip Exp. | Other Equipment Related Expenses |  | Equipment / fuel |  | SE-17 | Other Equipment/ Tools & Consumables |
| 30101900 | 3010 | Equipment Cost | DC- Machine & Equip | Depr Cost - Machinery & Equip |  | Asset depreciation |  | SE-17 | Other Equipment/ Tools & Consumables |
| 30102000 | 3010 | Equipment Cost | DC- Vehicle & Motor | Depreciation Cost - Vehicle & Motor |  | Asset depreciation |  |  |  |
| 30103000 | 3010 | Equipment Cost | Inhouse Charge Fleet | In- house Charge Fleet |  | Fleet / transportation |  | TR-01 | Transportation Expenses |
| 30103100 | 3010 | Equipment Cost | Inhouse Charge EQ | In- house Charge Equipment |  | Equipment / fuel |  |  |  |
| 30103200 | 3010 | Equipment Cost | Inhouse Charge Fuel | In- house Charge Fuel |  | Equipment / fuel |  | SE-18 | Fuel & Oils |
| 30201100 | 3020 | Material Cost | Main Material | Main Material |  | Other direct cost |  |  |  |
| 30201200 | 3020 | Material Cost | Consumables Material | Consumables Material |  | Other direct cost |  |  |  |
| 30201300 | 3020 | Material Cost | Invoice Price Var. | Invoice Price Variance |  | (by document type / line) |  |  |  |
| 30201400 | 3020 | Material Cost | Transp.of Material | Transp.of Material & Other Charges |  | Fleet / transportation |  | TR-02 | Material Transportation |
| 30201500 | 3020 | Material Cost | Customs Fees | Customs Fees |  | (by document type / line) |  |  |  |
| 30201600 | 3020 | Material Cost | Clereance Fees | Clereance Fees |  | (by document type / line) |  |  |  |
| 30201700 | 3020 | Material Cost | OR Charges Shipment | Other Related Charges / Shipment |  | (by document type / line) |  |  |  |
| 30201800 | 3020 | Material Cost | Production Variance | Production Variance |  | (by document type / line) |  |  |  |
| 30201900 | 3020 | Material Cost | Material Price Var. | Material Price Variance | blocked | (by document type / line) |  |  |  |
| 30201901 | 3020 | Material Cost | Material Price Var. | Material Price Variance |  | (by document type / line) |  |  |  |
| 30202000 | 3020 | Material Cost | Material Damages | Material Damages |  | Other direct cost |  |  |  |
| 30202100 | 3020 | Material Cost | Inventor Diffrance | Inventor Diffrance |  | (by document type / line) |  |  |  |
| 30202101 | 3020 | Material Cost | Inventor Diffrance | Inventor Diffrance |  | (by document type / line) |  |  |  |
| 30301100 | 3030 | Manpower Related Cost | Salaries | Salaries |  | G&A | Staff payroll | SF-01 | Staff Salaries |
| 30301200 | 3030 | Manpower Related Cost | Wages | Wages |  | G&A | Staff payroll | SF-01 | Staff Salaries |
| 30301300 | 3030 | Manpower Related Cost | Outside Hire manp. | Outside Hire manpower |  | G&A | Other labour / payroll | SF-02 | In-Direct Labor |
| 30301400 | 3030 | Manpower Related Cost | Overtime | Overtime |  | (by document type / line) |  | SF-01 | Staff Salaries |
| 30301500 | 3030 | Manpower Related Cost | Bonus | Bonus |  | G&A | Staff payroll | SF-01 | Staff Salaries |
| 30301600 | 3030 | Manpower Related Cost | Residency Cost &PF | Residency Cost & Permits Fees |  | (by document type / line) |  |  |  |
| 30301700 | 3030 | Manpower Related Cost | Medical Insurance | Medical Insurance |  | (by document type / line) |  |  |  |
| 30301800 | 3030 | Manpower Related Cost | Accommodation- Hotel | Accommodation & Hotel |  | (by document type / line) |  |  |  |
| 30301900 | 3030 | Manpower Related Cost | Air Ticket | Air Ticket |  | (by document type / line) |  |  |  |
| 30302000 | 3030 | Manpower Related Cost | Business TravelAllow | Business Travel Allowance |  | (by document type / line) |  |  |  |
| 30302100 | 3030 | Manpower Related Cost | Indemnity | Indemnity |  | (by document type / line) |  |  |  |
| 30302200 | 3030 | Manpower Related Cost | Leave | Leave |  | (by document type / line) |  |  |  |
| 30302300 | 3030 | Manpower Related Cost | Moral Advantages | Moral Advantages |  | (by document type / line) |  |  |  |
| 30302400 | 3030 | Manpower Related Cost | Education Allowance | Education Allowance |  | (by document type / line) |  |  |  |
| 30302500 | 3030 | Manpower Related Cost | Transp & Car Allow | Transportation and Car Allowance |  | Fleet / transportation |  | TR-01 | Transportation Expenses |
| 30302600 | 3030 | Manpower Related Cost | Housing Allow Rent | Housing Allowance / Rent |  | (by document type / line) |  |  |  |
| 30302700 | 3030 | Manpower Related Cost | Other Allowance | Other Allowance |  | (by document type / line) |  |  |  |
| 30302800 | 3030 | Manpower Related Cost | TRAINING EXPENSES | TRAINING EXPENSES |  | (by document type / line) |  |  |  |
| 30401100 | 3040 | Client cost | Normal stamp | Normal stamp |  | (by document type / line) |  |  |  |
| 30401200 | 3040 | Client cost | Extra stamp | Extra stamp |  | (by document type / line) |  |  |  |
| 30401300 | 3040 | Client cost | Apps Syndicate | Apps Syndicate |  | (by document type / line) |  |  |  |
| 30401400 | 3040 | Client cost | Art Desig. Syndicate | Art Designers Syndicate |  | (by document type / line) |  |  |  |
| 30401500 | 3040 | Client cost | Engineering prof. | Engineering professions |  | (by document type / line) |  |  |  |
| 30401600 | 3040 | Client cost | Long live Egypt | Long live Egypt |  | (by document type / line) |  |  |  |
| 30401700 | 3040 | Client cost | Con & Building Union | Construction and Building Union |  | (by document type / line) |  |  |  |
| 30401800 | 3040 | Client cost | Stamp contract | Stamp contract |  | (by document type / line) |  |  |  |
| 30401900 | 3040 | Client cost | Crew Transp. | Administartion Crew Transportation |  | (by document type / line) |  |  |  |
| 30402000 | 3040 | Client cost | Client-Deductions | Client-Deductions |  | Revenue › Client deductions | client deductions |  |  |
| 30402100 | 3040 | Client cost | Liquid Damage LDFD | liquidated damages for delay |  | Revenue › Client deductions | client deductions |  |  |
| 30402200 | 3040 | Client cost | Poor workmanship | Poor workmanship |  | Revenue › Client deductions | client deductions |  |  |
| 30402300 | 3040 | Client cost | Utilites | Utilites |  | Revenue › Client deductions | client deductions |  |  |
| 30402400 | 3040 | Client cost | penalty | penalty |  | Revenue › Client deductions | client deductions |  |  |
| 30501100 | 3050 | Subcontractor Cost | Subcontractor Cost | Subcontractor Cost |  | Subcontractor |  |  |  |
| 30501200 | 3050 | Subcontractor Cost | Other Deduction | Other Deduction |  | Subcontractor deductions |  |  |  |
| 30501300 | 3050 | Subcontractor Cost | Casual Labour | Casual Labour |  | Labor |  |  |  |
| 30601100 | 3060 | Site / office Related cost | Mobilization cost | Mobilization cost |  | (by document type / line) |  |  |  |
| 30601200 | 3060 | Site / office Related cost | Stationary &supplies | Stationary and other office Supplies |  | G&A | Site running costs | SP-16 | Office Consumables & Stationary (Inc. Computers Consumables) |
| 30601300 | 3060 | Site / office Related cost | Maintenace & repairs | Maintenace and repairs |  | Equipment / fuel |  | SE-19 | Spare Parts & Maintenance Costs |
| 30601400 | 3060 | Site / office Related cost | Tele. & Inter. Exp | Telephone & Internet Expenses |  | (by document type / line) |  | SP-19 | Monthly Consumption (Water, Power, Telephone, Internet, etc..) |
| 30601500 | 3060 | Site / office Related cost | DC- Building & Cons | Depr Cost - Building & Construction |  | Asset depreciation |  |  |  |
| 30601600 | 3060 | Site / office Related cost | DC- Furn & Fixt | Depreciation Cost- Furniture & Fixture |  | Asset depreciation |  | SP-09 | Offices Furniture (Inc. Air Conditions) -DEP |
| 30601700 | 3060 | Site / office Related cost | DC- Tools | Depreciation Cost - Tools |  | Asset depreciation |  |  |  |
| 30601800 | 3060 | Site / office Related cost | DC- Intangible Asset | Depreciation Cost - Intangible Assets |  | Asset depreciation |  |  |  |
| 30601900 | 3060 | Site / office Related cost | DC- Scaffolding | Depreciation Cost - Scaffolding |  | Asset depreciation |  | SE-13 | Light Scaffolding |
| 30602000 | 3060 | Site / office Related cost | DC- IT Equip & Comm | Depr Cost - IT Equip & Comm. devices |  | Asset depreciation |  | SP-15 | IT Expense (Laptops-Maintenance-Etc) |
| 30602100 | 3060 | Site / office Related cost | DC- Acs & Elec | Depr Cost - Acs & Elec Appliances |  | Asset depreciation |  | SP-09 | Offices Furniture (Inc. Air Conditions) -DEP |
| 30602200 | 3060 | Site / office Related cost | DC- Small equipment | Depreciation Cost - Small equipment |  | Asset depreciation |  | SE-17 | Other Equipment/ Tools & Consumables |
| 30602300 | 3060 | Site / office Related cost | DC- Woods | Depreciation Cost - Woods |  | Asset depreciation |  | SE-16 | FW/Steel workshop Equipment's |
| 30602400 | 3060 | Site / office Related cost | DC- Caravans & cont | Depr Cost - Caravans and containers |  | Asset depreciation |  | SP-02 | Staff / Labor Accomodation |
| 30602500 | 3060 | Site / office Related cost | DC- Generators | Depreciation Cost - Generators |  | Asset depreciation |  | SE-17 | Other Equipment/ Tools & Consumables |
| 30602600 | 3060 | Site / office Related cost | DC- Heavy equipment | Depreciation Cost - Heavy equipment |  | Asset depreciation |  | SE-17 | Other Equipment/ Tools & Consumables |
| 30602700 | 3060 | Site / office Related cost | Scaffolding RC | Scaffolding Renting Cost |  | (by document type / line) |  |  |  |
| 30602800 | 3060 | Site / office Related cost | Utilities Wat & Elec | Utilities - Water & Electricity |  | G&A | Site running costs | SP-19 | Monthly Consumption (Water, Power, Telephone, Internet, etc..) |
| 30602900 | 3060 | Site / office Related cost | Site Sewage Expenses | Site Sewage Expenses |  | (by document type / line) |  |  |  |
| 30603000 | 3060 | Site / office Related cost | Site Water Expenses | Site Water Expenses |  | (by document type / line) |  |  |  |
| 30603100 | 3060 | Site / office Related cost | Site Scap Removal | Site Scap Removal Expenses |  | (by document type / line) |  |  |  |
| 30603200 | 3060 | Site / office Related cost | Courier | Courier |  | (by document type / line) |  |  |  |
| 30603300 | 3060 | Site / office Related cost | Advertising | Advertising |  | G&A | Site running costs | SP-14 | Project Sign Boards/Temporary Fences / Marketing |
| 30603400 | 3060 | Site / office Related cost | Municipality | Municipality |  | (by document type / line) |  |  |  |
| 30603500 | 3060 | Site / office Related cost | Buffet & Cleaning | Buffet And Cleaning Expenses |  | G&A | Site running costs | SP-17 | Hospitality & Walfare |
| 30603600 | 3060 | Site / office Related cost | Tech Consul & Insp | Technical Consultant & Inspection |  | G&A | Site running costs | SS-01 | Design fees / Shop Drawings / Consultancy |
| 30603700 | 3060 | Site / office Related cost | Office Rent | Office Rent |  | (by document type / line) |  |  |  |
| 30603800 | 3060 | Site / office Related cost | Land Rent & Comm | Rent Of Lands & Commissions |  | (by document type / line) |  |  |  |
| 30603900 | 3060 | Site / office Related cost | Penalty From Client | Penalty From Client |  | (by document type / line) |  |  |  |
| 30604000 | 3060 | Site / office Related cost | Fines | Fines |  | (by document type / line) |  |  |  |
| 30604100 | 3060 | Site / office Related cost | Enter Client& Consul | Entertainment For Clients And Consultant |  | (by document type / line) |  |  |  |
| 30604200 | 3060 | Site / office Related cost | Insurance Charges | Insurance Charges |  | G&A | CAR insurance | Sponsorship | Sponsorship |
| 30604300 | 3060 | Site / office Related cost | General Expenses | General Expenses |  | G&A | Social insurance and levy | SP-28 | Tips & Other Expenses |
| 30604400 | 3060 | Site / office Related cost | Other Expenses | Other Expenses |  | G&A | Site running costs | SP-15 | IT Expense (Laptops-Maintenance-Etc) |
| 30604500 | 3060 | Site / office Related cost | Housing expenses | Housing expenses |  | House rent |  | SP-02 | Staff / Labor Accomodation |
| 30604600 | 3060 | Site / office Related cost | Forgiveness | Forgiveness |  | (by document type / line) |  |  |  |
| 30604700 | 3060 | Site / office Related cost | treasury Canteen | Canteen in the treasury |  | (by document type / line) |  |  |  |
| 30604800 | 3060 | Site / office Related cost | Meals Night Staff | Meals Nightlife Staff |  | G&A | Site running costs | SP-17 | Hospitality & Walfare |
| 30604900 | 3060 | Site / office Related cost | car rent expence | car rent expence |  | (by document type / line) |  |  |  |
| 30605000 | 3060 | Site / office Related cost | Salary allowances | Salary allowances |  | (by document type / line) |  |  |  |
| 30605100 | 3060 | Site / office Related cost | Miscel. allowances | Miscellaneous allowances |  | G&A | Site running costs | SP-28 | Tips & Other Expenses |
| 30605200 | 3060 | Site / office Related cost | Buffet & hosp allow | Buffet and hospitality allowances |  | G&A | Site running costs | SP-17 | Hospitality & Walfare |
| 30605300 | 3060 | Site / office Related cost | Consultant fees | Consultant fees and hospitality |  | G&A | Site running costs | CO-01 | Client & Engineer Expenses |
| 30605400 | 3060 | Site / office Related cost | Cash consultancy | Cash consultancy |  | G&A | Site running costs | SS-01 | Design fees / Shop Drawings / Consultancy |
| 30605500 | 3060 | Site / office Related cost | Miscel consultancy | Miscellaneous consultancy |  | G&A | Site running costs | SS-01 | Design fees / Shop Drawings / Consultancy |
| 30605600 | 3060 | Site / office Related cost | Location treatment | Location treatment |  | G&A | Site running costs | SP-18 | Medical Expenses -First Aid |
| 30605700 | 3060 | Site / office Related cost | Donations | Donations & Charitable contributions |  | G&A | Site running costs | SP-28 | Tips & Other Expenses |
| 30605800 | 3060 | Site / office Related cost | Location service | Location service |  | G&A | Site running costs | SE-12 | Surveying Equipment |
| 30605900 | 3060 | Site / office Related cost | Security expenses | Security expenses |  | G&A | Site running costs | SF-03 | Arab Fees & Site Guarding |
| 30606000 | 3060 | Site / office Related cost | Housing Rent | Housing Rent |  | House rent |  | SP-02 | Staff / Labor Accomodation |
| 30606100 | 3060 | Site / office Related cost | Housing Commission | Housing Commission |  | House rent |  | SP-02 | Staff / Labor Accomodation |
| 30606200 | 3060 | Site / office Related cost | Manpower cost | Manpower cost |  | G&A | Social insurance and levy | Sponsorship | Sponsorship |
| 30701100 | 3070 | Finance Cost | LG Comm charges | LG Commission charges |  | G&A | Finance charges | Sponsorship | Sponsorship |
| 30701200 | 3070 | Finance Cost | Bank Charges | Bank Charges and commissions |  | G&A | Finance charges |  |  |
| 30701300 | 3070 | Finance Cost | Debit interes | Debit  interest |  | G&A | Finance charges |  |  |
| 30701400 | 3070 | Finance Cost | Gain-Loss ex rate | Gain / Loss for Foreign exchange rate |  | (by document type / line) |  |  |  |
| 30701500 | 3070 | Finance Cost | Upfront Finance Fees | Upfront Finance Fees |  | (by document type / line) |  |  |  |
| 30701600 | 3070 | Finance Cost | L/C's Comm & Charges | L/C's Commissions & Charges |  | (by document type / line) |  |  |  |
| 30801100 | 3080 | Provisions Cost | Prov- Corporate Tax | Provisions of Corporate Tax |  | (by document type / line) |  |  |  |
| 30801200 | 3080 | Provisions Cost | Prov- Expected Cost | Provisions of Expected Cost |  | (by document type / line) |  |  |  |
| 30801300 | 3080 | Provisions Cost | Prov- Contingency | Provisions of Contingency |  | (by document type / line) |  |  |  |
| 30801400 | 3080 | Provisions Cost | Legal Provision | Legal Provision |  | (by document type / line) |  |  |  |
| 30801500 | 3080 | Provisions Cost | Provision Deadstock | Provision Dead stock- Non-moving Items |  | (by document type / line) |  |  |  |
| 30801600 | 3080 | Provisions Cost | Prov- Doubt Debts | Provision for Bad & Doubtful Debts |  | (by document type / line) |  |  |  |
| 30901100 | 3090 | Cost Related to Tender | Tender Doc Expenses | Tender Documents Expenses |  | (by document type / line) |  |  |  |
| 30901200 | 3090 | Cost Related to Tender | Tender Bond Comm | Tender Bond Commission fees |  | (by document type / line) |  |  |  |
| 30901300 | 3090 | Cost Related to Tender | Prequalification fee | Prequalification fees to Gov. Entities |  | (by document type / line) |  |  |  |
| 30901400 | 3090 | Cost Related to Tender | Certified Fees | Subscriptions & Certified Fees |  | (by document type / line) |  |  |  |
| 30901500 | 3090 | Cost Related to Tender | Iso Fees | Iso Fees |  | (by document type / line) |  |  |  |
| 31001100 | 3100 | Cost Related to external Offic | Legal Fees | Legal Fees |  | (by document type / line) |  |  |  |
| 31001200 | 3100 | Cost Related to external Offic | Financial Audit Fees | Financial Auditors Fees |  | (by document type / line) |  | Sponsorship | Sponsorship |
| 31001300 | 3100 | Cost Related to external Offic | Tax Consultancy Fees | Tax Consultancy Fees |  | (by document type / line) |  |  |  |
| 31001400 | 3100 | Cost Related to external Offic | Consultant Fees | Consultant Fees |  | G&A | Site running costs |  |  |
| 31001500 | 3100 | Cost Related to external Offic | Governmental Charges | Governmental Charges |  | G&A | Taxes and government fees | Sponsorship | Sponsorship |
| 31001600 | 3100 | Cost Related to external Offic | Others | Others |  | G&A | Site running costs | SP-28 | Tips & Other Expenses |
| 31101100 | 3110 | Others | OverheadCont Holding | Overhead Contribution - Mother Company |  | (by document type / line) |  |  |  |
| 31101200 | 3110 | Others | OverheadCont MOffice | Overhead Contribution - Main Office |  | (by document type / line) |  |  |  |
| 31101300 | 3110 | Others | Cost WIP | Cost Work in Progress |  | (by document type / line) |  |  |  |
| 31101400 | 3110 | Others | Project Cosul Fees | Project Cosultation Fees |  | (by document type / line) |  |  |  |
| 31201100 | 3120 | Social insurance expenses | Social insurance exp | social  insurance expenses |  | (by document type / line) |  |  |  |
| 31201200 | 3120 | Social insurance expenses | Contra insurance exp | Contractors' insurance expenses |  | G&A | Social insurance and levy | Sponsorship | Sponsorship |
| 31301100 | 3130 | Taxes cost | income tax | income tax |  | (by document type / line) |  |  |  |
| 31301200 | 3130 | Taxes cost | Solidarity contr exp | Solidarity contribution expense |  | (by document type / line) |  |  |  |
| 31301300 | 3130 | Taxes cost | Unrecoverable tax | Unrecoverable tax |  | (by document type / line) |  |  |  |
| 31301400 | 3130 | Taxes cost | Unrecoverable VAT | Unrecoverable VAT |  | (by document type / line) |  |  |  |
| 31301500 | 3130 | Taxes cost | Tax Insp. Diff | Tax Inspection Difference |  | (by document type / line) |  |  |  |
| 31301600 | 3130 | Taxes cost | Miscellaneous Taxes | Miscellaneous Tax Expenses |  | (by document type / line) |  |  |  |
| 31301700 | 3130 | Taxes cost | Employment Gain Tax | Employment Gain Taxes |  | (by document type / line) |  |  |  |
| 31301800 | 3130 | Taxes cost | Stamp Taxes | Stamp Taxes |  | G&A | Taxes and government fees | Sponsorship | Sponsorship |
| 31301900 | 3130 | Taxes cost | Real estate taxes | Real estate taxes |  | (by document type / line) |  |  |  |
| 31302000 | 3130 | Taxes cost | Distribution Taxes | Distribution Taxes |  | (by document type / line) |  |  |  |
| 31302100 | 3130 | Taxes cost | Tax Diff. PY | Tax differences from previous years |  | (by document type / line) |  |  |  |
| 32000001 | 3200 | Head Office Cost | Repair& Spare Parts | Repair And Spare Parts |  | (by document type / line) |  |  |  |
| 32000002 | 3200 | Head Office Cost | Oil and Lubricant | Oil and Lubricant |  | Equipment / fuel |  |  |  |
| 32000003 | 3200 | Head Office Cost | Fuel | Fuel |  | Equipment / fuel |  | SE-18 | Fuel & Oils |
| 32000004 | 3200 | Head Office Cost | Diesel | Diesel |  | Equipment / fuel |  |  |  |
| 32000005 | 3200 | Head Office Cost | Equip.Main. EX Serv | Equipmnet Maintenance Services External |  | (by document type / line) |  |  |  |
| 32000006 | 3200 | Head Office Cost | Equipment Insurance | Insurance For Equipment |  | (by document type / line) |  | TR-01 | Transportation Expenses |
| 32000007 | 3200 | Head Office Cost | License Exp& Penalty | License Expenses & Penalties For Equip |  | (by document type / line) |  |  |  |
| 32000008 | 3200 | Head Office Cost | Equip Other Exp. | Other Equipment Related Expenses |  | (by document type / line) |  | SE-17 | Other Equipment/ Tools & Consumables |
| 32000009 | 3200 | Head Office Cost | Material Trans. | Material Transportation & Other Charges |  | (by document type / line) |  |  |  |
| 32000010 | 3200 | Head Office Cost | Customs Fees | Customs Fees |  | (by document type / line) |  |  |  |
| 32000011 | 3200 | Head Office Cost | Clereance Fees | Clereance Fees |  | (by document type / line) |  |  |  |
| 32000012 | 3200 | Head Office Cost | Shipment Other Charg | Other Related Charges / Shipment |  | (by document type / line) |  |  |  |
| 32000013 | 3200 | Head Office Cost | Salaries | Salaries |  | G&A | Staff payroll |  |  |
| 32000014 | 3200 | Head Office Cost | Wages | Wages |  | G&A | Staff payroll |  |  |
| 32000015 | 3200 | Head Office Cost | Outside Hire manp. | Outside Hire manpower |  | G&A | Other labour / payroll |  |  |
| 32000016 | 3200 | Head Office Cost | Overtime | Overtime |  | (by document type / line) |  |  |  |
| 32000017 | 3200 | Head Office Cost | Bonus | Bonus |  | G&A | Staff payroll |  |  |
| 32000018 | 3200 | Head Office Cost | RC & Permits Fees | Residency Cost & Permits Fees |  | (by document type / line) |  |  |  |
| 32000019 | 3200 | Head Office Cost | Medical Insurance | Medical Insurance |  | (by document type / line) |  | Sponsorship | Sponsorship |
| 32000020 | 3200 | Head Office Cost | Accommodation&Hotel | Accommodation & Hotel |  | (by document type / line) |  |  |  |
| 32000021 | 3200 | Head Office Cost | Air Ticket | Air Ticket |  | (by document type / line) |  |  |  |
| 32000022 | 3200 | Head Office Cost | Travel Allowance | Business Travel Allowance |  | (by document type / line) |  |  |  |
| 32000023 | 3200 | Head Office Cost | Indemnity | Indemnity |  | (by document type / line) |  |  |  |
| 32000024 | 3200 | Head Office Cost | Leave | Leave |  | (by document type / line) |  |  |  |
| 32000025 | 3200 | Head Office Cost | Moral Advantages | Moral Advantages |  | (by document type / line) |  |  |  |
| 32000026 | 3200 | Head Office Cost | Education Allowance | Education Allowance |  | (by document type / line) |  |  |  |
| 32000027 | 3200 | Head Office Cost | Trans.&Car Allowance | Transportation and Car Allowance |  | (by document type / line) |  |  |  |
| 32000028 | 3200 | Head Office Cost | Housing Allow.&Rent | Housing Allowance / Rent |  | (by document type / line) |  |  |  |
| 32000029 | 3200 | Head Office Cost | Other Allowance | Other Allowance |  | (by document type / line) |  |  |  |
| 32000030 | 3200 | Head Office Cost | Gas allowance | Gas allowance |  | (by document type / line) |  |  |  |
| 32000031 | 3200 | Head Office Cost | TRAINING EXPENSES | TRAINING EXPENSES |  | (by document type / line) |  |  |  |
| 32000032 | 3200 | Head Office Cost | Mobilization cost | Mobilization cost |  | (by document type / line) |  |  |  |
| 32000033 | 3200 | Head Office Cost | Stat.&office Supply | Stationary and other office Supplies |  | (by document type / line) |  |  |  |
| 32000034 | 3200 | Head Office Cost | Maintenace&repairs | Maintenace and repairs |  | (by document type / line) |  |  |  |
| 32000035 | 3200 | Head Office Cost | Teleph.&Internet Exp | Telephone & Internet Expenses |  | (by document type / line) |  |  |  |
| 32000036 | 3200 | Head Office Cost | DC-Machinery & Equip | Depreciation Cost - Machinery & Equip |  | Asset depreciation |  |  |  |
| 32000037 | 3200 | Head Office Cost | DC-Vehicle & Motor | Depreciation Cost - Vehicle & Motor |  | Asset depreciation |  |  |  |
| 32000038 | 3200 | Head Office Cost | DC- Building & Cons. | Depreciation Cost-Building &Construction |  | Asset depreciation |  |  |  |
| 32000039 | 3200 | Head Office Cost | DC-Furn. & Fixture | Depreciation Cost- Furniture & Fixture |  | Asset depreciation |  | SP-09 | Offices Furniture (Inc. Air Conditions) -DEP |
| 32000040 | 3200 | Head Office Cost | DC -Tools | Depreciation Cost - Tools |  | (by document type / line) |  |  |  |
| 32000041 | 3200 | Head Office Cost | DC-Intangible Assets | Depreciation Cost - Intangible Assets |  | Asset depreciation |  |  |  |
| 32000042 | 3200 | Head Office Cost | DC-Scaffolding | Depreciation Cost - Scaffolding |  | Asset depreciation |  |  |  |
| 32000043 | 3200 | Head Office Cost | Water & Electricity | Utilities - Water & Electricity |  | (by document type / line) |  |  |  |
| 32000044 | 3200 | Head Office Cost | Courier | Courier |  | (by document type / line) |  |  |  |
| 32000045 | 3200 | Head Office Cost | Advertising | Advertising |  | G&A | Site running costs | SP-14 | Project Sign Boards/Temporary Fences / Marketing |
| 32000046 | 3200 | Head Office Cost | Municipality | Municipality |  | (by document type / line) |  |  |  |
| 32000047 | 3200 | Head Office Cost | Buffet&Cleaning Exp. | Buffet And Cleaning Expenses |  | (by document type / line) |  |  |  |
| 32000048 | 3200 | Head Office Cost | Technical Cons&Insp | Technical Consultant & Inspection |  | (by document type / line) |  | SP-15 | IT Expense (Laptops-Maintenance-Etc) |
| 32000049 | 3200 | Head Office Cost | Office Rent | Office Rent |  | (by document type / line) |  |  |  |
| 32000050 | 3200 | Head Office Cost | Lands Rent&Com. | Rent Of Lands & Commissions |  | (by document type / line) |  |  |  |
| 32000051 | 3200 | Head Office Cost | Fines | Fines |  | (by document type / line) |  |  |  |
| 32000052 | 3200 | Head Office Cost | Enter. Clients&Cons. | Entertainment For Clients And Consultant |  | (by document type / line) |  |  |  |
| 32000053 | 3200 | Head Office Cost | Insurance Charges | Insurance Charges |  | G&A | CAR insurance |  |  |
| 32000054 | 3200 | Head Office Cost | General Expenses | General Expenses |  | G&A | Social insurance and levy |  |  |
| 32000055 | 3200 | Head Office Cost | Other Expenses | Other Expenses |  | G&A | Site running costs | SP-28 | Tips & Other Expenses |
| 32000056 | 3200 | Head Office Cost | IT Equip&Telec. Dev. | IT Equipement & Telecommuncation Devices |  | (by document type / line) |  | SP-15 | IT Expense (Laptops-Maintenance-Etc) |
| 32000057 | 3200 | Head Office Cost | ACs & Computers | ACs & Computers |  | (by document type / line) |  | SP-15 | IT Expense (Laptops-Maintenance-Etc) |
| 32000058 | 3200 | Head Office Cost | Small Equipments | Small Equipments |  | (by document type / line) |  |  |  |
| 32000059 | 3200 | Head Office Cost | Wood | Wood |  | (by document type / line) |  |  |  |
| 32000060 | 3200 | Head Office Cost | Caravans&containers | Caravans&containers |  | (by document type / line) |  |  |  |
| 32000061 | 3200 | Head Office Cost | Generators | Generators |  | (by document type / line) |  |  |  |
| 32000062 | 3200 | Head Office Cost | Heavy Equipment | Heavy Equipment |  | (by document type / line) |  |  |  |
| 32000063 | 3200 | Head Office Cost | Housing Expenses | Housing Expenses |  | (by document type / line) |  |  |  |
| 32000064 | 3200 | Head Office Cost | Emp. Evening meals | Emp. Evening meals |  | (by document type / line) |  |  |  |
| 32000065 | 3200 | Head Office Cost | Consultant Various | Consultant Various |  | (by document type / line) |  |  |  |
| 32000066 | 3200 | Head Office Cost | Treatment Expenses | Treatment Expenses |  | (by document type / line) |  |  |  |
| 32000067 | 3200 | Head Office Cost | Security Expenses | Security Expenses |  | (by document type / line) |  |  |  |
| 32000068 | 3200 | Head Office Cost | LG Comm. charges | LG Commission charges |  | (by document type / line) |  |  |  |
| 32000069 | 3200 | Head Office Cost | Bank Charges&comm. | Bank Charges and commissions |  | G&A | Finance charges | Sponsorship | Sponsorship |
| 32000070 | 3200 | Head Office Cost | Debit interes | Debit interest |  | G&A | Finance charges |  |  |
| 32000071 | 3200 | Head Office Cost | Gain/Loss For. rate | Gain / Loss for Foreign exchange rate |  | (by document type / line) |  |  |  |
| 32000072 | 3200 | Head Office Cost | Upfront Finance Fees | Upfront Finance Fees |  | (by document type / line) |  |  |  |
| 32000073 | 3200 | Head Office Cost | L/C's Comm&Charges | L/C's Commissions & Charges |  | (by document type / line) |  |  |  |
| 32000074 | 3200 | Head Office Cost | Tender Documents Exp | Tender Documents Expenses |  | (by document type / line) |  |  |  |
| 32000075 | 3200 | Head Office Cost | Tender Bond Com fee | Tender Bond Commission fees |  | (by document type / line) |  |  |  |
| 32000076 | 3200 | Head Office Cost | Company Prequal. Gov | Prequalification fees to Gov entities |  | (by document type / line) |  |  |  |
| 32000077 | 3200 | Head Office Cost | Subs&Certified Fees | Subscriptions & Certified Fees |  | (by document type / line) |  |  |  |
| 32000078 | 3200 | Head Office Cost | Iso Fees | Iso Fees |  | (by document type / line) |  |  |  |
| 32000079 | 3200 | Head Office Cost | Legal Fees | Legal Fees |  | (by document type / line) |  |  |  |
| 32000080 | 3200 | Head Office Cost | Fin. Auditors Fee | Financial Auditors Fees |  | (by document type / line) |  |  |  |
| 32000081 | 3200 | Head Office Cost | Tax Consultancy Fees | Tax Consultancy Fees |  | (by document type / line) |  |  |  |
| 32000082 | 3200 | Head Office Cost | Consultant Fees | Consultant Fees |  | G&A | Site running costs |  |  |
| 32000083 | 3200 | Head Office Cost | Governmental Charges | Governmental Charges |  | G&A | Taxes and government fees | Sponsorship | Sponsorship |
| 32000084 | 3200 | Head Office Cost | Others | Others |  | G&A | Site running costs | Sponsorship | Sponsorship |
| 32000085 | 3200 | Head Office Cost | Zakat & Donations | Zakat & Donations |  | (by document type / line) |  | SP-28 | Tips & Other Expenses |
| 32000086 | 3200 | Head Office Cost | Income Tax | Income Tax |  | (by document type / line) |  |  |  |
| 32000087 | 3200 | Head Office Cost | HO-Housing Rent | HO-Housing Rent |  | House rent |  |  |  |
| 32000088 | 3200 | Head Office Cost | HO-Housing Commissi | HO-Housing Commission |  | (by document type / line) |  |  |  |
| 32000089 | 3200 | Head Office Cost | Contra insurance exp | Contra insurance exp |  | G&A | Social insurance and levy |  |  |
| 32000090 | 3200 | Head Office Cost | Social insurance exp | Social insurance exp |  | (by document type / line) |  |  |  |
| 32000091 | 3200 | Head Office Cost | Tax Diff. PY | Tax Diff. PY |  | (by document type / line) |  |  |  |
| 32000092 | 3200 | Head Office Cost | LG Comm charges | LG Comm charges |  | G&A | Finance charges | Sponsorship | Sponsorship |
| 32000093 | 3200 | Head Office Cost | Cash Deficit/Surplus | Cash Deficit/Surplus |  | (by document type / line) |  |  |  |
| 32000094 | 3200 | Head Office Cost | Cust Deficit/Surplus | Custody Deficit/Surplus |  | (by document type / line) |  |  |  |
| 32000095 | 3200 | Head Office Cost | Solidarity contr exp | Solidarity contribution expense |  | (by document type / line) |  |  |  |
| 32000096 | 3200 | Head Office Cost | Financing Interest | Financing Interest |  | (by document type / line) |  |  |  |
| 40101100 | 4010 | Revenue from Operation | Op contracts Income | Operation contracts Income |  | Revenue |  |  |  |
| 40101200 | 4010 | Revenue from Operation | Prod units income | Production units income |  | Revenue |  |  |  |
| 40201100 | 4020 | Revenue from Non- Operation | Gain-Loss diff ExRat | Gain -Loss from diff in Exchange Rate |  | Revenue |  |  |  |
| 40201200 | 4020 | Revenue from Non- Operation | Gain-Loss FA sold | Gain / Loss from Fixed Assets sold |  | Revenue |  |  |  |
| 40201300 | 4020 | Revenue from Non- Operation | Gain-Loss Mat sold | Gain / Loss from Material sold |  | Revenue |  |  |  |
| 40201400 | 4020 | Revenue from Non- Operation | Gain-Loss Interest | Gain / Loss from Interest |  | Revenue |  |  |  |
| 40201500 | 4020 | Revenue from Non- Operation | Other Revenue | Other Revenue |  | Revenue |  |  |  |
| 40201600 | 4020 | Revenue from Non- Operation | Bank-Interest Certif | Bank-Interest Certifcates |  | Revenue |  |  |  |
| 40201700 | 4020 | Revenue from Non- Operation | Other Revenue-privat | Other Revenue-private project |  | Revenue |  |  |  |

## Indirect cost elements

Indirect cost elements of the company template, their head and the GLs on them.

| Head | Code | Name | GLs on it |
|---|---|---|---|
| Personnel and Manning | SF-01 | Staff Salaries | 30301100 30301200 30301500 30301400 |
| Personnel and Manning | SF-01-01 | Company Labor |  |
| Personnel and Manning | SF-02 | In-Direct Labor | 30301300 |
| Personnel and Manning | SF-03 | Arab Fees & Site Guarding | 30605900 |
| Site preliminaries | SP-01 | Moblization /De-Mob |  |
| Site preliminaries | SP-02 | Staff / Labor Accomodation | 30606000 30604500 30606100 30602400 |
| Site preliminaries | SP-03 | Temporary Roads & Leveling |  |
| Site preliminaries | SP-09 | Offices Furniture (Inc. Air Conditions) -DEP | 30601600 30602100 32000039 |
| Site preliminaries | SP-10 | Water & Wastewater Networks (Pipes, Fittings, Plumbing Tanks, etc..) |  |
| Site preliminaries | SP-11 | Power & Lighting Networks (Cables, Wires, Panel Boards, etc..) |  |
| Site preliminaries | SP-14 | Project Sign Boards/Temporary Fences / Marketing | 30603300 32000045 |
| Site preliminaries | SP-15 | IT Expense (Laptops-Maintenance-Etc) | 30602000 30604400 32000048 32000057 32000056 |
| Site preliminaries | SP-16 | Office Consumables & Stationary (Inc. Computers Consumables) | 30601200 |
| Site preliminaries | SP-17 | Hospitality & Walfare | 30603500 30605200 30604800 |
| Site preliminaries | SP-18 | Medical Expenses -First Aid | 30605600 |
| Site preliminaries | SP-20 | Safety Gear & Tools |  |
| Site preliminaries | SP-19 | Monthly Consumption (Water, Power, Telephone, Internet, etc..) | 30602800 30601400 |
| Site preliminaries | SP-28 | Tips & Other Expenses | 30605100 31001600 32000055 30604300 30605700 32000085 |
| Site preliminaries | SP-29 | Printing/Papers/Maintenances of printers /Toners/ink |  |
| Transportation | TR-01 | Transportation Expenses | 30103000 30302500 30101700 32000006 |
| Transportation | TR-02 | Material Transportation | 30201400 |
| Equipment, vehicles, tools | SE-01 | Tower Cranes /Mobile Cranes |  |
| Equipment, vehicles, tools | SE-03 | Loaders /Forklift |  |
| Equipment, vehicles, tools | SE-05 | Buckets /Bobcat |  |
| Equipment, vehicles, tools | SE-07 | Trucks /Trailer |  |
| Equipment, vehicles, tools | SE-08 | Vibrators /Welding machine /Air Compressors |  |
| Equipment, vehicles, tools | SE-11 | Generators |  |
| Equipment, vehicles, tools | SE-12 | Surveying Equipment | 30605800 |
| Equipment, vehicles, tools | SE-13 | Light Scaffolding | 30601900 |
| Equipment, vehicles, tools | SE-17 | Other Equipment/ Tools & Consumables | 30101900 30602600 30602200 30602500 30101800 32000008 |
| Equipment, vehicles, tools | SE-18 | Fuel & Oils | 30101310 30101320 30103200 30101300 32000003 |
| Equipment, vehicles, tools | SE-19 | Spare Parts & Maintenance Costs | 30101200 30601300 30101600 |
| Equipment, vehicles, tools | SE-16 | FW/Steel workshop Equipment's | 30602300 |
| Engineering / site support | SS-01 | Design fees / Shop Drawings / Consultancy | 30603600 30605500 30605400 |
| Engineering / site support | SS-02 | Laboratory |  |
| Engineering / site support | SS-03 | Geotechnical Reports / Soil Investigation / Tests |  |
| Owner / consultant | CO-01 | Client & Engineer Expenses | 30605300 |
| Owner / consultant | CO-02 | Owner / Consultant Deductions ( Overtime - Absenses .. Etc ) |  |
| Owner / consultant | CO-03 | Client Mobilization |  |
| Owner / consultant | Sponsorship | Sponsorship | 30701100 32000092 32000069 30604200 31201200 31301800 31001500 32000083 30606200 32000084 31001200 32000019 |

## Equipment by name

Inhouse Charge EQ (GL 30103100) is split into cost elements by the equipment name.

| Cost element | Name words (Inhouse Charge EQ, GL 30103100) |
|---|---|
| SE-01 | crane · ونش · كرين |
| SE-03 | loader · forklift · لودر · كلارك |
| SE-05 | bobcat · بوبكات |
| SE-07 | truck · trailer · تريلا · قلاب |
| SE-08 | compressor · vibrator · welding |
| SE-11 | generator · مولد |
| SE-17 | any other equipment |

## Buckets

Bucket order and colour.

| Order | Bucket | Colour |
|---|---|---|
| 1 | Material | #1F4E9A |
| 2 | Subcontractor | #E07B39 |
| 3 | Subcontractor deductions | #2A9D8F |
| 4 | Other direct cost | #7D8F3A |
| 5 | Labor | #7CB342 |
| 6 | Equipment / fuel | #E9B949 |
| 7 | Fleet / transportation | #C0504D |
| 8 | House rent | #8E5EA2 |
| 9 | Asset depreciation | #6D7B8D |
| 10 | G&A | #3BA3C7 |
| 11 | Revenue | #14254A |
| 12 | Unclassified | #B42318 |

## Material groups

Material group names (families M, P, SP, SM, SH, CS, OS, IT, G, SR, SC, S, SBAY).

| Code | Name |
|---|---|
| M | Materials |
| M03 | CONCRETE |
| M030201 | Steel Bars |
| M0301 | Concrete Accessories |
| M00 | General |
| M0002 | SAND |
| M000101 | Ordinary Cement |
| M0004 | Constr Repair&Streng |
| M0008 | Release&Admixtures |
| M0006 | Struct Bond & Tiling |
| M000102 | White Cement |
| M000104 | Gypsum |
| M26 | ELECTRICAL |
| M26013 | Cables AL |
| M26021 | Elec.Outlets PVC |
| M26011 | Cables CU |
| M2610 | Panel Boards |
| M2607 | Lighting Fixtures |
| M2604 | W.D (Wiring Device) |
| M26041 | LIGHTING SWITCHES |
| M2601 | Cables |
| M2608 | Earthing System |
| M2602 | Elec.Outlets |
| M04 | MASONRY |
| M0402 | Unit Masonry |
| M0401 | Masonry&Plaster Acc |
| M22 | PLUMBING |
| M22042 | HDPE Pipe - Water |
| M22011 | PVC Drainage Pipe |
| M22041 | Polypropylene Pipes |
| M2209 | Sanitary Fixtures |
| M22025 | Pipe Caps |
| M2205 | Plumbing Valves |
| M07 | Thermal & Moisture |
| M0701 | Sheet Waterproofing |
| M0702 | Fluid Waterproofing |
| M0704 | Thermal Insulation |
| M0709 | Joint Sealants |
| M05 | METALS |
| M0503 | Other Metal |
| M32 | Exterior Improve |
| M3211 | Interlook&Curbstone |
| M322 | Planting |
| M13 | SPECIAL CONSTRUCTION |
| M09 | FINISHES |
| M0906 | Painting and Coating |
| M09052 | Ceramic & Porcelain |
| M08 | OPENINGS |
| M0801 | Hardware set |
| M08021 | Alu Doors/Win Comp |
| M23 | HVAC |
| M23302 | VRF/VRV |
| M31 | Earth Work |
| M27 | COMMUNICATIONS |
| M2706 | Low Current Cabless |
| M2702 | MATV |
| M12 | FURNISHINGS |
| P | Plant & tools |
| P04 | Hand Tools |
| P0401 | Small Tools |
| P040105 | Power Tools |
| P00 | Site Construction |
| P0001 | Mobilization |
| P02 | Civil Plants |
| P0202 | Concrete Forming |
| SP | Spare parts, oils & fuel |
| SP012 | وقود |
| SP006 | قطع غيار عدة خفيفة |
| SP005 | قطع غيار |
| SP002 | قطع غيار معدات |
| SM | Safety |
| SM001 | Safety Materials |
| SH | Site housing |
| SH002 | Staff Accommodation |
| CS | Consumables & buffet |
| CS001 | Consumables |
| CS002 | Buffet Materials |
| OS | Office supplies |
| OS001 | Office Supplies |
| IT | IT |
| IT003 | قطع غيار IT |
| IT002 | IT Materials |
| G | General hardware |
| G0001 | Fasteners |
| G0002 | Support & Suspension |
| SR | Survey spares |
| SR001 | قطع غيار أجهزة مساحة |
| SC | Scrap |
| SC008 | كهرباء_Scrap |
| S | Services |
| S08 | Openings |
| S0802 | ACP & Curtain Wall |
| SBAY | EGP (MB51 value) |
