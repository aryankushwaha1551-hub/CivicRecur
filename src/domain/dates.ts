import type { Coverage } from './contracts.ts';

const DAY_MS = 86_400_000;
export function isCivilDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}
export function dayNumber(date: string): number {
  return Date.parse(date + 'T00:00:00Z') / DAY_MS;
}
export function shiftDay(date: string, days: number): string {
  return new Date((dayNumber(date) + days) * DAY_MS).toISOString().slice(0, 10);
}
export function validateCoverage(coverage: Coverage | null): void {
  if (coverage && (!isCivilDate(coverage.from) || !isCivilDate(coverage.through) || coverage.from > coverage.through)) {
    throw new Error('Invalid reporting coverage');
  }
}
export function covers(coverage: Coverage | null, from: string, through: string): boolean {
  return coverage !== null && coverage.from <= from && coverage.through >= through;
}
