import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {bundleHomeStyles} from './home_styles.mjs';
test('home CSS bundle preserves cascade order, content hash and repeat builds',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'home-css-'));
 try{
  fs.writeFileSync(path.join(dir,'base.css'),'body{color:black}');
  fs.writeFileSync(path.join(dir,'index.html'),'<html><head><style>body{color:white}</style><link rel="stylesheet" href="/base.css"><style>body{color:red}</style></head><body>hello</body></html>');
  const name=bundleHomeStyles(dir),css=fs.readFileSync(path.join(dir,name),'utf8');
  assert.ok(css.indexOf('white')<css.indexOf('black'));assert.ok(css.indexOf('black')<css.indexOf('red'));
  const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');assert.equal((html.match(/rel="stylesheet"/g)||[]).length,1);
  bundleHomeStyles(dir);assert.equal(fs.readFileSync(path.join(dir,'index.html'),'utf8'),html);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
