"use client";

import { useState } from "react";
import Link from "next/link";
import StudentSidebar from "@/components/navigation/StudentSidebar";
import StatusPill from "@/components/ui/StatusPill";
import SectionLabel from "@/components/ui/SectionLabel";

type TaskStatus = "available" | "ongoing" | "completed";

interface Task {
  id: string;
  title: string;
  campaign: string;
  pts: number;
  deadline: string;
  submissionType: string;
  status: TaskStatus;
  daysLeft: number;
  capacity: { used: number; max: number };
}

const MOCK_TASKS: Task[] = [
  { id: "1", title: "Unboxing Reel (Instagram)", campaign: "Summer Referral Blast", pts: 500, deadline: "Jul 15, 2026", submissionType: "Video File", status: "available", daysLeft: 12, capacity: { used: 45, max: 50 } },
  { id: "2", title: "Trustpilot Review Writing", campaign: "EcoLife Essentials", pts: 250, deadline: "Aug 20, 2026", submissionType: "Public URL", status: "ongoing", daysLeft: 48, capacity: { used: 12, max: 100 } },
  { id: "3", title: "Sustainability Quiz", campaign: "Green Future 2026", pts: 100, deadline: "Jul 01, 2026", submissionType: "In-App Form", status: "completed", daysLeft: 0, capacity: { used: 50, max: 50 } },
  { id: "4", title: "Twitter Thread: Green Future", campaign: "Green Future 2026", pts: 400, deadline: "Sep 15, 2026", submissionType: "Post URL", status: "available", daysLeft: 84, capacity: { used: 0, max: 150 } },
  { id: "5", title: "Campus Poster Distribution", campaign: "Winter Fest Promotion", pts: 300, deadline: "Dec 10, 2026", submissionType: "Photo Proof", status: "available", daysLeft: 110, capacity: { used: 22, max: 80 } },
  { id: "6", title: "LinkedIn Brand Post", campaign: "Summer Referral Blast", pts: 350, deadline: "Jul 25, 2026", submissionType: "Public URL", status: "ongoing", daysLeft: 22, capacity: { used: 67, max: 100 } },
  { id: "7", title: "Campus Event Flyer Design", campaign: "Campus Ambassador V2", pts: 200, deadline: "Aug 05, 2026", submissionType: "Image File", status: "available", daysLeft: 33, capacity: { used: 5, max: 60 } },
];

const STATUS_FILTERS: { label: string; value: TaskStatus | "all" }[] = [
  { label: "All", value: "all" },
  { label: "Available", value: "available" },
  { label: "Ongoing", value: "ongoing" },
  { label: "Completed", value: "completed" },
];

export default function TaskListPage() {
  const [activeStatus, setActiveStatus] = useState<TaskStatus | "all">("all");
  const [selectedCampaign, setSelectedCampaign] = useState("all");

  const campaigns = ["all", ...Array.from(new Set(MOCK_TASKS.map((t) => t.campaign)))];

  const filtered = MOCK_TASKS.filter((t) => {
    const statusMatch = activeStatus === "all" || t.status === activeStatus;
    const campaignMatch = selectedCampaign === "all" || t.campaign === selectedCampaign;
    return statusMatch && campaignMatch;
  });

  return (
    <div className="min-h-screen bg-[#080808]">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
      <StudentSidebar />

      <main className="lg:ml-20 p-4 lg:p-8 pb-24 lg:pb-8 max-w-7xl mx-auto">
        {/* ── HEADER ── */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <SectionLabel className="mb-2">Ambassador Console</SectionLabel>
            <h1 className="font-accent text-4xl lg:text-5xl font-extrabold tracking-tighter">
              TASK LIST
            </h1>
            <p className="text-slate-400 text-sm mt-2">
              Browse and enroll in open campaigns. Showing {filtered.length} tasks.
            </p>
          </div>
          {/* Stats strip */}
          <div className="flex items-center gap-6">
            <div className="text-center">
              <p className="font-accent text-2xl font-black text-[#ccff00]">{MOCK_TASKS.filter(t => t.status === "available").length}</p>
              <p className="font-label text-[0.6rem] text-slate-500 uppercase tracking-widest">Available</p>
            </div>
            <div className="w-px h-8 bg-[#222222]" />
            <div className="text-center">
              <p className="font-accent text-2xl font-black text-white">{MOCK_TASKS.filter(t => t.status === "ongoing").length}</p>
              <p className="font-label text-[0.6rem] text-slate-500 uppercase tracking-widest">Ongoing</p>
            </div>
            <div className="w-px h-8 bg-[#222222]" />
            <div className="text-center">
              <p className="font-accent text-2xl font-black text-slate-400">{MOCK_TASKS.filter(t => t.status === "completed").length}</p>
              <p className="font-label text-[0.6rem] text-slate-500 uppercase tracking-widest">Done</p>
            </div>
          </div>
        </div>

        {/* ── FILTERS ── */}
        <div className="flex flex-col sm:flex-row gap-4 mb-8">
          {/* Status tabs */}
          <div className="flex items-center gap-1 bg-[#121212] border border-[#222222] rounded-xl p-1">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => setActiveStatus(f.value)}
                className={`px-4 py-2 rounded-lg font-label text-[0.65rem] uppercase tracking-widest font-bold transition-all ${
                  activeStatus === f.value
                    ? "bg-[#ccff00] text-black"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Campaign filter */}
          <select
            value={selectedCampaign}
            onChange={(e) => setSelectedCampaign(e.target.value)}
            className="bg-[#121212] border border-[#222222] focus:border-[#ccff00] rounded-xl px-4 py-2 font-label text-[0.65rem] uppercase tracking-widest text-slate-300 outline-none appearance-none cursor-pointer transition-all"
          >
            {campaigns.map((c) => (
              <option key={c} value={c} className="bg-[#121212] text-sm normal-case">
                {c === "all" ? "All Campaigns" : c}
              </option>
            ))}
          </select>

          {/* Reset */}
          {(activeStatus !== "all" || selectedCampaign !== "all") && (
            <button
              onClick={() => { setActiveStatus("all"); setSelectedCampaign("all"); }}
              className="font-label text-[0.65rem] text-slate-500 uppercase tracking-widest hover:text-[#ccff00] transition-colors px-2"
            >
              Reset Filters
            </button>
          )}
        </div>

        {/* ── TASK TABLE HEADER (desktop) ── */}
        <div className="hidden lg:grid grid-cols-12 gap-4 px-4 mb-3">
          <div className="col-span-4">
            <SectionLabel>Task</SectionLabel>
          </div>
          <div className="col-span-2 text-center">
            <SectionLabel>Points</SectionLabel>
          </div>
          <div className="col-span-2 text-center">
            <SectionLabel>Submission</SectionLabel>
          </div>
          <div className="col-span-2 text-center">
            <SectionLabel>Deadline</SectionLabel>
          </div>
          <div className="col-span-2 text-center">
            <SectionLabel>Capacity</SectionLabel>
          </div>
        </div>

        {/* ── TASK ROWS ── */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <span className="material-symbols-outlined text-slate-700 text-5xl mb-4">search_off</span>
            <p className="font-headline font-bold text-white text-lg mb-2">No tasks match your filters.</p>
            <p className="text-slate-500 text-sm mb-6">Try adjusting the filters above.</p>
            <button
              onClick={() => { setActiveStatus("all"); setSelectedCampaign("all"); }}
              className="font-label text-[0.65rem] text-[#ccff00] uppercase tracking-widest border border-[#ccff00]/30 px-4 py-2 rounded-full hover:bg-[#ccff00]/10 transition-all"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            {filtered.map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function TaskRow({ task }: { task: Task }) {
  const capacityPct = (task.capacity.used / task.capacity.max) * 100;
  const isFull = task.capacity.used >= task.capacity.max;

  return (
    <div className="group grid grid-cols-1 lg:grid-cols-12 gap-4 items-center py-4 px-4 border-b border-[#222222]/40 hover:bg-[#121212] rounded-xl transition-colors">
      {/* Task title + campaign — 4 cols */}
      <div className="col-span-4">
        <div className="flex items-start gap-3">
          <StatusPill status={task.status} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-headline font-bold text-sm text-[#f5f6f8] group-hover:text-[#ccff00] transition-colors">
              {task.title}
            </p>
            <p className="font-label text-[0.6rem] text-slate-500 uppercase tracking-wider mt-0.5">
              {task.campaign}
            </p>
          </div>
        </div>
      </div>

      {/* Points — 2 cols */}
      <div className="col-span-2 flex items-center gap-1 lg:justify-center">
        <span className="material-symbols-outlined text-[#ccff00] text-sm">workspace_premium</span>
        <span className="font-label text-sm font-bold text-[#ccff00]">{task.pts} XP</span>
      </div>

      {/* Submission type — 2 cols */}
      <div className="hidden lg:flex col-span-2 items-center gap-1.5 justify-center">
        <span className="material-symbols-outlined text-slate-500 text-sm">
          {task.submissionType.includes("URL") ? "link" : task.submissionType.includes("Form") ? "edit_note" : "attach_file"}
        </span>
        <span className="text-slate-400 text-xs">{task.submissionType}</span>
      </div>

      {/* Deadline — 2 cols */}
      <div className="hidden lg:block col-span-2 text-center">
        <p className="text-xs text-slate-400">{task.deadline}</p>
        {task.daysLeft > 0 && task.daysLeft <= 14 && (
          <p className="font-label text-[0.6rem] text-[#ccff00] uppercase tracking-widest font-bold mt-0.5">
            {task.daysLeft} days left
          </p>
        )}
        {task.daysLeft === 0 && task.status !== "completed" && (
          <p className="font-label text-[0.6rem] text-[#d53d18] uppercase tracking-widest font-bold mt-0.5">
            Expired
          </p>
        )}
      </div>

      {/* Capacity — 2 cols */}
      <div className="hidden lg:block col-span-2">
        <div className="flex items-center justify-between mb-1">
          <span className="font-label text-[0.6rem] text-slate-500">{task.capacity.used}/{task.capacity.max}</span>
          {isFull && <span className="font-label text-[0.6rem] text-[#d53d18] font-bold uppercase">FULL</span>}
        </div>
        <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${capacityPct}%`,
              backgroundColor: isFull ? "#d53d18" : capacityPct > 80 ? "#f59e0b" : "#ccff00",
            }}
          />
        </div>
      </div>

      {/* Actions — hidden on mobile in row, shown as button */}
      <div className="lg:col-span-12 flex items-center gap-2 lg:hidden mt-2">
        <Link href={`/student/tasks/${task.id}`} className="flex-1">
          <button className="w-full bg-white/5 border border-[#222222] text-white font-label text-[0.65rem] uppercase tracking-widest py-2.5 rounded-xl hover:bg-white/10 transition-all">
            View Details
          </button>
        </Link>
        {task.status === "available" && !isFull && (
          <button className="flex-1 bg-[#ccff00] text-black font-label text-[0.65rem] uppercase tracking-widest font-bold py-2.5 rounded-xl hover:bg-[#beee00] transition-all">
            Enroll
          </button>
        )}
      </div>

      {/* Desktop action button — appears on row hover */}
      <div className="hidden lg:col-span-12 lg:flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity absolute right-4">
        <Link href={`/student/tasks/${task.id}`}>
          <button className="bg-white/5 border border-[#222222] text-white font-label text-[0.6rem] uppercase tracking-widest px-4 py-2 rounded-xl hover:bg-white/10 transition-all">
            View
          </button>
        </Link>
        {task.status === "available" && !isFull && (
          <button className="bg-[#ccff00] text-black font-label text-[0.6rem] uppercase tracking-widest font-bold px-4 py-2 rounded-xl hover:bg-[#beee00] transition-all">
            Enroll
          </button>
        )}
      </div>
    </div>
  );
}
