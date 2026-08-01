import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { extractProfileFromText } from '@/lib/resumeExtractor';

export const runtime = 'nodejs';

const ACTIVE_PATH = path.join(process.cwd(), 'fixtures', 'resume.active.json');

/**
 * POST /api/resume/analyze
 * - multipart/form-data (file=PDF)  → PDF 텍스트 추출
 * - application/json ({ notionUrl }) → 노션 페이지 fetch(공개 페이지)
 * 추출 텍스트 → 프로필 → fixtures/resume.active.json 저장 (이후 매칭 기준이 됨)
 */
export async function POST(req: NextRequest) {
  try {
    const ctype = req.headers.get('content-type') || '';
    let text = '';
    let source = '';

    if (ctype.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('file') as File | null;
      if (!file) {
        return NextResponse.json({ ok: false, error: { code: 'E_NO_FILE', message: 'PDF 파일이 없습니다.' } }, { status: 400 });
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const tmp = path.join(os.tmpdir(), `resume_${Date.now()}.pdf`);
      fs.writeFileSync(tmp, buf);
      try {
        const bin = fs.existsSync('/opt/homebrew/bin/pdftotext') ? '/opt/homebrew/bin/pdftotext' : 'pdftotext';
        text = execFileSync(bin, ['-layout', tmp, '-'], { encoding: 'utf-8', maxBuffer: 20 * 1024 * 1024 });
      } finally {
        try { fs.unlinkSync(tmp); } catch { /* ignore */ }
      }
      source = `pdf:${file.name}`;
    } else {
      const body = await req.json().catch(() => ({} as any));
      const url: string = body.notionUrl || body.url || '';
      if (!url) {
        return NextResponse.json({ ok: false, error: { code: 'E_NO_INPUT', message: '노션 링크가 없습니다.' } }, { status: 400 });
      }
      const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } });
      const html = await r.text();
      text = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&[a-z]+;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      source = `notion:${url}`;
      if (text.length < 200) {
        return NextResponse.json(
          { ok: false, error: { code: 'E_NOTION_PRIVATE', message: '노션 페이지 내용을 읽지 못했어요(비공개일 수 있음). 페이지를 "링크가 있는 모든 사용자 보기"로 공개하거나 PDF를 올려주세요.' } },
          { status: 400 }
        );
      }
    }

    if (!text.trim()) {
      return NextResponse.json({ ok: false, error: { code: 'E_EMPTY', message: '이력서 텍스트를 추출하지 못했습니다.' } }, { status: 400 });
    }

    const profile = extractProfileFromText(text);
    profile.source_url = source;
    fs.writeFileSync(ACTIVE_PATH, JSON.stringify(profile, null, 2), 'utf-8');

    return NextResponse.json({ ok: true, data: profile });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[API /resume/analyze]', message);
    return NextResponse.json({ ok: false, error: { code: 'E_ANALYZE', message } }, { status: 500 });
  }
}
