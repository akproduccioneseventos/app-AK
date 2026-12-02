import fs from 'fs';
import path from 'path';
import { describe, it, expect } from '@jest/globals';

describe('el-cliente-no-ve-lenguaje-interno', () => {
  it('los archivos públicos no contienen menciones de lenguaje interno técnico', () => {
    const relativePaths = [
      'src/components/invitacion/portada-slide.tsx',
      'src/components/crm/crm--comercial-360.tsx',
    ];

    for (const relPath of relativePaths) {
      const filePath = path.join(process.cwd(), relPath);
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        expect(content).not.toContain('Firebase');
        expect(content).not.toContain('wfolio');
        expect(content).not.toContain('sin aspecto de catalogo interno');
        expect(content).not.toContain('PR #445');
      }
    }
  });
});
