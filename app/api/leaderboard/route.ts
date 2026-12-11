import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export function GET() {
  const players = getDb()
    .prepare('select id, display_name, country, elo, matches_played from users order by elo desc limit 100')
    .all();
  return NextResponse.json({ players });
}
