export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatPace(secPerKm: number): string {
  if (!secPerKm || !Number.isFinite(secPerKm)) return '--:--';
  const rounded = Math.round(secPerKm);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function parsePaceToSeconds(paceText: string): number {
  const cleaned = paceText.trim().replace(/\/km$/i, '');
  if (!cleaned) return 0;
  if (cleaned.includes(':')) {
    const [mStr, sStr] = cleaned.split(':');
    const mins = Number(mStr);
    const secs = Number(sStr);
    if (Number.isFinite(mins) && Number.isFinite(secs) && mins >= 2 && mins <= 15) {
      return Math.round(mins * 60 + Math.max(0, Math.min(59, secs)));
    }
    return 0;
  }
  const asMin = Number(cleaned);
  if (Number.isFinite(asMin) && asMin >= 2 && asMin <= 15) {
    return Math.round(asMin * 60);
  }
  return 0;
}

export function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export function makeId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}
