import type { AuditInfo } from '../api/generated/model';
import { formatDateTime } from './format';
import { t } from './i18n';

/** Quién hizo el cambio: el correo del administrador, o "Sin registro" en datos anteriores a la auditoría. */
export const auditWho = (email: string | null | undefined): string => email || t('audit.unknown');

/** "Creado por ana@… el 4 dic 2026, 10:15" (y "· Modificado por …" si ya se editó). */
export function auditSummary(a: AuditInfo): string {
  const created = t('audit.createdBy', { who: auditWho(a.created_by_email), when: formatDateTime(a.created_at) });
  if (!a.updated_at) return created;
  return `${created} · ${t('audit.updatedBy', { who: auditWho(a.updated_by_email), when: formatDateTime(a.updated_at) })}`;
}
