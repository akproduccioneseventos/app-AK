import { generarLlmsTxt } from '@/lib/seo/llms-txt';

export const dynamic = 'force-dynamic';

export async function GET() {
  return new Response(generarLlmsTxt(), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
