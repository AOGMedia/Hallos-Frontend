import type { BlogPost } from '@/services/blogService';
import type { Series, SeriesCreator } from '@/types/series';
import { isLegacyLiveClass } from '@/lib/live/providers';
import { DEFAULT_EVENT, normalizeEvent, type FeaturedEvent } from '@/data/featuredEvent';
import type { TeamMember } from '@/components/team/types';
import {
  DEFAULT_SOCIAL_LINKS,
  normalizeSocialLinks,
  SOCIAL_LINKS_TAG,
  type SocialLink,
} from '@/data/socialLinks';

/**
 * Server-only module. Server-side reads of PUBLIC backend endpoints, for server-rendered pages,
 * metadata and the sitemap. Uses fetch (not the axios apiClient) so Next can
 * cache responses, and never sends a token — these endpoints need none, and a
 * server render must never depend on a visitor's session.
 *
 * Every helper fails soft (returns null / []) so a slow or down backend
 * degrades a page instead of crashing it.
 */

const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080').replace(/\/+$/, '');

/** Seconds a public response may be reused before Next refetches it in the background. */
const REVALIDATE_SECONDS = 300;
const TIMEOUT_MS = 8000;

async function getJson<T>(
  path: string,
  revalidate = REVALIDATE_SECONDS,
  timeoutMs = TIMEOUT_MS
): Promise<{ status: number; data: T | null }> {
  // A cleared timer rather than AbortSignal.timeout(): the latter keeps its
  // timer alive after the response arrives, and the dev server waits for it,
  // turning a ~1s fetch into a full-timeout page load.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      next: { revalidate },
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return { status: res.status, data: null };
    return { status: res.status, data: (await res.json()) as T };
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

// ── Blog ────────────────────────────────────────────────────────────────────

export interface PublicBlogPage {
  posts: BlogPost[];
  page: number;
  totalPages: number;
  totalCount: number;
}

export const BLOG_PAGE_SIZE = 12;

export async function fetchBlogPage(page: number): Promise<PublicBlogPage | null> {
  const { data } = await getJson<PublicBlogPage & { success: boolean }>(
    `/api/blog/posts?page=${page}&limit=${BLOG_PAGE_SIZE}`
  );
  if (!data?.success) return null;
  return { posts: data.posts, page: data.page, totalPages: data.totalPages, totalCount: data.totalCount };
}

/** `notFound: true` only when the backend positively says 404, so an outage never de-indexes a post. */
export async function fetchBlogPost(slug: string): Promise<{ post: BlogPost | null; notFound: boolean }> {
  const { status, data } = await getJson<{ success: boolean; post: BlogPost }>(
    `/api/blog/posts/${encodeURIComponent(slug)}`
  );
  return { post: data?.success ? data.post : null, notFound: status === 404 };
}

/** Every published post (for the sitemap), walking pages until done. */
export async function fetchAllBlogPosts(): Promise<BlogPost[]> {
  const all: BlogPost[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data } = await getJson<PublicBlogPage & { success: boolean }>(
      `/api/blog/posts?page=${page}&limit=50`,
      3600
    );
    if (!data?.success) break;
    all.push(...data.posts);
    if (page >= data.totalPages) break;
  }
  return all;
}

// ── Live series ─────────────────────────────────────────────────────────────

export interface PublicSeries {
  id: string;
  title: string;
  description?: string | null;
  price?: string | number | null;
  currency?: string | null;
  thumbnailUrl?: string | null;
  category?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  status?: string;
  privacy?: string;
  updatedAt?: string;
  creator?: { id: number; firstname?: string | null; lastname?: string | null } | null;
}

/** Active, public series (the backend's default filter for this endpoint). */
export async function fetchPublicSeries(): Promise<PublicSeries[]> {
  const { data } = await getJson<{ success: boolean; series: PublicSeries[] }>('/api/live/series', 3600);
  return data?.success ? data.series : [];
}

/**
 * A series as safe to put in page HTML: the creator's email is removed (the
 * API returns it) and per-viewer access flags are dropped, because this is an
 * anonymous server fetch — the signed-in view gets those from the client query.
 */
export type PublicSeriesDetail = Omit<Series, 'creator' | 'hasAccess' | 'accessReason' | 'requiresPayment' | 'isRegistered'> & {
  creator?: Omit<SeriesCreator, 'email'> | null;
};

const SERIES_PRIVATE_FIELDS = ['idempotencyKey', 'hasAccess', 'accessReason', 'requiresPayment', 'isRegistered'];

export async function fetchSeries(id: string): Promise<PublicSeriesDetail | null> {
  const { data } = await getJson<{ success: boolean; series: Series }>(`/api/live/series/${encodeURIComponent(id)}`);
  if (!data?.success || !data.series) return null;

  const copy: Record<string, unknown> = { ...data.series };
  for (const key of SERIES_PRIVATE_FIELDS) delete copy[key];
  const creator = data.series.creator;
  copy.creator = creator
    ? { id: creator.id, firstname: creator.firstname, lastname: creator.lastname, avatarUrl: creator.avatarUrl ?? null }
    : null;
  return copy as PublicSeriesDetail;
}

// ── Live classes ────────────────────────────────────────────────────────────

/**
 * The fields a public page may show. The backend also returns streaming
 * details (e.g. room ids) for free classes; those are deliberately left out
 * so they are never serialised into page HTML.
 */
export interface PublicLiveClass {
  id: string;
  title: string;
  description: string | null;
  price: number;
  currency: string;
  category: string | null;
  thumbnailUrl: string | null;
  startTime: string | null;
  endTime: string | null;
  status: string | null;
  privacy: string | null;
  instructorName: string | null;
  instructorAvatarUrl: string | null;
  /** Created with the retired Mux/OBS streaming; can no longer be joined. */
  isLegacy: boolean;
}

type RawLiveClass = {
  streaming_provider?: string | null;
  streamingProvider?: string | null;
  id: string;
  title?: string;
  description?: string | null;
  price?: string | number | null;
  currency?: string | null;
  category?: string | null;
  thumbnailUrl?: string | null;
  thumbnail_url?: string | null;
  startTime?: string | null;
  start_time?: string | null;
  endTime?: string | null;
  end_time?: string | null;
  status?: string | null;
  privacy?: string | null;
  recording_asset_id?: string | null;
  // Detail endpoint shape
  instructor?: { name?: string | null; firstname?: string | null; lastname?: string | null; avatarUrl?: string | null } | null;
  // List endpoint shape (/live/getLive)
  hosts?: Array<{ User?: { firstname?: string | null; lastname?: string | null; avatarUrl?: string | null } | null }>;
  creatorName?: string | null;
  creatorAvatarUrl?: string | null;
};

function fullName(p?: { firstname?: string | null; lastname?: string | null } | null): string {
  return `${p?.firstname ?? ''} ${p?.lastname ?? ''}`.trim();
}

function toPublicLiveClass(raw: RawLiveClass): PublicLiveClass {
  const price = Number(raw.price ?? 0);
  const hostUser = raw.hosts?.[0]?.User ?? null;
  // Mirrors listLiveClassesExternal: a class with a recording is over.
  const status = raw.recording_asset_id && raw.status !== 'live' ? 'recorded' : raw.status ?? null;
  return {
    id: raw.id,
    title: raw.title || 'Live class',
    description: raw.description ?? null,
    price: Number.isFinite(price) ? price : 0,
    currency: raw.currency || 'NGN',
    category: raw.category ?? null,
    thumbnailUrl: raw.thumbnailUrl ?? raw.thumbnail_url ?? null,
    startTime: raw.startTime ?? raw.start_time ?? null,
    endTime: raw.endTime ?? raw.end_time ?? null,
    status,
    privacy: raw.privacy ?? null,
    instructorName: raw.instructor?.name || fullName(raw.instructor) || fullName(hostUser) || raw.creatorName || null,
    instructorAvatarUrl: raw.instructor?.avatarUrl || hostUser?.avatarUrl || raw.creatorAvatarUrl || null,
    isLegacy: isLegacyLiveClass(raw),
  };
}

/** Upcoming/ongoing public live classes (the same feed the homepage uses). */
export async function fetchPublicLiveClasses(): Promise<PublicLiveClass[]> {
  // /live/getLive takes ~9s on the current backend; with the default 8s timeout
  // it would fail (and never be cached) on every render.
  const { data } = await getJson<{ liveClasses?: RawLiveClass[]; classes?: RawLiveClass[] }>(
    '/live/getLive',
    REVALIDATE_SECONDS,
    20_000
  );
  const raw = data?.liveClasses ?? data?.classes ?? [];
  return raw
    .map(toPublicLiveClass)
    .filter((c) => c.privacy !== 'private' && c.status !== 'ended' && c.status !== 'recorded' && !c.isLegacy);
}

/** `notFound: true` only on a confirmed 404, so an outage never reads as "class deleted". */
export async function fetchLiveClass(id: string): Promise<{ liveClass: PublicLiveClass | null; notFound: boolean }> {
  const { status, data } = await getJson<RawLiveClass & { success?: boolean }>(`/live/${encodeURIComponent(id)}`, 60);
  return { liveClass: data?.id ? toPublicLiveClass(data) : null, notFound: status === 404 };
}

// ── Self-paced courses ──────────────────────────────────────────────────────

export interface PublicDepartment {
  id: string;
  name: string;
  slug: string;
  courseCount: number;
}

/**
 * Course fields safe to render publicly. The API also returns `link` (the
 * provider's course URL); it is intentionally not part of this type, so it
 * can't end up on a page.
 */
export interface PublicCourse {
  id: string;
  name: string;
  content: string;
  curriculum: string;
  duration: string;
  imageUrl: string | null;
  departmentId: string | null;
  departmentName: string | null;
  departmentSlug: string | null;
  updatedAt: string | null;
}

type RawCourse = {
  id: string;
  name?: string;
  content?: string | null;
  curriculum?: string | null;
  duration?: string | null;
  imageUrl?: string | null;
  departmentId?: string | null;
  department?: { id?: string; name?: string; slug?: string } | null;
  updatedAt?: string | null;
};

function toPublicCourse(raw: RawCourse): PublicCourse {
  return {
    id: raw.id,
    name: raw.name || 'Course',
    content: raw.content || '',
    curriculum: raw.curriculum || '',
    duration: raw.duration || '',
    imageUrl: raw.imageUrl && raw.imageUrl.trim() ? raw.imageUrl : null,
    departmentId: raw.department?.id ?? raw.departmentId ?? null,
    departmentName: raw.department?.name ?? null,
    departmentSlug: raw.department?.slug ?? null,
    updatedAt: raw.updatedAt ?? null,
  };
}

export async function fetchDepartments(): Promise<PublicDepartment[]> {
  const { data } = await getJson<{ success: boolean; departments: PublicDepartment[] }>(
    '/api/courses/departments',
    3600
  );
  if (!data?.success) return [];
  return data.departments.map((d) => ({
    id: d.id,
    name: d.name,
    slug: d.slug,
    courseCount: Number(d.courseCount) || 0,
  }));
}

export async function fetchDepartmentCourses(
  departmentId: string,
  { limit, offset }: { limit: number; offset: number }
): Promise<PublicCourse[] | null> {
  const { data } = await getJson<{ success: boolean; courses: RawCourse[] }>(
    `/api/courses/departments/${encodeURIComponent(departmentId)}/courses?limit=${limit}&offset=${offset}`,
    3600
  );
  return data?.success ? data.courses.map(toPublicCourse) : null;
}

// ── Footer social links ─────────────────────────────────────────────────────

/**
 * The footer's social links, from the site's own cache: page loads never call
 * the API. The cache is dropped only when the backend says the links changed
 * (POST /api/revalidate with the "social-links" tag), so the API is asked once
 * per change; as a safety net it also refreshes once a day. A slow (3s), down
 * or odd response gives the built-in links.
 */
export async function fetchSocialLinks(): Promise<SocialLink[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(`${API_URL}/api/site/social-links`, {
      cache: 'force-cache',
      next: { tags: [SOCIAL_LINKS_TAG], revalidate: 86400 },
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return DEFAULT_SOCIAL_LINKS;
    const body = (await res.json()) as { success?: boolean; data?: { links?: unknown } };
    return (body.success && normalizeSocialLinks(body.data?.links)) || DEFAULT_SOCIAL_LINKS;
  } catch {
    return DEFAULT_SOCIAL_LINKS;
  } finally {
    clearTimeout(timer);
  }
}

// ── Investor relations (/investor-relations) ───────────────────────────────

interface RawInvestorProfile {
  id: string;
  name: string;
  role: string;
  location: string | null;
  websiteLabel: string | null;
  websiteUrl: string | null;
  email: string | null;
  linkedinUrl: string | null;
  imageUrl: string;
  bio: string;
}

/**
 * Profiles as staff set them in the admin, in order. Null if the API is slow
 * (3s), down or odd, so the page keeps its built-in profile; an empty list
 * means staff removed or hid them all.
 */
export async function fetchInvestorProfiles(): Promise<TeamMember[] | null> {
  const { data } = await getJson<{ success: boolean; data: { profiles: RawInvestorProfile[] } }>(
    '/api/investor-relations',
    60,
    3000
  );
  const profiles = data?.success ? data.data?.profiles : null;
  if (!Array.isArray(profiles)) return null;
  return profiles
    .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.imageUrl === 'string')
    .map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role ?? '',
      location: p.location ?? '',
      website: p.websiteLabel ?? '',
      websiteUrl: p.websiteUrl ?? '',
      subscribers: '',
      shortBio: '',
      fullBio: p.bio ?? '',
      image: p.imageUrl,
      linkedinUrl: p.linkedinUrl ?? undefined,
      emailAddress: p.email ?? undefined,
    }));
}

// ── Featured event (/events) ───────────────────────────────────────────────

/**
 * The event as staff set it in the admin. Never fails: a slow (3s), down or
 * odd response gives the built-in event, so the page always renders.
 */
export async function fetchFeaturedEvent(): Promise<FeaturedEvent> {
  const { data } = await getJson<{ success: boolean; data: unknown }>('/api/events/featured', 60, 3000);
  return data?.success ? normalizeEvent(data.data) : DEFAULT_EVENT;
}

export async function fetchCourse(id: string): Promise<{ course: PublicCourse | null; notFound: boolean }> {
  const { status, data } = await getJson<{ success: boolean; course: RawCourse }>(
    `/api/courses/${encodeURIComponent(id)}`,
    3600
  );
  return { course: data?.success ? toPublicCourse(data.course) : null, notFound: status === 404 };
}
