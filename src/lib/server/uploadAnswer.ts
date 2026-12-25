import { NextResponse } from 'next/server';
import { cloudinaryProblem, isBadFile } from './cloudinary';

/**
 * Why a file was not stored. The booth sends it again later, except after 400, 413 and 422: those say
 * that the website will never take it (sessionUpload.ts).
 */
export const notStored = (status: number, error: string) => NextResponse.json({ error, url: null }, { status });

export function uploadFailed(err: unknown) {
  console.warn('[Upload route]', cloudinaryProblem(err));
  return isBadFile(err) ? notStored(422, 'Refused: file') : notStored(502, 'Upload failed');
}
