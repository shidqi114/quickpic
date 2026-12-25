import { after, NextRequest, NextResponse } from 'next/server';
import { callerOf, demoOpen } from '@/lib/server/caller';
import { cloudinaryProblem, deleteFiles } from '@/lib/server/cloudinary';
import { checkDelete } from '@/lib/server/uploadPolicy';

/** How long a file can still be on its way from a photobox, which stops once it hears of the deletion. */
const LATE_MS = 30_000;
export const maxDuration = 60;

const answer = (status: number, error?: string) => NextResponse.json(error ? { error } : { deleted: true }, { status });

/** Deletes one session's photos, clips and GIF. For people whose Role opens the Gallery; never for booths. */
export async function DELETE(req: NextRequest) {
  try {
    const caller = demoOpen() ? { ownerId: 'demo', opens: async () => true } : await callerOf(req);
    if (!caller) return answer(401, 'Sign in first');
    if (!(await caller.opens('gallery'))) return answer(403, 'Not allowed');

    const files = checkDelete((await req.json().catch(() => null)) ?? {}, caller.ownerId);
    if (typeof files === 'string') return answer(400, `Refused: ${files}`);

    await deleteFiles(files);
    after(async () => {
      await new Promise((done) => setTimeout(done, LATE_MS));
      await deleteFiles(files).catch((err) => console.warn('[Photos route] Late files not deleted:', cloudinaryProblem(err)));
    });
    return answer(200);
  } catch (err) {
    console.warn('[Photos route] Delete failed:', cloudinaryProblem(err));
    return answer(502, 'Not deleted');
  }
}
