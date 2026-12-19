export const toast = $state({ message: '', error: false });
let timer: ReturnType<typeof setTimeout>;

export function notify(message: string, error = false) {
	toast.message = message;
	toast.error = error;
	clearTimeout(timer);
	timer = setTimeout(() => (toast.message = ''), error ? 5000 : 2500);
}

/** Runs an action and shows any error as a toast instead of failing silently. */
export async function attempt<T>(fn: () => Promise<T>, success?: string): Promise<T | undefined> {
	try {
		const result = await fn();
		if (success) notify(success);
		return result;
	} catch (e) {
		notify(e instanceof Error ? e.message : String(e), true);
		return undefined;
	}
}
