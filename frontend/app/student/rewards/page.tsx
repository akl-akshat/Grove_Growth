import StudentSidebar from "@/components/navigation/StudentSidebar";
import Link from "next/link";

export const metadata = { title: "Rewards — Grove Growth" };

const REWARDS = [
  {
    id: "1", name: "Amazon Voucher", brand: "Grove Marketplace",
    coins: 500, stock: "LOW STOCK", stockColor: "text-rose-400 border-rose-400/30",
    icon: "redeem", category: "Vouchers",
  },
  {
    id: "2", name: "Spotify Premium (3mo)", brand: "Grove x Spotify",
    coins: 800, stock: "Available", stockColor: "text-primary border-primary/20",
    icon: "headphones", category: "Subscriptions",
  },
  {
    id: "3", name: "Grove Hoodie — Black", brand: "Grove Merch",
    coins: 1200, stock: "Limited", stockColor: "text-orange-400 border-orange-400/30",
    icon: "checkroom", category: "Merch",
  },
  {
    id: "4", name: "Exclusive Event Pass", brand: "Grove Events",
    coins: 2000, stock: "Available", stockColor: "text-primary border-primary/20",
    icon: "confirmation_number", category: "Experience",
  },
  {
    id: "5", name: "Nike Gift Card ₹1000", brand: "Grove x Nike",
    coins: 1500, stock: "Available", stockColor: "text-primary border-primary/20",
    icon: "card_giftcard", category: "Vouchers",
  },
  {
    id: "6", name: "Apple AirPods Pro", brand: "Grove x Apple",
    coins: 8000, stock: "Limited", stockColor: "text-orange-400 border-orange-400/30",
    icon: "earbuds", category: "Electronics",
  },
];

const CATEGORIES = ["All", "Vouchers", "Subscriptions", "Merch", "Experience", "Electronics"];

const USER_COINS = 2450;

export default function RewardsPage() {
  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
      <StudentSidebar />

      <main className="lg:ml-20 p-6 lg:p-12 pb-24 lg:pb-12">

        {/* ── HEADER ── */}
        <header className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 mb-12">
          <div>
            <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">Redemption Center</span>
            <h1 className="font-headline text-5xl lg:text-6xl font-black tracking-tighter leading-none mb-3">
              REWARDS <span className="italic text-primary">MARKETPLACE.</span>
            </h1>
            <p className="text-[#94a3b8] text-lg">Redeem your hard-earned points for premium rewards.</p>
          </div>
          {/* Coin Balance */}
          <div className="flex items-center gap-4 bg-primary/10 border border-primary/20 rounded-2xl p-6 min-w-[220px]">
            <div className="size-14 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
              <span className="material-symbols-outlined text-primary text-3xl">workspace_premium</span>
            </div>
            <div>
              <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">Your Balance</p>
              <p className="font-headline text-3xl font-black text-primary">{USER_COINS.toLocaleString()}</p>
              <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">Coins Available</p>
            </div>
          </div>
        </header>

        {/* ── CATEGORY FILTER ── */}
        <div className="flex gap-3 overflow-x-auto hide-scrollbar mb-10 pb-2">
          {CATEGORIES.map((cat, i) => (
            <button
              key={cat}
              className={`px-5 py-2.5 rounded-full font-label font-bold text-xs uppercase tracking-widest whitespace-nowrap transition-all ${i === 0 ? "bg-primary text-black shadow-[0_0_15px_rgba(204,255,0,0.2)]" : "bg-[#121212] border border-[#222222] text-[#94a3b8] hover:text-white hover:border-[#444444]"}`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* ── TODAY'S ACTIVITY STRIP ── */}
        <div className="flex items-center gap-6 overflow-x-auto hide-scrollbar mb-12 py-3 border-y border-[#222222]/50">
          {[
            { icon: "redeem", label: "20 Redemptions Today", neon: false },
            { icon: "workspace_premium", label: "1,240 coins spent today", neon: true },
            { icon: "warning", label: "Amazon Voucher: LOW STOCK", neon: false, err: true },
          ].map((s, i) => (
            <div key={i} className={`flex items-center gap-2 whitespace-nowrap font-label text-sm ${i > 0 ? "pl-6 border-l border-[#222222]/50" : ""}`}>
              <span className={`material-symbols-outlined text-sm ${s.neon ? "text-primary" : s.err ? "text-rose-400" : "text-[#94a3b8]"}`}>{s.icon}</span>
              <span className={s.neon ? "text-primary font-bold" : "text-[#94a3b8]"}>{s.label}</span>
            </div>
          ))}
        </div>

        {/* ── REWARDS GRID ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {REWARDS.map((reward) => {
            const canAfford = USER_COINS >= reward.coins;
            return (
              <div
                key={reward.id}
                className="bg-[#121212] border border-[#222222] rounded-3xl p-8 flex flex-col gap-6 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.1)] transition-all group"
              >
                {/* Icon + Stock Badge */}
                <div className="flex items-start justify-between">
                  <div className="size-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                    <span className="material-symbols-outlined text-primary text-3xl">{reward.icon}</span>
                  </div>
                  <span className={`text-[10px] font-label font-bold uppercase tracking-widest px-3 py-1 rounded-full border ${reward.stockColor}`}>
                    {reward.stock}
                  </span>
                </div>

                {/* Name + Brand */}
                <div>
                  <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-1">{reward.brand}</p>
                  <h3 className="font-headline font-black text-xl leading-tight">{reward.name}</h3>
                </div>

                {/* Coins + CTA */}
                <div className="flex items-center justify-between mt-auto pt-4 border-t border-[#222222]">
                  <div>
                    <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">Cost</p>
                    <p className="font-headline font-black text-primary text-2xl">{reward.coins.toLocaleString()} <span className="text-sm">Coins</span></p>
                  </div>
                  <button
                    className={`px-5 py-3 rounded-xl font-bold text-sm uppercase tracking-tight transition-all ${
                      canAfford
                        ? "bg-primary text-black hover:brightness-110 shadow-[0_0_15px_rgba(204,255,0,0.1)]"
                        : "bg-[#1a1a1a] text-[#94a3b8] border border-[#222222] cursor-not-allowed"
                    }`}
                    disabled={!canAfford}
                  >
                    {canAfford ? "Redeem" : "Insufficient"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── EARN MORE BANNER ── */}
        <div className="mt-16 bg-primary/5 border border-primary/20 rounded-3xl p-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <h3 className="font-headline text-2xl font-black mb-2">Need more coins?</h3>
            <p className="text-[#94a3b8]">Complete active campaigns and tasks to earn more coins and unlock premium rewards.</p>
          </div>
          <Link href="/student/tasks" className="bg-primary text-black font-bold px-8 py-4 rounded-full hover:brightness-110 transition-all whitespace-nowrap shadow-[0_0_20px_rgba(204,255,0,0.2)] flex items-center gap-2">
            Browse Campaigns
            <span className="material-symbols-outlined">arrow_forward</span>
          </Link>
        </div>
      </main>
    </div>
  );
}
