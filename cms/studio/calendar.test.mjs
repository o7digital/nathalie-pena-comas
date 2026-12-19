import test from 'node:test';
import assert from 'node:assert/strict';
import {validDate,dateFromParts,moveMonth,monthDays,calendarDay,isPastConcert,concertVisibility} from './public/calendar.js';
import { publicationRevision } from './publication-data.mjs';

test('manual calendar dates reject impossible days and preserve leap years',()=>{
 for(const invalid of ['2027-02-29','2028-02-30','2027-04-31','2027-13-01','2027-00-10','2027-1-1','',null])assert.equal(validDate(invalid),false,String(invalid));
 assert.equal(dateFromParts('29','2','2028'),'2028-02-29');
 assert.equal(dateFromParts('31','4','2027'),'');
 assert.equal(dateFromParts('1','1','2027'),'2027-01-01');
 assert.equal(dateFromParts('1.5','1','2027'),'');
 assert.equal(dateFromParts('','1','2027'),'');
});
test('month navigation crosses years without changing dates through local timezones',()=>{
 assert.equal(moveMonth('2026-12',1),'2027-01');assert.equal(moveMonth('2027-01',-1),'2026-12');
 const november=monthDays('2026-11');assert.equal(november.length,42);assert.equal(november[0],'2026-10-26');assert.equal(november[6],'2026-11-01');
 assert(monthDays('2028-02').includes('2028-02-29'));assert(!monthDays('2027-02').includes('2027-02-29'));
 assert.equal(new Set(november).size,42);
});

test('a concert stays current through its final day in Mexico City, regardless of visitor timezone',()=>{
 const first={date:'2028-02-28'},festival={...first,end_date:'2028-02-29'};
 const lastMinute=calendarDay(new Date('2028-03-01T05:59:59.999Z'));
 assert.equal(lastMinute,'2028-02-29');
 assert.equal(isPastConcert(first,lastMinute),true);
 assert.equal(isPastConcert(festival,lastMinute),false);
 assert.equal(isPastConcert(festival,calendarDay(new Date('2028-03-01T06:00:00Z'))),true);
 assert.equal(isPastConcert({...first,end_date:null},'2028-02-28'),false);
 assert.equal(isPastConcert({date:'2028-12-31'},'2029-01-01'),true);
});

test('changing only a concert end date changes the published revision, adding a null column does not',()=>{
 const row={id:'one',status:'published',date:'2028-01-02'};
 const revision=event=>publicationRevision({concerts:[event]});
 assert.equal(revision(row),revision({...row,end_date:null}));
 assert.notEqual(revision(row),revision({...row,end_date:'2028-01-04'}));
});

test('concert visibility distinguishes the public archive from manual removal and drafts',()=>{
 const row={status:'published',date:'2026-12-02',end_date:'2026-12-08'};
 assert.equal(concertVisibility(row,'2026-12-08'),'agenda');
 assert.equal(concertVisibility(row,'2026-12-09'),'archive');
 for(const day of ['2026-12-01','2026-12-20']){
  assert.equal(concertVisibility({...row,status:'archived'},day),'hidden');
  assert.equal(concertVisibility({...row,status:'draft'},day),'draft');
 }
 assert.equal(row.status,'published');
});
