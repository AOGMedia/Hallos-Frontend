import { timingSafeEqual } from 'crypto';
import { revalidateTag } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { SOCIAL_LINKS_TAG } from '@/data/socialLinks';

/**
 * Called by the backend after staff change something the site caches (today:
 * the footer social links), so the next page load fetches it once. Only the
 * backend knows REVALIDATE_SECRET (set the same value on both). Only the tags
 * listed here can be cleared, and clearing only means "fetch it again".
 */
const ALLOWED_TAGS = new Set([SOCIAL_LINKS_TAG]);

const sameSecret = (given: string, expected: string) => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

export async function POST(request: NextRequest) {
  const expected = (process.env.REVALIDATE_SECRET || '').trim();
  if (!expected) return NextResponse.json({ ok: false, message: 'Not set up' }, { status: 503 });
  const given = request.headers.get('x-revalidate-secret') || '';
  if (!sameSecret(given, expected)) return NextResponse.json({ ok: false }, { status: 401 });

  let tag = '';
  try {
    tag = String(((await request.json()) as { tag?: unknown }).tag || '');
  } catch {
    // fall through to the check below
  }
  if (!ALLOWED_TAGS.has(tag)) return NextResponse.json({ ok: false, message: 'Unknown tag' }, { status: 400 });

  revalidateTag(tag);
  return NextResponse.json({ ok: true, tag });
}
