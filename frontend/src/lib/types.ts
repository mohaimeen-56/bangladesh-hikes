// Mirrors backend/app/schemas.py

export type Difficulty = "easy" | "moderate" | "hard" | "extreme";
export type ProviderName = "google" | "facebook" | "instagram" | "tiktok";

export interface User {
  id: number;
  email: string | null;
  email_verified: boolean;
  name: string;
  avatar_url: string | null;
  phone: string | null;
  role: "hiker" | "admin";
  marketing_opt_in: boolean;
  has_password: boolean;
  providers: ProviderName[];
  created_at: string;
}

export interface Provider {
  name: ProviderName;
  label: string;
  enabled: boolean;
  gives_email: boolean;
}

export interface Region {
  slug: string;
  name: string;
  country: string;
  tagline: string;
  description: string;
  elevation_m: number;
  elevation_note: string;
  hero_media: string;
  status: "open" | "coming_soon";
  trail_count: number;
}

export interface Departure {
  id: number;
  trail_slug: string;
  trail_name: string;
  region_name: string;
  cover_media: string;
  difficulty: Difficulty;
  days: number;
  start_date: string;
  end_date: string;
  price_bdt: number;
  current_price_bdt: number;
  early_bird_until: string | null;
  early_bird_pct: number;
  seats_total: number;
  seats_left: number;
  meeting_point: string;
  leader: string;
  status: string;
}

export interface TrailCard {
  slug: string;
  name: string;
  summary: string;
  difficulty: Difficulty;
  distance_km: number;
  elevation_gain_m: number;
  days: number;
  best_season: string;
  cover_media: string;
  featured: boolean;
  region: { slug: string; name: string };
  rating: number | null;
  review_count: number;
  from_price_bdt: number | null;
  next_departure: Departure | null;
}

export interface ItineraryDay {
  title: string;
  detail: string;
}

export interface TrailDetail extends TrailCard {
  description: string;
  start_point: string;
  highlights: string[];
  itinerary: ItineraryDay[];
  gear: string[];
  profile: number[];
  gallery: string[];
  departures: Departure[];
  rating_breakdown: Record<string, number>;
  saved: boolean;
}

export interface Booking {
  ref: string;
  status: "pending" | "confirmed" | "cancelled";
  seats: number;
  unit_price_bdt: number;
  total_bdt: number;
  contact_name: string;
  contact_phone: string;
  contact_email: string;
  emergency_name: string;
  emergency_phone: string;
  notes: string;
  created_at: string;
  can_cancel: boolean;
  departure: Departure;
}

export interface Review {
  id: number;
  rating: number;
  title: string;
  body: string;
  created_at: string;
  author: string;
  author_avatar: string | null;
  verified: boolean;
  is_sample: boolean;
  trail_slug: string;
  trail_name: string;
}

export interface MediaItem {
  key: string;
  kind: "photo" | "video";
  src: string;
  src_small: string;
  width: number;
  height: number;
  title: string;
  caption: string;
  region_slug: string;
  theme: "landscape" | "people" | "water" | "night";
}

export interface StoryCard {
  slug: string;
  title: string;
  happened_on: string;
  region_slug: string;
  summary: string;
  cover_media: string;
  hikers: number;
  distance_km: number;
  days: number;
  is_sample: boolean;
}

export interface Story extends StoryCard {
  body: string[];
  gallery: string[];
}

export interface Stats {
  trails: number;
  regions: number;
  upcoming_departures: number;
  seats_open: number;
  hikers_booked: number;
  average_rating: number | null;
}

export interface AdminSummary {
  hikers: number;
  bookings_pending: number;
  bookings_confirmed: number;
  revenue_confirmed_bdt: number;
  waitlist: number;
  messages: number;
}
