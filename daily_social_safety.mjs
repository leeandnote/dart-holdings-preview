import {pathToFileURL} from 'node:url';

export function assertDailySendWindow(reportDate, now=new Date()){
  if(!/^\d{8}$/.test(reportDate))throw Error('Invalid daily report date');
  const iso=`${reportDate.slice(0,4)}-${reportDate.slice(4,6)}-${reportDate.slice(6,8)}`;
  const parsed=new Date(`${iso}T00:00:00Z`);
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==iso)throw Error('Invalid daily report date');
  const kst=new Date(now.getTime()+9*3600000);
  if(!Number.isFinite(kst.getTime()))throw Error('Invalid clock');
  const today=kst.toISOString().slice(0,10).replaceAll('-','');
  if(reportDate>today)throw Error('Future daily report is prohibited');
  if(reportDate===today&&kst.getUTCHours()*60+kst.getUTCMinutes()<20*60+10)
    throw Error('Daily social summary blocked before 20:10 KST; real-time alerts are separate');
}

export function ownershipMovement(previous,current){
  if(previous==null||current==null||!Number.isFinite(Number(previous))||!Number.isFinite(Number(current)))return '비교 수치가 확인되지 않았습니다';
  const a=Math.round(Number(previous)*100),b=Math.round(Number(current)*100);
  if(a===b)return '표시 자릿수 기준 변동이 없습니다';
  return b>a?'높아졌습니다':'낮아졌습니다';
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)assertDailySendWindow(process.argv[2]);
