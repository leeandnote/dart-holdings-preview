export const COLUMN_CRON = '0,25,50 12,21 * * *';

export function columnSlot(timestamp) {
  const date = new Date(timestamp + 9 * 3600000);
  const minute = date.getUTCHours() * 60 + date.getUTCMinutes();
  const slot = minute >= 360 && minute < 450 ? 'morning' : minute >= 1260 && minute < 1350 ? 'evening' : null;
  if (!slot) return null;
  const day = date.toISOString().slice(0, 10);
  return {date: day, slot, start: Date.parse(`${day}T${slot === 'morning' ? '06' : '21'}:00:00+09:00`)};
}

export async function dispatchColumn(env, timestamp, headers, request = fetch, actualTime = Date.now()) {
  const slot = columnSlot(timestamp), actual = columnSlot(actualTime);
  if (!slot || !actual || slot.date !== actual.date || slot.slot !== actual.slot) return {action: 'column-outside-window'};
  if (env.GITHUB_REPOSITORY !== 'leeandnote/dart-holdings-preview' || env.GITHUB_REF !== 'main') throw Error('Unexpected column destination');
  const base = `https://api.github.com/repos/${env.GITHUB_REPOSITORY}`;
  const ledger = await request(`${base}/contents/publishing-records/columns/${slot.date}-${slot.slot}.json?ref=main`, {headers: {...headers, Accept: 'application/vnd.github.raw+json'}});
  if (ledger.ok) {
    const state = await ledger.json();
    if (state.status === 'published') return {action: 'column-already-published', ...slot};
    if (state.status !== 'selected' || Date.parse(state.expiresAt) <= actualTime) return {action: 'column-needs-review', ...slot};
  } else if (ledger.status !== 404) throw Error(`Column ledger lookup failed: HTTP ${ledger.status}`);
  const workflow = `${base}/actions/workflows/site-deploy.yml`;
  const response = await request(`${workflow}/runs?branch=main&per_page=30`, {headers});
  if (!response.ok) throw Error(`Column runs lookup failed: HTTP ${response.status}`);
  const runs = (await response.json()).workflow_runs || [];
  // Any active site deployment owns the same concurrency group; retry later.
  if (runs.some(r => r.status !== 'completed')) return {action: 'column-site-busy', ...slot};
  const dispatched = await request(`${workflow}/dispatches`, {
    method: 'POST', headers: {...headers, 'Content-Type': 'application/json'},
    body: JSON.stringify({ref: 'main', inputs: {published_only: true, release_reserve: true, news_budget: '0'}}),
  });
  if (dispatched.status !== 204) throw Error(`Column dispatch failed: HTTP ${dispatched.status}`);
  return {action: 'column-dispatched', ...slot};
}
