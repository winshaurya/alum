import React, { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { useCreateMember, getListMembersQueryKey, getGetMemberStatsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, ChevronRight, AlertCircle, Loader2 } from 'lucide-react';

type FieldSpec = {
  id: string;
  label: string;
  type: 'text' | 'select' | 'textarea';
  options?: string[];
  required?: boolean;
  hint?: string;
  caps?: boolean;
};

const formFields: FieldSpec[] = [
  { id: 'fullName', label: 'Full Name', type: 'text', caps: true, required: true },
  { id: 'fatherHusbandName', label: "Father's / Husband's Name", type: 'text', caps: true },
  { id: 'dateOfBirth', label: 'Date of Birth', type: 'text', hint: 'DD-MMM-YYYY' },
  { id: 'gender', label: 'Gender', type: 'select', options: ['Male', 'Female', 'Other'] },
  { id: 'permanentAddress', label: 'Permanent Address', type: 'textarea' },
  { id: 'city', label: 'City', type: 'text', caps: true },
  { id: 'state', label: 'State', type: 'text', caps: true },
  { id: 'pinCode', label: 'PIN Code', type: 'text', hint: '6 digits' },
  { id: 'mobile', label: 'Mobile Number', type: 'text' },
  { id: 'officePhone', label: 'Office Phone', type: 'text' },
  { id: 'residencePhone', label: 'Residence Phone', type: 'text' },
  { id: 'email', label: 'Email Address', type: 'text' },
  { id: 'courseBranch', label: 'Course / Branch', type: 'text', hint: 'e.g. B.E. Computer Science' },
  { id: 'yearOfPassing', label: 'Year of Passing', type: 'text', hint: 'YYYY' },
  { id: 'designation', label: 'Designation / Occupation', type: 'text', caps: true },
  { id: 'organization', label: 'Organization / Employer', type: 'text', caps: true },
  { id: 'officeAddress', label: 'Office Address', type: 'textarea' },
  { id: 'membershipType', label: 'Membership Type', type: 'select', options: ['Life', 'Annual'] },
  { id: 'paymentMode', label: 'Payment Mode', type: 'select', options: ['Cash', 'Cheque', 'DD', 'Online'] },
  { id: 'chequeDdNo', label: 'Cheque/DD No.', type: 'text' },
  { id: 'bankName', label: 'Bank Name', type: 'text' },
  { id: 'dateOfPayment', label: 'Date of Payment', type: 'text', hint: 'DD-MMM-YYYY' },
  { id: 'photographAttached', label: 'Photograph Attached', type: 'select', options: ['Yes', 'No'] },
];

export default function Register() {
  const [_, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const createMember = useCreateMember();

  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [ocrData, setOcrData] = useState<Record<string, string>>({});
  const [confirmedFields, setConfirmedFields] = useState<Set<string>>(new Set());
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    const rawOcr = sessionStorage.getItem('ocr_data');
    if (rawOcr) {
      try {
        const parsed = JSON.parse(rawOcr);
        setOcrData(parsed);
        setFormData(parsed); // Pre-fill
      } catch (e) {
        console.error("Failed to parse OCR data", e);
      }
    }
  }, []);

  const getVisibleFields = () => {
    return formFields.filter(f => {
      if ((f.id === 'chequeDdNo' || f.id === 'bankName') && 
          !['Cheque', 'DD'].includes(formData.paymentMode || '')) {
        return false;
      }
      return true;
    });
  };

  const visibleFields = getVisibleFields();
  const isReviewStep = currentStep === visibleFields.length;

  const handleNext = () => {
    if (currentStep < visibleFields.length) {
      const field = visibleFields[currentStep];
      if (field.required && !formData[field.id]) {
        alert(`${field.label} is required.`);
        return;
      }
      setCurrentStep(prev => prev + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) setCurrentStep(prev => prev - 1);
  };

  const handleSkip = () => {
    const field = visibleFields[currentStep];
    setFormData(prev => ({ ...prev, [field.id]: '' }));
    setCurrentStep(prev => prev + 1);
  };

  const handleSubmit = () => {
    createMember.mutate({ data: formData as any }, {
      onSuccess: () => {
        setIsSuccess(true);
        sessionStorage.removeItem('ocr_data');
        queryClient.invalidateQueries({ queryKey: getListMembersQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMemberStatsQueryKey() });
      },
      onError: (err) => {
        alert("Failed to submit: " + (err as any)?.message || 'Unknown error');
      }
    });
  };

  const resetAndGoHome = () => {
    setIsSuccess(false);
    setFormData({});
    setOcrData({});
    setConfirmedFields(new Set());
    setCurrentStep(0);
    setLocation('/');
  };

  if (isSuccess) {
    return (
      <div className="flex-1 bg-green-500 text-black flex flex-col items-center justify-center p-6 text-center space-y-8 animate-in fade-in zoom-in duration-500">
        <CheckCircle2 className="w-32 h-32" />
        <div className="space-y-4">
          <h1 className="text-6xl font-serif font-bold uppercase tracking-tight">Registration Successful</h1>
          <p className="text-3xl font-medium">{formData.fullName}</p>
        </div>
        <button 
          onClick={resetAndGoHome}
          className="border-8 border-black px-12 py-6 text-3xl font-bold uppercase tracking-widest hover:bg-black hover:text-green-500 transition-colors mt-12"
        >
          Register Next Person
        </button>
      </div>
    );
  }

  // Calculate progress
  const progressPercent = Math.round((currentStep / visibleFields.length) * 100);

  return (
    <div className="flex-1 flex flex-col max-w-4xl mx-auto w-full relative">
      
      {/* PROGRESS BAR */}
      <div className="w-full h-4 bg-foreground/10 fixed top-[76px] left-0 right-0 z-40">
        <div 
          className="h-full bg-primary transition-all duration-300 ease-out" 
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="flex-1 flex flex-col justify-center p-6 md:p-12 pt-24 min-h-[500px]">
        
        {isReviewStep ? (
          <div className="space-y-12 animate-in fade-in slide-in-from-right-8 duration-300">
            <div className="space-y-4">
              <h2 className="text-5xl font-serif font-bold uppercase tracking-tight border-b-4 border-foreground pb-4">Review Registration</h2>
              <p className="text-xl font-bold text-foreground/60 uppercase tracking-widest">Please verify all details before submitting</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-6">
              {visibleFields.map(f => (
                <div key={f.id} className="border-b-2 border-foreground/10 pb-2">
                  <div className="text-sm font-bold text-foreground/50 uppercase tracking-widest mb-1">{f.label}</div>
                  <div className="text-xl font-medium">{formData[f.id] || <span className="text-foreground/30 italic">Not provided</span>}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-col md:flex-row gap-6 pt-8">
              <button 
                onClick={() => setCurrentStep(0)}
                className="flex-1 border-4 border-foreground px-8 py-6 text-xl font-bold uppercase tracking-widest hover:bg-foreground/5 transition-colors"
              >
                ← Edit Details
              </button>
              <button 
                onClick={handleSubmit}
                disabled={createMember.isPending}
                className="flex-[2] bg-primary border-4 border-foreground px-8 py-6 text-2xl font-bold uppercase tracking-widest hover:brightness-110 transition-all flex items-center justify-center gap-4 disabled:opacity-50"
              >
                {createMember.isPending ? <Loader2 className="w-8 h-8 animate-spin" /> : null}
                {createMember.isPending ? 'Submitting...' : 'Submit Registration'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-10 animate-in fade-in slide-in-from-right-8 duration-300 w-full max-w-3xl mx-auto">
            {/* Step Header */}
            <div className="flex items-center justify-between uppercase tracking-widest font-bold text-sm text-foreground/50">
              <span>Step {currentStep + 1} of {visibleFields.length}</span>
              {visibleFields[currentStep].required ? (
                <span className="text-primary flex items-center gap-1"><AlertCircle className="w-4 h-4" /> Required</span>
              ) : (
                <span>Optional</span>
              )}
            </div>

            {/* Field */}
            <FieldInput 
              field={visibleFields[currentStep]} 
              value={formData[visibleFields[currentStep].id] || ''}
              onChange={(val) => setFormData(prev => ({ ...prev, [visibleFields[currentStep].id]: val }))}
              ocrValue={ocrData[visibleFields[currentStep].id]}
              isConfirmed={confirmedFields.has(visibleFields[currentStep].id)}
              onConfirm={() => setConfirmedFields(prev => new Set(prev).add(visibleFields[currentStep].id))}
            />

            {/* Navigation */}
            <div className="flex gap-4 pt-12">
              <button 
                onClick={handleBack}
                disabled={currentStep === 0}
                className="border-4 border-foreground p-6 hover:bg-foreground hover:text-background transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-foreground"
                aria-label="Back"
              >
                <ChevronLeft className="w-8 h-8" />
              </button>
              
              {!visibleFields[currentStep].required && (
                <button 
                  onClick={handleSkip}
                  className="flex-1 border-4 border-foreground px-8 py-6 text-xl font-bold uppercase tracking-widest hover:bg-foreground/5 transition-colors"
                >
                  Skip Field
                </button>
              )}

              <button 
                onClick={handleNext}
                className="flex-[2] bg-foreground text-background border-4 border-foreground px-8 py-6 text-2xl font-bold uppercase tracking-widest hover:bg-foreground/90 transition-colors flex items-center justify-center gap-2"
              >
                Next <ChevronRight className="w-8 h-8" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FieldInput({ 
  field, 
  value, 
  onChange, 
  ocrValue,
  isConfirmed,
  onConfirm
}: { 
  field: FieldSpec, 
  value: string, 
  onChange: (val: string) => void,
  ocrValue?: string,
  isConfirmed?: boolean,
  onConfirm?: () => void
}) {

  const hasOcr = ocrValue && value === ocrValue;
  const isHighlight = hasOcr && isConfirmed;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    let val = e.target.value;
    if (field.caps) val = val.toUpperCase();
    onChange(val);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && field.type !== 'textarea') {
      e.preventDefault();
      // Next gets handled by parent if we want, but letting them click is safer for this bold UI
    }
  };

  return (
    <div className="space-y-6 relative">
      <label className="block text-4xl md:text-5xl font-serif font-bold leading-tight">
        {field.label}
      </label>
      
      {field.hint && (
        <p className="text-xl text-foreground/60 font-medium uppercase tracking-widest">
          {field.hint}
        </p>
      )}

      {hasOcr && !isConfirmed && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 bg-primary/20 border-4 border-primary p-4 mt-4">
          <span className="font-bold uppercase tracking-widest text-primary flex-1 flex items-center gap-2">
            <AlertCircle className="w-5 h-5" /> Auto-filled from card
          </span>
          <button 
            onClick={onConfirm}
            className="bg-primary text-foreground px-6 py-2 font-bold uppercase tracking-widest hover:brightness-110"
          >
            Confirm Value
          </button>
        </div>
      )}

      <div className="relative mt-6">
        {field.type === 'select' ? (
          <select 
            value={value} 
            onChange={handleInputChange}
            className={`w-full border-4 border-foreground p-6 text-2xl font-bold bg-background focus:outline-none focus:ring-8 focus:ring-primary/50 appearance-none ${isHighlight ? 'bg-primary/20 border-primary' : ''}`}
          >
            <option value="">Select option...</option>
            {field.options?.map(opt => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        ) : field.type === 'textarea' ? (
          <textarea 
            value={value} 
            onChange={handleInputChange}
            rows={4}
            className={`w-full border-4 border-foreground p-6 text-3xl font-medium bg-background focus:outline-none focus:ring-8 focus:ring-primary/50 ${isHighlight ? 'bg-primary/20 border-primary' : ''}`}
            autoFocus
          />
        ) : (
          <input 
            type="text" 
            value={value} 
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            className={`w-full border-4 border-foreground p-6 text-3xl font-medium bg-background focus:outline-none focus:ring-8 focus:ring-primary/50 ${isHighlight ? 'bg-primary/20 border-primary' : ''}`}
            autoFocus
            autoComplete="off"
          />
        )}
      </div>
    </div>
  );
}
