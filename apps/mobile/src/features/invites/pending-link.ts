import { create } from 'zustand';

/** An invite link opened before signing in; handled right after sign-in. */
export const usePendingInvite = create<{
  token: string | null;
  set: (token: string | null) => void;
}>((set) => ({ token: null, set: (token) => set({ token }) }));
