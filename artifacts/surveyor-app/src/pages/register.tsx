import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'wouter';
import { useCreateMember, getListMembersQueryKey, getGetMemberStatsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronDown, AlertCircle, Loader2, Pencil } from 'lucide-react';

// ── Field definitions (8 essential fields) ───────────────────────────────────

type FieldSpec = {
  id: string;
  label: string;
  type: 'text' | 'select' | 'tel';
  options?: string[];
  required?: boolean;
  hint?: string;
  placeholder?: string;
};

const FIELDS: FieldSpec[] = [
  {
    id: 'fullName',
    label: 'Full Name',
    type: 'text',
    required: true,
    placeholder: 'As it appears on your ID',
  },
  {
    id: 'mobile',
    label: 'Mobile Number',
    type: 'tel',
    required: true,
    placeholder: '10-digit mobile',
  },
  {
    id: 'email',
    label: 'Email Address',
    type: 'text',
    placeholder: 'your@email.com',
  },
  {
    id: 'courseBranch',
    label: 'Course & Branch',
    type: 'text',
    placeholder: 'e.g. B.E. Computer Science',
    hint: 'Degree and specialisation from SGSITS',
  },
  {
    id: 'yearOfPassing',
    label: 'Year of Passing',
    type: 'text',
    placeholder: 'YYYY',
    hint: 'Year you passed out from SGSITS',
  },
  {
    id: 'organization',
    label: 'Organisation / Designation',
    type: 'text',
    placeholder: 'Company · Role',
    hint: 'Current employer and job title',
  },
  {
    id: 'membershipType',
    label: 'Membership Type',
    type: 'select',
    options: ['Life', 'Annual'],
    required: true,
  },
  {
    id: 'paymentMode',
    label: 'Payment Mode',
    type: 'select',
    options: ['Cash', 'Cheque', 'DD', 'Online / UPI'],
    required: true,
  },
];

// ── Main component ────────────────────────────────────────────────────────────

export default function Register() {
  const [_, setLocation] = useLocation();
  const queryClient  = useQueryClient();
  const createMember = useCreateMember();

  const [formData, setFormData]     = useState<Record<string, string>>({});
  const [ocrData, setOcrData]       = useState<Record<string, string>>({});
  const [openField, setOpenField]   = useState<string | null>(FIELDS[0].id);
  const [touched, setTouched]       = useState<Set<string>>(new Set());
  const [isSuccess, setIsSuccess]   = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    const raw = sessionStorage.getItem('ocr_data');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        setOcrData(parsed);
        setFormData(parsed);
      } catch { /* ignore */ }
    }
  }, []);

  const setValue = (id: string, val: string) => {
    setFormData(prev => ({ ...prev, [id]: val }));
    setTouched(prev => new Set(prev).add(id));
  };

  const openNext = (currentId: string) => {
    const idx = FIELDS.findIndex(f => f.id === currentId);
    const next = FIELDS[idx + 1];
    setOpenField(next ? next.id : null);
  };

  const handleSubmit = () => {
    const missing = FIELDS.filter(f => f.required && !formData[f.id]?.trim()).map(f => f.label);
    if (missing.length) {
      setSubmitError(`Please fill in: ${missing.join(', ')}`);
      setOpenField(FIELDS.find(f => f.required && !formData[f.id]?.trim())?.id ?? null);
      return;
    }
    setSubmitError('');
    createMember.mutate({ data: formData as any }, {
      onSuccess: () => {
        setIsSuccess(true);
        sessionStorage.removeItem('ocr_data');
        queryClient.invalidateQueries({ queryKey: getListMembersQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMemberStatsQueryKey() });
      },
      onError: (err: any) => {
        setSubmitError('Submission failed: ' + (err?.message ?? 'Unknown error'));
      },
    });
  };

  const resetAndGoHome = () => {
    setIsSuccess(false);
    setFormData({});
    setOcrData({});
    setTouched(new Set());
    setOpenField(FIELDS[0].id);
    setLocation('/');
  };

  // ── Success screen ──────────────────────────────────────────────────────
  if (isSuccess) {
    return (
      <div className="flex-1 bg-green-500 text-black flex flex-col items-center justify-center p-6 text-center space-y-8 animate-in fade-in zoom-in duration-500">
        <CheckCircle2 className="w-24 h-24" />
        <div className="space-y-3">
          <h1 className="text-5xl font-serif font-bold uppercase tracking-tight">Registered!</h1>
          <p className="text-2xl font-semibold">{formData.fullName}</p>
          <p className="text-lg font-medium opacity-70">{formData.membershipType} Member · {formData.paymentMode}</p>
        </div>
        <button
          onClick={resetAndGoHome}
          className="border-4 border-black px-10 py-5 text-xl font-bold uppercase tracking-widest hover:bg-black hover:text-green-500 transition-colors mt-8"
        >
          Register Next Person
        </button>
      </div>
    );
  }

  // ── Count completion ────────────────────────────────────────────────────
  const filledCount = FIELDS.filter(f => formData[f.id]?.trim()).length;

  return (
    <div className="flex-1 max-w-2xl mx-auto w-full p-4 md:p-8 space-y-6">

      {/* Header */}
      <div className="space-y-1 pt-2">
        <h1 className="text-3xl font-serif font-bold uppercase tracking-tight">New Registration</h1>
        <p className="text-sm text-foreground/50 font-medium uppercase tracking-widest">
          {filledCount} of {FIELDS.length} fields filled
        </p>
        {Object.keys(ocrData).some(k => ocrData[k]) && (
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-700 bg-amber-50 border-2 border-amber-400 px-3 py-2 mt-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            Card scanned — auto-filled fields are highlighted. Please verify.
          </div>
        )}
      </div>

      {/* Progress bar */}
      <div className="h-1.5 bg-foreground/10 rounded-full">
        <div
          className="h-full bg-primary rounded-full transition-all duration-500"
          style={{ width: `${(filledCount / FIELDS.length) * 100}%` }}
        />
      </div>

      {/* Accordion fields */}
      <div className="space-y-2">
        {FIELDS.map((field) => (
          <AccordionField
            key={field.id}
            field={field}
            value={formData[field.id] ?? ''}
            ocrValue={ocrData[field.id]}
            isOpen={openField === field.id}
            onOpen={() => setOpenField(field.id)}
            onChange={val => setValue(field.id, val)}
            onNext={() => openNext(field.id)}
          />
        ))}
      </div>

      {/* Error */}
      {submitError && (
        <div className="flex items-start gap-2 border-2 border-red-500 bg-red-50 text-red-700 px-4 py-3 text-sm font-semibold">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          {submitError}
        </div>
      )}

      {/* Submit */}
      <button
        onClick={handleSubmit}
        disabled={createMember.isPending}
        className="w-full bg-primary border-4 border-foreground px-8 py-5 text-lg font-bold uppercase tracking-widest hover:brightness-110 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
      >
        {createMember.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
        {createMember.isPending ? 'Submitting…' : 'Submit Registration'}
      </button>

      <button
        onClick={() => setLocation('/')}
        className="w-full text-center text-sm font-bold uppercase tracking-widest text-foreground/40 hover:text-foreground transition-colors py-2"
      >
        ← Back to Home
      </button>
    </div>
  );
}

// ── Accordion field ──────────────────────────────────────────────────────────

function AccordionField({
  field,
  value,
  ocrValue,
  isOpen,
  onOpen,
  onChange,
  onNext,
}: {
  field: FieldSpec;
  value: string;
  ocrValue?: string;
  isOpen: boolean;
  onOpen: () => void;
  onChange: (val: string) => void;
  onNext: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);
  const isAutoFilled = !!(ocrValue && value === ocrValue && value !== '');
  const isFilled = value.trim() !== '';

  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => (inputRef.current as HTMLElement)?.focus(), 80);
    }
  }, [isOpen]);

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && field.type !== 'select') {
      e.preventDefault();
      onNext();
    }
  };

  const displayValue = value || (field.required ? '' : '—');

  return (
    <div className={`border-2 transition-colors duration-150 ${isOpen ? 'border-foreground' : isFilled ? 'border-foreground/30' : 'border-foreground/20'}`}>

      {/* Header row — click to open/close */}
      <button
        type="button"
        onClick={onOpen}
        className="w-full flex items-center justify-between px-4 py-3 text-left group"
      >
        <div className="flex items-center gap-3 min-w-0">
          {/* Filled indicator */}
          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${isFilled ? 'bg-primary' : 'bg-foreground/20'}`} />
          <div className="min-w-0">
            <span className="text-xs font-bold uppercase tracking-widest text-foreground/50 block">
              {field.label}
              {field.required && <span className="text-primary ml-1">*</span>}
            </span>
            {!isOpen && (
              <span className={`text-base font-semibold truncate block ${isFilled ? 'text-foreground' : 'text-foreground/30 italic'}`}>
                {isFilled ? value : field.placeholder ?? 'Not filled'}
              </span>
            )}
          </div>
          {isAutoFilled && !isOpen && (
            <span className="text-xs font-bold text-amber-600 border border-amber-400 bg-amber-50 px-1.5 py-0.5 rounded flex-shrink-0">
              AUTO
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 flex-shrink-0 text-foreground/40 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {/* Expanded input area */}
      {isOpen && (
        <div className="px-4 pb-4 space-y-3 animate-in slide-in-from-top-2 duration-150">

          {isAutoFilled && (
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-300 px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              Auto-filled from scanned card — please verify
            </div>
          )}

          {field.hint && (
            <p className="text-xs text-foreground/50 font-medium">{field.hint}</p>
          )}

          {field.type === 'select' ? (
            <select
              ref={inputRef as React.RefObject<HTMLSelectElement>}
              value={value}
              onChange={e => { onChange(e.target.value); if (e.target.value) onNext(); }}
              className="w-full border-2 border-foreground bg-background px-4 py-3 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-primary appearance-none"
            >
              <option value="">Select…</option>
              {field.options?.map(o => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          ) : (
            <input
              ref={inputRef as React.RefObject<HTMLInputElement>}
              type={field.type === 'tel' ? 'tel' : 'text'}
              inputMode={field.type === 'tel' ? 'numeric' : 'text'}
              value={value}
              placeholder={field.placeholder ?? ''}
              onChange={e => {
                let v = e.target.value;
                if (field.id === 'fullName') v = v.toUpperCase();
                if (field.id === 'yearOfPassing') v = v.replace(/\D/g, '').slice(0, 4);
                if (field.id === 'mobile') v = v.replace(/\D/g, '').slice(0, 10);
                onChange(v);
              }}
              onKeyDown={handleKey}
              className={`w-full border-2 px-4 py-3 text-base font-semibold bg-background focus:outline-none focus:ring-2 focus:ring-primary ${
                isAutoFilled ? 'border-amber-400 bg-amber-50' : 'border-foreground'
              }`}
              autoComplete="off"
            />
          )}

          <div className="flex items-center justify-between pt-1">
            {field.required ? (
              <span className="text-xs text-foreground/40 font-medium">Required</span>
            ) : (
              <span className="text-xs text-foreground/30 font-medium">Optional</span>
            )}
            <button
              type="button"
              onClick={onNext}
              className="text-xs font-bold uppercase tracking-widest bg-foreground text-background px-4 py-2 hover:bg-foreground/80 transition-colors"
            >
              {field.id === FIELDS[FIELDS.length - 1].id ? 'Done ✓' : 'Next →'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
