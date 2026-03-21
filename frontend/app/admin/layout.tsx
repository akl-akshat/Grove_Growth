import AdminSidebar from "@/components/navigation/AdminSidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body selection:bg-primary selection:text-black">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
      <AdminSidebar />
      {/* TopAppBar */}
      <header className="fixed top-0 w-full z-30 bg-[#080808]/80 backdrop-blur-xl border-b border-[#222222] shadow-[0_0_20px_rgba(204,255,0,0.05)] md:pl-64 h-16 flex items-center justify-between px-6">
        <div className="flex items-center gap-4">
          <span className="font-headline font-bold tracking-tight text-slate-300">
            Workspace / <span className="text-primary">Overview</span>
          </span>
        </div>
        <div className="flex items-center gap-6">
          <div className="hidden lg:flex items-center bg-[#1a1a1a] px-4 py-1.5 rounded-full border border-[#222222] group focus-within:border-primary transition-all">
            <span className="material-symbols-outlined text-slate-500 text-sm">search</span>
            <input 
              className="bg-transparent border-none focus:ring-0 text-xs w-48 text-white placeholder:text-slate-500 outline-none ml-2" 
              placeholder="Search ambassadors..." 
              type="text" 
            />
          </div>
          <div className="flex items-center gap-4">
            <button className="material-symbols-outlined text-slate-400 hover:text-primary transition-colors">notifications</button>
            <button className="material-symbols-outlined text-slate-400 hover:text-primary transition-colors">settings</button>
          </div>
        </div>
      </header>
      <div className="pt-16 pb-20 md:pb-0">
        {children}
      </div>
    </div>
  );
}
