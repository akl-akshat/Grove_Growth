"use client";

import { 
  useNotifications, 
  useMarkNotificationRead, 
  useMarkAllRead, 
  useUnreadCount,
  useRecentChats,
  useDirectMessages,
  useSendMessage,
  useMarkMessagesRead,
  useCurrentUser
} from "@/hooks/useSupabase";
import { NotificationItem } from "@/types/api";
import { useState, useRef, useEffect } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import Image from "next/image";

const ICON_MAP: Record<string, string> = {
  SUBMISSION_APPROVED: "task_alt",
  SUBMISSION_REJECTED: "error",
  REWARD_REQUEST: "redeem",
  SYSTEM: "update",
  BADGE_EARNED: "emoji_events",
  POINTS_AWARDED: "add_circle",
};

const ICON_COLORS: Record<string, string> = {
  task_alt: "bg-emerald-500/10 text-emerald-400",
  error: "bg-rose-500/10 text-rose-400",
  redeem: "bg-amber-500/10 text-amber-400",
  emoji_events: "bg-primary/10 text-primary",
  update: "bg-slate-500/10 text-slate-400",
  add_circle: "bg-sky-500/10 text-sky-400",
};

const NOTIF_TABS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
];

const LEFT_PANES = [
  { key: "notifications", label: "Notifications" },
  { key: "chats", label: "Messages" },
];

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${Math.max(0, mins)}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function StudentNotificationsPage() {
  const [activePane, setActivePane] = useState("notifications");
  const [notifTab, setNotifTab] = useState("all");
  
  // Current user info for message styling
  const { data: currentUser } = useCurrentUser();
  
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // Notifications
  const { data: notifications, isLoading: notifsLoading } = useNotifications(50);
  const { data: unreadCount = 0 } = useUnreadCount();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllRead();

  // Chat state
  const [selectedContact, setSelectedContact] = useState<any | null>(null);
  const [messageText, setMessageText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Chat Hooks
  const { data: recentChats, isLoading: chatsLoading } = useRecentChats();
  const { data: messages } = useDirectMessages(selectedContact?.id);
  const sendMessage = useSendMessage();
  const markMessagesRead = useMarkMessagesRead();

  // Switch to messages pane if contact selected
  useEffect(() => {
    if (selectedContact) {
      setActivePane("chats");
    }
  }, [selectedContact]);

  // Handle URL params for starting a new chat
  useEffect(() => {
    const chatUserId = searchParams.get("chat");
    const chatName = searchParams.get("name");
    const chatAvatar = searchParams.get("avatar");
    
    if (chatUserId && chatName && !selectedContact) {
      setSelectedContact({
         id: chatUserId,
         full_name: chatName,
         avatar_url: chatAvatar || null,
      });
      // Remove query params to prevent re-opening on reload/back
      router.replace(pathname);
    }
  }, [searchParams, selectedContact, router, pathname]);

  // Mark messages as read when viewing them
  useEffect(() => {
    if (selectedContact) {
      markMessagesRead.mutate(selectedContact.id);
    }
  }, [messages, selectedContact]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  const handleSend = () => {
    if (!messageText.trim() || !selectedContact) return;
    sendMessage.mutate({ receiverId: selectedContact.id, content: messageText.trim() });
    setMessageText("");
  };

  const filteredNotifs = (notifications ?? []).filter((n) => {
    if (notifTab === "all") return true;
    if (notifTab === "unread") return !n.is_read;
    return true;
  });

  return (
    <main className="p-4 sm:p-6 lg:p-8 xl:p-12 min-h-screen min-w-0 lg:max-h-screen lg:overflow-hidden flex flex-col lg:grid lg:grid-cols-12 gap-8 lg:gap-10 xl:gap-12 pb-24 lg:pb-12">
      
      {/* ── LEFT COLUMN: NAVIGATION & LIST ── */}
      <div className="lg:col-span-5 xl:col-span-4 flex flex-col h-full lg:max-h-[calc(100vh-6rem)] relative order-1">
        
        {/* Header & Main Nav */}
        <div className="flex-shrink-0 sticky top-0 bg-[#080808] z-20 pb-4">
          <div className="flex flex-col gap-6 mb-6">
            <div className="flex justify-center">
              <div className="flex bg-[#111] p-1 rounded-xl border border-[#222] w-fit">
                {LEFT_PANES.map((pane) => (
                  <button
                    key={pane.key}
                    onClick={() => setActivePane(pane.key)}
                    className={`px-4 py-2 text-xs font-label font-bold uppercase tracking-widest rounded-lg transition-all ${
                      activePane === pane.key
                        ? "bg-[#222] text-white shadow-sm"
                        : "text-slate-500 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    {pane.label}
                    {pane.key === "notifications" && unreadCount > 0 && (
                      <span className="ml-2 w-2 h-2 inline-block rounded-full bg-primary animate-pulse" />
                    )}
                  </button>
                ))}
              </div>
            </div>
            <h1 className="font-headline text-3xl sm:text-4xl font-black tracking-tight flex items-center gap-3 text-white">
              {activePane === "notifications" ? "Inbox" : "Messages"}
            </h1>
          </div>

          {/* Subheader context depending on active pane */}
          {activePane === "notifications" && (
            <div className="flex items-center justify-between gap-4 border-b border-[#222222] pb-1">
              <div className="flex gap-2">
                {NOTIF_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setNotifTab(tab.key)}
                    className={`flex-shrink-0 px-4 py-2.5 pb-3 text-xs font-label font-bold uppercase tracking-widest transition-all border-b-2 -mb-px ${
                      notifTab === tab.key
                        ? "text-primary border-primary drop-shadow-[0_0_8px_rgba(204,255,0,0.4)]"
                        : "text-slate-500 border-transparent hover:text-white hover:border-white/20"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {unreadCount > 0 && (
                <button
                  onClick={() => markAllRead.mutate()}
                  className="text-[10px] sm:text-xs font-label font-bold uppercase tracking-widest text-slate-400 hover:text-primary transition-colors flex-shrink-0"
                >
                  Mark All Read
                </button>
              )}
            </div>
          )}
        </div>

        {/* Dynamic List Area */}
        <div className="flex-1 overflow-y-auto pr-2 space-y-3 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[#2a2a2a] hover:[&::-webkit-scrollbar-thumb]:bg-[#444] [&::-webkit-scrollbar-thumb]:rounded-full pt-2">
          
          {/* Notifications List */}
          {activePane === "notifications" && (
            notifsLoading ? (
              <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : filteredNotifs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-600 bg-[#0c0c0c] border border-[#222] rounded-3xl p-8">
                <span className="material-symbols-outlined text-5xl block mb-4 opacity-50">notifications_off</span>
                <p className="font-label uppercase tracking-widest text-sm font-bold">Inbox Caught Up</p>
              </div>
            ) : (
              filteredNotifs.map((n: NotificationItem) => {
                const icon = ICON_MAP[n.type] || "notifications";
                const colorClass = ICON_COLORS[icon] || "bg-white/5 text-slate-400";
                const tagText = Object.keys(ICON_MAP).find(k => ICON_MAP[k] === icon)?.replace(/_/g, " ") || "ALERT";
                
                return (
                  <div
                    key={n.id}
                    onClick={() => !n.is_read && markRead.mutate(n.id)}
                    className={`flex items-start gap-4 p-5 rounded-2xl border transition-all cursor-pointer group hover:bg-[#151515] ${
                      !n.is_read
                        ? "bg-primary/[0.04] border-primary/20 shadow-[0_0_20px_rgba(204,255,0,0.03)]"
                        : "bg-[#0c0c0c] border-[#1a1a1a]"
                    }`}
                  >
                    <div className={`flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center border ${colorClass}`}>
                      <span className="material-symbols-outlined text-[22px] leading-none">{icon}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3 mb-1.5">
                        <span className={`text-[8px] font-label font-bold tracking-[0.2em] px-2 py-0.5 rounded-sm uppercase bg-black border ${!n.is_read ? "border-primary/40 text-primary" : "border-[#333] text-slate-500"}`}>
                          {tagText}
                        </span>
                        <p className="text-[10px] text-slate-600 font-label uppercase tracking-widest">{timeAgo(n.created_at)}</p>
                      </div>
                      <p className={`font-bold text-[14px] leading-tight mb-1 ${!n.is_read ? "text-white" : "text-slate-300"}`}>{n.title}</p>
                      <p className="text-slate-500 text-xs leading-relaxed max-w-[95%]">{n.message}</p>
                    </div>
                  </div>
                );
              })
            )
          )}

          {/* Recent Chats List */}
          {activePane === "chats" && (
            chatsLoading ? (
              <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : recentChats?.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-600 bg-[#0c0c0c] border border-[#222] rounded-3xl p-8 text-center">
                <span className="material-symbols-outlined text-5xl block mb-4 opacity-50">forum</span>
                <p className="font-label uppercase tracking-widest text-sm font-bold">No Messages Yet</p>
                <p className="text-xs mt-2 opacity-70">Search the directory to start a new conversation.</p>
              </div>
            ) : (
              recentChats?.map((chat: any) => (
                <div
                  key={chat.contact.id}
                  onClick={() => setSelectedContact(chat.contact)}
                  className={`flex items-center gap-4 p-4 rounded-2xl border transition-all cursor-pointer group hover:bg-[#151515] hover:border-[#333] ${
                    selectedContact?.id === chat.contact.id
                      ? "bg-[#111] border-primary/30 shadow-[0_0_15px_rgba(204,255,0,0.05)]"
                      : "bg-[#0c0c0c] border-[#1a1a1a]"
                  }`}
                >
                  <div className="w-12 h-12 rounded-full border border-[#333] relative flex-shrink-0 bg-[#111] overflow-hidden">
                    {chat.contact.avatar_url ? (
                      <img 
                        src={chat.contact.avatar_url} 
                        alt="Avatar" 
                        className="w-full h-full object-cover" 
                        onError={(e) => { e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(chat.contact.full_name)}`; }}
                      />
                    ) : (
                      <div className="w-full h-full bg-[#1a1a1a] flex items-center justify-center text-slate-400">
                        <span className="material-symbols-outlined text-xl">person</span>
                      </div>
                    )}
                    {chat.unread_count > 0 && (
                      <span className="absolute top-0 right-0 w-3 h-3 bg-primary border-2 border-[#111] rounded-full z-10 shadow-[0_0_8px_rgba(204,255,0,0.5)]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-3 mb-1">
                      <p className="font-bold text-white text-[15px] truncate">{chat.contact.full_name}</p>
                      <p className="text-[10px] text-slate-600 font-label uppercase tracking-widest flex-shrink-0">{timeAgo(chat.last_message.created_at)}</p>
                    </div>
                    <p className={`text-xs truncate ${chat.unread_count > 0 ? "text-primary font-medium" : "text-slate-500"}`}>
                      {chat.last_message.sender_id === currentUser?.id ? "You: " : ""}
                      {chat.last_message.content}
                    </p>
                  </div>
                </div>
              ))
            )
          )}
        </div>
      </div>

      {/* ── RIGHT COLUMN: CHAT DASHBOARD ── */}
      <div className="lg:col-span-7 xl:col-span-8 flex flex-col h-[650px] lg:h-full lg:max-h-[calc(100vh-6rem)] bg-[#0c0c0c] rounded-3xl border border-[#222222] shadow-2xl relative order-2 overflow-hidden transition-all group/chat">
        
        {/* Subtle glass effect behind the chat */}
        <div className="absolute inset-0 bg-gradient-to-b from-primary/[0.02] to-transparent pointer-events-none" />

        {!selectedContact ? (
          // EMPTY STATE
          <div className="flex-1 flex flex-col items-center justify-center relative z-10 text-slate-500">
             <div className="w-20 h-20 bg-[#111] border border-[#222] rounded-full flex items-center justify-center mb-6 shadow-xl">
               <span className="material-symbols-outlined text-3xl opacity-50">chat_bubble</span>
             </div>
             <p className="font-headline text-2xl text-white font-bold mb-2">Your Messages</p>
             <p className="text-sm">Select a colleague from the recent chats list to start messaging.</p>
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <div className="flex-shrink-0 flex items-center justify-between p-5 lg:p-6 border-b border-[#222222]/80 bg-[#0a0a0a]/90 backdrop-blur-xl z-20 relative">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full border border-[#333] relative flex-shrink-0 bg-[#111] overflow-hidden">
                  {selectedContact.avatar_url ? (
                    <img 
                      src={selectedContact.avatar_url} 
                      alt="Avatar" 
                      className="w-full h-full object-cover" 
                      onError={(e) => { e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(selectedContact.full_name)}`; }}
                    />
                  ) : (
                    <div className="w-full h-full bg-[#1a1a1a] flex items-center justify-center text-slate-400">
                      <span className="material-symbols-outlined">person</span>
                    </div>
                  )}
                  <span className="absolute bottom-0.5 right-0.5 w-3 h-3 bg-emerald-500 border-2 border-[#111] rounded-full z-10 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-lg tracking-tight leading-none mb-1.5 flex items-center gap-2">
                    {selectedContact.full_name}
                  </h3>
                  <p className="text-[10px] text-emerald-400 font-label font-bold uppercase tracking-widest leading-none">Online Now</p>
                </div>
              </div>
              <div className="flex items-center gap-2 lg:gap-3 text-slate-500">
                <button className="p-2.5 hover:bg-[#1a1a1a] hover:text-white rounded-xl transition-all border border-transparent hover:border-[#333]"><span className="material-symbols-outlined text-[20px] leading-none">videocam</span></button>
                <button className="p-2.5 hover:bg-[#1a1a1a] hover:text-white rounded-xl transition-all border border-transparent hover:border-[#333]"><span className="material-symbols-outlined text-[20px] leading-none">call</span></button>
                <div className="w-px h-6 bg-[#222] mx-1"></div>
                <button className="p-2.5 hover:bg-[#1a1a1a] hover:text-white rounded-xl transition-all border border-transparent hover:border-[#333]"><span className="material-symbols-outlined text-[20px] leading-none">info</span></button>
              </div>
            </div>

            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto p-5 lg:p-8 space-y-6 flex flex-col relative z-10 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[#2a2a2a] hover:[&::-webkit-scrollbar-thumb]:bg-[#444] [&::-webkit-scrollbar-thumb]:rounded-full pb-4">
              
              <div className="flex justify-center mt-2 mb-6">
                <span className="text-[9px] uppercase tracking-[0.2em] font-label font-bold text-slate-500 bg-[#080808]/80 backdrop-blur-md px-4 py-1.5 rounded-full border border-[#222] shadow-sm">
                  Conversation Started
                </span>
              </div>
              
              {messages?.map((msg, idx) => {
                const isMe = msg.sender_id === currentUser?.id;
                
                return (
                  <div key={msg.id || idx} className={`flex items-end gap-3 max-w-[90%] lg:max-w-[80%] ${isMe ? "self-end flex-row-reverse" : "self-start"} group`}>
                    
                    {!isMe && (
                      <div className="w-8 h-8 rounded-full bg-[#111] flex-shrink-0 flex items-center justify-center border border-[#333] mb-5 overflow-hidden">
                        {selectedContact.avatar_url ? (
                          <img 
                            src={selectedContact.avatar_url} 
                            alt="Avatar" 
                            className="w-full h-full object-cover" 
                            onError={(e) => { e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(selectedContact.full_name)}`; }}
                          />
                        ) : (
                          <span className="material-symbols-outlined text-[14px] text-slate-400">person</span>
                        )}
                      </div>
                    )}

                    <div className={`flex flex-col gap-1.5 ${isMe ? "items-end" : "items-start"}`}>
                      <div className={`${
                        isMe 
                          ? "bg-primary text-black font-semibold rounded-br-sm shadow-[0_4px_25px_rgba(204,255,0,0.15)] relative" 
                          : "bg-[#161616] border border-[#2a2a2a] text-slate-200 rounded-bl-sm shadow-lg"
                        } px-5 py-3.5 rounded-2xl text-[15px] leading-relaxed break-words whitespace-pre-wrap`}
                      >
                        {msg.content}
                        {isMe && <div className="absolute top-0 right-0 w-full h-full bg-white opacity-0 hover:opacity-[0.05] transition-opacity rounded-2xl rounded-br-sm pointer-events-none" />}
                      </div>
                      
                      <div className={`flex items-center gap-1.5 pt-0.5 ${isMe ? "mr-1" : "ml-1"}`}>
                        <span className="text-[9px] font-label font-bold tracking-widest uppercase text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {isMe && (
                          <span className={`material-symbols-outlined text-[14px] ${msg.is_read ? "text-primary" : "text-slate-600"}`}>
                            done_all
                          </span>
                        )}
                      </div>
                    </div>

                  </div>
                );
              })}
              
              <div ref={messagesEndRef} className="h-1" />
            </div>

            {/* Chat Input */}
            <div className="flex-shrink-0 px-4 py-5 lg:p-6 border-t border-[#222222] bg-[#0c0c0c] relative z-20">
              <div className="flex items-end gap-2 lg:gap-3 bg-[#111111] border border-[#2a2a2a] rounded-2xl p-2 pl-3 lg:pl-4 focus-within:border-primary/50 focus-within:shadow-[0_0_20px_rgba(204,255,0,0.05)] transition-all z-10 group-focus-within/input">
                <button className="p-2 text-slate-500 hover:text-primary transition-colors flex-shrink-0 self-center">
                  <span className="material-symbols-outlined text-[22px] leading-none">add_circle</span>
                </button>
                <textarea 
                  rows={1}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder={`Message ${selectedContact.full_name}...`}
                  className="flex-1 bg-transparent border-none focus:ring-0 text-white text-[15px] py-3.5 px-2 resize-none placeholder-slate-600 h-auto min-h-[50px] shadow-none outline-none leading-relaxed"
                />
                <button className="p-2 text-slate-500 hover:text-white transition-colors flex-shrink-0 self-center hidden sm:block">
                  <span className="material-symbols-outlined text-[22px] leading-none">sentiment_satisfied</span>
                </button>
                <button 
                  onClick={handleSend}
                  disabled={!messageText.trim() || sendMessage.isPending}
                  className="bg-primary disabled:opacity-50 disabled:hover:scale-100 hover:bg-primary/90 text-black p-3.5 rounded-xl transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] hover:scale-105 active:scale-95 flex items-center justify-center group flex-shrink-0 self-end"
                >
                  <span className="material-symbols-outlined text-[20px] leading-none transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform">send</span>
                </button>
              </div>
              <p className="text-center text-[10px] text-slate-600 mt-3 font-label uppercase tracking-widest hidden lg:block">Press <span className="bg-[#222] text-slate-400 px-1 py-0.5 rounded mx-0.5">Enter</span> to send</p>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
