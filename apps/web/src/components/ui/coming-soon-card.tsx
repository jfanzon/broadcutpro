import { Clock03Icon, LockKeyIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@/utils/ui";

export function ComingSoonCard({
	title,
	description,
	className,
}: {
	title: string;
	description: string;
	className?: string;
}) {
	return (
		<section
			aria-label={`${title}, coming soon`}
			className={cn(
				"border-border bg-card/60 flex flex-col gap-3 rounded-lg border p-4",
				className,
			)}
		>
			<div className="flex items-center justify-between gap-3">
				<h3 className="text-sm font-medium">{title}</h3>
				<span className="border-border bg-muted text-muted-foreground inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[0.65rem]">
					<HugeiconsIcon icon={Clock03Icon} className="size-3" />
					Coming soon
				</span>
			</div>
			<p className="text-muted-foreground text-xs leading-relaxed">
				{description}
			</p>
			<button
				type="button"
				disabled
				className="border-border bg-muted/40 text-muted-foreground flex h-8 cursor-not-allowed items-center justify-center gap-2 rounded-md border text-xs opacity-70"
			>
				<HugeiconsIcon icon={LockKeyIcon} className="size-3.5" />
				Unavailable in this build
			</button>
		</section>
	);
}
