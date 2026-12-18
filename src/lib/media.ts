import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { ALLOWED_MIME_TYPES, BLUEPRINT_LIMITS } from '../constants/assets';
import type { AttachmentDoc, MessageType } from '../types/chat';
import { db, handleFirestoreError, OperationType } from './firebase';

export function validateUploadFile(
  file: File,
  options?: { imagesOnly?: boolean },
): { valid: boolean; error?: string; kind: MessageType } {
  if (!file) {
    return { valid: false, error: 'No file selected.', kind: 'file' };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected file is empty.', kind: 'file' };
  }
  if (file.size > BLUEPRINT_LIMITS.maxAttachmentBytes) {
    return {
      valid: false,
      error: `File exceeds the ${Math.round(BLUEPRINT_LIMITS.maxAttachmentBytes / (1024 * 1024))} MB limit.`,
      kind: 'file',
    };
  }
  const mime = file.type || 'application/octet-stream';
  if (options?.imagesOnly) {
    if (!mime.startsWith('image/') || !ALLOWED_MIME_TYPES.has(mime)) {
      return {
        valid: false,
        error: 'Only chat messages and photos (JPG, PNG, WebP, GIF) are allowed.',
        kind: 'image',
      };
    }
    return { valid: true, kind: 'image' };
  }
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    return {
      valid: false,
      error: 'Unsupported file type. Allowed: images, MP4/WebM video, PDF, TXT, CSV, Office docs, ZIP.',
      kind: 'file',
    };
  }
  if (mime.startsWith('image/')) return { valid: true, kind: 'image' };
  if (mime.startsWith('video/')) return { valid: true, kind: 'video' };
  return { valid: true, kind: 'file' };
}

export async function compressAvatarImage(file: File, maxDim = 320): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Profile photo must be an image (JPG, PNG, or WebP).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be under 5 MB.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/webp', 0.84);
        if (dataUrl.length > 220000) {
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          resolve(dataUrl);
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read file.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export async function uploadConversationAttachment(
  conversationId: string,
  uploaderId: string,
  file: File,
): Promise<{
  attachmentId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  messageType: MessageType;
}> {
  const check = validateUploadFile(file);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid file.');
  }

  let dataUrl = await readFileAsDataURL(file);
  if (check.kind === 'image' && file.type !== 'image/gif' && dataUrl.length > BLUEPRINT_LIMITS.chunkCharLimit) {
    dataUrl = await compressAvatarImage(file, 1200);
  }

  const safeName = file.name.replace(/[^\w.\-() ]+/g, '_').slice(0, 180) || 'attachment';
  const attachmentId = `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const attPath = `conversations/${conversationId}/attachments/${attachmentId}`;

  try {
    const batch = writeBatch(db);
    const attRef = doc(db, 'conversations', conversationId, 'attachments', attachmentId);

    if (dataUrl.length <= BLUEPRINT_LIMITS.chunkCharLimit) {
      batch.set(attRef, {
        id: attachmentId,
        conversationId,
        uploaderId,
        fileName: safeName,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        chunkCount: 0,
        inlineData: dataUrl,
        createdAt: serverTimestamp(),
      });
    } else {
      const chunks: string[] = [];
      for (let i = 0; i < dataUrl.length; i += BLUEPRINT_LIMITS.chunkCharLimit) {
        chunks.push(dataUrl.slice(i, i + BLUEPRINT_LIMITS.chunkCharLimit));
      }
      if (chunks.length > 8) {
        throw new Error('Encoded file is too large to upload. Please select a smaller file.');
      }
      batch.set(attRef, {
        id: attachmentId,
        conversationId,
        uploaderId,
        fileName: safeName,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        chunkCount: chunks.length,
        createdAt: serverTimestamp(),
      });
      chunks.forEach((chunkData, index) => {
        const chunkRef = doc(
          db,
          'conversations',
          conversationId,
          'attachments',
          attachmentId,
          'chunks',
          `chunk_${index}`,
        );
        batch.set(chunkRef, {
          index,
          uploaderId,
          data: chunkData,
        });
      });
    }

    await batch.commit();
    return {
      attachmentId,
      fileName: safeName,
      mimeType: file.type || 'application/octet-stream',
      fileSize: file.size,
      messageType: check.kind,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, attPath);
  }
}

export async function fetchAttachmentDataUrl(
  conversationId: string,
  attachmentId: string,
): Promise<{ dataUrl: string; meta: AttachmentDoc } | null> {
  const attPath = `conversations/${conversationId}/attachments/${attachmentId}`;
  try {
    const attRef = doc(db, 'conversations', conversationId, 'attachments', attachmentId);
    const snap = await getDoc(attRef);
    if (!snap.exists()) return null;
    const meta = snap.data() as AttachmentDoc;
    if (meta.inlineData) {
      return { dataUrl: meta.inlineData, meta };
    }
    const chunksQuery = query(
      collection(db, 'conversations', conversationId, 'attachments', attachmentId, 'chunks'),
      orderBy('index', 'asc'),
    );
    const chunkSnaps = await getDocs(chunksQuery);
    const combined = chunkSnaps.docs.map((d) => String(d.data().data || '')).join('');
    return { dataUrl: combined, meta };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, attPath);
  }
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
