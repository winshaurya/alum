import React, { useState, useRef } from 'react';
import { Link, useLocation } from 'wouter';
import { createWorker } from 'tesseract.js';
import { Camera, FileEdit, Users, ChevronRight, Loader2 } from 'lucide-react';
import alumniData from '../data/alumni.json';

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

// ── OCR helpers ───────────────────────────────────────────────────────────────

/** Strip common OCR noise from a raw line */
function cleanLine(s: string): string {
  return s
    .replace(/[|\\{}[\]<>]/g, ' ')  // common OCR glyphs
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Score how "name-like" a line is (higher = better) */
function nameScore(line: string): number {
  const words = line.split(/\s+/);
  if (words.length < 2 || words.length > 5) return 0;
  if (/\d/.test(line)) return 0;                        // no digits in a name
  if (line.length < 4 || line.length > 50) return 0;
  const alphaRatio = (line.replace(/[^a-zA-Z\s.]/g, '').length) / line.length;
  if (alphaRatio < 0.85) return 0;

  let score = alphaRatio * 10;
  // All-caps name (common on business cards)
  if (line === line.toUpperCase()) score += 5;
  // Title Case name
  if (words.every(w => w[0] === w[0].toUpperCase())) score += 3;
  // Common name prefixes
  if (/^(Dr|Mr|Mrs|Ms|Prof|Er|Ar)\b/i.test(line)) score += 4;
  return score;
}

const DESIGNATION_KW = [
  'ceo','cto','coo','cfo','cmo','vp','avp','svp','md','gm','dm',
  'manager','director','engineer','developer','architect','analyst',
  'founder','co-founder','partner','president','secretary','treasurer',
  'professor','principal','lecturer','head','dean','registrar',
  'officer','executive','consultant','advisor','associate',
  'scientist','researcher','doctor','advocate','chartered','ca ',
  'ias','ips','ifs','irs','superintendent','inspector','commissioner',
  'technician','operator','designer','sr.','jr.','lead','senior','junior',
];

const ORG_KW = [
  'pvt','ltd','limited','inc','corp','llp','llc','technologies',
  'tech','solutions','systems','services','infra','consultancy',
  'consulting','group','enterprises','industries','projects',
  'institute','university','college','school','academy',
  'hospital','clinic','bank','finance','insurance','government',
  'ministry','department','municipal','corporation','board',
  'railways','telecom','bharat','india','national','state',
];

function parseOcrText(raw: string): Record<string, string> {
  const lines = raw
    .split('\n')
    .map(cleanLine)
    .filter(l => l.length > 1);

  // ── Email ────────────────────────────────────────────────────────────────
  const emailMatch = raw.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/);
  const email = emailMatch ? emailMatch[0].toLowerCase() : '';

  // ── Phone (Indian-centric, also catches plain 10-digit) ──────────────────
  const phoneRe = /(?:(?:\+|00)91[-.\s]?)?(?:\(0\d{2,4}\)[-.\s]?)?\b([6-9]\d{9})\b|(?:\(0\d{2,4}\)[-.\s]?)(\d{6,8})/g;
  let mobile = '';
  let pm: RegExpExecArray | null;
  while ((pm = phoneRe.exec(raw)) !== null) {
    const num = (pm[1] || pm[2] || '').replace(/\D/g, '');
    if (num.length >= 10) { mobile = num.slice(-10); break; }
  }

  // ── Website (to skip) ────────────────────────────────────────────────────
  const isUrl = (s: string) =>
    /https?:\/\//i.test(s) || /www\./i.test(s) || /\.(com|in|org|net|io|co)\b/i.test(s);

  // ── Name ─────────────────────────────────────────────────────────────────
  let fullName = '';
  let bestNameScore = 0;
  for (const line of lines) {
    if (line.includes('@') || isUrl(line)) continue;
    const s = nameScore(line);
    if (s > bestNameScore) { bestNameScore = s; fullName = line; }
  }
  // Hard fallback: first line that has no digits and no @
  if (!fullName) {
    fullName = lines.find(l => !l.includes('@') && !/\d/.test(l) && !isUrl(l) && l.length > 3) ?? '';
  }
  fullName = fullName.replace(/^(Dr|Mr|Mrs|Ms|Prof|Er)\s+/i, m => m).trim().toUpperCase();

  // ── Search Database ──────────────────────────────────────────────────────
  let matchedAlumnus: Alumnus | undefined;

  // 1. Match by email
  if (email) {
    matchedAlumnus = (alumniData as Alumnus[]).find(
      a => a.email && a.email.toLowerCase() === email.toLowerCase()
    );
  }

  // 2. Match by mobile
  if (!matchedAlumnus && mobile) {
    matchedAlumnus = (alumniData as Alumnus[]).find(
      a => a.mobile && a.mobile.replace(/\D/g, '') === mobile.replace(/\D/g, '')
    );
  }

  // 3. Match by Name lines in card
  if (!matchedAlumnus && fullName) {
    const uppercaseLines = lines.map(l => l.toUpperCase().replace(/[^A-Z\s]/g, '').trim());
    matchedAlumnus = (alumniData as Alumnus[]).find(a => {
      const matchName = a.fullName.toUpperCase();
      return uppercaseLines.some(ul => ul === matchName || ul.includes(matchName) || (matchName.includes(ul) && ul.length > 5));
    });
  }

  // ── Designation & Organisation ───────────────────────────────────────────
  let designation = '';
  let organization = '';

  for (const line of lines) {
    const lo = line.toLowerCase();
    if (line.includes('@') || isUrl(line)) continue;
    if (line.toUpperCase() === fullName) continue;

    if (!designation && DESIGNATION_KW.some(kw => lo.includes(kw))) {
      designation = line;
      continue;
    }
    if (!organization && ORG_KW.some(kw => lo.includes(kw))) {
      organization = line;
    }
  }

  // ── Normalise ────────────────────────────────────────────────────────────
  const toTitle = (s: string) =>
    s.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');

  if (matchedAlumnus) {
    // Determine course & branch combination
    const degree = matchedAlumnus.degree ?? '';
    const branch = matchedAlumnus.branch ?? '';
    const courseBranch = [degree, branch].filter(Boolean).join(' ');

    return {
      fullName: matchedAlumnus.fullName,
      mobile: matchedAlumnus.mobile ?? mobile,
      email: matchedAlumnus.email ?? email,
      courseBranch: courseBranch,
      yearOfPassing: matchedAlumnus.passingYear ?? '',
      userRegistrationId: matchedAlumnus.registrationId ?? '',
      registeredStatus: 'Yes',
      isMatched: 'true',
      organization: organization ? toTitle(organization) : (matchedAlumnus.branch ? 'SGSITS Alumni' : ''),
      designation: designation ? toTitle(designation) : 'Alumnus',
    };
  }

  return {
    fullName: fullName ? fullName.toUpperCase() : '',
    mobile: mobile,
    email: email,
    designation: designation ? toTitle(designation) : '',
    organization: organization ? toTitle(organization) : '',
    courseBranch: '',
    yearOfPassing: '',
    userRegistrationId: '',
    registeredStatus: 'Yes',
    isMatched: 'false',
  };
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Home() {
  const [_, setLocation] = useLocation();
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load local registrations from localStorage
  const [localRegistrations] = useState<any[]>(() => {
    try {
      const raw = localStorage.getItem('local_registrations');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Calculate statistics client-side
  const stats = React.useMemo(() => {
    // Registered members in static database
    const excelRegistered = (alumniData as Alumnus[]).filter(a => a.registrationId !== null);
    
    // Total registered is excel registered + local submissions
    const total = excelRegistered.length + localRegistrations.length;
    
    // We assume excelRegistered are "Life" members, or calculate based on local registrations
    let lifeMembers = excelRegistered.length;
    let annualMembers = 0;
    
    for (const r of localRegistrations) {
      if (String(r.membershipType || '').toLowerCase().includes('life')) {
        lifeMembers++;
      } else {
        annualMembers++;
      }
    }
    
    // Today count
    const today = new Date().toISOString().slice(0, 10);
    const todayCount = localRegistrations.filter(r => {
      const date = r.submittedAt || r.date || '';
      return date.slice(0, 10) === today || date.includes(today);
    }).length;

    return {
      total,
      lifeMembers,
      annualMembers,
      todayCount
    };
  }, [localRegistrations]);

  const handleScanCard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanning(true);
    setScanProgress('Initialising scanner…');

    try {
      const worker = await createWorker('eng', 1, {
        logger: (m: any) => {
          if (m.status === 'recognizing text') {
            setScanProgress(`Reading… ${Math.round((m.progress ?? 0) * 100)}%`);
          }
        }
      });

      // Improve accuracy with better page-seg mode
      await worker.setParameters({ tessedit_pageseg_mode: '6' as any });

      setScanProgress('Reading card…');
      const { data: { text } } = await worker.recognize(file);
      await worker.terminate();

      const parsed = parseOcrText(text);
      sessionStorage.setItem('ocr_data', JSON.stringify(parsed));
      setLocation('/register');

    } catch (err) {
      console.error(err);
      alert('Could not read the card. Please try manual entry.');
    } finally {
      setIsScanning(false);
      setScanProgress('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4 md:p-12 lg:p-24 space-y-8 md:space-y-16">

      {/* HEADER */}
      <div className="text-center max-w-4xl space-y-4">
        <h1 className="text-3xl sm:text-4xl md:text-6xl font-serif font-bold tracking-tight text-foreground uppercase leading-[1.1]">
          SGSITS Alumni Association
        </h1>
        <p className="text-base sm:text-lg md:text-2xl font-serif text-foreground/70 italic">
          Membership Registration — General Body Elections 26 July 2026
        </p>
      </div>

      {/* ACTIONS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-4xl">

        <div
          className="relative group cursor-pointer"
          onClick={() => fileInputRef.current?.click()}
        >
          <div className="absolute inset-0 bg-primary translate-x-2 translate-y-2 border-4 border-foreground" />
          <div className="relative bg-background border-4 border-foreground p-10 h-full flex flex-col items-center justify-center text-center space-y-4 transition-transform group-hover:-translate-y-1 group-hover:-translate-x-1">
            {isScanning ? (
              <div className="flex flex-col items-center space-y-3">
                <Loader2 className="w-14 h-14 animate-spin text-primary" />
                <span className="font-bold text-base uppercase tracking-widest">{scanProgress}</span>
              </div>
            ) : (
              <>
                <Camera className="w-16 h-16 text-foreground" />
                <div>
                  <h2 className="text-2xl font-bold uppercase tracking-widest">Scan Card</h2>
                  <p className="text-sm text-foreground/60 mt-1 font-medium">Auto-fill from visiting/ID card</p>
                </div>
              </>
            )}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              ref={fileInputRef}
              onChange={handleScanCard}
              disabled={isScanning}
            />
          </div>
        </div>

        <Link href="/register" className="block relative group" onClick={() => sessionStorage.removeItem('ocr_data')}>
          <div className="absolute inset-0 bg-foreground translate-x-2 translate-y-2 border-4 border-foreground" />
          <div className="relative bg-background border-4 border-foreground p-10 h-full flex flex-col items-center justify-center text-center space-y-4 transition-transform group-hover:-translate-y-1 group-hover:-translate-x-1">
            <FileEdit className="w-16 h-16 text-foreground" />
            <div>
              <h2 className="text-2xl font-bold uppercase tracking-widest">Manual Entry</h2>
              <p className="text-sm text-foreground/60 mt-1 font-medium">Enter details by hand</p>
            </div>
          </div>
        </Link>
      </div>

      {/* STATS */}
      <div className="w-full max-w-4xl space-y-3">
        <h3 className="font-bold text-xs uppercase tracking-widest text-foreground/40 text-center">Live Registration Stats</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatTile label="Total" value={stats?.total ?? '—'} />
          <StatTile label="Life Members" value={stats?.lifeMembers ?? '—'} />
          <StatTile label="Annual" value={stats?.annualMembers ?? '—'} />
          <StatTile label="Today" value={stats?.todayCount ?? '—'} highlight />
        </div>
      </div>

      <Link href="/registry" className="inline-flex items-center gap-2 text-base font-bold uppercase tracking-widest border-b-2 border-transparent hover:border-foreground transition-colors pb-1">
        View Registry <ChevronRight className="w-4 h-4" />
      </Link>
    </div>
  );
}

function StatTile({ label, value, highlight = false }: { label: string; value: number | string; highlight?: boolean }) {
  return (
    <div className={`border-4 border-foreground p-3 md:p-5 flex flex-col items-center justify-center text-center ${highlight ? 'bg-primary' : 'bg-background'}`}>
      <span className="text-2xl md:text-4xl font-serif font-bold mb-1">{value}</span>
      <span className="text-[10px] md:text-xs uppercase tracking-widest font-bold text-foreground/60">{label}</span>
    </div>
  );
}
