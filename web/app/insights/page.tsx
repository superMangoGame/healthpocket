"use client";

import { CombinedAdvice } from "@/components/CombinedAdvice";
import { HealthChat } from "@/components/HealthChat";
import { useProfiles } from "@/components/ProfileProvider";

export default function InsightsPage() {
  const { activeProfile, activeProfileId } = useProfiles();
  return (
    <div className="insights-page">
      <HealthChat
        profileId={activeProfileId}
        profileName={activeProfile?.name || "当前档案"}
        aboveThread={<CombinedAdvice key={activeProfileId} profileId={activeProfileId} />}
      />
    </div>
  );
}
