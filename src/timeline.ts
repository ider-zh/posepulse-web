export const TIMELINE_KEY = 'posepulse-people-timeline-v1';
export type PeopleInterval = { id: string; start: number; end: number; people: number | null };
export class PeopleTimeline {
  rows: PeopleInterval[];
  private last: number | null = null;
  constructor(rows: PeopleInterval[] = []) { this.rows = rows.map(row => ({...row})); }
  observe(people: number | null, at: number, maxGap = 1800) {
    if (!Number.isFinite(at) || (this.last !== null && at < this.last)) return;
    if (this.last === null && this.rows.length) {
      const old = this.rows.at(-1)!;
      if (at > old.end) this.append(null, old.end, at);
    } else if (this.last !== null && at - this.last > maxGap) {
      this.extend(this.last + maxGap);
      this.append(null, this.last + maxGap, at);
    }
    const previous = this.rows.at(-1);
    if (previous && previous.people === people) this.extend(at);
    else {
      if (previous) this.extend(at);
      this.append(people, at, at);
    }
    this.last = at;
    this.rows = this.rows.slice(-200);
  }
  private extend(at: number) { const row = this.rows.at(-1); if (row) row.end = Math.max(row.end, at); }
  private append(people: number | null, start: number, end: number) {
    this.rows.push({id: `people-${start}-${this.rows.length}`, start, end, people});
  }
  clear() { this.rows = []; this.last = null; }
}
export function loadTimeline(): PeopleInterval[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(TIMELINE_KEY) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((r): r is PeopleInterval => !!r && typeof r.id === 'string' && Number.isFinite(r.start) && Number.isFinite(r.end) && r.end >= r.start && (r.people === null || Number.isInteger(r.people) && r.people >= 0 && r.people <= 100)).slice(-200);
  } catch { return []; }
}
export function saveTimeline(rows: PeopleInterval[]) { try { localStorage.setItem(TIMELINE_KEY, JSON.stringify(rows)); return true; } catch { return false; } }
export const intervalDuration = (ms: number) => `${Math.floor(Math.max(0, ms) / 60000)} 分 ${Math.floor(Math.max(0, ms) / 1000) % 60} 秒`;
