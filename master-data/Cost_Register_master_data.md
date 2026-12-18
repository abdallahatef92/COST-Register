# Cost Register Tool – master data and mapping

Exported 2026-12-18. Same content as `Cost_Register_master_data.xlsx`. SAP names as SAP gives them; **Description 2** = the tool's meaning for a document type, SAP's long text for a GL. CJI3 is the single source of truth; the difference to CJI3 must be 0.

## Document types

The 54 SAP document types, with the tool's meaning and the bucket where a type decides it.

| Type | SAP description | Description 2 (tool) | Bucket |
|---|---|---|---|
| AA | Asset Posting |  |  |
| AB | Journal Entry |  |  |
| AD | Accruals/Deferrals |  |  |
| AF | Depreciation Pstngs | Depreciation | Asset depreciation |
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
| HT | Historical data | Opening balance | keeps its bucket · Opening column |
| KA | Vendor Document |  |  |
| KG | Vendor Credit Memo |  |  |
| KR | Vendor Invoice |  |  |
| KZ | Vendor payment |  |  |
| M3 | P&L Lock |  |  |
| M4 | P&L Close |  |  |
| M5 | P&L Transformation |  |  |
| M9 | Reversal |  |  |
| MD | Data Load | Opening balance | keeps its bucket · Opening column |
| ML | ML Settlement |  |  |
| PR | Price Change |  |  |
| RA | Sub.Cred.Memo Stlmt |  |  |
| RB | Reserve for Bad Debt |  |  |
| RE | Invoice - Gross |  |  |
| RV | Billing doc.transfer | Client invoice | a positive amount → Revenue › Client deductions |
| SA | G/L Account Document |  |  |
| SB | G/L Account Posting |  |  |
| SC | Transfer P&L to B/S | Subcontractor invoice | Subcontractor (deductions: Subcontractor deductions) |
| SE | Inventory Postings |  |  |
| SK | Cash Document |  |  |
| SU | Intercomp./Clearing |  |  |
| UE | Data Transfer | Opening balance | keeps its bucket · Opening column |
| WA | Goods Issue | Goods issue | Material |
| WE | Goods Receipt |  |  |
| WH | Withholding Tax Doc |  |  |
| WI | Inventory Document |  |  |
| WL | Goods Issue/Delivery |  |  |
| WP | Warranty Credit |  |  |
| WR | Warranty Debit |  |  |
| Z1 | Settlement Document |  |  |
| ZB | Opening Balance DT | Opening balance | keeps its bucket · Opening column |
| ZF | FC Valuation |  |  |
| ZO | Asset Legacy Upload |  |  |
| ZP | Payment Posting |  |  |
| ZR | Bank reconciliation |  |  |
| ZS | Payment by Check |  |  |
| ZV | Payment Clearing |  |  |
| ZY | Reversal Document | Accrual reversal | the bucket of the line it reverses |
| ZZ | Billing doc.transfer |  |  |

## GL tree

SAP chart of accounts as a tree: account group, then its GLs. No mapping.

### 3010 Equipment Cost

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 30101100 | Salary driv. & mech. | Salaries for drivers & mechanics |  |
| 30101200 | Spare Parts | Spare Parts |  |
| 30101300 | Oil and Lubricant | Oil and Lubricant |  |
| 30101310 | Fuel | Fuel |  |
| 30101320 | Diesel | Diesel |  |
| 30101400 | Equip Maintenance SE | Equipmnet Maintenance Services External |  |
| 30101500 | Equip Rent - Outside | Equipment Rent - Outside |  |
| 30101600 | Insurance For Equip | Insurance For Equipment |  |
| 30101700 | License- Penal Equip | License Expenses & Penalties For Equip |  |
| 30101800 | Other Equip Exp. | Other Equipment Related Expenses |  |
| 30101900 | DC- Machine & Equip | Depr Cost - Machinery & Equip |  |
| 30102000 | DC- Vehicle & Motor | Depreciation Cost - Vehicle & Motor |  |
| 30103000 | Inhouse Charge Fleet | In- house Charge Fleet |  |
| 30103100 | Inhouse Charge EQ | In- house Charge Equipment |  |
| 30103200 | Inhouse Charge Fuel | In- house Charge Fuel |  |

### 3020 Material Cost

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 30201100 | Main Material | Main Material |  |
| 30201200 | Consumables Material | Consumables Material |  |
| 30201300 | Invoice Price Var. | Invoice Price Variance |  |
| 30201400 | Transp.of Material | Transp.of Material & Other Charges |  |
| 30201500 | Customs Fees | Customs Fees |  |
| 30201600 | Clereance Fees | Clereance Fees |  |
| 30201700 | OR Charges Shipment | Other Related Charges / Shipment |  |
| 30201800 | Production Variance | Production Variance |  |
| 30201900 | Material Price Var. | Material Price Variance | blocked |
| 30201901 | Material Price Var. | Material Price Variance |  |
| 30202000 | Material Damages | Material Damages |  |
| 30202100 | Inventor Diffrance | Inventor Diffrance |  |
| 30202101 | Inventor Diffrance | Inventor Diffrance |  |

### 3030 Manpower Related Cost

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 30301100 | Salaries | Salaries |  |
| 30301200 | Wages | Wages |  |
| 30301300 | Outside Hire manp. | Outside Hire manpower |  |
| 30301400 | Overtime | Overtime |  |
| 30301500 | Bonus | Bonus |  |
| 30301600 | Residency Cost &PF | Residency Cost & Permits Fees |  |
| 30301700 | Medical Insurance | Medical Insurance |  |
| 30301800 | Accommodation- Hotel | Accommodation & Hotel |  |
| 30301900 | Air Ticket | Air Ticket |  |
| 30302000 | Business TravelAllow | Business Travel Allowance |  |
| 30302100 | Indemnity | Indemnity |  |
| 30302200 | Leave | Leave |  |
| 30302300 | Moral Advantages | Moral Advantages |  |
| 30302400 | Education Allowance | Education Allowance |  |
| 30302500 | Transp & Car Allow | Transportation and Car Allowance |  |
| 30302600 | Housing Allow Rent | Housing Allowance / Rent |  |
| 30302700 | Other Allowance | Other Allowance |  |
| 30302800 | TRAINING EXPENSES | TRAINING EXPENSES |  |

### 3040 Client cost

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 30401100 | Normal stamp | Normal stamp |  |
| 30401200 | Extra stamp | Extra stamp |  |
| 30401300 | Apps Syndicate | Apps Syndicate |  |
| 30401400 | Art Desig. Syndicate | Art Designers Syndicate |  |
| 30401500 | Engineering prof. | Engineering professions |  |
| 30401600 | Long live Egypt | Long live Egypt |  |
| 30401700 | Con & Building Union | Construction and Building Union |  |
| 30401800 | Stamp contract | Stamp contract |  |
| 30401900 | Crew Transp. | Administartion Crew Transportation |  |
| 30402000 | Client-Deductions | Client-Deductions |  |
| 30402100 | Liquid Damage LDFD | liquidated damages for delay |  |
| 30402200 | Poor workmanship | Poor workmanship |  |
| 30402300 | Utilites | Utilites |  |
| 30402400 | penalty | penalty |  |

### 3050 Subcontractor Cost

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 30501100 | Subcontractor Cost | Subcontractor Cost |  |
| 30501200 | Other Deduction | Other Deduction |  |
| 30501300 | Casual Labour | Casual Labour |  |

### 3060 Site / office Related cost

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 30601100 | Mobilization cost | Mobilization cost |  |
| 30601200 | Stationary &supplies | Stationary and other office Supplies |  |
| 30601300 | Maintenace & repairs | Maintenace and repairs |  |
| 30601400 | Tele. & Inter. Exp | Telephone & Internet Expenses |  |
| 30601500 | DC- Building & Cons | Depr Cost - Building & Construction |  |
| 30601600 | DC- Furn & Fixt | Depreciation Cost- Furniture & Fixture |  |
| 30601700 | DC- Tools | Depreciation Cost - Tools |  |
| 30601800 | DC- Intangible Asset | Depreciation Cost - Intangible Assets |  |
| 30601900 | DC- Scaffolding | Depreciation Cost - Scaffolding |  |
| 30602000 | DC- IT Equip & Comm | Depr Cost - IT Equip & Comm. devices |  |
| 30602100 | DC- Acs & Elec | Depr Cost - Acs & Elec Appliances |  |
| 30602200 | DC- Small equipment | Depreciation Cost - Small equipment |  |
| 30602300 | DC- Woods | Depreciation Cost - Woods |  |
| 30602400 | DC- Caravans & cont | Depr Cost - Caravans and containers |  |
| 30602500 | DC- Generators | Depreciation Cost - Generators |  |
| 30602600 | DC- Heavy equipment | Depreciation Cost - Heavy equipment |  |
| 30602700 | Scaffolding RC | Scaffolding Renting Cost |  |
| 30602800 | Utilities Wat & Elec | Utilities - Water & Electricity |  |
| 30602900 | Site Sewage Expenses | Site Sewage Expenses |  |
| 30603000 | Site Water Expenses | Site Water Expenses |  |
| 30603100 | Site Scap Removal | Site Scap Removal Expenses |  |
| 30603200 | Courier | Courier |  |
| 30603300 | Advertising | Advertising |  |
| 30603400 | Municipality | Municipality |  |
| 30603500 | Buffet & Cleaning | Buffet And Cleaning Expenses |  |
| 30603600 | Tech Consul & Insp | Technical Consultant & Inspection |  |
| 30603700 | Office Rent | Office Rent |  |
| 30603800 | Land Rent & Comm | Rent Of Lands & Commissions |  |
| 30603900 | Penalty From Client | Penalty From Client |  |
| 30604000 | Fines | Fines |  |
| 30604100 | Enter Client& Consul | Entertainment For Clients And Consultant |  |
| 30604200 | Insurance Charges | Insurance Charges |  |
| 30604300 | General Expenses | General Expenses |  |
| 30604400 | Other Expenses | Other Expenses |  |
| 30604500 | Housing expenses | Housing expenses |  |
| 30604600 | Forgiveness | Forgiveness |  |
| 30604700 | treasury Canteen | Canteen in the treasury |  |
| 30604800 | Meals Night Staff | Meals Nightlife Staff |  |
| 30604900 | car rent expence | car rent expence |  |
| 30605000 | Salary allowances | Salary allowances |  |
| 30605100 | Miscel. allowances | Miscellaneous allowances |  |
| 30605200 | Buffet & hosp allow | Buffet and hospitality allowances |  |
| 30605300 | Consultant fees | Consultant fees and hospitality |  |
| 30605400 | Cash consultancy | Cash consultancy |  |
| 30605500 | Miscel consultancy | Miscellaneous consultancy |  |
| 30605600 | Location treatment | Location treatment |  |
| 30605700 | Donations | Donations & Charitable contributions |  |
| 30605800 | Location service | Location service |  |
| 30605900 | Security expenses | Security expenses |  |
| 30606000 | Housing Rent | Housing Rent |  |
| 30606100 | Housing Commission | Housing Commission |  |
| 30606200 | Manpower cost | Manpower cost |  |

### 3070 Finance Cost

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 30701100 | LG Comm charges | LG Commission charges |  |
| 30701200 | Bank Charges | Bank Charges and commissions |  |
| 30701300 | Debit interes | Debit  interest |  |
| 30701400 | Gain-Loss ex rate | Gain / Loss for Foreign exchange rate |  |
| 30701500 | Upfront Finance Fees | Upfront Finance Fees |  |
| 30701600 | L/C's Comm & Charges | L/C's Commissions & Charges |  |

### 3080 Provisions Cost

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 30801100 | Prov- Corporate Tax | Provisions of Corporate Tax |  |
| 30801200 | Prov- Expected Cost | Provisions of Expected Cost |  |
| 30801300 | Prov- Contingency | Provisions of Contingency |  |
| 30801400 | Legal Provision | Legal Provision |  |
| 30801500 | Provision Deadstock | Provision Dead stock- Non-moving Items |  |
| 30801600 | Prov- Doubt Debts | Provision for Bad & Doubtful Debts |  |

### 3090 Cost Related to Tender

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 30901100 | Tender Doc Expenses | Tender Documents Expenses |  |
| 30901200 | Tender Bond Comm | Tender Bond Commission fees |  |
| 30901300 | Prequalification fee | Prequalification fees to Gov. Entities |  |
| 30901400 | Certified Fees | Subscriptions & Certified Fees |  |
| 30901500 | Iso Fees | Iso Fees |  |

### 3100 Cost Related to external Offic

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 31001100 | Legal Fees | Legal Fees |  |
| 31001200 | Financial Audit Fees | Financial Auditors Fees |  |
| 31001300 | Tax Consultancy Fees | Tax Consultancy Fees |  |
| 31001400 | Consultant Fees | Consultant Fees |  |
| 31001500 | Governmental Charges | Governmental Charges |  |
| 31001600 | Others | Others |  |

### 3110 Others

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 31101100 | OverheadCont Holding | Overhead Contribution - Mother Company |  |
| 31101200 | OverheadCont MOffice | Overhead Contribution - Main Office |  |
| 31101300 | Cost WIP | Cost Work in Progress |  |
| 31101400 | Project Cosul Fees | Project Cosultation Fees |  |

### 3120 Social insurance expenses

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 31201100 | Social insurance exp | social  insurance expenses |  |
| 31201200 | Contra insurance exp | Contractors' insurance expenses |  |

### 3130 Taxes cost

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 31301100 | income tax | income tax |  |
| 31301200 | Solidarity contr exp | Solidarity contribution expense |  |
| 31301300 | Unrecoverable tax | Unrecoverable tax |  |
| 31301400 | Unrecoverable VAT | Unrecoverable VAT |  |
| 31301500 | Tax Insp. Diff | Tax Inspection Difference |  |
| 31301600 | Miscellaneous Taxes | Miscellaneous Tax Expenses |  |
| 31301700 | Employment Gain Tax | Employment Gain Taxes |  |
| 31301800 | Stamp Taxes | Stamp Taxes |  |
| 31301900 | Real estate taxes | Real estate taxes |  |
| 31302000 | Distribution Taxes | Distribution Taxes |  |
| 31302100 | Tax Diff. PY | Tax differences from previous years |  |

### 3200 Head Office Cost

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 32000001 | Repair& Spare Parts | Repair And Spare Parts |  |
| 32000002 | Oil and Lubricant | Oil and Lubricant |  |
| 32000003 | Fuel | Fuel |  |
| 32000004 | Diesel | Diesel |  |
| 32000005 | Equip.Main. EX Serv | Equipmnet Maintenance Services External |  |
| 32000006 | Equipment Insurance | Insurance For Equipment |  |
| 32000007 | License Exp& Penalty | License Expenses & Penalties For Equip |  |
| 32000008 | Equip Other Exp. | Other Equipment Related Expenses |  |
| 32000009 | Material Trans. | Material Transportation & Other Charges |  |
| 32000010 | Customs Fees | Customs Fees |  |
| 32000011 | Clereance Fees | Clereance Fees |  |
| 32000012 | Shipment Other Charg | Other Related Charges / Shipment |  |
| 32000013 | Salaries | Salaries |  |
| 32000014 | Wages | Wages |  |
| 32000015 | Outside Hire manp. | Outside Hire manpower |  |
| 32000016 | Overtime | Overtime |  |
| 32000017 | Bonus | Bonus |  |
| 32000018 | RC & Permits Fees | Residency Cost & Permits Fees |  |
| 32000019 | Medical Insurance | Medical Insurance |  |
| 32000020 | Accommodation&Hotel | Accommodation & Hotel |  |
| 32000021 | Air Ticket | Air Ticket |  |
| 32000022 | Travel Allowance | Business Travel Allowance |  |
| 32000023 | Indemnity | Indemnity |  |
| 32000024 | Leave | Leave |  |
| 32000025 | Moral Advantages | Moral Advantages |  |
| 32000026 | Education Allowance | Education Allowance |  |
| 32000027 | Trans.&Car Allowance | Transportation and Car Allowance |  |
| 32000028 | Housing Allow.&Rent | Housing Allowance / Rent |  |
| 32000029 | Other Allowance | Other Allowance |  |
| 32000030 | Gas allowance | Gas allowance |  |
| 32000031 | TRAINING EXPENSES | TRAINING EXPENSES |  |
| 32000032 | Mobilization cost | Mobilization cost |  |
| 32000033 | Stat.&office Supply | Stationary and other office Supplies |  |
| 32000034 | Maintenace&repairs | Maintenace and repairs |  |
| 32000035 | Teleph.&Internet Exp | Telephone & Internet Expenses |  |
| 32000036 | DC-Machinery & Equip | Depreciation Cost - Machinery & Equip |  |
| 32000037 | DC-Vehicle & Motor | Depreciation Cost - Vehicle & Motor |  |
| 32000038 | DC- Building & Cons. | Depreciation Cost-Building &Construction |  |
| 32000039 | DC-Furn. & Fixture | Depreciation Cost- Furniture & Fixture |  |
| 32000040 | DC -Tools | Depreciation Cost - Tools |  |
| 32000041 | DC-Intangible Assets | Depreciation Cost - Intangible Assets |  |
| 32000042 | DC-Scaffolding | Depreciation Cost - Scaffolding |  |
| 32000043 | Water & Electricity | Utilities - Water & Electricity |  |
| 32000044 | Courier | Courier |  |
| 32000045 | Advertising | Advertising |  |
| 32000046 | Municipality | Municipality |  |
| 32000047 | Buffet&Cleaning Exp. | Buffet And Cleaning Expenses |  |
| 32000048 | Technical Cons&Insp | Technical Consultant & Inspection |  |
| 32000049 | Office Rent | Office Rent |  |
| 32000050 | Lands Rent&Com. | Rent Of Lands & Commissions |  |
| 32000051 | Fines | Fines |  |
| 32000052 | Enter. Clients&Cons. | Entertainment For Clients And Consultant |  |
| 32000053 | Insurance Charges | Insurance Charges |  |
| 32000054 | General Expenses | General Expenses |  |
| 32000055 | Other Expenses | Other Expenses |  |
| 32000056 | IT Equip&Telec. Dev. | IT Equipement & Telecommuncation Devices |  |
| 32000057 | ACs & Computers | ACs & Computers |  |
| 32000058 | Small Equipments | Small Equipments |  |
| 32000059 | Wood | Wood |  |
| 32000060 | Caravans&containers | Caravans&containers |  |
| 32000061 | Generators | Generators |  |
| 32000062 | Heavy Equipment | Heavy Equipment |  |
| 32000063 | Housing Expenses | Housing Expenses |  |
| 32000064 | Emp. Evening meals | Emp. Evening meals |  |
| 32000065 | Consultant Various | Consultant Various |  |
| 32000066 | Treatment Expenses | Treatment Expenses |  |
| 32000067 | Security Expenses | Security Expenses |  |
| 32000068 | LG Comm. charges | LG Commission charges |  |
| 32000069 | Bank Charges&comm. | Bank Charges and commissions |  |
| 32000070 | Debit interes | Debit interest |  |
| 32000071 | Gain/Loss For. rate | Gain / Loss for Foreign exchange rate |  |
| 32000072 | Upfront Finance Fees | Upfront Finance Fees |  |
| 32000073 | L/C's Comm&Charges | L/C's Commissions & Charges |  |
| 32000074 | Tender Documents Exp | Tender Documents Expenses |  |
| 32000075 | Tender Bond Com fee | Tender Bond Commission fees |  |
| 32000076 | Company Prequal. Gov | Prequalification fees to Gov entities |  |
| 32000077 | Subs&Certified Fees | Subscriptions & Certified Fees |  |
| 32000078 | Iso Fees | Iso Fees |  |
| 32000079 | Legal Fees | Legal Fees |  |
| 32000080 | Fin. Auditors Fee | Financial Auditors Fees |  |
| 32000081 | Tax Consultancy Fees | Tax Consultancy Fees |  |
| 32000082 | Consultant Fees | Consultant Fees |  |
| 32000083 | Governmental Charges | Governmental Charges |  |
| 32000084 | Others | Others |  |
| 32000085 | Zakat & Donations | Zakat & Donations |  |
| 32000086 | Income Tax | Income Tax |  |
| 32000087 | HO-Housing Rent | HO-Housing Rent |  |
| 32000088 | HO-Housing Commissi | HO-Housing Commission |  |
| 32000089 | Contra insurance exp | Contra insurance exp |  |
| 32000090 | Social insurance exp | Social insurance exp |  |
| 32000091 | Tax Diff. PY | Tax Diff. PY |  |
| 32000092 | LG Comm charges | LG Comm charges |  |
| 32000093 | Cash Deficit/Surplus | Cash Deficit/Surplus |  |
| 32000094 | Cust Deficit/Surplus | Custody Deficit/Surplus |  |
| 32000095 | Solidarity contr exp | Solidarity contribution expense |  |
| 32000096 | Financing Interest | Financing Interest |  |

### 4010 Revenue from Operation

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 40101100 | Op contracts Income | Operation contracts Income |  |
| 40101200 | Prod units income | Production units income |  |

### 4020 Revenue from Non- Operation

| GL | SAP short text | SAP long text | Status |
|---|---|---|---|
| 40201100 | Gain-Loss diff ExRat | Gain -Loss from diff in Exchange Rate |  |
| 40201200 | Gain-Loss FA sold | Gain / Loss from Fixed Assets sold |  |
| 40201300 | Gain-Loss Mat sold | Gain / Loss from Material sold |  |
| 40201400 | Gain-Loss Interest | Gain / Loss from Interest |  |
| 40201500 | Other Revenue | Other Revenue |  |
| 40201600 | Bank-Interest Certif | Bank-Interest Certifcates |  |
| 40201700 | Other Revenue-privat | Other Revenue-private project |  |

## GL mapping

The GLs that have a bucket and/or an indirect cost element. A GL with neither is decided by its document type or material number.

| GL | SAP short text | Description 2 (SAP long text) | Bucket | G&A group | Indirect cost element | Cost element name | Head |
|---|---|---|---|---|---|---|---|
| 30101200 | Spare Parts | Spare Parts | Other direct cost |  | SE-19 | Spare Parts & Maintenance Costs | Equipment, vehicles, tools |
| 30101300 | Oil and Lubricant | Oil and Lubricant | Equipment / fuel |  | SE-18 | Fuel & Oils | Equipment, vehicles, tools |
| 30101310 | Fuel | Fuel | Equipment / fuel |  | SE-18 | Fuel & Oils | Equipment, vehicles, tools |
| 30101320 | Diesel | Diesel | Equipment / fuel |  | SE-18 | Fuel & Oils | Equipment, vehicles, tools |
| 30101500 | Equip Rent - Outside | Equipment Rent - Outside | Subcontractor |  |  |  |  |
| 30101600 | Insurance For Equip | Insurance For Equipment | Equipment / fuel |  | SE-19 | Spare Parts & Maintenance Costs | Equipment, vehicles, tools |
| 30101700 | License- Penal Equip | License Expenses & Penalties For Equip |  |  | TR-01 | Transportation Expenses | Transportation |
| 30101800 | Other Equip Exp. | Other Equipment Related Expenses | Equipment / fuel |  | SE-17 | Other Equipment/ Tools & Consumables | Equipment, vehicles, tools |
| 30101900 | DC- Machine & Equip | Depr Cost - Machinery & Equip | Asset depreciation |  | SE-17 | Other Equipment/ Tools & Consumables | Equipment, vehicles, tools |
| 30102000 | DC- Vehicle & Motor | Depreciation Cost - Vehicle & Motor | Asset depreciation |  |  |  |  |
| 30103000 | Inhouse Charge Fleet | In- house Charge Fleet | Fleet / transportation |  | TR-01 | Transportation Expenses | Transportation |
| 30103100 | Inhouse Charge EQ | In- house Charge Equipment | Equipment / fuel |  |  |  |  |
| 30103200 | Inhouse Charge Fuel | In- house Charge Fuel | Equipment / fuel |  | SE-18 | Fuel & Oils | Equipment, vehicles, tools |
| 30201100 | Main Material | Main Material | Other direct cost |  |  |  |  |
| 30201200 | Consumables Material | Consumables Material | Other direct cost |  |  |  |  |
| 30201400 | Transp.of Material | Transp.of Material & Other Charges | Fleet / transportation |  | TR-02 | Material Transportation | Transportation |
| 30202000 | Material Damages | Material Damages | Other direct cost |  |  |  |  |
| 30301100 | Salaries | Salaries | G&A | Staff payroll | SF-01 | Staff Salaries | Personnel and Manning |
| 30301200 | Wages | Wages | G&A | Staff payroll | SF-01 | Staff Salaries | Personnel and Manning |
| 30301300 | Outside Hire manp. | Outside Hire manpower | G&A | Other labour / payroll | SF-02 | In-Direct Labor | Personnel and Manning |
| 30301400 | Overtime | Overtime |  |  | SF-01 | Staff Salaries | Personnel and Manning |
| 30301500 | Bonus | Bonus | G&A | Staff payroll | SF-01 | Staff Salaries | Personnel and Manning |
| 30302500 | Transp & Car Allow | Transportation and Car Allowance | Fleet / transportation |  | TR-01 | Transportation Expenses | Transportation |
| 30402000 | Client-Deductions | Client-Deductions | Revenue › Client deductions | client deductions |  |  |  |
| 30402100 | Liquid Damage LDFD | liquidated damages for delay | Revenue › Client deductions | client deductions |  |  |  |
| 30402200 | Poor workmanship | Poor workmanship | Revenue › Client deductions | client deductions |  |  |  |
| 30402300 | Utilites | Utilites | Revenue › Client deductions | client deductions |  |  |  |
| 30402400 | penalty | penalty | Revenue › Client deductions | client deductions |  |  |  |
| 30501100 | Subcontractor Cost | Subcontractor Cost | Subcontractor |  |  |  |  |
| 30501200 | Other Deduction | Other Deduction | Subcontractor deductions |  |  |  |  |
| 30501300 | Casual Labour | Casual Labour | Labor |  |  |  |  |
| 30601200 | Stationary &supplies | Stationary and other office Supplies | G&A | Site running costs | SP-16 | Office Consumables & Stationary (Inc. Computers Consumables) | Site preliminaries |
| 30601300 | Maintenace & repairs | Maintenace and repairs | Equipment / fuel |  | SE-19 | Spare Parts & Maintenance Costs | Equipment, vehicles, tools |
| 30601400 | Tele. & Inter. Exp | Telephone & Internet Expenses |  |  | SP-19 | Monthly Consumption (Water, Power, Telephone, Internet, etc..) | Site preliminaries |
| 30601500 | DC- Building & Cons | Depr Cost - Building & Construction | Asset depreciation |  |  |  |  |
| 30601600 | DC- Furn & Fixt | Depreciation Cost- Furniture & Fixture | Asset depreciation |  | SP-09 | Offices Furniture (Inc. Air Conditions) -DEP | Site preliminaries |
| 30601700 | DC- Tools | Depreciation Cost - Tools | Asset depreciation |  |  |  |  |
| 30601800 | DC- Intangible Asset | Depreciation Cost - Intangible Assets | Asset depreciation |  |  |  |  |
| 30601900 | DC- Scaffolding | Depreciation Cost - Scaffolding | Asset depreciation |  | SE-13 | Light Scaffolding | Equipment, vehicles, tools |
| 30602000 | DC- IT Equip & Comm | Depr Cost - IT Equip & Comm. devices | Asset depreciation |  | SP-15 | IT Expense (Laptops-Maintenance-Etc) | Site preliminaries |
| 30602100 | DC- Acs & Elec | Depr Cost - Acs & Elec Appliances | Asset depreciation |  | SP-09 | Offices Furniture (Inc. Air Conditions) -DEP | Site preliminaries |
| 30602200 | DC- Small equipment | Depreciation Cost - Small equipment | Asset depreciation |  | SE-17 | Other Equipment/ Tools & Consumables | Equipment, vehicles, tools |
| 30602300 | DC- Woods | Depreciation Cost - Woods | Asset depreciation |  | SE-16 | FW/Steel workshop Equipment's | Equipment, vehicles, tools |
| 30602400 | DC- Caravans & cont | Depr Cost - Caravans and containers | Asset depreciation |  | SP-02 | Staff / Labor Accomodation | Site preliminaries |
| 30602500 | DC- Generators | Depreciation Cost - Generators | Asset depreciation |  | SE-17 | Other Equipment/ Tools & Consumables | Equipment, vehicles, tools |
| 30602600 | DC- Heavy equipment | Depreciation Cost - Heavy equipment | Asset depreciation |  | SE-17 | Other Equipment/ Tools & Consumables | Equipment, vehicles, tools |
| 30602800 | Utilities Wat & Elec | Utilities - Water & Electricity | G&A | Site running costs | SP-19 | Monthly Consumption (Water, Power, Telephone, Internet, etc..) | Site preliminaries |
| 30603300 | Advertising | Advertising | G&A | Site running costs | SP-14 | Project Sign Boards/Temporary Fences / Marketing | Site preliminaries |
| 30603500 | Buffet & Cleaning | Buffet And Cleaning Expenses | G&A | Site running costs | SP-17 | Hospitality & Walfare | Site preliminaries |
| 30603600 | Tech Consul & Insp | Technical Consultant & Inspection | G&A | Site running costs | SS-01 | Design fees / Shop Drawings / Consultancy | Engineering / site support |
| 30604200 | Insurance Charges | Insurance Charges | G&A | CAR insurance | Sponsorship | Sponsorship | Owner / consultant |
| 30604300 | General Expenses | General Expenses | G&A | Social insurance and levy | SP-28 | Tips & Other Expenses | Site preliminaries |
| 30604400 | Other Expenses | Other Expenses | G&A | Site running costs | SP-15 | IT Expense (Laptops-Maintenance-Etc) | Site preliminaries |
| 30604500 | Housing expenses | Housing expenses | House rent |  | SP-02 | Staff / Labor Accomodation | Site preliminaries |
| 30604800 | Meals Night Staff | Meals Nightlife Staff | G&A | Site running costs | SP-17 | Hospitality & Walfare | Site preliminaries |
| 30605100 | Miscel. allowances | Miscellaneous allowances | G&A | Site running costs | SP-28 | Tips & Other Expenses | Site preliminaries |
| 30605200 | Buffet & hosp allow | Buffet and hospitality allowances | G&A | Site running costs | SP-17 | Hospitality & Walfare | Site preliminaries |
| 30605300 | Consultant fees | Consultant fees and hospitality | G&A | Site running costs | CO-01 | Client & Engineer Expenses | Owner / consultant |
| 30605400 | Cash consultancy | Cash consultancy | G&A | Site running costs | SS-01 | Design fees / Shop Drawings / Consultancy | Engineering / site support |
| 30605500 | Miscel consultancy | Miscellaneous consultancy | G&A | Site running costs | SS-01 | Design fees / Shop Drawings / Consultancy | Engineering / site support |
| 30605600 | Location treatment | Location treatment | G&A | Site running costs | SP-18 | Medical Expenses -First Aid | Site preliminaries |
| 30605700 | Donations | Donations & Charitable contributions | G&A | Site running costs | SP-28 | Tips & Other Expenses | Site preliminaries |
| 30605800 | Location service | Location service | G&A | Site running costs | SE-12 | Surveying Equipment | Equipment, vehicles, tools |
| 30605900 | Security expenses | Security expenses | G&A | Site running costs | SF-03 | Arab Fees & Site Guarding | Personnel and Manning |
| 30606000 | Housing Rent | Housing Rent | House rent |  | SP-02 | Staff / Labor Accomodation | Site preliminaries |
| 30606100 | Housing Commission | Housing Commission | House rent |  | SP-02 | Staff / Labor Accomodation | Site preliminaries |
| 30606200 | Manpower cost | Manpower cost | G&A | Social insurance and levy | Sponsorship | Sponsorship | Owner / consultant |
| 30701100 | LG Comm charges | LG Commission charges | G&A | Finance charges | Sponsorship | Sponsorship | Owner / consultant |
| 30701200 | Bank Charges | Bank Charges and commissions | G&A | Finance charges |  |  |  |
| 30701300 | Debit interes | Debit  interest | G&A | Finance charges |  |  |  |
| 31001200 | Financial Audit Fees | Financial Auditors Fees |  |  | Sponsorship | Sponsorship | Owner / consultant |
| 31001400 | Consultant Fees | Consultant Fees | G&A | Site running costs |  |  |  |
| 31001500 | Governmental Charges | Governmental Charges | G&A | Taxes and government fees | Sponsorship | Sponsorship | Owner / consultant |
| 31001600 | Others | Others | G&A | Site running costs | SP-28 | Tips & Other Expenses | Site preliminaries |
| 31201200 | Contra insurance exp | Contractors' insurance expenses | G&A | Social insurance and levy | Sponsorship | Sponsorship | Owner / consultant |
| 31301800 | Stamp Taxes | Stamp Taxes | G&A | Taxes and government fees | Sponsorship | Sponsorship | Owner / consultant |
| 32000002 | Oil and Lubricant | Oil and Lubricant | Equipment / fuel |  |  |  |  |
| 32000003 | Fuel | Fuel | Equipment / fuel |  | SE-18 | Fuel & Oils | Equipment, vehicles, tools |
| 32000004 | Diesel | Diesel | Equipment / fuel |  |  |  |  |
| 32000006 | Equipment Insurance | Insurance For Equipment |  |  | TR-01 | Transportation Expenses | Transportation |
| 32000008 | Equip Other Exp. | Other Equipment Related Expenses |  |  | SE-17 | Other Equipment/ Tools & Consumables | Equipment, vehicles, tools |
| 32000013 | Salaries | Salaries | G&A | Staff payroll |  |  |  |
| 32000014 | Wages | Wages | G&A | Staff payroll |  |  |  |
| 32000015 | Outside Hire manp. | Outside Hire manpower | G&A | Other labour / payroll |  |  |  |
| 32000017 | Bonus | Bonus | G&A | Staff payroll |  |  |  |
| 32000019 | Medical Insurance | Medical Insurance |  |  | Sponsorship | Sponsorship | Owner / consultant |
| 32000036 | DC-Machinery & Equip | Depreciation Cost - Machinery & Equip | Asset depreciation |  |  |  |  |
| 32000037 | DC-Vehicle & Motor | Depreciation Cost - Vehicle & Motor | Asset depreciation |  |  |  |  |
| 32000038 | DC- Building & Cons. | Depreciation Cost-Building &Construction | Asset depreciation |  |  |  |  |
| 32000039 | DC-Furn. & Fixture | Depreciation Cost- Furniture & Fixture | Asset depreciation |  | SP-09 | Offices Furniture (Inc. Air Conditions) -DEP | Site preliminaries |
| 32000041 | DC-Intangible Assets | Depreciation Cost - Intangible Assets | Asset depreciation |  |  |  |  |
| 32000042 | DC-Scaffolding | Depreciation Cost - Scaffolding | Asset depreciation |  |  |  |  |
| 32000045 | Advertising | Advertising | G&A | Site running costs | SP-14 | Project Sign Boards/Temporary Fences / Marketing | Site preliminaries |
| 32000048 | Technical Cons&Insp | Technical Consultant & Inspection |  |  | SP-15 | IT Expense (Laptops-Maintenance-Etc) | Site preliminaries |
| 32000053 | Insurance Charges | Insurance Charges | G&A | CAR insurance |  |  |  |
| 32000054 | General Expenses | General Expenses | G&A | Social insurance and levy |  |  |  |
| 32000055 | Other Expenses | Other Expenses | G&A | Site running costs | SP-28 | Tips & Other Expenses | Site preliminaries |
| 32000056 | IT Equip&Telec. Dev. | IT Equipement & Telecommuncation Devices |  |  | SP-15 | IT Expense (Laptops-Maintenance-Etc) | Site preliminaries |
| 32000057 | ACs & Computers | ACs & Computers |  |  | SP-15 | IT Expense (Laptops-Maintenance-Etc) | Site preliminaries |
| 32000069 | Bank Charges&comm. | Bank Charges and commissions | G&A | Finance charges | Sponsorship | Sponsorship | Owner / consultant |
| 32000070 | Debit interes | Debit interest | G&A | Finance charges |  |  |  |
| 32000082 | Consultant Fees | Consultant Fees | G&A | Site running costs |  |  |  |
| 32000083 | Governmental Charges | Governmental Charges | G&A | Taxes and government fees | Sponsorship | Sponsorship | Owner / consultant |
| 32000084 | Others | Others | G&A | Site running costs | Sponsorship | Sponsorship | Owner / consultant |
| 32000085 | Zakat & Donations | Zakat & Donations |  |  | SP-28 | Tips & Other Expenses | Site preliminaries |
| 32000087 | HO-Housing Rent | HO-Housing Rent | House rent |  |  |  |  |
| 32000089 | Contra insurance exp | Contra insurance exp | G&A | Social insurance and levy |  |  |  |
| 32000092 | LG Comm charges | LG Comm charges | G&A | Finance charges | Sponsorship | Sponsorship | Owner / consultant |
| 40101100 | Op contracts Income | Operation contracts Income | Revenue |  |  |  |  |
| 40101200 | Prod units income | Production units income | Revenue |  |  |  |  |
| 40201100 | Gain-Loss diff ExRat | Gain -Loss from diff in Exchange Rate | Revenue |  |  |  |  |
| 40201200 | Gain-Loss FA sold | Gain / Loss from Fixed Assets sold | Revenue |  |  |  |  |
| 40201300 | Gain-Loss Mat sold | Gain / Loss from Material sold | Revenue |  |  |  |  |
| 40201400 | Gain-Loss Interest | Gain / Loss from Interest | Revenue |  |  |  |  |
| 40201500 | Other Revenue | Other Revenue | Revenue |  |  |  |  |
| 40201600 | Bank-Interest Certif | Bank-Interest Certifcates | Revenue |  |  |  |  |
| 40201700 | Other Revenue-privat | Other Revenue-private project | Revenue |  |  |  |  |

## Indirect cost elements

The indirect cost elements of the template, by head, with the equipment name words.

| Head | Cost element | Name | Equipment name words (Inhouse Charge EQ, GL 30103100) |
|---|---|---|---|
| Personnel and Manning | SF-01 | Staff Salaries |  |
| Personnel and Manning | SF-01-01 | Company Labor |  |
| Personnel and Manning | SF-02 | In-Direct Labor |  |
| Personnel and Manning | SF-03 | Arab Fees & Site Guarding |  |
| Site preliminaries | SP-01 | Moblization /De-Mob |  |
| Site preliminaries | SP-02 | Staff / Labor Accomodation |  |
| Site preliminaries | SP-03 | Temporary Roads & Leveling |  |
| Site preliminaries | SP-09 | Offices Furniture (Inc. Air Conditions) -DEP |  |
| Site preliminaries | SP-10 | Water & Wastewater Networks (Pipes, Fittings, Plumbing Tanks, etc..) |  |
| Site preliminaries | SP-11 | Power & Lighting Networks (Cables, Wires, Panel Boards, etc..) |  |
| Site preliminaries | SP-14 | Project Sign Boards/Temporary Fences / Marketing |  |
| Site preliminaries | SP-15 | IT Expense (Laptops-Maintenance-Etc) |  |
| Site preliminaries | SP-16 | Office Consumables & Stationary (Inc. Computers Consumables) |  |
| Site preliminaries | SP-17 | Hospitality & Walfare |  |
| Site preliminaries | SP-18 | Medical Expenses -First Aid |  |
| Site preliminaries | SP-20 | Safety Gear & Tools |  |
| Site preliminaries | SP-19 | Monthly Consumption (Water, Power, Telephone, Internet, etc..) |  |
| Site preliminaries | SP-28 | Tips & Other Expenses |  |
| Site preliminaries | SP-29 | Printing/Papers/Maintenances of printers /Toners/ink |  |
| Transportation | TR-01 | Transportation Expenses |  |
| Transportation | TR-02 | Material Transportation |  |
| Equipment, vehicles, tools | SE-01 | Tower Cranes /Mobile Cranes | crane · ونش · كرين |
| Equipment, vehicles, tools | SE-03 | Loaders /Forklift | loader · forklift · لودر · كلارك |
| Equipment, vehicles, tools | SE-05 | Buckets /Bobcat | bobcat · بوبكات |
| Equipment, vehicles, tools | SE-07 | Trucks /Trailer | truck · trailer · تريلا · قلاب |
| Equipment, vehicles, tools | SE-08 | Vibrators /Welding machine /Air Compressors | compressor · vibrator · welding |
| Equipment, vehicles, tools | SE-11 | Generators | generator · مولد |
| Equipment, vehicles, tools | SE-12 | Surveying Equipment |  |
| Equipment, vehicles, tools | SE-13 | Light Scaffolding |  |
| Equipment, vehicles, tools | SE-17 | Other Equipment/ Tools & Consumables | any other equipment |
| Equipment, vehicles, tools | SE-18 | Fuel & Oils |  |
| Equipment, vehicles, tools | SE-19 | Spare Parts & Maintenance Costs |  |
| Equipment, vehicles, tools | SE-16 | FW/Steel workshop Equipment's |  |
| Engineering / site support | SS-01 | Design fees / Shop Drawings / Consultancy |  |
| Engineering / site support | SS-02 | Laboratory |  |
| Engineering / site support | SS-03 | Geotechnical Reports / Soil Investigation / Tests |  |
| Owner / consultant | CO-01 | Client & Engineer Expenses |  |
| Owner / consultant | CO-02 | Owner / Consultant Deductions ( Overtime - Absenses .. Etc ) |  |
| Owner / consultant | CO-03 | Client Mobilization |  |
| Owner / consultant | Sponsorship | Sponsorship |  |

## Bucket rules

Every rule in order – the first rule that fits a line decides its bucket – with the bucket colour.

| Rule | Bucket | Bucket order | Colour | G&A group | A line goes there when… (first match wins) |
|---|---|---|---|---|---|
| 1 | Revenue | 11 | #14254A |  | GL number starts with 4 |
| 2 | Revenue | 11 | #14254A | client deductions | GL number starts with 30402 Client-Deductions, Liquid Damage LDFD, Poor workmanship, Utilites, penalty · or GL name starts with Client-Deduction · or Document type is RV with a positive amount (GL not starting with 4) |
| 3 | Subcontractor deductions | 3 | #2A9D8F |  | Document type is SC and GL name is Other Deduction, Main Material |
| 4 | Subcontractor | 2 | #E07B39 |  | Document type is SC (subcontract) – any GL not listed in # 3 |
| 5 | Subcontractor deductions | 3 | #2A9D8F |  | GL name is Other Deduction |
| 6 | Material | 1 | #1F4E9A |  | Document type is WA (goods issue) |
| 7 | Asset depreciation | 9 | #6D7B8D |  | Document type is AF · or GL name starts with DC- |
| 8 | Equipment / fuel | 6 | #E9B949 |  | GL name is Inhouse Charge EQ, Inhouse Charge Fuel |
| 9 | Fleet / transportation | 7 | #C0504D |  | GL name is Inhouse Charge Fleet |
| 10 | House rent | 8 | #8E5EA2 |  | GL name is Housing Rent, Housing expenses, Housing Commission, HO-Housing Rent |
| 11 | Labor | 5 | #7CB342 |  | GL name is Casual Labour |
| 12 | Subcontractor | 2 | #E07B39 |  | GL name is Subcontractor Cost, Equip Rent - Outside |
| 13 | Material | 1 | #1F4E9A |  | The line has a material number (any document type) |
| 14 | Equipment / fuel | 6 | #E9B949 |  | GL name is Fuel, Diesel, Oil and Lubricant, Other Equip Exp., Maintenace & repairs, Insurance For Equip |
| 15 | Other direct cost | 4 | #7D8F3A |  | GL name is Spare Parts – and the line has no material number |
| 16 | Fleet / transportation | 7 | #C0504D |  | GL name is Transp & Car Allow, Transp.of Material |
| 17 | Other direct cost | 4 | #7D8F3A |  | GL name is Main Material, Consumables Material, Material Damages – and the line has no material number |
| 18 | G&A | 10 | #3BA3C7 | Other labour / payroll | GL name is Outside Hire manp. · or GL name is Salaries, Wages, Bonus and the WBS ends with .IN-02-1 |
| 19 | G&A | 10 | #3BA3C7 | Staff payroll | GL name is Salaries, Wages, Bonus |
| 20 | G&A | 10 | #3BA3C7 | Social insurance and levy | GL name is Contra insurance exp, Manpower cost, General Expenses |
| 21 | G&A | 10 | #3BA3C7 | Finance charges | GL name is LG Comm charges, Debit interes, Debit interest, Bank Charges, Bank Charges&comm. · or GL name starts with Debit inter |
| 22 | G&A | 10 | #3BA3C7 | CAR insurance | GL name is Insurance Charges |
| 23 | G&A | 10 | #3BA3C7 | Taxes and government fees | GL name is Stamp Taxes, Governmental Charges |
| 24 | G&A | 10 | #3BA3C7 | Site running costs | GL name is Meals Night Staff, Miscel. allowances, Buffet & hosp allow, Buffet & Cleaning, Consultant fees, Consultant Fees, Tech Consul & Insp, Utilities Wat & Elec, Location service, Location treatment, Donations, Stationary &supplies, Others, Other Expenses, Miscel consultancy, Miscel. consultancy, Cash consultancy, Security expenses, Utilities, Advertising |
| 25 | G&A | 10 | #3BA3C7 | Equipment, fleet, housing – not an order | A line the rules put in Equipment, Fleet or House rent – and it has no internal order (not an order settlement) |
| 26 | Unclassified | 12 | #B42318 |  | None of the conditions above |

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
