import React, { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { useGetMemberStats, getGetMemberStatsQueryKey, useListMembers, getListMembersQueryKey } from '@workspace/api-client-react';
import { Search, Download, Users, Loader2 } from 'lucide-react';

export default function Registry() {
  const [search, setSearch] = useState('');
  
  const { data: stats } = useGetMemberStats({
    query: { queryKey: getGetMemberStatsQueryKey() }
  });

  const { data: members, isLoading } = useListMembers({
    query: { queryKey: getListMembersQueryKey() }
  });

  // Guard: API returns an array; normalise to [] if something unexpected arrives
  const memberList = Array.isArray(members) ? members : [];

  const filteredMembers = memberList.filter(m => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      (m.fullName && m.fullName.toLowerCase().includes(term)) ||
      (m.name && m.name.toLowerCase().includes(term)) ||
      (m.email && m.email.toLowerCase().includes(term)) ||
      (m.contact && m.contact.toLowerCase().includes(term)) ||
      (m.organization && m.organization.toLowerCase().includes(term)) ||
      (m.mobile && m.mobile.toLowerCase().includes(term))
    );
  });

  const handleExportCSV = () => {
    if (!members || members.length === 0) return;
    const headers = ["#", "Name", "Organization", "Designation", "Mobile", "Email", "Membership Type", "Date Submitted"];
    const rows = members.map(m => [
      m.rowIndex,
      `"${m.fullName || ''}"`,
      `"${m.organization || ''}"`,
      `"${m.designation || ''}"`,
      `"${m.mobile || ''}"`,
      `"${m.email || ''}"`,
      `"${m.membershipType || ''}"`,
      `"${m.submittedAt || ''}"`
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "sgsits_alumni_registry.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex-1 p-6 md:p-12 space-y-12 max-w-7xl mx-auto w-full">
      
      {/* HEADER & STATS */}
      <div className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <h1 className="text-4xl md:text-6xl font-serif font-bold uppercase tracking-tight">Registration Registry</h1>
            <p className="text-xl font-serif text-foreground/70 italic mt-2">Official member records</p>
          </div>
          <button 
            onClick={handleExportCSV}
            className="flex items-center justify-center gap-2 border-4 border-foreground px-6 py-4 font-bold uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
          >
            <Download className="w-5 h-5" /> Export CSV
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatStrip label="Total" value={stats?.total ?? '-'} />
          <StatStrip label="Life Members" value={stats?.lifeMembers ?? '-'} />
          <StatStrip label="Annual" value={stats?.annualMembers ?? '-'} />
          <StatStrip label="Today" value={stats?.todayCount ?? '-'} highlight />
        </div>
      </div>

      {/* SEARCH */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-6 flex items-center pointer-events-none">
          <Search className="w-6 h-6 text-foreground/50" />
        </div>
        <input 
          type="text" 
          placeholder="Search by Name, Email, Mobile or Organization..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full border-4 border-foreground bg-background py-5 pl-16 pr-6 text-xl font-bold placeholder:text-foreground/30 focus:outline-none focus:ring-4 focus:ring-primary"
        />
      </div>

      {/* TABLE */}
      <div className="border-4 border-foreground overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse min-w-[800px]">
          <thead className="bg-foreground text-background">
            <tr>
              <th className="p-4 font-bold uppercase tracking-widest text-sm whitespace-nowrap">#</th>
              <th className="p-4 font-bold uppercase tracking-widest text-sm whitespace-nowrap">Name</th>
              <th className="p-4 font-bold uppercase tracking-widest text-sm whitespace-nowrap">Organization</th>
              <th className="p-4 font-bold uppercase tracking-widest text-sm whitespace-nowrap">Designation</th>
              <th className="p-4 font-bold uppercase tracking-widest text-sm whitespace-nowrap">Mobile</th>
              <th className="p-4 font-bold uppercase tracking-widest text-sm whitespace-nowrap">Email</th>
              <th className="p-4 font-bold uppercase tracking-widest text-sm whitespace-nowrap">Type</th>
              <th className="p-4 font-bold uppercase tracking-widest text-sm whitespace-nowrap">Date Submitted</th>
            </tr>
          </thead>
          <tbody className="divide-y-2 divide-foreground/10 text-lg font-medium">
            {isLoading ? (
              <tr>
                <td colSpan={8} className="p-12 text-center text-foreground/50">
                  <div className="flex flex-col items-center justify-center gap-4">
                    <Loader2 className="w-12 h-12 animate-spin" />
                    <span className="uppercase tracking-widest font-bold">Loading records...</span>
                  </div>
                </td>
              </tr>
            ) : filteredMembers.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-12 text-center text-foreground/50">
                  <div className="flex flex-col items-center justify-center gap-4">
                    <Users className="w-12 h-12" />
                    <span className="uppercase tracking-widest font-bold">No records found</span>
                  </div>
                </td>
              </tr>
            ) : (
              filteredMembers.map((m, idx) => (
                <tr key={m.id ?? m.rowIndex ?? idx} className="hover:bg-primary/10 transition-colors">
                  <td className="p-4 text-foreground/50">{m.rowIndex ?? idx + 1}</td>
                  <td className="p-4 font-bold">{m.fullName || m.name || '-'}</td>
                  <td className="p-4">{m.organization || '-'}</td>
                  <td className="p-4 text-foreground/70">{m.designation || '-'}</td>
                  <td className="p-4 whitespace-nowrap">{m.mobile || m.contact || '-'}</td>
                  <td className="p-4">{m.email || m.contact || '-'}</td>
                  <td className="p-4">
                    {m.membershipType ? (
                      <span className={`inline-block px-3 py-1 text-sm font-bold uppercase tracking-widest border-2 border-foreground ${m.membershipType.toLowerCase().includes('life') ? 'bg-primary' : 'bg-transparent'}`}>
                        {m.membershipType}
                      </span>
                    ) : '-'}
                  </td>
                  <td className="p-4 text-foreground/70 whitespace-nowrap">{m.submittedAt || m.date || '-'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatStrip({ label, value, highlight = false }: { label: string, value: number | string, highlight?: boolean }) {
  return (
    <div className={`border-4 border-foreground p-4 flex flex-col justify-center ${highlight ? 'bg-primary' : 'bg-background'}`}>
      <span className="text-xs uppercase tracking-widest font-bold text-foreground/60">{label}</span>
      <span className="text-3xl font-serif font-bold">{value}</span>
    </div>
  );
}
