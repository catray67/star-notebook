'use strict';
// Writes the unit list of app/units.js into cloud/bank.sql. `--check` only compares.
const fs=require('node:fs'),path=require('node:path'),U=require('../app/units.js');
const file=path.join(__dirname,'bank.sql'),sql=fs.readFileSync(file,'utf8');
const rows=Object.entries(U.list).map(([sub,list])=>'  '+list.map(([u,g])=>`('${sub}','${u}','${g}')`).join(',')).join(',\n');
if(!/-- units\n[\s\S]*?\n-- \/units/.test(sql))throw Error('no place for the units');
const next=sql.replace(/(-- units\n)[\s\S]*?(\n-- \/units)/,(_,a,b)=>a+'insert into private.bank_units(sub,unit,grade) values\n'+rows+';'+b);
if(process.argv.includes('--check')){if(next!==sql){console.error('cloud/bank.sql has an older unit list');process.exit(1);}console.log('unit list matches');}
else fs.writeFileSync(file,next);
