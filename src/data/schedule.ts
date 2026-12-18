import { readContent, localizedRecord, externalLink } from '../lib/cms';
import { calendarDay, isPastConcert, validDate } from '../../cms/studio/public/calendar.js';
import official from '../../cms/schedule-official-2026-11-08.json';
import translations from './schedule-translations.json';
import type { Locale } from './translations';

export type ConcertEvent = { id: string; date: string; end_date?: string; title: string; ensemble: string; venue: string; city: string; url: string; ticket_status: string };
// Spanish originals and dates transcribed from the artist's official schedule.
const localSchedule = official.events;
const cmsConcerts = await readContent('concerts');
const loadedSchedule: ConcertEvent[] = cmsConcerts === null ? localSchedule : cmsConcerts.map(row => {
 if (!row.date || !validDate(row.date)) throw new Error('Published concerts need a valid date.');
 if (row.end_date != null && (!validDate(row.end_date) || row.end_date < row.date)) throw new Error('A concert end date cannot precede its start.');
 return { id: row.id, date: row.date, ...(row.end_date ? { end_date: row.end_date } : {}), title: row.title, ensemble: row.ensemble || '', venue: row.venue || '', city: row.city || '', url: row.url ? externalLink(row.url) : '', ticket_status: row.ticket_status || 'none' };
});
// Published CMS records are authoritative, including cleared links and tickets
// marked as coming soon. The official schedule is only the no-CMS fallback.
const confirmedConcert = localSchedule.find(event => event.id === 'concert-2027-04-07')!;
export const schedule = loadedSchedule;
export const scheduleDay = calendarDay();
export const featuredConcert = schedule.find(event => event.id === confirmedConcert.id && !isPastConcert(event, scheduleDay));
export function concertText(event: ConcertEvent, field: 'title' | 'ensemble' | 'venue' | 'city', lang: Locale) {
 const fallback = lang === 'es' ? event[field] : (translations as Record<string, Record<string, string>>)[lang]?.[`content:concerts:${event.id}:${field}`] ?? event[field];
 return localizedRecord('concerts', event.id, field, lang, fallback);
}
