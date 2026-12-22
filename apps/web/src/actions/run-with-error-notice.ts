export async function runWithErrorNotice({
	operation,
	onError,
	fallbackMessage,
}: {
	operation: () => Promise<void>;
	onError: (message: string) => void;
	fallbackMessage: string;
}): Promise<void> {
	try {
		await operation();
	} catch (error) {
		onError(error instanceof Error ? error.message : fallbackMessage);
	}
}
