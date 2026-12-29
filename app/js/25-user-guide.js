// =====================================================================================  user guide (owner, 26 Dec 2026)
// The one-month walkthrough inside the Tool, in Arabic or English. Global scope: it opens from the start page and from the top bar.
// Every figure and name in it is an example. Ctrl+P / Print gives the same pages as a PDF.
const GUIDE_CSS = `
#ug{position:fixed;inset:0;z-index:10000;background:#eef1f6;overflow:auto;font:14px/1.6 "Segoe UI",Tahoma,Arial,sans-serif;color:#1f2937}
#ug *{box-sizing:border-box}
#ug .ugbar{position:sticky;top:0;display:flex;gap:8px;align-items:center;padding:10px 16px;background:#1f3864;color:#fff;z-index:1}
#ug .ugbar b{font-size:16px;margin-inline-end:auto}
#ug .ugbar button{font:600 14px "Segoe UI",Tahoma,Arial,sans-serif;padding:6px 14px;border-radius:8px;border:1px solid #ffffff66;background:transparent;color:#fff;cursor:pointer;min-height:34px}
#ug .ugbar button.on{background:#ffd966;border-color:#ffd966;color:#1f3864}
#ug section{max-width:780px;margin:14px auto;padding:22px 24px;background:#fff;border-radius:12px;box-shadow:0 1px 4px #0002}
#ug h1{margin:0;font-size:22px;color:#1f3864}
#ug .sub{color:#4b5563;margin:2px 0 12px}
#ug .flow{display:flex;gap:6px;margin-bottom:12px}
#ug .flow div{flex:1;border:1.5px solid #1f3864;background:#eef2fb;border-radius:8px;padding:6px 4px;text-align:center;font-size:12.5px;font-weight:600;display:flex;align-items:center;justify-content:center}
#ug .flow div.m{border-color:#c29200;background:#fff5d9}
#ug .step{display:flex;gap:12px;border:1.5px solid #1f3864;background:#eef2fb;border-radius:10px;padding:10px 14px;margin:10px 0}
#ug .step.man{border-color:#c29200;background:#fff5d9}
#ug .step .no{flex:none;width:28px;height:28px;border-radius:50%;background:#1f3864;color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center}
#ug .step.man .no{background:#c29200}
#ug h3{margin:0 0 2px;font-size:16px}
#ug .step p{margin:0}
#ug h4{margin:12px 0 4px;font-size:13.5px;color:#a67c00}
#ug table{width:100%;border-collapse:collapse;font-size:13px}
#ug th{background:#1f3864;color:#fff;text-align:start;padding:4px 8px;font-weight:600}
#ug td{border:1px solid #cbd5e1;padding:4px 8px}
#ug .num{text-align:end;white-space:nowrap;font-variant-numeric:tabular-nums}
#ug .y{background:#fff0c2}
#ug th.y{background:#b68900}
#ug .o{background:#fbd9b5}
#ug tr.tt td{font-weight:700;background:#eef2fb}
#ug .box{border:1.5px dashed #1f3864;border-radius:10px;padding:8px 14px;margin:8px 0}
#ug .big{font-size:19px;color:#1f3864}
#ug ul{margin:6px 0;padding-inline-start:18px;font-size:12.5px;color:#4b5563}
#ug .note{font-size:12.5px;color:#4b5563;margin:6px 0}
#ug bdi{unicode-bidi:isolate}
@media print{
  html,body{margin:0!important;padding:0!important;width:auto!important;min-width:0!important;height:auto!important;min-height:0!important;overflow:visible!important;background:#fff!important;zoom:1!important}
  body>*:not(#ug){display:none!important}
  #ug{position:static;overflow:visible;background:#fff;font-size:15px;line-height:1.55;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  #ug .ugbar{display:none}
  #ug section{box-shadow:none;margin:0;max-width:none;padding:0;border-radius:0;page-break-after:always}
  #ug section:last-child{page-break-after:auto}
  #ug h4{margin:8px 0 3px}
  #ug td,#ug th{padding:4px 8px}
  #ug .step{margin:7px 0;padding:7px 12px}
  #ug h1{font-size:28px}
  #ug h3{font-size:18px}
  #ug h4{font-size:15.5px}
  #ug table{font-size:14.5px}
  #ug ul,#ug .note{font-size:13.5px}
  #ug .flow div{font-size:13.5px}
  #ug .big{font-size:22px}
}
@page{margin:12mm}`;

function guidePages(ar) {
  const t = (a, e) => (ar ? a : e),
    b = (s) => `<bdi>${s}</bdi>`,
    num = (s) => ({ s, c: 'num' }),
    mark = (s, c = 'y') => ({ s, c });
  const table = (head, rows, total) => {
    const cell = (x, tag) => {
      const o = typeof x === 'string' ? { s: x, c: '' } : x;
      return `<${tag}${o.c ? ` class="${o.c}"` : ''}>${b(o.s)}</${tag}>`;
    };
    const tr = (r, k = '') => `<tr${k}>${r.map((x) => cell(x, 'td')).join('')}</tr>`;
    return `<table><tr>${head.map((x) => cell(x, 'th')).join('')}</tr>${rows.map((r) => tr(r)).join('')}${total ? tr(total, ' class="tt"') : ''}</table>`;
  };
  const step = (man, no, title, ...lines) =>
    `<div class="step${man ? ' man' : ''}"><div class="no">${no}</div><div><h3>${title}</h3><p>${lines.join('<br>')}</p></div></div>`;
  const h = (s) => `<h4>${s}</h4>`,
    note = (s) => `<div class="note">${s}</div>`;
  const codes = ['PKG', 'MNL', 'Cost element'].map((s) => mark(s));

  const p1 = `<h1>${t('دليل استخدام الأداة', 'User guide')}</h1>
<div class="sub">${t('مثال لشهر كامل. الأرقام والأسماء للتوضيح فقط.', 'One full month, as an example. All figures and names are for illustration.')}</div>
<div class="flow">${[
    ['m', t('رفع ملفات SAP', 'Add the SAP files')],
    ['', t('فصل التكلفة', 'Split')],
    ['m', t('التعديل', 'Adjust')],
    ['', t('5 ملفات Excel', '5 Excel files')],
    ['m', t('التكويد في Excel', 'Code in Excel')],
    ['', t('الدمج', 'Combine')],
  ]
    .map(([c, s]) => `<div class="${c}">${s}</div>`)
    .join('')}</div>
${step(true, 1, t('رفع ملفات SAP', 'Add the SAP files'), t(`ارفع جميع الملفات دفعة واحدة، ثم اضغط ${b('Split the cost')}`, 'Add all the files at once, then press Split the cost'), t('تبقى ملفاتك على جهازك', 'Your files stay on your computer'))}
${h(t(`التقارير المطلوبة من ${b('SAP')}`, 'SAP reports needed'))}
${table(
  [t('التقرير', 'Report'), 'Layout', t('المحتوى', 'What it holds')],
  [
    [t(`${b('CJI3N')} (إلزامي)`, 'CJI3N (required)'), 'COST01', t('تكلفة المشروع', 'Project cost')],
    ['ZSCPRG01', 'SC BYDATE2', t('مستخلصات المقاولين', 'Subcontractor certificates')],
    ['ZSCSRV1', '—', t('بنود أوامر الشراء', 'Purchase order services')],
    ['ZSCD04', 'SUBDED', t('خصومات المقاولين', 'Subcontractor deductions')],
    ['ZINTC1', 'ORDER COST', t('أوامر الشغل', 'Internal orders')],
    ['MB52', 'MB52-MAT G', t('مجموعات الخامات', 'Material groups')],
  ]
)}
<ul><li>${t(`${b('CJI3N')}: <b>أول مرة</b> استخرج كامل مدة المشروع بدون تحديد تاريخ. <b>بعد ذلك</b> من أول الشهر السابق حتى آخر الشهر الحالي فقط.`, 'CJI3N: the <b>first time</b>, the whole project with no date limit. <b>After that</b>, only from the 1st of the previous month to the end of this month.')}</li>
<li>${t(`اضبط ${b('Maximum No. of Hits = 999999999')}. باقي التقارير تُستخرج كاملة كل شهر.`, 'Set Maximum No. of Hits = 999999999. Download the other reports in full every month.')}</li>
<li>${t(`لو ${b('CJI3')} فيه أكثر من مشروع، تطلب منك الأداة اختيار المشروع أولًا`, 'If the CJI3 holds several projects, the Tool asks which one first')}</li>
<li>${t('تتعرف الأداة على الأعمدة من عناوينها.', 'The Tool finds the columns by their headings.')} ${t(`${b('—')}: لا يوجد ${b('Layout')} محدد.`, '—: no set layout.')}</li></ul>
${h(t('مثال: النتيجة بعد الرفع', 'Example: after adding the files'))}
<div class="box">${t('التكلفة حتى تاريخه', 'Cost to date')} <b class="big">${b('143,336,452')}</b><br>${t(`الفرق مع ${b('CJI3')}`, 'Difference to CJI3')} = <b class="big">${b('0 ✓')}</b></div>
${note(t(`إجمالي ${b('CJI3')} هو ${b('143,636,945')}، والفرق ${b('300,493')} خصومات على العميل تُحتسب مع الإيراد لا مع التكلفة.`, 'The CJI3 total is 143,636,945. The difference, 300,493, is client deductions: they go with revenue, not cost.'))}`;

  const p2 = `${step(false, 2, t('فصل التكلفة', 'Split'), t('تعرض الأداة تكلفة كل ملف من الملفات الخمسة', 'The Tool shows what each of the five files gets'), t(`الجدول مقسم بالألوان: كل لون ملف من الملفات الخمسة، وتحته حسابات ${b('GL')} التي تدخل فيه`, 'The table has one coloured band for each of the five files, with its GLs under it'), t(`لو ${b('GL')} في ملف غلط، غيّر ${b('Goes to')} ووافق، فتعيد الأداة الفصل (حوالي نصف دقيقة). وقواعد الربط في الأزرار أعلى الصفحة`, 'If a GL sits in the wrong file, change Goes to and confirm: the Tool splits again (about half a minute). The rules are on the buttons above'), t(`زر ${b('Orbit')} يعرض نفس الأرقام كصورة ثلاثية الأبعاد: اسحب لتلفّها، وبعجلة الماوس تكبّر. اضغط على دايرة تدخل جواها، وبعدين ${b('Split by')} تقسّمها بأي حاجة وبأي ترتيب زي الـ pivot (شهر، خامة، مورد، ${b('GL')}، ${b('WBS')})، و ${b('✕')} تشيل مستوى واحد. و ${b('Compare')} تقارن لحد ٤ قيم شهر بشهر`, 'Orbit shows the same figures as a 3D picture: drag to turn it, use the wheel to zoom. Click a circle to go inside it, then Split by cuts it by anything in any order, like a pivot table (month, material, supplier, GL, WBS), and ✕ drops one level. Compare puts up to four values side by side by month'), t(`في ${b('Indirect')}: ${b('✕')} يشيل ${b('GL')} من بند التكلفة، و ${b('+ GL')} يضيفه أو ينقله. بعدها نزّل ملفي ${b('G&A')} و ${b('Orders')} من جديد`, 'On Indirect, ✕ takes a GL off a cost element and + GL adds or moves it. After a change, download the G&A and Orders files again'), t(`زر ${b('Insights')} يعرض ما تراجعه قبل إقفال الشهر: مقارنة بالشهر السابق، وأكبر التغيرات، وسطور تحتاج مراجعة`, 'Insights shows what to check before closing the month: against last month, the biggest changes and lines worth a look'))}
${step(true, 3, t('التعديل قبل الإرسال', 'Adjust before sending'), t(`البنود غير المسجلة في ${b('CJI3')} لا تدخل إلا باختيارك`, 'What is not in CJI3 counts only if you add it'), t(`زر ${b('Tick all')} يضيف كل الشهور حتى شهر القطع، <b>ومنها شهر القطع</b>. أو افتح ${b('▸')} للاختيار بندًا بندًا`, 'Tick all adds every month up to the cut month, <b>the cut month included</b>. Or open ▸ and tick one by one'), t('ويمكن استبعاد الإهلاك من نفس المكان', 'Depreciation can be taken out in the same place'))}
${h(t('مثال', 'Example'))}
${table(
  [t('البند', 'Item'), t('المعلّق', 'Waiting'), t('المضاف', 'Added'), t('المعيار', 'Which ones')],
  [
    [
      t('مستخلصات مقاولين', 'Subcontractor certificates'),
      num('9,629,122'),
      num('7,561,562'),
      t('المعتمدة حتى أكتوبر', 'Approved, to October'),
    ],
    [t('أوامر شغل', 'Internal orders'), num('184,962'), num('183,702'), t('حتى أكتوبر', 'Up to October')],
  ]
)}
${note(t(`استخرج ${b('CJI3')} و ${b('ZINTC1')} في نفس الوقت، حتى لا يُحسب أمر شغل مرتين إذا تمت تسويته بينهما.`, 'Take CJI3 and ZINTC1 from SAP at the same time, so an order settled in between is not counted twice.'))}
<div class="box">${b('CJI3 143,636,945')}<br>${t(`+ المضاف ${b('7,745,264')}`, '+ added 7,745,264')}<br>${t(`− خصومات العميل ${b('300,493')}`, '− client deductions 300,493')}<br>= <b class="big">${b('151,081,715')}</b> <span class="note">${t('(فرق الجنيه الواحد ناتج عن التقريب)', '(the 1 difference is rounding)')}</span></div>
${step(false, 4, t('ملفات Excel', 'Excel files'), t(`أول سطر هو ${b('Summary')} (ملف ${b('Cost Register')}) وله زر ${b('Download')} خاص به. باقي الملفات ترسلها للفرق`, 'The first row is the Summary (the Cost Register file), with its own Download button. The other files go to the teams'), t(`أو اضغط ${b('Save all to a folder…')} (في ${b('Chrome')} و ${b('Edge')}) أو ${b('Download all (ZIP)')} لتحصل على الكل مرة واحدة`, 'Or press Save all to a folder… (Chrome and Edge) or Download all (ZIP) for all of them at once'), t(`${b('Summary')} مربوط بملفات الفرق: احتفظ بالملفات كلها في مجلد واحد وبنفس الأسماء (فك ضغط ${b('ZIP')} أولًا). عند فتحه اختر ${b('Update links')} فتظهر فيه الأكواد التي كتبتها الفرق`, 'The Summary is linked to the team files: keep all the files in one folder with the same names (extract the ZIP first). On opening it choose Update links, and the codes the teams typed show in it'), t(`إذا رفعت ${b('CJI3')} فقط تحصل على ملف واحد فيه ${b('Summary')} و ${b('Data')}، بدون ملفات للفرق`, 'With only the CJI3 you get one file, Summary and Data, and no team files'))}
${h(t('مثال: الملفات الناتجة', 'Example: the files'))}
${table(
  [t('الملف', 'File'), t('القيمة', 'Value')],
  [
    [mark('Summary · Cost Register'), mark('151,081,715', 'num y')],
    ['Material', num('60,054,046')],
    ['Subcontractors', num('68,436,121')],
    ['G&A', num('18,659,604')],
    ['Orders', num('3,931,944')],
    ['Assets', num('0')],
  ],
  [t('مجموع ملفات المصدر = Summary ✓', 'Total of the source files = Summary ✓'), num('151,081,715')]
)}
${h(t(`تصغير الملفات: ${b('Previous years')} (اختياري)`, 'Smaller files: Previous years (optional)'))}
${table(
  [t('السؤال', 'Question'), t('الإجابة', 'Answer')],
  [
    [
      t('متى أستخدمه؟', 'When?'),
      t(
        `عندما يكبر حجم الملفات. الخيار مقفول في الأصل، وتعلّم عليه في الخطوة ${b('4')}`,
        'When the files grow. It is off; tick it at step 4'
      ),
    ],
    [
      t('ماذا يُضم؟', 'What is rolled?'),
      t(
        `السنين السابقة في شيتات الشهور وشيت ${b('Data')} في ${b('Cost Register')}. لا يظهر لها تاريخ ولا رقم مستند ولا نص`,
        'Earlier years, on the month sheets and the Cost Register’s Data sheet: no date, document number or text for them'
      ),
    ],
    [
      t('ماذا لا يتغير؟', 'What stays?'),
      t(
        `الإجمالي، والسنة الحالية، وشيتا ${b('Coding')} و ${b('Data')} في ملفات المصدر`,
        'The totals, this year, and the Coding and Data sheets of the source files'
      ),
    ],
    [
      t('الرصيد الافتتاحي', 'Opening balance'),
      t(
        `${b('UE · HT · ZB · MD')} يظهر دائمًا في فترة ${b('Opening')} مستقلة`,
        'UE, HT, ZB and MD always show in their own Opening period'
      ),
    ],
  ]
)}`;

  const p3 = `${step(true, '✎', t('تكويد الملفات', 'Code the source files'), t(`تُكتب الأكواد في شيت ${b('Coding')} بكل ملف مصدر، سطر واحد لكل مادة أو بند، ويسري على جميع حركاته`, 'In each source file, type codes on the Coding sheet: one row per material or item, used on all its transactions'), t('الخلايا البرتقالية لم تُكوَّد بعد. يُرجى عدم حذف أي شيت أو عمود', 'Orange cells are not coded yet. Do not delete a sheet or a column'))}
${h(t('مثال: المواد', 'Example: materials'))}
${table(
  [t('الوصف', 'Description'), t('القيمة', 'Value'), ...codes],
  [
    [t('حديد تسليح 16مم', 'Rebar 16 mm'), num('16,031,126'), mark('S03'), mark('MAT'), mark('S03-01')],
    [t('حديد تسليح 10مم', 'Rebar 10 mm'), num('14,081,388'), mark('S03'), mark('MAT'), mark('S03-01')],
  ]
)}
${h(t(`مثال: المقاولين (بإضافة ${b('DIV')})`, 'Example: subcontractors (with DIV)'))}
${table(
  [t('البند', 'Item'), t('القيمة', 'Value'), mark('DIV'), ...codes],
  [[t('صب خرسانة مسلحة', 'Reinforced concrete'), num('23,874,365'), mark('DIV 03'), mark('S03'), mark('SUB'), mark('S03-02')]]
)}
<div class="box"><b>${t(`التكويد على مستوى الحركات ${b('(Transaction level)')}`, 'Transaction-level coding')}</b><br>${t(
    `عند الحاجة لكود مختلف لحركة واحدة، استخدم شيت ${b('Data')}: كل حركة في سطر بتاريخها وبياناتها. اكتب الكود في خلية الحركة فوق الكود القادم من ${b('Coding')}، فيتغير لون الخلية ويسري على هذه الحركة وحدها. ينطبق على ${b('PKG · MNL · Cost element')}، ويعود مع الملف إلى الأداة.`,
    'When one transaction needs another code, use the Data sheet: one row per transaction with its date and details. Type the code over the one coming from Coding: the cell changes colour and only that transaction takes it. This works for PKG, MNL and Cost element, and comes back to the Tool with the file.'
  )}</div>
${h(t(`مثال: نفس المادة في شيت ${b('Data')}`, 'Example: one material on the Data sheet'))}
${table(
  [t('الحركة', 'Transaction'), t('الاستخدام', 'Used for'), mark('PKG'), mark('Cost element'), t('المصدر', 'Code from')],
  [
    [num('1'), t('أساسات المبنى', 'Building foundations'), mark('S03'), mark('S03-01'), 'Coding'],
    [num('2'), t('أساسات المبنى', 'Building foundations'), mark('S03'), mark('S03-01'), 'Coding'],
    [num('3'), t('سور الموقع', 'Site fence'), mark('S07', 'o'), mark('S07-01', 'o'), t(`كُتب في ${b('Data')}`, 'Typed on Data')],
  ]
)}
${note(t('الأكواد للتوضيح فقط. استخدم أكواد الشركة.', "The codes are examples. Use your company's codes."))}
${h(t('بنود تأتي مكوَّدة تلقائيًا', 'Coded for you'))}
${table(
  [t('الملف', 'File'), t('البند', 'Item'), mark(t('الكود', 'Code'))],
  [
    ['Orders', 'Generator Cost', mark('SE-11')],
    ['Orders', 'Loader Cost', mark('SE-03')],
    ['Orders', 'Tractor Cost', mark('SE-17')],
    ['Orders', 'Microbus / Bus Rental', mark('TR-01')],
    ['G&A', t('المرتبات', 'Salaries'), mark('SF-01')],
  ]
)}
${note(t(`للتعديل: شيت ${b('Mapping')} في ملف ${b('G&A')} أو ${b('Orders')}.`, 'To change them: the Mapping sheet in the G&A or Orders file.'))}`;

  const p4 = `${step(false, 5, t('الدمج', 'Combine'), t(`ارفع الملفات المكوَّدة في خطوة ${b('Combine')}. تعرض الأداة المتبقي بدون كود، وأي كود جديد سمِّه أو اختر ${b('Later')}`, 'Drop the coded files on Combine. The Tool shows what is still not coded. Name a new code, or choose Later'), t(`ثم اضغط ${b('Download Cost Register')}`, 'Then press Download Cost Register'), t(`<b>احتفظ بهذا الملف</b>: يحمل بداخله كل حركات ${b('CJI3')} والأكواد`, '<b>Keep this file</b>: it holds every CJI3 line and every code'))}
${h(t(`مثال: ${b('PKG Summary')}`, 'Example: PKG Summary'))}
${table(
  [t('التصنيف', 'Class'), t('حتى تاريخه', 'To date'), '%'],
  [
    ['Direct cost', num('107,872,769'), num('71.4%')],
    ['Indirect cost', num('20,884,473'), num('13.8%')],
    ['Not coded', num('22,324,473'), num('14.8%')],
  ],
  [t('المجموع', 'Total'), num('151,081,715'), num('100%')]
)}
${h(t('الشهر التالي: ارفع هذه الملفات معًا', 'Next month: add these together'))}
${table(
  ['#', t('الملف', 'File')],
  [
    [num('1'), t(`ملف ${b('Cost Register')} للشهر السابق`, 'Last month’s Cost Register')],
    [
      num('2'),
      t(`${b('CJI3N')} من أول الشهر السابق حتى آخر الشهر الحالي`, 'CJI3N from the 1st of the previous month to the end of this month'),
    ],
    [num('3'), t(`باقي تقارير ${b('SAP')} كاملة`, 'The other SAP reports, in full')],
    [num('4'), t('أي ملف مصدر مكوَّد تأخر (إن وجد)', 'A coded source file that came late, if any')],
  ]
)}
${note(t(`في خطوة ${b('Files')} اضغط ${b('Add new SAP files')} وارفعها معًا، ثم ${b('Split the cost')}. <b>ارفع دائمًا Cost Register</b>: منه التاريخ والأكواد. على جهاز آخر أو بعد ${b('New project')}، بدونه لا تظهر إلا الشهور الموجودة في ${b('CJI3')} الجديد.`, 'On Files press Add new SAP files and add them together, then Split the cost. <b>Always add the Cost Register</b>: it carries the history and the codes. On another computer or after New project, without it only the months in the new CJI3 show.'))}
${h(t('حالات خاصة', 'Special cases'))}
${table(
  [t('الحالة', 'Case'), t('ما يحدث', 'What happens')],
  [
    [
      t('ملف مصدر لم يرجع', 'A source file did not come back'),
      t(
        `تأتي أكواده من ${b('Cost Register')}، والبنود الجديدة ${b('Not coded')}`,
        'Its codes come from the Cost Register; new items are Not coded'
      ),
    ],
    [
      t('ملف متأخر أو غير مكتمل', 'A late or half-filled file'),
      t('تُضاف أكواده فقط، والخانة الفارغة لا تمسح كودًا', 'Only its codes are added; an empty cell erases nothing'),
    ],
    [t('كود مختلف بين الملف و Cost Register', 'The file and the Cost Register disagree'), t('يؤخذ كود ملف المصدر', 'The source file wins')],
    [
      t('ملفات الأداتين القديمتين', 'Files of the old tools'),
      t(
        `ملفات ${b('Material 1.2')} و ${b('Subcontractor 2.7.2')} المكوَّدة تُقرأ أيضًا`,
        'Coded Material 1.2 and Subcontractor 2.7.2 files are read too'
      ),
    ],
    [
      t('ضياع ملف Cost Register', 'The Cost Register is lost'),
      t(
        `استخرج ${b('CJI3')} كاملًا مرة واحدة، وتعود الأكواد من ملفات المصدر`,
        'Download the full CJI3 once; codes come back from the source files'
      ),
    ],
  ]
)}
${note(t('أي تعديل يدوي داخل ملف Cost Register لا يعود إلى الأداة. راجع خطوة التعديل (رقم 3) كل شهر.', 'Edits typed into the Cost Register file do not come back to the Tool. Check Adjust (step 3) every month.'))}`;
  return [p1, p2, p3, p4];
}

function showGuide(lang) {
  let ar = true;
  try {
    ar = (lang || localStorage.getItem('crt:guideLang') || 'ar') === 'ar';
    localStorage.setItem('crt:guideLang', ar ? 'ar' : 'en');
  } catch (e) {
    ar = lang !== 'en';
  }
  let g = document.getElementById('ug');
  const from = g ? null : document.activeElement;
  if (!g) {
    g = document.createElement('div');
    g.id = 'ug';
    g.setAttribute('role', 'dialog');
    g.setAttribute('aria-modal', 'true');
    g.tabIndex = -1;
    document.body.appendChild(g);
    g.from = from;
  }
  g.dir = ar ? 'rtl' : 'ltr';
  g.lang = ar ? 'ar' : 'en';
  g.setAttribute('aria-label', ar ? 'دليل الاستخدام' : 'User guide');
  g.innerHTML = `<style>${GUIDE_CSS}</style><div class="ugbar"><b>${ar ? 'دليل الاستخدام' : 'User guide'}</b>
<button data-ug="ar" class="${ar ? 'on' : ''}" aria-pressed="${ar}" lang="ar">العربية</button><button data-ug="en" class="${ar ? '' : 'on'}" aria-pressed="${!ar}" lang="en">English</button>
<button data-ug="print">${ar ? 'طباعة / PDF' : 'Print / PDF'}</button><button data-ug="x" aria-label="${ar ? 'إغلاق' : 'Close'}">✕</button></div>${guidePages(
    ar
  )
    .map((p) => `<section>${p}</section>`)
    .join('')}`;
  g.scrollTop = 0;
  g.focus();
}
function closeGuide() {
  const g = document.getElementById('ug');
  if (!g) return;
  g.remove();
  if (g.from && g.from.isConnected) g.from.focus();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-ug]');
  if (!b) return;
  const a = b.dataset.ug;
  if (a === 'x') closeGuide();
  else if (a === 'print') window.print();
  else showGuide(a === 'open' ? '' : a);
});
// before the Tool's own keys: Esc closes the guide, and nothing under it reacts while it is open
window.addEventListener(
  'keydown',
  (e) => {
    if (!document.getElementById('ug')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeGuide();
    }
    if (e.key === 'Escape' || e.key === '/') e.stopPropagation();
  },
  true
);
