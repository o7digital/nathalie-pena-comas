import { isPastConcert } from '../../cms/studio/public/calendar.js';

// Astro supplies both localized formats. Only the active format is in the DOM.
// Use the same transition for server responses and tabs left open overnight.
export function refreshSchedule(section, today) {
 const expired = row => isPastConcert({date: row.dataset.concertDate, end_date: row.dataset.concertEnd}, today);
 const featured = section.querySelector('.concert-spotlight');
 const featuredEnded = Boolean(featured && expired(featured));
 if (featuredEnded) featured.remove();

 const archive = section.querySelector('[data-official-links="concerts"]');
 const list = archive.querySelector('ul');
 const rows = Array.from(section.querySelectorAll('.concert'));
 const past = rows.filter(expired);
 if (!past.length) return {featuredEnded};

 for (const row of past) {
  const item = row.querySelector('template').content.firstElementChild;
  // A multi-day event can have started before an already archived concert.
  const next = Array.from(list.children).find(entry =>
   entry.querySelector('time').getAttribute('datetime') < row.dataset.concertDate);
  list.insertBefore(item, next || null);
  row.remove();
 }
 archive.hidden = false;
 const upcoming = rows.filter(row => !expired(row));
 const first = section.querySelector('.concert-list');
 for (const row of upcoming.slice(0,4)) if (row.parentNode !== first) first.append(row);
 const more = section.querySelector('.concert-more');
 if (upcoming.length > 4) more.querySelector('small').textContent = '+ ' + (upcoming.length - 4);
 else more?.remove();
 section.querySelector('.concert-empty').hidden = upcoming.length > 0;
 return {featuredEnded};
}
