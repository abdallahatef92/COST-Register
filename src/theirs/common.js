'use strict';
// What the two ported report writers share with the Tool: a colour per period on Data, the first month's Changes sheet and
// the hidden mark the Tool looks for when the file comes back.
const PERIOD = ['FFF2CC', 'DDEBF7', 'E2EFDA', 'FCE4D6', 'E4DFEC', 'D9F2F2', 'F8D7E3', 'EAF0D6'];
function periodColours(buckets) {
  const list = [...new Set(buckets)];
  return (b) => (b === 'Pending' ? 'EDEDED' : PERIOD[list.indexOf(b) % PERIOD.length]);
}
function firstChanges(wb, title) {
  const ws = wb.addWorksheet('Changes', { properties: { tabColor: { argb: 'FFC55A11' } }, views: [{ showGridLines: false }] });
  title(ws, 'Changes since last month', 'First month of this file: nothing to compare yet.');
  ws.getColumn(1).width = 100;
}
function toolSheet(wb, info) {
  const ws = wb.addWorksheet('_tool', { state: 'veryHidden' });
  Object.entries(info).forEach(([k, v]) => ws.addRow([k, v]));
}
module.exports = { PERIOD, periodColours, firstChanges, toolSheet };
