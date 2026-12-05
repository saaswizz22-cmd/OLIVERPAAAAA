import React, { useMemo, useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  CheckCircle,
  AlertTriangle,
  Receipt,
  Layers,
  Wand2,
} from 'lucide-react';
import {
  SalesTankAllocation,
  SalesVoucher,
  SalesVoucherCreateInput,
  SalesVoucherItem,
} from '../../types/production';
import { TankStockDetail } from '../../types/stock';
import { Language } from '../../lib/i18n';

interface SaleVoucherModalProps {
  tanks?: TankStockDetail[];
  editingVoucher?: SalesVoucher | null;
  operator: string;
  lang?: Language;
  onSave: (input: SalesVoucherCreateInput, editingVoucherId?: string) => Promise<void>;
  onClose: () => void;
}

const getLocalTodayIsoDate = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const createEmptyLine = (): {
  id: string;
  designation: string;
  quantity: string;
  unit_price_tnd: string;
} => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  designation: '',
  quantity: '1',
  unit_price_tnd: '',
});

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

export function computeEffectiveTankAvailability(
  tanks: TankStockDetail[],
  editingVoucher?: SalesVoucher | null
): Map<string, number> {
  const oldByTank = new Map<string, number>();
  if (editingVoucher && editingVoucher.status !== 'ANNULE') {
    for (const a of editingVoucher.tank_allocations || []) {
      const prev = oldByTank.get(a.tank_id) || 0;
      oldByTank.set(a.tank_id, round3(prev + Number(a.quantity || 0)));
    }
  }
  const map = new Map<string, number>();
  for (const t of tanks) {
    const base = Math.max(0, Number(t.current_quantity || 0));
    const restored = oldByTank.get(t.tank.id) || 0;
    map.set(t.tank.id, round3(base + restored));
  }
  return map;
}

export function validateSalesVoucherAllocations(params: {
  tanks: TankStockDetail[];
  allocations: SalesTankAllocation[];
  totalVoucherQty: number;
  editingVoucher?: SalesVoucher | null;
  lang?: Language;
}): string | null {
  const { tanks, allocations, totalVoucherQty, editingVoucher, lang = 'fr' } = params;
  const isAr = lang === 'ar';

  if (tanks.length === 0) {
    return isAr
      ? 'لا توجد أي خزانات / أكوام نشطة في إدارة المخزون. يرجى إنشاء خزان وتوفير مخزون أولاً.'
      : 'Aucune pile / cuve active disponible dans Gestion de Stock. Veuillez créer une cuve avec du stock avant de confirmer la vente.';
  }

  if (allocations.length === 0) {
    return isAr
      ? 'يرجى اختيار خزان / كومة واحدة على الأقل وتحديد الكمية المسحوبة منها.'
      : 'Veuillez sélectionner au moins une pile / cuve et saisir la quantité prélevée.';
  }

  const availability = computeEffectiveTankAvailability(tanks, editingVoucher);
  const tankLookup = new Map(tanks.map((t) => [t.tank.id, t]));

  let totalAllocated = 0;
  for (const alloc of allocations) {
    const qty = round3(Number(alloc.quantity || 0));
    const tankDetail = tankLookup.get(alloc.tank_id);
    const label = tankDetail
      ? `${tankDetail.tank.code} (${tankDetail.tank.name})`
      : alloc.tank_code || alloc.tank_id;
    const avail = availability.get(alloc.tank_id) ?? 0;

    if (!Number.isFinite(qty) || qty <= 0) {
      return isAr
        ? `يرجى إدخال كمية صالحة (> 0) للخزان ${label}.`
        : `Veuillez saisir une quantité valide (> 0) pour la pile / cuve ${label}.`;
    }
    if (avail <= 0) {
      return isAr
        ? `المخزون غير كافٍ في الخزان ${label} (المتوفر: 0.000 لتر).`
        : `Stock insuffisant dans la pile / cuve ${label} (disponible : 0.000 L).`;
    }
    if (qty > avail + 0.0001) {
      return isAr
        ? `الكمية المطلوبة من الخزان ${label} (${qty.toFixed(3)} لتر) تتجاوز المخزون المتوفر (${avail.toFixed(3)} لتر).`
        : `La quantité demandée sur la pile / cuve ${label} (${qty.toFixed(3)} L) dépasse le stock disponible (${avail.toFixed(3)} L).`;
    }
    totalAllocated = round3(totalAllocated + qty);
  }

  if (Math.abs(totalAllocated - round3(totalVoucherQty)) > 0.001) {
    const diff = round3(totalVoucherQty - totalAllocated);
    return isAr
      ? `إجمالي الكمية الموزعة (${totalAllocated.toFixed(3)} لتر) لا يطابق كمية الوصل (${totalVoucherQty.toFixed(3)} لتر). المتبقي للتوزيع: ${diff.toFixed(3)} لتر.`
      : `Le total alloué aux piles / cuves (${totalAllocated.toFixed(3)} L) ne correspond pas à la quantité du bon (${totalVoucherQty.toFixed(3)} L). Reste à allouer : ${diff.toFixed(3)} L.`;
  }

  return null;
}

export const SaleVoucherModal: React.FC<SaleVoucherModalProps> = ({
  tanks = [],
  editingVoucher = null,
  operator,
  lang = 'fr',
  onSave,
  onClose,
}) => {
  const isAr = lang === 'ar';
  const isEditing = Boolean(editingVoucher?.id);

  const [clientName, setClientName] = useState(editingVoucher?.client_name || '');
  const [clientPhone, setClientPhone] = useState(editingVoucher?.client_phone || '');
  const [voucherDate, setVoucherDate] = useState<string>(
    editingVoucher?.date || getLocalTodayIsoDate()
  );
  const [clientIdNumber, setClientIdNumber] = useState(editingVoucher?.client_id_number || '');
  const [taxId, setTaxId] = useState(editingVoucher?.tax_id || '');
  const [notes, setNotes] = useState(editingVoucher?.notes || '');
  const [lines, setLines] = useState(() => {
    if (editingVoucher && Array.isArray(editingVoucher.items) && editingVoucher.items.length > 0) {
      return editingVoucher.items.map((it, idx) => ({
        id: `edit-${idx}-${Date.now()}`,
        designation: it.designation,
        quantity: String(it.quantity),
        unit_price_tnd: String(it.unit_price_tnd),
      }));
    }
    return [createEmptyLine()];
  });

  const [selectedTanks, setSelectedTanks] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    if (editingVoucher && Array.isArray(editingVoucher.tank_allocations)) {
      for (const a of editingVoucher.tank_allocations) {
        if (a.tank_id && Number(a.quantity) > 0) {
          init[a.tank_id] = String(a.quantity);
        }
      }
    }
    return init;
  });

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeTanks = useMemo(() => {
    const previouslyAllocatedIds = new Set(
      (editingVoucher?.tank_allocations || []).map((a) => a.tank_id)
    );
    return tanks.filter(
      (t) => (t.tank.is_active && !t.tank.is_deleted) || previouslyAllocatedIds.has(t.tank.id)
    );
  }, [tanks, editingVoucher]);

  const effectiveAvailability = useMemo(
    () => computeEffectiveTankAvailability(activeTanks, editingVoucher),
    [activeTanks, editingVoucher]
  );

  const computedLines = useMemo(() => {
    return lines.map((line) => {
      const qty = Number.parseFloat(line.quantity);
      const unitPrice = Number.parseFloat(line.unit_price_tnd);
      const validQty = Number.isFinite(qty) && qty > 0 ? qty : 0;
      const validUnitPrice = Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : 0;
      const lineTotal = round3(validQty * validUnitPrice);
      return {
        ...line,
        qty: validQty,
        unitPrice: validUnitPrice,
        lineTotal,
      };
    });
  }, [lines]);

  const grandTotal = useMemo(() => {
    const sum = computedLines.reduce((acc, item) => acc + item.lineTotal, 0);
    return round3(sum);
  }, [computedLines]);

  const totalVoucherQty = useMemo(() => {
    const sum = computedLines.reduce((acc, item) => acc + item.qty, 0);
    return round3(sum);
  }, [computedLines]);

  const totalAllocatedQty = useMemo(() => {
    const sum = Object.values(selectedTanks).reduce((acc, val) => {
      const num = Number.parseFloat(val);
      return acc + (Number.isFinite(num) && num > 0 ? num : 0);
    }, 0);
    return round3(sum);
  }, [selectedTanks]);

  const remainingToAllocate = useMemo(
    () => round3(totalVoucherQty - totalAllocatedQty),
    [totalVoucherQty, totalAllocatedQty]
  );

  const handleAddLine = () => {
    setLines((prev) => [...prev, createEmptyLine()]);
  };

  const handleRemoveLine = (id: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  };

  const handleUpdateLine = (
    id: string,
    field: 'designation' | 'quantity' | 'unit_price_tnd',
    value: string
  ) => {
    setLines((prev) =>
      prev.map((line) => (line.id === id ? { ...line, [field]: value } : line))
    );
  };

  const handleToggleTank = (tankId: string) => {
    setSelectedTanks((prev) => {
      const next = { ...prev };
      if (Object.prototype.hasOwnProperty.call(next, tankId)) {
        delete next[tankId];
      } else {
        const avail = effectiveAvailability.get(tankId) ?? 0;
        const alreadyAllocatedOther = Object.entries(prev).reduce((s, [, v]) => {
          const n = Number.parseFloat(v);
          return s + (Number.isFinite(n) && n > 0 ? n : 0);
        }, 0);
        const rem = Math.max(0, round3(totalVoucherQty - alreadyAllocatedOther));
        const suggested = Math.min(avail, rem > 0 ? rem : 0);
        next[tankId] = suggested > 0 ? String(suggested) : '';
      }
      return next;
    });
  };

  const handleTankQtyChange = (tankId: string, value: string) => {
    setSelectedTanks((prev) => ({
      ...prev,
      [tankId]: value,
    }));
  };

  const handleFillRemainingForTank = (tankId: string) => {
    const avail = effectiveAvailability.get(tankId) ?? 0;
    const allocatedOthers = Object.entries(selectedTanks).reduce((s, [id, v]) => {
      if (id === tankId) return s;
      const n = Number.parseFloat(v);
      return s + (Number.isFinite(n) && n > 0 ? n : 0);
    }, 0);
    const needed = Math.max(0, round3(totalVoucherQty - allocatedOthers));
    const fillQty = round3(Math.min(avail, needed));
    setSelectedTanks((prev) => ({
      ...prev,
      [tankId]: fillQty > 0 ? String(fillQty) : '0',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!clientName.trim()) {
      setErrorMsg(isAr ? 'يرجى إدخال اسم الحريف.' : 'Veuillez saisir le nom du client.');
      return;
    }

    if (!voucherDate) {
      setErrorMsg(
        isAr
          ? 'يرجى اختيار تاريخ صالح للوصل.'
          : 'Veuillez sélectionner une date valide pour le bon.'
      );
      return;
    }

    const validItems: SalesVoucherItem[] = [];
    for (let i = 0; i < computedLines.length; i += 1) {
      const l = computedLines[i];
      if (!l.designation.trim()) {
        setErrorMsg(
          isAr
            ? `يرجى إدخال البيان أو اسم المادة للسطر رقم ${i + 1}.`
            : `Veuillez saisir la désignation de la ligne ${i + 1}.`
        );
        return;
      }
      if (!Number.isFinite(Number.parseFloat(l.quantity)) || l.qty <= 0) {
        setErrorMsg(
          isAr
            ? `يرجى إدخال كمية صالحة (> 0) للسطر رقم ${i + 1}.`
            : `Veuillez saisir une quantité valide (> 0) pour la ligne ${i + 1}.`
        );
        return;
      }
      if (
        l.unit_price_tnd.trim() === '' ||
        !Number.isFinite(Number.parseFloat(l.unit_price_tnd)) ||
        l.unitPrice < 0
      ) {
        setErrorMsg(
          isAr
            ? `يرجى إدخال سعر وحدة صالح للسطر رقم ${i + 1}.`
            : `Veuillez saisir un prix unitaire valide pour la ligne ${i + 1}.`
        );
        return;
      }
      validItems.push({
        designation: l.designation.trim(),
        quantity: l.qty,
        unit_price_tnd: l.unitPrice,
        total_price_tnd: l.lineTotal,
      });
    }

    if (isEditing && editingVoucher) {
      const paidAlready = Number(editingVoucher.paid_amount_tnd || 0);
      if (grandTotal + 0.001 < paidAlready) {
        setErrorMsg(
          isAr
            ? `لا يمكن أن يكون المبلغ الجديد (${grandTotal.toFixed(3)} د.ت) أقل من المبلغ المدفوع مسبقاً (${paidAlready.toFixed(3)} د.ت).`
            : `Le nouveau montant (${grandTotal.toFixed(3)} TND) ne peut pas être inférieur au montant déjà encaissé (${paidAlready.toFixed(3)} TND).`
        );
        return;
      }
    }

    const tankAllocations: SalesTankAllocation[] = Object.entries(selectedTanks).map(
      ([tankId, rawVal]) => {
        const tankDetail = activeTanks.find((t) => t.tank.id === tankId);
        const parsedQty = Number.parseFloat(rawVal);
        return {
          tank_id: tankId,
          tank_code: tankDetail?.tank.code,
          tank_name: tankDetail?.tank.name,
          quantity: Number.isFinite(parsedQty) ? round3(parsedQty) : 0,
        };
      }
    );

    const allocationError = validateSalesVoucherAllocations({
      tanks: activeTanks,
      allocations: tankAllocations,
      totalVoucherQty,
      editingVoucher,
      lang,
    });
    if (allocationError) {
      setErrorMsg(allocationError);
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave(
        {
          client_name: clientName.trim(),
          client_phone: clientPhone.trim() || undefined,
          client_id_number: clientIdNumber.trim() || undefined,
          tax_id: taxId.trim() || undefined,
          date: voucherDate,
          items: validItems,
          tank_allocations: tankAllocations,
          total_price_tnd: grandTotal,
          payment_status: editingVoucher?.payment_status || 'IMPAYE',
          notes: notes.trim() || undefined,
          operator,
        },
        editingVoucher?.id
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          (isAr
            ? 'حدث خطأ أثناء حفظ وصل البيع.'
            : 'Erreur lors de l’enregistrement du bon de vente.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const allocationMatched = Math.abs(remainingToAllocate) <= 0.001 && totalVoucherQty > 0;

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 erp-fade-enter"
    >
      <div className="erp-glass-surface rounded-t-3xl sm:rounded-3xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92dvh] erp-sheet-enter">
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#1c1730]/95 shrink-0">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>
        <div className="bg-[#1c1730]/95 text-white px-4 sm:px-6 py-3.5 sm:py-5 border-b border-violet-300/12 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-violet-500/20 border border-violet-400/30 flex items-center justify-center text-violet-300 shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black tracking-tight text-white truncate">
                {isEditing
                  ? isAr
                    ? `تعديل وصل البيع ${editingVoucher?.doc_number || ''}`
                    : `Modifier Bon de Vente ${editingVoucher?.doc_number || ''}`
                  : isAr
                  ? 'وصل بيع جديد'
                  : 'Nouveau Bon de Vente'}
              </h3>
              <p className="text-[11px] sm:text-xs text-violet-300/70 truncate">
                {isAr
                  ? 'مرتبط بمخزون الخزانات / الأكوام — يتم التحقق والخصم آلياً عند الحفظ'
                  : 'Connecté à Gestion de Stock → Piles / Cuves — vérification et déduction automatiques'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 shrink-0 flex items-center justify-center text-violet-300/70 hover:text-white hover:bg-white/[0.08] rounded-xl transition-colors cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 sm:p-6 pb-safe sm:pb-6 space-y-5 flex-1 overflow-y-auto"
        >
          {errorMsg && (
            <div className="p-3 bg-rose-500/15 border border-rose-400/30 rounded-xl flex items-center gap-2 text-rose-200 text-sm font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-300" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Client & Date Info */}
          <div className="bg-[#151126]/80 p-4 rounded-2xl border border-violet-300/12 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase tracking-wider text-violet-200/80">
                {isAr ? 'معلومات الحريف والتاريخ' : 'Informations Client & Date'}
              </h4>
              <span className="text-[11px] font-bold text-violet-300/60">
                {isAr
                  ? '* اسم الحريف والتاريخ فقط إجباريان'
                  : '* Seul le nom du client et la date sont obligatoires'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-1">
                <label className="block text-xs font-bold uppercase text-violet-200/75 mb-1">
                  {isAr ? 'اسم الحريف *' : 'Nom du client *'}
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder={isAr ? 'مثال: شركة زيتون تونس' : 'Ex: Société Olives Tunis'}
                  className="w-full px-3.5 py-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-sm font-semibold text-white placeholder-violet-300/40 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-violet-200/75 mb-1">
                  {isAr ? 'رقم الهاتف' : 'Numéro de téléphone'}
                </label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder={isAr ? 'مثال: 55 123 456' : 'Ex: 55 123 456'}
                  className="w-full px-3.5 py-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-sm font-semibold text-white placeholder-violet-300/40 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-violet-200/75 mb-1">
                  {isAr ? 'تاريخ الوصل *' : 'Date du bon *'}
                </label>
                <input
                  type="date"
                  required
                  value={voucherDate}
                  onChange={(e) => setVoucherDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                />
              </div>
            </div>

            {/* Optional Administrative & Fiscal Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-violet-300/12">
              <div>
                <label className="block text-xs font-bold uppercase text-violet-300/65 mb-1">
                  {isAr ? 'رقم بطاقة التعريف (اختياري)' : 'Numéro ID (Optionnel)'}
                </label>
                <input
                  type="text"
                  value={clientIdNumber}
                  onChange={(e) => setClientIdNumber(e.target.value)}
                  placeholder={
                    isAr
                      ? 'ب.ت.و / جواز سفر (اختياري)'
                      : 'CIN / N° Passeport / ID (facultatif)'
                  }
                  className="w-full px-3.5 py-2 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-sm text-white placeholder-violet-300/40 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-violet-300/65 mb-1">
                  {isAr ? 'المعرّف الجبائي (اختياري)' : 'Matricule fiscal (Optionnel)'}
                </label>
                <input
                  type="text"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  placeholder={
                    isAr ? 'مثال: 1234567/A/M/000 (اختياري)' : 'Ex: 1234567/A/M/000 (facultatif)'
                  }
                  className="w-full px-3.5 py-2 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-sm text-white placeholder-violet-300/40 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                />
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-violet-200/80">
                {isAr
                  ? 'تفاصيل البيع (الكمية باللتر / المواد)'
                  : 'Détails de la vente (Articles / Quantités)'}
              </h4>
              <button
                type="button"
                onClick={handleAddLine}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 border border-violet-400/25 rounded-full text-xs font-bold transition-colors cursor-pointer min-h-[38px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? 'إضافة سطر' : 'Ajouter une ligne'}</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {computedLines.map((line, index) => (
                <div
                  key={line.id}
                  className="p-3.5 bg-[#151126]/80 border border-violet-300/12 rounded-2xl grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
                >
                  <div className="md:col-span-5">
                    <label className="block text-[11px] font-bold uppercase text-violet-300/70 mb-1">
                      {isAr ? `البيان #${index + 1} *` : `Désignation #${index + 1} *`}
                    </label>
                    <input
                      type="text"
                      required
                      value={line.designation}
                      onChange={(e) => handleUpdateLine(line.id, 'designation', e.target.value)}
                      placeholder={
                        isAr
                          ? 'مثال: زيت زيتون بكر ممتاز (لتر)...'
                          : 'Ex: Huile d’Olive Extra Vierge (Litres)...'
                      }
                      className="w-full px-3 py-2 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-sm font-semibold text-white placeholder-violet-300/40 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold uppercase text-violet-300/70 mb-1">
                      {isAr ? 'الكمية (لتر) *' : 'Quantité (L) *'}
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      required
                      value={line.quantity}
                      onChange={(e) => handleUpdateLine(line.id, 'quantity', e.target.value)}
                      className="w-full px-3 py-2 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-sm font-bold text-white font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold uppercase text-violet-300/70 mb-1">
                      {isAr ? 'سعر الوحدة (د.ت) *' : 'Prix Unit. (TND) *'}
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      min="0"
                      required
                      value={line.unit_price_tnd}
                      onChange={(e) =>
                        handleUpdateLine(line.id, 'unit_price_tnd', e.target.value)
                      }
                      placeholder="0.000"
                      className="w-full px-3 py-2 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-sm font-bold text-white font-mono placeholder-violet-300/40 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold uppercase text-violet-300/70 mb-1">
                      {isAr ? 'المبلغ الجملي' : 'Prix Total'}
                    </label>
                    <div
                      className={`w-full px-3 py-2 bg-emerald-500/15 border border-emerald-400/25 rounded-xl text-sm font-black text-emerald-300 font-mono ${
                        isAr ? 'text-left' : 'text-right'
                      } tabular-nums`}
                    >
                      {line.lineTotal.toFixed(3)}
                    </div>
                  </div>
                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(line.id)}
                      disabled={lines.length === 1}
                      title={isAr ? 'حذف هذا السطر' : 'Supprimer cette ligne'}
                      className="w-full md:w-auto px-3 md:px-2 py-2 text-violet-300/70 md:text-violet-300/50 hover:text-rose-300 hover:bg-rose-500/15 border border-violet-300/15 md:border-transparent rounded-xl disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 min-h-[40px]"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span className="md:hidden text-xs font-bold">
                        {isAr ? 'حذف السطر' : 'Supprimer'}
                      </span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Multi-Pile / Cuve Stock Allocation */}
          <div className="bg-[#151126]/85 p-4 rounded-2xl border border-violet-400/25 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
                <h4 className="text-xs font-black uppercase tracking-wider text-white">
                  {isAr
                    ? 'السحب من المخزون (الخزانات / الأكوام) *'
                    : 'Prélèvement Stock — Piles / Cuves *'}
                </h4>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                <span className="px-2.5 py-1 rounded-lg bg-[#1c1730] border border-violet-300/15 text-violet-200 font-bold">
                  {isAr ? 'كمية الوصل:' : 'Qté bon:'} {totalVoucherQty.toFixed(3)} L
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg border font-black ${
                    allocationMatched
                      ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                      : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                  }`}
                >
                  {isAr ? 'الموزع:' : 'Alloué:'} {totalAllocatedQty.toFixed(3)} L
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg border font-black ${
                    allocationMatched
                      ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                      : 'bg-rose-500/15 border-rose-400/30 text-rose-300'
                  }`}
                >
                  {isAr ? 'المتبقي للتوزيع:' : 'Reste à allouer:'}{' '}
                  {remainingToAllocate.toFixed(3)} L
                </span>
              </div>
            </div>

            {activeTanks.length === 0 ? (
              <div className="p-3 bg-rose-500/10 border border-rose-400/25 rounded-xl text-xs text-rose-200 font-semibold">
                {isAr
                  ? 'لا توجد خزانات نشطة حالياً في إدارة المخزون. يرجى إضافة خزان أو توفير زيت في الخزانات أولاً.'
                  : 'Aucune pile / cuve active détectée dans Gestion de Stock. Créez une cuve avec du stock disponible pour émettre un bon de vente.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeTanks.map((tankDetail) => {
                  const tankId = tankDetail.tank.id;
                  const isSelected = Object.prototype.hasOwnProperty.call(selectedTanks, tankId);
                  const avail = effectiveAvailability.get(tankId) ?? 0;
                  const enteredRaw = selectedTanks[tankId] ?? '';
                  const enteredNum = Number.parseFloat(enteredRaw);
                  const hasValidNum = Number.isFinite(enteredNum) && enteredNum > 0;
                  const exceedsStock = isSelected && hasValidNum && enteredNum > avail + 0.0001;

                  return (
                    <div
                      key={tankId}
                      className={`p-3 rounded-xl border transition-colors ${
                        exceedsStock
                          ? 'bg-rose-500/10 border-rose-400/45'
                          : isSelected
                          ? 'bg-emerald-500/10 border-emerald-400/35'
                          : 'bg-[#120f1e]/80 border-violet-300/15'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={avail <= 0 && !isSelected}
                            onChange={() => handleToggleTank(tankId)}
                            className="w-4 h-4 rounded accent-emerald-500 shrink-0 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-black text-white truncate">
                              {tankDetail.tank.code} · {tankDetail.tank.name}
                            </div>
                            <div
                              className={`text-[11px] font-mono font-bold ${
                                avail > 0 ? 'text-emerald-300' : 'text-rose-300/80'
                              }`}
                            >
                              {isAr ? 'المتوفر:' : 'Disponible:'} {avail.toFixed(3)} L
                            </div>
                          </div>
                        </label>
                        {isSelected && avail > 0 && (
                          <button
                            type="button"
                            onClick={() => handleFillRemainingForTank(tankId)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-[10px] font-bold text-violet-100 shrink-0 cursor-pointer"
                            title={
                              isAr ? 'تعبئة الكمية المتبقية' : 'Remplir le reste à allouer'
                            }
                          >
                            <Wand2 className="w-3 h-3" />
                            <span>{isAr ? 'الباقي' : 'Reste'}</span>
                          </button>
                        )}
                      </div>

                      {isSelected && (
                        <div className="mt-2.5">
                          <label className="block text-[10px] font-bold uppercase text-violet-200/75 mb-1">
                            {isAr ? 'الكمية المسحوبة (لتر)' : 'Quantité prélevée (L)'}
                          </label>
                          <input
                            type="number"
                            step="0.001"
                            min="0.001"
                            max={avail > 0 ? avail : undefined}
                            value={enteredRaw}
                            onChange={(e) => handleTankQtyChange(tankId, e.target.value)}
                            placeholder="0.000"
                            className={`w-full px-3 py-1.5 bg-[#120f1e] border rounded-lg text-xs font-mono font-black text-white focus:outline-none focus:ring-2 ${
                              exceedsStock
                                ? 'border-rose-400 focus:ring-rose-500/40'
                                : 'border-emerald-400/35 focus:ring-emerald-500/30'
                            }`}
                          />
                          {exceedsStock && (
                            <p className="text-[10px] font-bold text-rose-300 mt-1">
                              {isAr
                                ? `يتجاوز المتوفر (${avail.toFixed(3)} لتر)`
                                : `Dépasse le stock disponible (${avail.toFixed(3)} L)`}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Notes + Total */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center pt-1">
            <div>
              <label className="block text-xs font-bold uppercase text-violet-300/70 mb-1">
                {isAr ? 'ملاحظات (اختياري)' : 'Observations (Optionnel)'}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  isAr ? 'ملاحظة أو توضيح على الوصل...' : 'Remarque ou précision sur le bon...'
                }
                className="w-full px-3.5 py-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-sm text-white placeholder-violet-300/40 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-400"
              />
            </div>

            <div className="p-4 rounded-2xl bg-[#1c1730] border border-violet-400/25 text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase font-bold text-violet-300/75 tracking-wider">
                  {isAr ? 'المبلغ الجملي للوصل' : 'Montant Total du Bon'}
                </div>
                <div className="text-[11px] text-emerald-300 font-semibold mt-0.5">
                  {isAr
                    ? 'خصم آلي من الخزانات المختارة عند التأكيد'
                    : 'Déduction atomique sur les piles / cuves sélectionnées'}
                </div>
              </div>
              <div className={isAr ? 'text-left' : 'text-right'}>
                <span className="text-2xl font-black text-emerald-300 font-mono tabular-nums">
                  {grandTotal.toFixed(3)}
                </span>
                <span
                  className={`text-xs font-bold text-violet-200/80 ${isAr ? 'mr-1' : 'ml-1'}`}
                >
                  {isAr ? 'د.ت' : 'TND'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 pt-3 border-t border-violet-300/12">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 bg-white/[0.05] hover:bg-white/[0.1] border border-violet-300/18 text-violet-100 font-bold text-sm rounded-full transition-colors cursor-pointer min-h-[44px]"
            >
              {isAr ? 'إلغاء' : 'Annuler'}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="erp-pill-cta px-6 py-2.5 text-white font-black text-sm rounded-full transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer min-h-[44px]"
            >
              <CheckCircle className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? isAr
                    ? 'جاري التسجيل...'
                    : 'Enregistrement...'
                  : isEditing
                  ? isAr
                    ? 'حفظ التعديلات وتحديث المخزون'
                    : 'Enregistrer les Modifications'
                  : isAr
                  ? 'حفظ وصل البيع وخصم المخزون'
                  : 'Enregistrer le Bon de Vente'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
