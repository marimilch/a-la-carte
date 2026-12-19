import { createClient } from '@supabase/supabase-js';
import { IMAGE_BUCKET, SUPABASE_KEY, SUPABASE_URL } from './config.ts';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
	auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

export function imageUrl(path: string | null | undefined): string | null {
	if (!path) return null;
	return supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Shrinks a phone photo (often 4000px+) to something sensible before upload. */
export async function uploadImage(file: File): Promise<string> {
	const bitmap = await createImageBitmap(file);
	const max = 1600;
	const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(bitmap.width * scale);
	canvas.height = Math.round(bitmap.height * scale);
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	const blob = await new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(b) => (b ? resolve(b) : reject(new Error('Das Bild konnte nicht verarbeitet werden'))),
			'image/jpeg',
			0.82
		)
	);
	const path = `${crypto.randomUUID()}.jpg`;
	const { error } = await supabase.storage
		.from(IMAGE_BUCKET)
		.upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
	if (error) throw error;
	return path;
}

export async function deleteImage(path: string | null | undefined) {
	if (path) await supabase.storage.from(IMAGE_BUCKET).remove([path]);
}
