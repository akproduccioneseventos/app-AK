import fs from 'fs';
import path from 'path';
import { describe, it, expect } from '@jest/globals';
import { cleanMojibakeString, cleanMojibakeValue } from '@/lib/text/mojibake';

describe('los-nombres-rotos-se-reparan', () => {
  it('repara texto roto de Latin-1 a UTF-8 y es idempotente en segunda pasada', () => {
    const roto = Buffer.from('XV años de Ana', 'utf8').toString('latin1');
    const reparado = cleanMojibakeString(roto);
    expect(reparado).toBe('XV años de Ana');
    expect(cleanMojibakeString(reparado)).toBe('XV años de Ana');
    expect(cleanMojibakeValue({ nombreEvento: roto })).toEqual({ value: { nombreEvento: 'XV años de Ana' }, changed: true });
  });

  it('clean-db exige requireAdminSession y aplica cleanMojibakeValue', () => {
    const routeCode = fs.readFileSync(path.join(process.cwd(), 'src/app/api/admin/clean-db/route.ts'), 'utf8');
    expect(routeCode).toContain('requireAdminSession');
    expect(routeCode).toContain('cleanMojibakeValue');
  });
});
