import React, { useState, useRef } from 'react';
import { Link, useLocation } from 'wouter';
import { createWorker } from 'tesseract.js';
import { useGetMemberStats, getGetMemberStatsQueryKey } from '@workspace/api-client-react';
import { Camera, FileEdit, Users, ChevronRight, Loader2 } from 'lucide-react';

export default function Home() {
  const [_, setLocation] = useLocation();
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: stats } = useGetMemberStats({
    query: { queryKey: getGetMemberStatsQueryKey() }
  });

  const handleScanCard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanning(true);
    setScanProgress('Initializing scanner...');

    try {
      const worker = await createWorker('eng');
      setScanProgress('Reading card...');
      const { data: { text } } = await worker.recognize(file);
      await worker.terminate();

      // Parse the text
      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      
      const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
      const email = emailMatch ? emailMatch[0] : '';

      const phoneMatch = text.match(/(?:\+91[-\s]?)?[6-9]\d{9}|\d{3}[-\s]\d{8}|\d{10}/);
      const mobile = phoneMatch ? phoneMatch[0].replace(/[-\s]/g, '') : '';

      let fullName = '';
      let designation = '';
      let organization = '';
      let officeAddressLines: string[] = [];

      const designKeywords = ['CEO', 'CTO', 'Manager', 'Director', 'Engineer', 'Founder', 'President', 'Secretary', 'Professor', 'Dr.', 'Head'];
      const orgKeywords = ['Ltd', 'Pvt', 'Inc', 'Corp', 'Technologies', 'Solutions', 'Institute', 'University', 'College', 'Services'];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const isEmail = line.includes('@');
        const isPhone = /\d{5,}/.test(line);
        const isUrl = line.toLowerCase().includes('www.') || line.toLowerCase().includes('http');
        
        if (isEmail || isUrl) continue;

        if (!fullName && line === line.toUpperCase() && line.length > 2 && !isPhone) {
          fullName = line;
          continue;
        }

        const isDesignation = designKeywords.some(kw => line.toLowerCase().includes(kw.toLowerCase()));
        if (isDesignation && !designation) {
          designation = line;
          continue;
        }

        const isOrg = orgKeywords.some(kw => line.toLowerCase().includes(kw.toLowerCase()));
        if (isOrg && !organization) {
          organization = line;
          continue;
        }

        // Rest of the multiline address logic, simple heuristic
        if (!isPhone && line.length > 5) {
          officeAddressLines.push(line);
        }
      }

      if (!fullName && lines.length > 0) {
        // Fallback to first line that isn't a phone/email
        const candidate = lines.find(l => !l.includes('@') && !/\d/.test(l) && !l.toLowerCase().includes('www.'));
        if (candidate) fullName = candidate;
      }

      const parsedData = {
        fullName: fullName.toUpperCase(),
        mobile,
        email,
        designation: designation.toUpperCase(),
        organization: organization.toUpperCase(),
        officeAddress: officeAddressLines.join(', ')
      };

      // In real scenario we might use state or sessionStorage to pass this to /register
      sessionStorage.setItem('ocr_data', JSON.stringify(parsedData));
      setLocation('/register');
      
    } catch (err) {
      console.error(err);
      alert("Failed to read card. Please try manual entry.");
    } finally {
      setIsScanning(false);
      setScanProgress('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 md:p-12 lg:p-24 space-y-16">
      
      {/* HEADER */}
      <div className="text-center max-w-4xl space-y-6">
        <h1 className="text-5xl md:text-7xl font-serif font-bold tracking-tight text-foreground uppercase leading-[1.1]">
          SGSITS Alumni Association
        </h1>
        <p className="text-2xl md:text-3xl font-serif text-foreground/80 italic">
          Membership Registration &mdash; General Body Elections 26 July 2026
        </p>
      </div>

      {/* ACTIONS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full max-w-5xl">
        <div 
          className="relative group cursor-pointer"
          onClick={() => fileInputRef.current?.click()}
        >
          <div className="absolute inset-0 bg-primary translate-x-2 translate-y-2 border-4 border-foreground" />
          <div className="relative bg-background border-4 border-foreground p-12 h-full flex flex-col items-center justify-center text-center space-y-6 transition-transform group-hover:-translate-y-2 group-hover:-translate-x-2">
            {isScanning ? (
              <div className="flex flex-col items-center space-y-4">
                <Loader2 className="w-16 h-16 animate-spin text-primary" />
                <span className="font-bold text-xl uppercase tracking-widest">{scanProgress}</span>
              </div>
            ) : (
              <>
                <Camera className="w-24 h-24 text-foreground" />
                <div>
                  <h2 className="text-3xl font-bold uppercase tracking-widest">Scan Card</h2>
                  <p className="text-lg text-foreground/60 mt-2 font-medium">Auto-fill from business card</p>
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

        <Link href="/register" className="block relative group">
          <div className="absolute inset-0 bg-foreground translate-x-2 translate-y-2 border-4 border-foreground" />
          <div className="relative bg-background border-4 border-foreground p-12 h-full flex flex-col items-center justify-center text-center space-y-6 transition-transform group-hover:-translate-y-2 group-hover:-translate-x-2">
            <FileEdit className="w-24 h-24 text-foreground" />
            <div>
              <h2 className="text-3xl font-bold uppercase tracking-widest">Register Manually</h2>
              <p className="text-lg text-foreground/60 mt-2 font-medium">Enter all details by hand</p>
            </div>
          </div>
        </Link>
      </div>

      {/* STATS */}
      <div className="w-full max-w-5xl space-y-4">
        <h3 className="font-bold text-sm uppercase tracking-widest text-foreground/50 text-center">Live Registration Stats</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatTile label="Total Registered" value={stats?.total ?? '-'} />
          <StatTile label="Life Members" value={stats?.lifeMembers ?? '-'} />
          <StatTile label="Annual Members" value={stats?.annualMembers ?? '-'} />
          <StatTile label="Today's Count" value={stats?.todayCount ?? '-'} highlight />
        </div>
      </div>

      {/* BOTTOM NAV */}
      <Link href="/registry" className="inline-flex items-center gap-2 text-xl font-bold uppercase tracking-widest border-b-4 border-transparent hover:border-foreground transition-colors pb-1">
        View Registry <ChevronRight className="w-6 h-6" />
      </Link>
    </div>
  );
}

function StatTile({ label, value, highlight = false }: { label: string, value: number | string, highlight?: boolean }) {
  return (
    <div className={`border-4 border-foreground p-6 flex flex-col items-center justify-center text-center ${highlight ? 'bg-primary' : 'bg-background'}`}>
      <span className="text-5xl font-serif font-bold mb-2">{value}</span>
      <span className="text-xs uppercase tracking-widest font-bold">{label}</span>
    </div>
  );
}
