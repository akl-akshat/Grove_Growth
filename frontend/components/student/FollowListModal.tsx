"use client";

import { useFollowersList, useFollowingList } from "@/hooks/useSupabase";
import Link from "next/link";
import { FollowUser } from "@/types/api";

interface FollowListModalProps {
  userId: string;
  type: "followers" | "following";
  onClose: () => void;
}

export function FollowListModal({ userId, type, onClose }: FollowListModalProps) {
  const isFollowers = type === "followers";
  const { data: followers, isLoading: loadingFollowers } = useFollowersList(isFollowers ? userId : undefined);
  const { data: following, isLoading: loadingFollowing } = useFollowingList(!isFollowers ? userId : undefined);

  const loading = isFollowers ? loadingFollowers : loadingFollowing;
  const users = isFollowers ? followers : following;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-[#111] border border-[#222] rounded-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
        <div className="p-4 border-b border-[#222] flex items-center justify-between">
          <h2 className="text-lg font-bold font-headline text-white capitalize">{type}</h2>
          <button onClick={onClose} className="p-1 text-[#666] hover:text-white transition-colors">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          {loading ? (
            <div className="flex justify-center py-8">
              <span className="material-symbols-outlined animate-spin text-primary">autorenew</span>
            </div>
          ) : users && users.length > 0 ? (
            <div className="flex flex-col gap-3">
              {users.map((u: FollowUser) => (
                <Link
                  key={u.id}
                  href={`/student/profile/${u.id}`}
                  onClick={onClose}
                  className="flex items-center gap-3 p-3 rounded-xl bg-[#1a1a1a] hover:bg-[#222] border border-[#222] hover:border-primary/30 transition-all group"
                >
                  <div className="w-10 h-10 rounded-full overflow-hidden bg-[#222] shrink-0 border border-[#333] group-hover:border-primary/50 transition-colors">
                    {u.avatar_url ? (
                      <img src={u.avatar_url} alt={u.full_name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#222] to-[#111]">
                        <span className="material-symbols-outlined text-[#444] text-xl">person</span>
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-white truncate">{u.full_name}</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-[#666]">
              <span className="material-symbols-outlined text-4xl mb-2 opacity-50">group_off</span>
              <p>No {type} found.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
