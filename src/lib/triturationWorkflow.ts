import { MalaxeurAssignment, OliveReception, ProductionBatch } from '../types/production';
import { Language } from './i18n';

export const UNPAID_CONFIRM_ERROR_AR =
  'لا يمكن تأكيد تسليم الزيت. يجب تسديد معلوم استقبال الزيت أولاً.';

export const UNPAID_CONFIRM_ERROR_FR =
  "Impossible de confirmer la livraison de l'huile. Veuillez d'abord régler les frais de réception des olives.";

export function formatTriturationConfirmError(
  rawMessage?: string | null,
  lang: Language = 'fr'
): string {
  const msg = String(rawMessage || '').trim();
  const isUnpaidError =
    msg.includes(UNPAID_CONFIRM_ERROR_AR) ||
    msg.includes('يجب تسديد معلوم استقبال الزيت') ||
    msg.includes('لا يمكن تأكيد تسليم الزيت') ||
    /r[ée]ception.*(impay|r[ée]gler|pay)/i.test(msg) ||
    /unpaid.*reception|frais de r[ée]ception/i.test(msg);

  if (isUnpaidError) {
    return lang === 'ar' ? UNPAID_CONFIRM_ERROR_AR : UNPAID_CONFIRM_ERROR_FR;
  }

  const isAlreadyConfirmed =
    msg.includes('confirmé et verrouillé') ||
    msg.includes('تأكيد هذه الدفعة مسبقاً') ||
    /already confirmed/i.test(msg);
  if (isAlreadyConfirmed) {
    return lang === 'ar'
      ? 'تم تأكيد هذه الدفعة مسبقاً ولا يمكن تأكيدها مرتين.'
      : 'Ce lot est déjà confirmé et verrouillé.';
  }

  if (msg) return msg;
  return lang === 'ar'
    ? 'حدث خطأ أثناء تأكيد الدفعة.'
    : 'Erreur lors de la confirmation du lot.';
}

export function validateMalaxeurNumber(raw: string | number): number | null {
  const str = String(raw ?? '').trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < 1) return null;
  return num;
}

export function findActiveMalaxeurConflict(
  assignments: MalaxeurAssignment[],
  malaxeurNumber: number,
  excludeReceptionId?: string
): MalaxeurAssignment | null {
  const active = (assignments || []).find(
    (a) =>
      a.status === 'ACTIVE' &&
      Number(a.malaxeur_number) === Number(malaxeurNumber) &&
      (!excludeReceptionId || a.reception_id !== excludeReceptionId)
  );
  return active || null;
}

export function getMalaxeurConflictMessage(clientName: string, lang: Language): string {
  const safeClient = (clientName || '').trim() || 'Client';
  if (lang === 'ar') {
    return `هذا المعلف مستعمل حالياً من طرف العميل ${safeClient}. هل خرجت العجينة الخاصة بهذا العميل من هذا المعلف؟`;
  }
  return `Ce malaxeur est actuellement utilisé par le client ${safeClient}. La pâte de ce client est-elle sortie de ce malaxeur ?`;
}

export function checkBatchPaymentEligibility(
  batch: Pick<
    ProductionBatch,
    'reception_id' | 'milling_fee_paid' | 'is_confirmed' | 'oil_quantity_kg' | 'oil_quantity_litres'
  >,
  receptions: OliveReception[],
  lang: Language = 'fr'
): { eligible: boolean; errorMessage?: string } {
  const unpaidError = lang === 'ar' ? UNPAID_CONFIRM_ERROR_AR : UNPAID_CONFIRM_ERROR_FR;

  if (batch.is_confirmed) {
    return {
      eligible: false,
      errorMessage:
        lang === 'ar'
          ? 'تم تأكيد هذه الدفعة مسبقاً ولا يمكن تأكيدها مرتين.'
          : 'Ce lot est déjà confirmé et verrouillé.',
    };
  }

  const linkedReception = (receptions || []).find((r) => r.id === batch.reception_id);
  if (linkedReception) {
    const isPaid =
      linkedReception.payment_status === 'PAYE' &&
      Number(linkedReception.remaining_amount_tnd ?? 0) <= 0.001;
    if (!isPaid) {
      return {
        eligible: false,
        errorMessage: unpaidError,
      };
    }
  } else if (!batch.milling_fee_paid) {
    return {
      eligible: false,
      errorMessage: unpaidError,
    };
  }

  if (Number(batch.oil_quantity_kg || 0) <= 0 && Number(batch.oil_quantity_litres || 0) <= 0) {
    return {
      eligible: false,
      errorMessage:
        lang === 'ar'
          ? 'يرجى إدخال كمية الزيت المنتجة أولاً قبل تأكيد التسليم.'
          : "Veuillez d'abord saisir la quantité d'huile produite avant de confirmer la livraison.",
    };
  }

  return { eligible: true };
}

function normalizeSearchText(val: string): string {
  return String(val || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function extractLocalIsoDateFromTimestamp(ts?: string | null): string {
  if (!ts) return '';
  const raw = String(ts).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getClientAutocompleteSuggestions(
  batches: ProductionBatch[],
  query: string,
  limit: number = 8
): string[] {
  const normQ = normalizeSearchText(query);
  const seen = new Map<string, string>();
  for (const b of batches || []) {
    const name = String(b.party_name || '').trim();
    if (!name) continue;
    const key = normalizeSearchText(name);
    if (!normQ || key.startsWith(normQ)) {
      if (!seen.has(key)) {
        seen.set(key, name);
      }
    }
  }
  return Array.from(seen.values())
    .sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }))
    .slice(0, Math.max(1, limit));
}

function parseTimestampMs(ts?: string | null, fallback = 0): number {
  if (!ts) return fallback;
  const ms = Date.parse(String(ts));
  return Number.isNaN(ms) ? fallback : ms;
}

/**
 * Trie l'historique de trituration en deux groupes distincts :
 * - En haut : lots non confirmés (!is_confirmed), du plus ancien au plus récent.
 * - En bas : lots confirmés (is_confirmed), du plus récemment confirmé au plus ancien.
 */
export function sortProductionBatchesHistory(batches: ProductionBatch[]): ProductionBatch[] {
  const unconfirmed: ProductionBatch[] = [];
  const confirmed: ProductionBatch[] = [];

  for (const b of batches || []) {
    if (b.is_confirmed) {
      confirmed.push(b);
    } else {
      unconfirmed.push(b);
    }
  }

  unconfirmed.sort((a, b) => {
    const ta = parseTimestampMs(a.started_at || a.created_at, Number.MAX_SAFE_INTEGER);
    const tb = parseTimestampMs(b.started_at || b.created_at, Number.MAX_SAFE_INTEGER);
    if (ta !== tb) return ta - tb;
    const ca = parseTimestampMs(a.created_at, Number.MAX_SAFE_INTEGER);
    const cb = parseTimestampMs(b.created_at, Number.MAX_SAFE_INTEGER);
    if (ca !== cb) return ca - cb;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  confirmed.sort((a, b) => {
    const ta = parseTimestampMs(
      a.confirmed_at || a.completed_at || a.updated_at || a.started_at || a.created_at,
      0
    );
    const tb = parseTimestampMs(
      b.confirmed_at || b.completed_at || b.updated_at || b.started_at || b.created_at,
      0
    );
    if (ta !== tb) return tb - ta;
    const ca = parseTimestampMs(a.created_at, 0);
    const cb = parseTimestampMs(b.created_at, 0);
    if (ca !== cb) return cb - ca;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });

  return [...unconfirmed, ...confirmed];
}

export function filterProductionBatchesHistory(
  batches: ProductionBatch[],
  params: { clientQuery?: string; dateFilter?: string }
): ProductionBatch[] {
  const normClient = normalizeSearchText(params.clientQuery || '');
  const cleanDate = String(params.dateFilter || '').trim();

  const filtered = (batches || []).filter((b) => {
    if (normClient) {
      const partyNorm = normalizeSearchText(b.party_name || '');
      if (!partyNorm.startsWith(normClient)) {
        return false;
      }
    }
    if (cleanDate) {
      const batchDate = extractLocalIsoDateFromTimestamp(
        b.started_at || b.created_at || b.confirmed_at
      );
      if (batchDate !== cleanDate) {
        return false;
      }
    }
    return true;
  });

  return sortProductionBatchesHistory(filtered);
}
