'use strict';
// One name per thing (owner, 5.39): the bucket name shown to the user, and the Excel sheet that holds its coding.
// The stored bucket key (the bucket id in data files) does not change.
const BKNAME = { 'Fleet / transportation': 'Fleet / transport' };
const bkName = (id) => BKNAME[id] || id;
// an Excel sheet name can not hold / \ ? * [ ] : and is at most 31 characters
const codingSheet = (id) =>
  bkName(id)
    .replace(/[\\/?*[\]:]/g, '-')
    .slice(0, 24) + ' Coding';
module.exports = { BKNAME, bkName, codingSheet };
