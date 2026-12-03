import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dashboardStats,sparkline} from './home_dashboard.mjs';
import {calendarData,kstToday} from './site/calendar-events.mjs';
import {calendarHtml,monthHtml,upcoming} from './site/home-calendar-model.mjs';
test('dashboard uses unique receipts, current week and missing-day gaps',()=>{
 const row={date:'20261202',receiptNo:'20261202000001',category:'5%보고',name:'회사'};
 const stats=dashboardStats([row,row,{...row,date:'20261127',receiptNo:'20261127000001'},{...row,date:'20261204',receiptNo:'20261204000001'}],'2026-12-03');
 assert.equal(stats.total,2);assert.equal(stats.groups[0].week,1);assert.equal(stats.groups[0].count,1);
 assert.equal(stats.groups[0].trend.at(-1).count,null);
 assert.match(sparkline(stats.groups[0].trend,'5%'),/circle/);
});
test('shared calendar merges official and automatic events without duplicates',()=>{
 const sample={id:'test',date:'2026-12-10',title:'테스트 뉴스',status:'scheduled',sourceUrl:'https://example.com',type:'industry',region:'KR'};
 const result=calendarData({events:[sample,sample]});
 assert.equal(result.events.filter(e=>e.title===sample.title).length,1);
 assert.ok(result.events.some(e=>e.title.includes('네 마녀')));
 assert.ok(result.events.some(e=>e.title.includes('FOMC')));
 assert.ok(upcoming(result.events,'2026-12-03').length<=6);
 assert.match(calendarHtml(result.events,'2026-12-03'),/공식|규칙/);
 assert.match(monthHtml(result.events,'2026-12-03'),/aria-current="date"/);
 assert.equal(calendarHtml([],'2026-12-03'),'');
 assert.equal(kstToday(new Date('2026-12-02T21:00:00Z')),'2026-12-03');
});
