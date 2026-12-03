/** @jest-environment jsdom */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { SocialConnection } from '@/types/settings';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
if (typeof (globalThis as any).ResizeObserver === 'undefined') {
  (globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

let savedPostsStore: any[] = [];
const mockPublishPostInternal = jest.fn();

jest.mock('server-only', () => ({}));

jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: any) => React.createElement('img', { alt: props.alt ?? '', ...props }),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...props }: any) => React.createElement('a', { href, ...props }, children),
}));

jest.mock('@/lib/auth/require-session', () => ({
  requirePermiso: jest.fn(async () => ({ ok: true, user: { userId: 'u_1' } })),
}));

jest.mock('@/lib/data-service', () => ({
  readData: jest.fn(async (file: string, fallback: any) =>
    file === 'social-media-posts.json' ? JSON.parse(JSON.stringify(savedPostsStore)) : fallback,
  ),
  readDataConDetalle: jest.fn(async (file: string, fallback: any) => ({
    valor: file === 'social-media-posts.json' ? JSON.parse(JSON.stringify(savedPostsStore)) : fallback,
    huboFalla: false,
  })),
  writeData: jest.fn(async (file: string, data: any[]) => {
    if (file === 'social-media-posts.json') {
      savedPostsStore = JSON.parse(JSON.stringify(data));
    }
    return true;
  }),
}));

jest.mock('@/lib/presencia-digital/publicador', () => ({
  publishPostInternal: (...args: any[]) => mockPublishPostInternal(...args),
}));

jest.mock('@/app/actions/fiesta-actual', () => ({
  getFiestaActual: jest.fn(async () => null),
  getHistorialFiestas: jest.fn(async () => []),
}));

jest.mock('@/app/actions/social-connections', () => ({
  getSocialConnectionsPublicas: jest.fn(async () => []),
}));

jest.mock('@/components/ui/select', () => {
  const ReactLocal = require('react');
  return {
    Select: ({ value, onValueChange, children }: any) =>
      ReactLocal.createElement(
        'select',
        {
          'data-testid': 'mock-select',
          value: value ?? '',
          onChange: (e: any) => onValueChange?.(e.target.value),
        },
        children,
      ),
    SelectTrigger: ({ children }: any) => ReactLocal.createElement(ReactLocal.Fragment, null, children),
    SelectValue: () => null,
    SelectContent: ({ children }: any) => ReactLocal.createElement(ReactLocal.Fragment, null, children),
    SelectItem: ({ value, children }: any) =>
      ReactLocal.createElement('option', { value }, children),
  };
});

jest.mock('@/app/actions/social-media', () => {
  const actual = jest.requireActual('@/app/actions/social-media');
  return {
    ...actual,
    saveSocialPost: jest.fn((...args: any[]) => actual.saveSocialPost(...args)),
    publicarPosteoAhoraAction: jest.fn((...args: any[]) => actual.publicarPosteoAhoraAction(...args)),
  };
});

import * as socialMediaActions from '@/app/actions/social-media';
import { NewPostDialog } from '@/components/social-media/NewPostDialog';

describe('Orden 385 B3 — elegir "Publicado" al crear guarda como Programado y llama al publicador', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    savedPostsStore = [];
  });

  it('saveSocialPost nunca crea un post nuevo con status "Publicado": lo guarda como "Programado"', async () => {
    const fd = new FormData();
    fd.append('platform', 'Facebook');
    fd.append('isGeneralCampaign', 'true');
    fd.append('publishDate', new Date().toISOString());
    fd.append('text', 'Posteo de prueba');
    fd.append('status', 'Publicado');

    const res = await socialMediaActions.saveSocialPost(fd);
    expect(res.success).toBe(true);
    expect(res.post?.status).toBe('Programado');
    expect(savedPostsStore[0].status).toBe('Programado');
  });

  it('desde NewPostDialog, elegir "Publicado" guarda como Programado, llama a publicarPosteoAhoraAction y si la red falla no queda Publicado', async () => {
    const saveMock = socialMediaActions.saveSocialPost as jest.Mock;
    const pubMock = socialMediaActions.publicarPosteoAhoraAction as jest.Mock;

    mockPublishPostInternal.mockResolvedValueOnce({
      success: false,
      failedPlatforms: [{ platform: 'Facebook', reason: 'Token expirado' }],
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    let root: Root | null = null;

    const initialConnections: SocialConnection[] = [
      { platform: 'Facebook', isConnected: true },
    ];

    await act(async () => {
      root = createRoot(container);
      root.render(
        React.createElement(NewPostDialog, {
          isOpen: true,
          onPostCreated: jest.fn(),
          initialConnections,
        }),
      );
    });

    const selectEl = document.body.querySelector('select[data-testid="mock-select"]') as HTMLSelectElement;
    expect(selectEl).not.toBeNull();
    await act(async () => {
      selectEl.value = 'Publicado';
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const textArea = document.body.querySelector('textarea#text') as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')!.set!;
      setter.call(textArea, 'Fiesta inolvidable en Salto');
      textArea.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const form = document.body.querySelector('form')!;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(saveMock).toHaveBeenCalledTimes(1);
    const sentFormData = saveMock.mock.calls[0][0] as FormData;
    expect(sentFormData.get('status')).toBe('Programado');

    expect(pubMock).toHaveBeenCalledTimes(1);
    expect(mockPublishPostInternal).toHaveBeenCalledTimes(1);
    expect(savedPostsStore[0].status).toBe('Programado');
    expect(savedPostsStore[0].status).not.toBe('Publicado');

    const banner = document.body.querySelector('[role="status"]')?.textContent || '';
    expect(banner).toContain('Token expirado');

    await act(async () => {
      root?.unmount();
    });
    container.remove();
  });
});
