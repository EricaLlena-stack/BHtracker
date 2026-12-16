import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { EXPENSE_CATEGORIES, type Expense, type ExpenseCategory } from '../types/domain';

interface ExpenseModalProps {
  open: boolean;
  todayManila: string;
  editingExpense: Expense | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onSubmitExpense: (payload: {
    expenseId?: string;
    amountPesos: number;
    category: ExpenseCategory;
    note: string;
    isBiglaangGastos: boolean;
    expenseDate: string;
  }) => Promise<void>;
}

const QUICK_AMOUNTS = [20, 50, 100, 200];

export function ExpenseModal({
  open,
  todayManila,
  editingExpense,
  onClose,
  onSaved,
  onSubmitExpense,
}: ExpenseModalProps) {
  const [amountStr, setAmountStr] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [note, setNote] = useState('');
  const [isBiglaangGastos, setIsBiglaangGastos] = useState(false);
  const [expenseDate, setExpenseDate] = useState(todayManila);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingExpense) {
      setAmountStr((editingExpense.amountCentavos / 100).toFixed(2).replace(/\.00$/, ''));
      setCategory(editingExpense.category);
      setNote(editingExpense.note);
      setIsBiglaangGastos(editingExpense.isBiglaangGastos);
      setExpenseDate(editingExpense.expenseDate);
    } else {
      setAmountStr('');
      setCategory('Food');
      setNote('');
      setIsBiglaangGastos(false);
      setExpenseDate(todayManila);
    }
    setTimeout(() => amountRef.current?.focus(), 60);
  }, [open, editingExpense, todayManila]);

  if (!open) return null;

  function addQuickPeso(val: number) {
    const current = parseFloat(amountStr) || 0;
    setAmountStr(String(current + val));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseFloat(amountStr);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Enter an amount greater than ₱0');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await onSubmitExpense({
        expenseId: editingExpense?.id,
        amountPesos: parsed,
        category,
        note: note.trim(),
        isBiglaangGastos,
        expenseDate,
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />

        <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex items-center justify-between gap-3">
          <h2 id="expense-modal-title" className="font-display text-lg font-bold text-slate-900">
            {editingExpense ? 'Edit Expense' : 'Log Expense'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expense sheet"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {/* Amount */}
          <div className="space-y-2">
            <label htmlFor="expense-amount" className="block text-sm font-medium text-slate-700">
              Amount (₱)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-mono text-xl font-bold text-slate-400">
                ₱
              </span>
              <input
                ref={amountRef}
                id="expense-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="1"
                required
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[54px] pl-10 pr-4 py-3 rounded-2xl border border-slate-300 bg-slate-50 text-slate-900 font-mono text-2xl font-bold tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
            <div className="grid grid-cols-4 gap-2">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => addQuickPeso(amt)}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer"
                >
                  +₱{amt}
                </button>
              ))}
            </div>
          </div>

          {/* Category (large tap targets for <10s entry) */}
          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-700">Category</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {EXPENSE_CATEGORIES.map((cat) => {
                const selected = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap truncate cursor-pointer ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Biglaang gastos toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={isBiglaangGastos}
            onClick={() => setIsBiglaangGastos((v) => !v)}
            className={`w-full min-h-[52px] px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
              isBiglaangGastos
                ? 'bg-amber-50 border-amber-400 text-amber-950'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle
                className={`w-5 h-5 shrink-0 ${
                  isBiglaangGastos ? 'text-amber-600' : 'text-slate-400'
                }`}
              />
              <div>
                <p className="text-sm font-semibold">Biglaang gastos</p>
                <p className="text-xs opacity-80">
                  Unexpected fee, emergency fare, or repair
                </p>
              </div>
            </div>
            <span
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                isBiglaangGastos ? 'bg-amber-600 justify-end' : 'bg-slate-300 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
            </span>
          </button>

          {/* Optional note & date */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label htmlFor="expense-note" className="block text-xs font-medium text-slate-600">
                Note (optional)
              </label>
              <input
                id="expense-note"
                type="text"
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Carinderia lunch, thesis print"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="expense-date" className="block text-xs font-medium text-slate-600">
                Date
              </label>
              <input
                id="expense-date"
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            {busy ? 'Saving...' : editingExpense ? 'Update Expense' : 'Save Expense'}
          </button>
        </form>
      </div>
    </div>
  );
}
