import { isFileNotFoundError } from '@/lib/error-utils';

import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { verifyPortalSession } from '@/lib/security/portal-session';
import { requireEventPermission, PERMISOS } from '@/lib/auth/event-access';
import { verifySession } from '@/lib/auth/session-token';
import { dbAdmin } from '@/lib/firebase/server';

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ fiestaId: string; filename: string }> }
) {
  const params = await props.params;
  const { fiestaId, filename } = params;

  if (!fiestaId || !filename) {
    return new NextResponse('Fiesta ID and Filename are required', { status: 400 });
  }

  // Sanitize to prevent directory traversal
  const safeFiestaId = path.basename(fiestaId);
  const safeFilename = path.basename(filename);
  if (safeFiestaId !== fiestaId || safeFilename !== filename) {
    return new NextResponse('Invalid path segments', { status: 400 });
  }

  const session = await verifySession();
  const hasSession = session.success && !!session.user;

  let hasAccess = false;
  if (await verifyPortalSession(fiestaId)) {
    hasAccess = true;
  } else if (hasSession) {
    try {
      await requireEventPermission(fiestaId, [PERMISOS.ORGANIZACION, PERMISOS.NOCHE, PERMISOS.ADMINISTRACION]);
      hasAccess = true;
    } catch {
      hasAccess = false;
    }
  }

  if (!hasAccess) {
    // Check if there is an approved public photo in this gallery matching this filename
    try {
      if (!dbAdmin) {
        return NextResponse.json({ error: 'Base no disponible' }, { status: 503 });
      }
      const snapshot = await dbAdmin
        .collection('social_gallery')
        .where('fiestaId', '==', safeFiestaId)
        .where('imageUrl', '>=', '')
        .get();

      const found = snapshot.docs.some((doc: any) => {
        const data = doc.data();
        const imgUrl = String(data.imageUrl || '');
        const status = data.moderationStatus || 'approved';
        if (status === 'hidden') return false;
        return imgUrl.includes(safeFilename);
      });

      if (found) {
        hasAccess = true;
      }
    } catch (err) {
      console.error('[SocialGallery API] Error validating public photo access:', err);
    }
  }

  if (!hasAccess) {
    if (!hasSession) {
      return new NextResponse('Unauthorized', { status: 401 });
    }
    return new NextResponse('Forbidden', { status: 403 });
  }

  const socialGalleryDirectory = path.resolve(process.cwd(), 'src', 'data', 'social-gallery');
  const filePath = path.join(socialGalleryDirectory, safeFiestaId, safeFilename);

  // Final check to ensure the resolved path is within the intended directory
  if (!filePath.startsWith(socialGalleryDirectory)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  try {
    await fs.access(filePath); // Check if file exists
    const fileBuffer = await fs.readFile(filePath);

    // Determine content type from file extension
    let contentType = 'application/octet-stream';
    const ext = path.extname(safeFilename).toLowerCase();
    if (ext === '.jpg' || ext === '.jpeg') contentType = 'image/jpeg';
    else if (ext === '.png') contentType = 'image/png';
    else if (ext === '.gif') contentType = 'image/gif';
    else if (ext === '.mp4') contentType = 'video/mp4';

    const headers = new Headers();
    headers.set('Content-Type', contentType);
    headers.set('Content-Disposition', `inline; filename="${safeFilename}"`);

    return new NextResponse(fileBuffer, { status: 200, headers });
  } catch (error) {
    console.error(`Error serving social gallery file ${safeFilename}:`, error);
    if (isFileNotFoundError(error)) {
      return new NextResponse('File not found', { status: 404 });
    }
    return new NextResponse('Error serving file', { status: 500 });
  }
}
