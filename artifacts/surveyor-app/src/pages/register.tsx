import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'wouter';
import { CheckCircle2, ChevronDown, AlertCircle, Loader2, Download, Phone, ArrowLeft, ArrowRight } from 'lucide-react';
import alumniData from '../data/alumni.json';

const COURSES = [
  'B.Tech / B.E.',
  'M.Tech / M.E.',
  'MBA',
  'MCA',
  'B.Pharm',
  'M.Pharm',
  'M.Sc.',
  'PhD',
  'Other'
];

const BRANCHES = [
  'Computer Science',
  'Information Technology',
  'Electronics & Telecommunication',
  'Electronics & Instrumentation',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Industrial & Production',
  'Biomedical Engineering',
  'Pharmacy',
  'Applied Chemistry',
  'Applied Physics',
  'Applied Mathematics',
  'Other'
];

// ── Field definitions (9 essential fields) ───────────────────────────────────

type FieldSpec = {
  id: string;
  label: string;
  type: 'text' | 'select' | 'tel' | 'course-branch';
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
    placeholder: 'AS IT APPEARS ON YOUR DEGREE / ID',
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
    type: 'course-branch',
    required: true,
    placeholder: 'Select Course & Branch',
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

interface Alumnus {
  registrationId: string | null;
  firstName: string;
  lastName: string | null;
  fullName: string;
  email: string | null;
  mobile: string | null;
  gender: string | null;
  joiningYear: string | null;
  passingYear: string | null;
  degree: string | null;
  branch: string | null;
}

export default function Register() {
  const [_, setLocation] = useLocation();

  const [registeredStatus, setRegisteredStatus] = useState<string | null>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [ocrData, setOcrData] = useState<Record<string, string>>({});
  const [openField, setOpenField] = useState<string | null>(FIELDS[0].id);
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [isSuccess, setIsSuccess] = useState(false);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  
  const [suggestions, setSuggestions] = useState<Alumnus[]>([]);

  useEffect(() => {
    const raw = sessionStorage.getItem('ocr_data');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        setOcrData(parsed);
        setFormData(parsed);
        if (parsed.registeredStatus) {
          setRegisteredStatus(parsed.registeredStatus);
        }
      } catch { /* ignore */ }
    }
  }, []);

  const setValue = (id: string, val: string) => {
    setFormData(prev => ({ ...prev, [id]: val }));
    setTouched(prev => new Set(prev).add(id));

    // Handle autocomplete suggestions for Name
    if (id === 'fullName') {
      const searchVal = val.trim().toUpperCase();
      if (searchVal.length >= 2) {
        const matches = (alumniData as Alumnus[]).filter(a =>
          a.fullName.toUpperCase().includes(searchVal)
        ).slice(0, 5);
        setSuggestions(matches);
      } else {
        setSuggestions([]);
      }
    }
  };

  const handleSelectSuggestion = (alumnus: Alumnus) => {
    const degree = alumnus.degree ?? '';
    const branch = alumnus.branch ?? '';
    const courseBranch = [degree, branch].filter(Boolean).join(' ');

    setFormData(prev => ({
      ...prev,
      fullName: alumnus.fullName,
      mobile: alumnus.mobile || prev.mobile || '',
      email: alumnus.email || prev.email || '',
      courseBranch: courseBranch || prev.courseBranch || '',
      yearOfPassing: alumnus.passingYear || prev.yearOfPassing || '',
    }));

    setSuggestions([]);
    
    // Automatically skip to Mobile or another field
    setOpenField('mobile');
  };

  const openNext = (currentId: string) => {
    const idx = FIELDS.findIndex(f => f.id === currentId);
    const next = FIELDS[idx + 1];
    setOpenField(next ? next.id : null);
  };

  const handleSubmit = async () => {
    const missing = FIELDS.filter(f => f.required && !formData[f.id]?.trim()).map(f => f.label);
    if (missing.length) {
      setSubmitError(`Please fill in: ${missing.join(', ')}`);
      setOpenField(FIELDS.find(f => f.required && !formData[f.id]?.trim())?.id ?? null);
      return;
    }
    
    setSubmitError('');
    setIsSubmitting(true);

    try {
      // POST directly to Formspree endpoint
      const response = await fetch('https://formspree.io/f/xeeyayqn', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          ...formData,
          registeredStatus,
          submittedAt: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        setIsSuccess(true);
        sessionStorage.removeItem('ocr_data');

        // Save locally to localStorage so it updates dashboard stats & registry page
        const newReg = {
          ...formData,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          registeredStatus,
          membershipType: formData.membershipType || 'Life',
          submittedAt: new Date().toISOString(),
        };

        const existingStr = localStorage.getItem('local_registrations');
        const existing = existingStr ? JSON.parse(existingStr) : [];
        existing.push(newReg);
        localStorage.setItem('local_registrations', JSON.stringify(existing));
      } else {
        const errData = await response.json();
        console.error('Formspree response error:', errData);
        let errorMsg = 'Formspree submission failed. Please check fields.';
        if (errData.errors && Array.isArray(errData.errors)) {
          errorMsg = errData.errors.map((e: any) => `${e.field || 'Field'}: ${e.message}`).join(', ');
        } else if (errData.error) {
          errorMsg = errData.error;
        }
        setSubmitError(errorMsg);
      }
    } catch (err: any) {
      console.error('Submission network error:', err);
      setSubmitError('Network failure: ' + (err?.message || 'Please check your connection.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetAndGoHome = () => {
    setIsSuccess(false);
    setRegisteredStatus(null);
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
          className="border-4 border-black bg-white px-10 py-5 text-xl font-bold uppercase tracking-widest hover:bg-black hover:text-white transition-colors mt-8"
        >
          Register Next Person
        </button>
      </div>
    );
  }

  // ── 1. Selection Screen: Are you registered? ───────────────────────────
  if (registeredStatus === null) {
    return (
      <div className="flex-1 max-w-2xl mx-auto w-full p-6 md:p-12 flex flex-col justify-center space-y-8 animate-in fade-in slide-in-from-bottom-6 duration-300">
        <div className="text-center space-y-4">
          <span className="text-xs font-extrabold uppercase tracking-widest text-primary bg-primary/10 border-2 border-primary/20 px-4 py-1.5 rounded-full inline-block">
            Step 1 of 2
          </span>
          <h1 className="text-3xl md:text-4xl font-serif font-bold uppercase tracking-tight leading-tight">
            Alumni Association Registration Status
          </h1>
          <p className="text-base text-foreground/60 font-medium">
            To proceed, please confirm if you are already a registered member of the official SGSITS Alumni Association.
          </p>
        </div>

        {/* OCR Match Success Info Banner (if scanned card matched) */}
        {ocrData.isMatched === 'true' && (
          <div className="border-4 border-emerald-500 bg-emerald-50 text-emerald-950 p-4 text-sm font-semibold flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="uppercase tracking-wide font-bold text-emerald-800">Card Scanned & Matched!</p>
              <p className="font-normal text-xs mt-1">
                We found <strong>{ocrData.fullName}</strong> in the alumni database (ID: {ocrData.userRegistrationId}).
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4">
          <button
            onClick={() => setRegisteredStatus('Yes')}
            className="group relative border-4 border-foreground p-8 text-left hover:bg-primary hover:text-black transition-all flex flex-col justify-between"
          >
            <div className="space-y-1">
              <span className="text-2xl font-black uppercase tracking-wide">Yes</span>
              <p className="text-sm font-medium opacity-80">
                I am a registered member. I have my Alumni Registration ID (e.g. 8979) or I registered online.
              </p>
            </div>
            <ArrowRight className="w-6 h-6 self-end mt-4 transform transition-transform group-hover:translate-x-1" />
          </button>

          <button
            onClick={() => setRegisteredStatus('No')}
            className="group relative border-4 border-foreground p-8 text-left hover:bg-red-500 hover:text-white hover:border-red-600 transition-all flex flex-col justify-between"
          >
            <div className="space-y-1">
              <span className="text-2xl font-black uppercase tracking-wide">No / Not Sure</span>
              <p className="text-sm font-medium opacity-80">
                I am not a registered member yet, or I don't have my Alumni Registration ID.
              </p>
            </div>
            <ArrowRight className="w-6 h-6 self-end mt-4 transform transition-transform group-hover:translate-x-1" />
          </button>
        </div>

        <button
          onClick={() => setLocation('/')}
          className="text-center font-bold text-sm uppercase tracking-widest text-foreground/50 hover:text-foreground transition-colors"
        >
          ← Cancel and Go Home
        </button>
      </div>
    );
  }

  // ── 2. Warning screen: If not registered ──────────────────────────────
  if (registeredStatus === 'No') {
    return (
      <div className="flex-1 max-w-2xl mx-auto w-full p-6 md:p-10 space-y-8 animate-in fade-in duration-300">
        
        {/* SVG QR Code display at the top */}
        <div className="flex flex-col items-center justify-center space-y-4">
          <div className="border-4 border-foreground bg-white p-4 max-w-[280px] w-full shadow-lg">
            <img src="/qr-code.svg" alt="SGSITS Alumni Payment QR Code" className="w-full h-auto object-contain" />
          </div>
          <span className="text-xs font-bold uppercase tracking-widest text-foreground/50">
            Scan to pay Registration Fee (₹2000)
          </span>
        </div>

        {/* Warning card containing the specific requested text */}
        <div className="border-4 border-red-500 bg-red-50/50 p-4 md:p-8 space-y-6">
          <h2 className="text-xl md:text-2xl font-black text-red-700 uppercase tracking-tight flex items-center gap-2">
            🚨 Important for SGSITS Alumni! 🚨
          </h2>
          
          <div className="space-y-4 text-sm md:text-base font-semibold leading-relaxed text-foreground/90">
            <p className="text-lg text-red-600 font-extrabold uppercase tracking-wide">
              If you aren’t a registered member yet → <span className="underline">PLEASE REGISTER NOW</span>
            </p>
            
            <p className="italic text-sm text-foreground/70">
              Only registered members can vote in the elections.
            </p>
            
            <p className="text-base text-red-950 font-bold flex items-center gap-1.5">
              Registrations close on <span className="underline">21st July 2026</span> ⏳
            </p>
            
            <p className="font-bold border-t-2 border-foreground/10 pt-4">
              If the link doesn’t work, you can:
            </p>
            
            <ol className="list-decimal pl-5 space-y-2 text-sm font-bold">
              <li>Download & fill the attached PDF form</li>
              <li>Pay ₹2000 using the attached QR code</li>
              <li>Send the filled form + payment screenshot to <span className="text-primary underline">9111061780</span> on WhatsApp</li>
            </ol>
            
            <p className="text-sm font-bold text-foreground/60 border-t-2 border-foreground/10 pt-4">
              👉 Facing issues? Call <strong className="text-foreground">9111061780</strong>
            </p>
            
            <p className="text-sm font-black text-red-600 uppercase tracking-wider">
              Don’t wait — complete your registration before 21st July. No extensions 🙅‍♂️
            </p>
          </div>
        </div>

        {/* Sliding Arrow redirect button to online registration */}
        <a
          href="https://sgsitsalumniassociation.com/registration"
          target="_blank"
          rel="noopener noreferrer"
          className="group relative w-full flex items-center justify-between border-4 border-foreground bg-primary text-black px-4 py-4 md:px-6 md:py-5 text-base md:text-lg font-black uppercase tracking-widest overflow-hidden transition-all duration-300 hover:bg-black hover:text-white"
        >
          <span>Register Online Now</span>
          <span className="flex items-center gap-1 transition-transform duration-300 group-hover:translate-x-2">
            <span>Official Link</span>
            <ArrowRight className="w-5 h-5 animate-pulse" />
          </span>
        </a>

        {/* Action Buttons: Download PDF and WhatsApp */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <a
            href="/Alumni_Registration_Form.pdf"
            download
            className="flex items-center justify-center gap-2 border-4 border-foreground bg-white px-5 py-4 font-bold uppercase tracking-widest text-sm hover:bg-foreground hover:text-white transition-colors"
          >
            <Download className="w-5 h-5" /> Download PDF Form
          </a>

          <a
            href="https://wa.me/919111061780"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 border-4 border-foreground bg-white px-5 py-4 font-bold uppercase tracking-widest text-sm hover:bg-green-600 hover:text-white hover:border-green-700 transition-colors"
          >
            <Phone className="w-5 h-5" /> Send Form on WhatsApp
          </a>
        </div>

        <div className="flex flex-col gap-3 pt-4">
          <button
            onClick={() => setRegisteredStatus('Yes')}
            className="w-full text-center font-bold text-sm uppercase tracking-widest text-foreground hover:underline"
          >
            I have registered / want to enter manual ID anyway →
          </button>
          
          <button
            onClick={() => setRegisteredStatus(null)}
            className="w-full text-center font-bold text-sm uppercase tracking-widest text-foreground/40 hover:text-foreground transition-colors"
          >
            ← Back to Status Check
          </button>
        </div>
      </div>
    );
  }

  // ── 3. Normal Form screen: If registered ──────────────────────────────
  const filledCount = FIELDS.filter(f => formData[f.id]?.trim()).length;

  return (
    <div className="flex-1 max-w-2xl mx-auto w-full p-4 md:p-8 space-y-6 animate-in fade-in duration-300">

      {/* Header */}
      <div className="space-y-1 pt-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-widest text-primary">
            Step 2 of 2
          </span>
          <button
            onClick={() => setRegisteredStatus(null)}
            className="text-xs font-bold uppercase tracking-widest text-foreground/40 hover:text-foreground"
          >
            Change Registration Status
          </button>
        </div>
        <h1 className="text-2xl md:text-3xl font-serif font-bold uppercase tracking-tight">New Registration</h1>
        <p className="text-xs md:text-sm text-foreground/50 font-medium uppercase tracking-widest">
          {filledCount} of {FIELDS.length} fields filled
        </p>

        {/* OCR Matching Success info banner (if scanned card matched) */}
        {ocrData.isMatched === 'true' && (
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 border-2 border-emerald-300 px-3 py-2.5 mt-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            Card scanned & matched to Alumni Database: {ocrData.fullName}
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
            suggestions={field.id === 'fullName' ? suggestions : []}
            onSelectSuggestion={handleSelectSuggestion}
          />
        ))}
      </div>

      {/* Error display */}
      {submitError && (
        <div className="flex items-start gap-2 border-2 border-red-500 bg-red-50 text-red-700 px-4 py-3 text-sm font-semibold">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          {submitError}
        </div>
      )}

      {/* Submit button */}
      <button
        onClick={handleSubmit}
        disabled={isSubmitting}
        className="w-full bg-primary border-4 border-foreground px-8 py-5 text-lg font-bold uppercase tracking-widest hover:brightness-110 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
      >
        {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
        {isSubmitting ? 'Submitting…' : 'Submit Registration'}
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

// ── Accordion field with autocomplete ──────────────────────────────────────────

function AccordionField({
  field,
  value,
  ocrValue,
  isOpen,
  onOpen,
  onChange,
  onNext,
  suggestions,
  onSelectSuggestion,
}: {
  field: FieldSpec;
  value: string;
  ocrValue?: string;
  isOpen: boolean;
  onOpen: () => void;
  onChange: (val: string) => void;
  onNext: () => void;
  suggestions: Alumnus[];
  onSelectSuggestion: (alumnus: Alumnus) => void;
}) {
  const inputRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);
  const isAutoFilled = !!(ocrValue && value === ocrValue && value !== '');
  const isFilled = value.trim() !== '';

  // Extract course and branch if field type is course-branch
  let courseVal = '';
  let branchVal = '';
  if (field.type === 'course-branch') {
    let normalisedVal = value;
    if (value.startsWith('BE ')) {
      normalisedVal = value.replace('BE ', 'B.Tech / B.E. ');
    } else if (value.startsWith('MTech ')) {
      normalisedVal = value.replace('MTech ', 'M.Tech / M.E. ');
    } else if (value === 'BE') {
      normalisedVal = 'B.Tech / B.E.';
    } else if (value === 'MTech') {
      normalisedVal = 'M.Tech / M.E.';
    }

    const matched = COURSES.find(c => normalisedVal.startsWith(c));
    if (matched) {
      courseVal = matched;
      branchVal = normalisedVal.substring(matched.length).trim();
    } else {
      courseVal = '';
      branchVal = normalisedVal;
    }
  }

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

  return (
    <div className={`border-2 transition-colors duration-150 relative ${isOpen ? 'border-foreground' : isFilled ? 'border-foreground/30' : 'border-foreground/20'}`}>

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
        <div className="px-4 pb-4 space-y-3 animate-in slide-in-from-top-2 duration-150 relative">

          {isAutoFilled && (
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-300 px-3 py-2">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              Auto-filled from scanned card — please verify
            </div>
          )}

          {field.hint && (
            <p className="text-xs text-foreground/50 font-medium">{field.hint}</p>
          )}

          <div className="relative">
            {field.type === 'course-branch' ? (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={courseVal}
                  onChange={e => {
                    const course = e.target.value;
                    const combined = [course, branchVal].filter(Boolean).join(' ');
                    onChange(combined);
                  }}
                  className="w-full border-2 border-foreground bg-background px-3 py-3 text-sm md:text-base font-semibold focus:outline-none focus:ring-2 focus:ring-primary appearance-none"
                >
                  <option value="">Course…</option>
                  {COURSES.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={branchVal}
                  onChange={e => {
                    const branch = e.target.value;
                    const combined = [courseVal, branch].filter(Boolean).join(' ');
                    onChange(combined);
                    if (courseVal && branch) onNext();
                  }}
                  className="w-full border-2 border-foreground bg-background px-3 py-3 text-sm md:text-base font-semibold focus:outline-none focus:ring-2 focus:ring-primary appearance-none"
                >
                  <option value="">Branch…</option>
                  {BRANCHES.map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
            ) : field.type === 'select' ? (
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

            {/* Suggestions list (tuples style) */}
            {field.id === 'fullName' && suggestions.length > 0 && (
              <div className="absolute z-50 left-0 right-0 mt-1.5 border-4 border-foreground bg-white divide-y-2 divide-foreground/10 shadow-2xl max-h-60 overflow-y-auto">
                {suggestions.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onSelectSuggestion(s)}
                    className="w-full text-left px-4 py-3 hover:bg-primary/20 transition-colors flex flex-col gap-0.5 text-black"
                  >
                    <span className="font-bold text-base">{s.fullName}</span>
                    <span className="text-xs text-black/60 font-semibold uppercase tracking-wider">
                      {s.degree || ''} {s.branch || ''} · Class of {s.passingYear || 'N/A'} {s.mobile ? `· ${s.mobile}` : ''}
                    </span>

                  </button>
                ))}
              </div>
            )}
          </div>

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
              Next →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
