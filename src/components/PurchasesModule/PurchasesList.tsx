import React, { useState } from 'react';
import {
  Plus,
  FileSpreadsheet,
  Printer,
  Receipt,
  Search,
  CheckCircle2,
  Clock,
  RefreshCw,
  FileText,
  DollarSign,
  AlertTriangle,
} from 'lucide-react';
import { PurchaseBatch, PurchasePayment } from '../../types/production';
import { Language, formatPaymentStatusLabel } from '../../lib/i18n';
import { buildSupplierStatementLine, normalizeSupplierKey } from '../../lib/statements';

interface PurchasesListProps {
  purchases: PurchaseBatch[];
  purchasePayments?: PurchasePayment[];
  legacyPayeFallback?: boolean;
  canCreate?: boolean;
  canPay?: boolean;
  canExport?: boolean;
  lang: Language;
  onNewPurchase: () => void;
  onRecordPayment?: (purchase: PurchaseBatch) => void;
  onOpenSupplierStatement?: (supplierKey?: string) => void;
  onTogglePaymentStatus?: (purchaseId: string, nextStatus: 'PAYE' | 'IMPAYE') => Promise<void>;
  onPrintPurchase: (purchase: PurchaseBatch) => void;
  onPrintPurchaseRP80?: (purchase: PurchaseBatch) => void;
  onExportExcel: () => void;
}

function formatDateSafe(val?: string | null): string {
  if (!val) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const [y, m, d] = val.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(val);
  return Number.isNaN(dt.getTime()) ? val : dt.toLocaleDateString('fr-TN');
}

export const PurchasesList: React.FC<PurchasesListProps> = ({
  purchases,
  purchasePayments = [],
  legacyPayeFallback = false,
  canCreate = false,
  canPay = false,
  canExport = false,
  lang,
  onNewPurchase,
  onRecordPayment,
  onOpenSupplierStatement,
  onTogglePaymentStatus,
  onPrintPurchase,
  onPrintPurchaseRP80,
  onExportExcel,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const enrichedPurchases = purchases.map((p) =>
    buildSupplierStatementLine(p, purchasePayments, { legacyPayeFallback })
  );

  const filteredPurchases = enrichedPurchases.filter((line) => {
    const p = line.purchase;
    const matchesSearch =
      p.doc_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.supplier_name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = filterType === 'ALL' || p.item_type === filterType;
    return matchesSearch && matchesType;
  });

  const totalOlivesKg = purchases
    .filter((p) => p.item_type === 'OLIVES')
    .reduce((acc, p) => acc + Number(p.quantity || 0), 0);

  const totalOilLitres = purchases
    .filter((p) => p.item_type === 'HUILE_VRAC')
    .reduce((acc, p) => acc + Number(p.quantity || 0), 0);

  const totalAmountTnd = purchases.reduce((acc, p) => acc + Number(p.total_price_tnd || 0), 0);
  const totalUnpaidTnd = enrichedPurchases.reduce(
    (acc, line) => acc + line.remainingAmountTnd,
    0
  );

  const handleTogglePay = async (p: PurchaseBatch) => {
    if (!onTogglePaymentStatus || !canPay) return;
    const nextStatus = p.payment_status === 'PAYE' ? 'IMPAYE' : 'PAYE';
    setUpdatingId(p.id);
    try {
      await onTogglePaymentStatus(p.id, nextStatus);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="erp-glass-card p-4 rounded-2xl">
          <span className="text-[11px] font-bold text-violet-300/75 uppercase tracking-wider block">
            {lang === 'ar' ? 'إجمالي شراء الزيتون' : 'Olives Achetées'}
          </span>
          <span className="text-xl sm:text-2xl font-black text-white font-mono tabular-nums mt-1 block">
            {totalOlivesKg.toLocaleString()}{' '}
            <span className="text-xs font-normal text-violet-300/70">KG</span>
          </span>
        </div>

        <div className="erp-glass-card p-4 rounded-2xl border-amber-400/20">
          <span className="text-[11px] font-bold text-violet-300/75 uppercase tracking-wider block">
            {lang === 'ar' ? 'إجمالي شراء الزيت الصافي' : 'Huile Achetée en Vrac'}
          </span>
          <span className="text-xl sm:text-2xl font-black text-amber-300 font-mono tabular-nums mt-1 block">
            {totalOilLitres.toLocaleString()}{' '}
            <span className="text-xs font-normal text-violet-300/70">L</span>
          </span>
        </div>

        <div className="erp-glass-card p-4 rounded-2xl border-rose-400/20">
          <span className="text-[11px] font-bold text-violet-300/75 uppercase tracking-wider block">
            {lang === 'ar' ? 'إجمالي المبالغ المصروفة' : 'Dépenses Totales d’Achat'}
          </span>
          <span className="text-xl sm:text-2xl font-black text-rose-300 font-mono tabular-nums mt-1 block">
            {totalAmountTnd.toLocaleString(undefined, {
              minimumFractionDigits: 3,
              maximumFractionDigits: 3,
            })}{' '}
            <span className="text-xs font-normal text-violet-300/70">TND</span>
          </span>
        </div>

        <div className="erp-glass-card p-4 rounded-2xl border-amber-400/25 bg-amber-500/[0.08]">
          <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wider block">
            {lang === 'ar' ? 'المستحقات غير الخالصة' : 'En Attente de Règlement'}
          </span>
          <span className="text-xl sm:text-2xl font-black text-amber-200 font-mono tabular-nums mt-1 block">
            {totalUnpaidTnd.toLocaleString(undefined, {
              minimumFractionDigits: 3,
              maximumFractionDigits: 3,
            })}{' '}
            <span className="text-xs font-normal text-amber-300/80">TND</span>
          </span>
        </div>
      </div>

      {/* Action Bar */}
      <div className="erp-glass-card p-4 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1">
            <Search className={`w-4 h-4 text-violet-300/60 ${lang === 'ar' ? 'right-3' : 'left-3'} absolute top-1/2 -translate-y-1/2`} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'بحث برقم الوصل أو اسم المزود...'
                  : 'Rechercher par n° de bon ou fournisseur...'
              }
              className={`w-full min-h-[42px] ${lang === 'ar' ? 'pr-9 pl-3' : 'pl-9 pr-3'} py-2.5 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-xs font-medium text-white placeholder-violet-300/40 focus:outline-none focus:ring-2 focus:ring-violet-500/30`}
            />
          </div>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="min-h-[42px] px-3 py-2 bg-[#120f1e]/90 border border-violet-300/20 rounded-xl text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-violet-500/30"
          >
            <option value="ALL">{lang === 'ar' ? 'جميع المشتريات' : 'Tous les produits'}</option>
            <option value="OLIVES">{lang === 'ar' ? 'الزيتون فقط' : 'Olives seules'}</option>
            <option value="HUILE_VRAC">{lang === 'ar' ? 'الزيت السائب فقط' : 'Huile seule'}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenSupplierStatement && (
            <button
              type="button"
              onClick={() => onOpenSupplierStatement()}
              className="min-h-[42px] px-3.5 py-2 bg-white/[0.06] hover:bg-white/[0.12] border border-violet-300/20 text-amber-300 rounded-full text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'ar' ? 'كشف حساب المزود' : 'Relevé Fournisseur'}
              </span>
            </button>
          )}

          {canExport && (
            <button
              type="button"
              onClick={onExportExcel}
              className="min-h-[42px] px-3.5 py-2 bg-white/[0.06] hover:bg-white/[0.12] border border-violet-300/20 rounded-full text-xs font-bold text-violet-100 flex items-center gap-1.5 transition cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>{lang === 'ar' ? 'إكسل' : 'Excel'}</span>
            </button>
          )}

          {canCreate && (
            <button
              type="button"
              onClick={onNewPurchase}
              className="flex-1 sm:flex-initial min-h-[42px] erp-pill-cta px-4 py-2 text-white rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{lang === 'ar' ? 'تسجيل شراء جديد' : 'Nouvel Achat (BON-ACH)'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Smartphone Cards (< md) + Desktop Table (>= md) */}
      <div className="erp-glass-surface rounded-2xl overflow-hidden">
        <div className="md:hidden divide-y divide-violet-300/10">
          {filteredPurchases.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-violet-300/50">
              {lang === 'ar'
                ? 'لا توجد أي عملية شراء مسجلة حالياً.'
                : "Aucun bon d'achat enregistré pour le moment."}
            </div>
          ) : (
            filteredPurchases.map((line) => {
              const p = line.purchase;
              const status = line.paymentStatus;
              return (
                <div key={p.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-black text-xs text-white">{p.doc_number}</span>
                        <span className="text-[11px] text-violet-300/65 font-mono">· {formatDateSafe(p.date)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <h4 className="font-extrabold text-sm text-white truncate">{p.supplier_name}</h4>
                        {onOpenSupplierStatement && (
                          <button
                            type="button"
                            onClick={() => onOpenSupplierStatement(normalizeSupplierKey(p.supplier_name))}
                            className="p-1 text-amber-300 hover:bg-amber-500/15 rounded cursor-pointer shrink-0"
                            title={lang === 'ar' ? 'كشف حساب المزود' : 'Relevé fournisseur'}
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {p.supplier_phone && (
                        <span className="text-[11px] text-violet-300/60 block">{p.supplier_phone}</span>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          status === 'PAYE'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25'
                            : status === 'PARTIEL'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-400/25'
                            : 'bg-rose-500/15 text-rose-300 border-rose-400/25'
                        }`}
                      >
                        {formatPaymentStatusLabel(status, lang)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          p.item_type === 'OLIVES'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25'
                            : 'bg-amber-500/15 text-amber-300 border-amber-400/25'
                        }`}
                      >
                        {p.item_type === 'OLIVES'
                          ? lang === 'ar'
                            ? 'زيتون'
                            : 'Olives'
                          : lang === 'ar'
                          ? 'زيت سائب'
                          : 'Huile Vrac'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#130f21]/75 border border-violet-300/10 p-2.5 text-center tabular-nums">
                    <div>
                      <span className="text-[10px] text-violet-300/65 block">{lang === 'ar' ? 'الكمية' : 'Qté'}</span>
                      <span className="font-mono font-bold text-xs text-white">
                        {Number(p.quantity).toLocaleString()} {p.item_type === 'OLIVES' ? 'KG' : 'L'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-violet-300/65 block">{lang === 'ar' ? 'المجموع' : 'Total'}</span>
                      <span className="font-mono font-black text-xs text-white">
                        {line.totalAmountTnd.toFixed(3)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-rose-300/80 block">{lang === 'ar' ? 'الباقي' : 'Reste'}</span>
                      <span className={`font-mono font-black text-xs ${line.remainingAmountTnd > 0.001 ? 'text-rose-300' : 'text-emerald-300'}`}>
                        {line.remainingAmountTnd.toFixed(3)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {onRecordPayment ? (
                      <button
                        type="button"
                        onClick={() => onRecordPayment(p)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1 cursor-pointer ${
                          canPay && line.remainingAmountTnd > 0.001
                            ? 'bg-emerald-600/90 text-white border-emerald-500/50'
                            : 'bg-white/[0.06] text-violet-100 border-violet-300/18'
                        }`}
                      >
                        <DollarSign className="w-3.5 h-3.5" />
                        <span>
                          {canPay && line.remainingAmountTnd > 0.001
                            ? lang === 'ar'
                              ? 'دفع'
                              : 'Régler'
                            : lang === 'ar'
                            ? 'التفاصيل'
                            : 'Détails'}
                        </span>
                      </button>
                    ) : (
                      canPay &&
                      onTogglePaymentStatus && (
                        <button
                          type="button"
                          disabled={updatingId === p.id}
                          onClick={() => handleTogglePay(p)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            p.payment_status === 'PAYE'
                              ? 'bg-white/[0.06] text-violet-200 border-violet-300/18'
                              : 'bg-emerald-600/90 text-white border-emerald-500/50'
                          }`}
                        >
                          {p.payment_status === 'PAYE'
                            ? lang === 'ar'
                              ? 'غير خالص'
                              : 'Impayé'
                            : lang === 'ar'
                            ? 'خلاص'
                            : 'Régler'}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => onPrintPurchase(p)}
                      className="min-h-[38px] px-3 py-1.5 bg-white/[0.06] rounded-xl text-violet-100 font-bold inline-flex items-center gap-1 text-xs cursor-pointer border border-violet-300/18"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>A4</span>
                    </button>
                    {onPrintPurchaseRP80 && (
                      <button
                        type="button"
                        onClick={() => onPrintPurchaseRP80(p)}
                        className="min-h-[38px] px-3 py-1.5 bg-amber-500/15 text-amber-200 border border-amber-400/25 rounded-xl font-bold inline-flex items-center gap-1 text-xs cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5 text-amber-300" />
                        <span>{lang === 'ar' ? 'تذكرة' : 'Ticket'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className={`w-full ${lang === 'ar' ? 'text-right' : 'text-left'} text-xs text-violet-200/80`}>
            <thead className="bg-[#251f3f]/90 border-b border-violet-300/12 text-violet-200/80 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3">{lang === 'ar' ? 'رقم الوصل' : 'N° Bon'}</th>
                <th className="px-4 py-3">{lang === 'ar' ? 'التاريخ' : 'Date'}</th>
                <th className="px-4 py-3">{lang === 'ar' ? 'المزود / الفلاح' : 'Fournisseur'}</th>
                <th className="px-4 py-3">{lang === 'ar' ? 'المادة' : 'Produit'}</th>
                <th className={`px-4 py-3 ${lang === 'ar' ? 'text-left' : 'text-right'}`}>
                  {lang === 'ar' ? 'الكمية' : 'Quantité'}
                </th>
                <th className={`px-4 py-3 ${lang === 'ar' ? 'text-left' : 'text-right'}`}>
                  {lang === 'ar' ? 'سعر الوحدة' : 'Prix Unitaire'}
                </th>
                <th className={`px-4 py-3 ${lang === 'ar' ? 'text-left' : 'text-right'}`}>
                  {lang === 'ar' ? 'المجموع (د.ت)' : 'Total (TND)'}
                </th>
                <th className="px-4 py-3 text-center">{lang === 'ar' ? 'الخلاص' : 'Règlement'}</th>
                <th className={`px-4 py-3 ${lang === 'ar' ? 'text-left' : 'text-right'}`}>
                  {lang === 'ar' ? 'الإجراءات' : 'Actions'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-violet-300/8 font-medium">
              {filteredPurchases.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-violet-300/50">
                    {lang === 'ar'
                      ? 'لا توجد أي عملية شراء مسجلة حالياً.'
                      : "Aucun bon d'achat enregistré pour le moment."}
                  </td>
                </tr>
              ) : (
                filteredPurchases.map((line) => {
                  const p = line.purchase;
                  const status = line.paymentStatus;
                  return (
                  <tr key={p.id} className="hover:bg-violet-400/[0.06] transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-white">
                      {p.doc_number}
                    </td>
                    <td className="px-4 py-3 text-violet-300/65 whitespace-nowrap">
                      {formatDateSafe(p.date)}
                    </td>
                    <td className="px-4 py-3 font-bold text-white">
                      <div className="flex items-center gap-1.5">
                        <span>{p.supplier_name}</span>
                        {onOpenSupplierStatement && (
                          <button
                            type="button"
                            onClick={() => onOpenSupplierStatement(normalizeSupplierKey(p.supplier_name))}
                            className="p-1 text-amber-300 hover:bg-amber-500/15 rounded cursor-pointer"
                            title={lang === 'ar' ? 'كشف حساب المزود' : 'Voir le relevé fournisseur'}
                          >
                            <FileText className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      {p.supplier_phone && (
                        <span className="block text-[10px] text-violet-300/55 font-normal">
                          {p.supplier_phone}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          p.item_type === 'OLIVES'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25'
                            : 'bg-amber-500/15 text-amber-300 border-amber-400/25'
                        }`}
                      >
                        {p.item_type === 'OLIVES'
                          ? lang === 'ar'
                            ? 'زيتون'
                            : 'Olives'
                          : lang === 'ar'
                          ? 'زيت سائب'
                          : 'Huile Vrac'}
                      </span>
                    </td>
                    <td className={`px-4 py-3 ${lang === 'ar' ? 'text-left' : 'text-right'} font-mono font-bold text-white tabular-nums`}>
                      {Number(p.quantity).toLocaleString()}{' '}
                      <span className="text-[10px] text-violet-300/60 font-normal">
                        {p.item_type === 'OLIVES'
                          ? lang === 'ar'
                            ? 'كغ'
                            : 'KG'
                          : lang === 'ar'
                          ? 'ل'
                          : 'L'}
                      </span>
                    </td>
                    <td className={`px-4 py-3 ${lang === 'ar' ? 'text-left' : 'text-right'} font-mono text-violet-200/75 tabular-nums`}>
                      {Number(p.unit_price_tnd).toFixed(3)}
                    </td>
                    <td className={`px-4 py-3 ${lang === 'ar' ? 'text-left' : 'text-right'} font-mono font-bold text-white tabular-nums`}>
                      <span className="block">{line.totalAmountTnd.toFixed(3)}</span>
                      {line.remainingAmountTnd > 0.001 && (
                        <span className="block text-[10px] text-rose-300 font-semibold">
                          {lang === 'ar' ? 'باقي:' : 'Reste:'} {line.remainingAmountTnd.toFixed(3)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          status === 'PAYE'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25'
                            : status === 'PARTIEL'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-400/25'
                            : 'bg-rose-500/15 text-rose-300 border-rose-400/25'
                        }`}
                      >
                        {status === 'PAYE' ? (
                          <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                        ) : status === 'PARTIEL' ? (
                          <Clock className="w-3 h-3 text-amber-300" />
                        ) : (
                          <AlertTriangle className="w-3 h-3 text-rose-300" />
                        )}
                        <span>{formatPaymentStatusLabel(status, lang)}</span>
                      </span>
                    </td>
                    <td className={`px-4 py-3 ${lang === 'ar' ? 'text-left' : 'text-right'}`}>
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {onRecordPayment ? (
                          <button
                            type="button"
                            onClick={() => onRecordPayment(p)}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                              canPay && line.remainingAmountTnd > 0.001
                                ? 'bg-emerald-600/90 text-white border-emerald-500/50 hover:bg-emerald-500'
                                : 'bg-white/[0.06] text-violet-100 border-violet-300/18 hover:bg-white/[0.12]'
                            }`}
                          >
                            {canPay && line.remainingAmountTnd > 0.001 ? (
                              <>
                                <DollarSign className="w-3 h-3" />
                                <span>{lang === 'ar' ? 'دفع' : 'Régler'}</span>
                              </>
                            ) : (
                              <span>{lang === 'ar' ? 'التفاصيل' : 'Détails'}</span>
                            )}
                          </button>
                        ) : (
                          canPay &&
                          onTogglePaymentStatus && (
                            <button
                              type="button"
                              disabled={updatingId === p.id}
                              onClick={() => handleTogglePay(p)}
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer ${
                                p.payment_status === 'PAYE'
                                  ? 'bg-white/[0.06] text-violet-200 border-violet-300/18 hover:bg-white/[0.12]'
                                  : 'bg-emerald-600/90 text-white border-emerald-500/50 hover:bg-emerald-500'
                              }`}
                            >
                              {updatingId === p.id ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : p.payment_status === 'PAYE' ? (
                                lang === 'ar' ? 'غير خالص' : 'Impayé'
                              ) : lang === 'ar' ? (
                                'خلاص'
                              ) : (
                                'Régler'
                              )}
                            </button>
                          )
                        )}
                        <button
                          type="button"
                          onClick={() => onPrintPurchase(p)}
                          className="px-2.5 py-1 bg-white/[0.06] hover:bg-white/[0.12] rounded-full text-violet-100 font-semibold inline-flex items-center gap-1 text-[11px] transition cursor-pointer border border-violet-300/18"
                          title={lang === 'ar' ? 'طباعة وصل الشراء (A4)' : "Imprimer le bon d'achat (Format A4)"}
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>A4</span>
                        </button>
                        {onPrintPurchaseRP80 && (
                          <button
                            type="button"
                            onClick={() => onPrintPurchaseRP80(p)}
                            className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/25 rounded-full font-bold inline-flex items-center gap-1 text-[11px] transition cursor-pointer"
                            title={lang === 'ar' ? 'طباعة تذكرة' : 'Imprimer Ticket'}
                          >
                            <Receipt className="w-3.5 h-3.5 text-amber-300" />
                            <span>{lang === 'ar' ? 'تذكرة' : 'Ticket'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
