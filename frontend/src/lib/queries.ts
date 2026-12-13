import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, toQuery } from "./api";
import type {
  AdminSummary,
  Booking,
  Departure,
  MediaItem,
  Provider,
  Region,
  Review,
  Stats,
  Story,
  StoryCard,
  TrailCard,
  TrailDetail,
  User,
} from "./types";

export const keys = {
  me: ["me"] as const,
  trails: (params: object) => ["trails", params] as const,
  trail: (slug: string) => ["trail", slug] as const,
  myBookings: ["my-bookings"] as const,
  wishlist: ["wishlist"] as const,
};

export function useMe() {
  return useQuery({
    queryKey: keys.me,
    queryFn: () => api<{ user: User | null }>("/auth/me").then((r) => r.user),
    staleTime: 60_000,
  });
}

export function useSetUser() {
  const qc = useQueryClient();
  return (user: User | null) => {
    qc.setQueryData(keys.me, user);
    if (!user) {
      qc.removeQueries({ queryKey: keys.myBookings });
      qc.removeQueries({ queryKey: keys.wishlist });
    }
  };
}

export function useLogout() {
  const setUser = useSetUser();
  return useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSuccess: () => setUser(null),
  });
}

export const useProviders = () =>
  useQuery({ queryKey: ["providers"], queryFn: () => api<Provider[]>("/auth/providers"), staleTime: Infinity });

export const useRegions = () =>
  useQuery({ queryKey: ["regions"], queryFn: () => api<Region[]>("/regions"), staleTime: 5 * 60_000 });

export interface TrailFilters {
  region?: string;
  difficulty?: string;
  q?: string;
  max_days?: number;
  sort?: string;
}

export const useTrails = (filters: TrailFilters = {}) =>
  useQuery({
    queryKey: keys.trails(filters),
    queryFn: () => api<TrailCard[]>(`/trails${toQuery({ ...filters })}`),
    placeholderData: (prev) => prev,
  });

export const useTrail = (slug: string) =>
  useQuery({ queryKey: keys.trail(slug), queryFn: () => api<TrailDetail>(`/trails/${slug}`) });

export const useDepartures = (params: { region?: string; month?: string } = {}) =>
  useQuery({ queryKey: ["departures", params], queryFn: () => api<Departure[]>(`/departures${toQuery(params)}`) });

export const useNextDeparture = () =>
  useQuery({ queryKey: ["departures", "next"], queryFn: () => api<Departure | null>("/departures/next") });

export const useReviews = (params: { limit?: number; min_rating?: number } = {}) =>
  useQuery({ queryKey: ["reviews", params], queryFn: () => api<Review[]>(`/reviews${toQuery(params)}`) });

export const useTrailReviews = (slug: string) =>
  useQuery({ queryKey: ["reviews", "trail", slug], queryFn: () => api<Review[]>(`/trails/${slug}/reviews`) });

export const useMedia = () =>
  useQuery({ queryKey: ["media"], queryFn: () => api<MediaItem[]>("/media"), staleTime: 5 * 60_000 });

export const useStories = () =>
  useQuery({ queryKey: ["stories"], queryFn: () => api<StoryCard[]>("/stories") });

export const useStory = (slug: string) =>
  useQuery({ queryKey: ["story", slug], queryFn: () => api<Story>(`/stories/${slug}`) });

export const useStats = () => useQuery({ queryKey: ["stats"], queryFn: () => api<Stats>("/stats") });

export const useMyBookings = (enabled = true) =>
  useQuery({ queryKey: keys.myBookings, queryFn: () => api<Booking[]>("/account/bookings"), enabled });

export const useBooking = (ref: string) =>
  useQuery({ queryKey: ["booking", ref], queryFn: () => api<Booking>(`/bookings/${ref}`), retry: false });

export const useWishlist = (enabled = true) =>
  useQuery({ queryKey: keys.wishlist, queryFn: () => api<TrailCard[]>("/account/wishlist"), enabled });

export const useMyReviews = (enabled = true) =>
  useQuery({ queryKey: ["my-reviews"], queryFn: () => api<Review[]>("/account/reviews"), enabled });

export const useAdminSummary = () =>
  useQuery({ queryKey: ["admin", "summary"], queryFn: () => api<AdminSummary>("/admin/summary") });

export const useAdminBookings = (status: string) =>
  useQuery({ queryKey: ["admin", "bookings", status], queryFn: () => api<Booking[]>(`/admin/bookings${toQuery({ status })}`) });

export function useToggleSave(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (save: boolean) => api<{ saved: boolean }>(`/account/wishlist/${slug}`, { method: save ? "PUT" : "DELETE" }),
    onSuccess: ({ saved }) => {
      qc.setQueryData<TrailDetail>(keys.trail(slug), (old) => (old ? { ...old, saved } : old));
      qc.invalidateQueries({ queryKey: keys.wishlist });
    },
  });
}
