"use client";

import { Separator } from "@/components/ui/separator";
import {
	type Tab,
	useAssetsPanelStore,
} from "@/components/editor/panels/assets/assets-panel-store";
import { TabBar } from "./tabbar";
import { Captions } from "@/subtitles/components/assets-view";
import { MediaView } from "./views/assets";
import { SettingsView } from "./views/settings";
import { SoundsView } from "@/sounds/components/assets-view";
import { StickersView } from "@/stickers/components/assets-view";
import { EffectsView } from "@/effects/components/assets-view";
import { AiPanel } from "@/broadcast/ai-panel";
import { LowerThirdPanel } from "@/broadcast/lower-thirds-panel";
import { BroadcastWorkspace } from "@/broadcast/workspace";
import { MotionPanel } from "@/broadcast/motion-panel";
import { TextWorkspace } from "@/broadcast/text-workspace";
import { ComingSoonCard } from "@/components/ui/coming-soon-card";

export function AssetsPanel() {
	const { activeTab } = useAssetsPanelStore();

	const viewMap: Record<Tab, React.ReactNode> = {
		ai: <AiPanel />,
		lowerThirds: <LowerThirdPanel />,
		media: <MediaView />,
		sounds: <SoundsView />,
		text: <TextWorkspace />,
		stickers: <StickersView />,
		effects: <EffectsView />,
		transitions: <MotionPanel />,
		captions: <Captions />,
		adjustment: (
			<div className="p-4">
				<ComingSoonCard
					title="Adjustment workspace"
					description="Dedicated project-wide color controls are being prepared. Clip effects remain available in Effects."
				/>
			</div>
		),
		settings: <SettingsView />,
		broadcast: <BroadcastWorkspace />,
	};

	return (
		<div className="panel bg-background flex h-full rounded-sm border overflow-hidden">
			<TabBar />
			<Separator orientation="vertical" />
			<div className="flex-1 overflow-hidden">{viewMap[activeTab]}</div>
		</div>
	);
}
