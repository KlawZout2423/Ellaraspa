import type { Metadata } from "next";
import { Reveal } from "@/components/motion";
import { PageHeader, PanelSkeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Contact details, opening hours and booking rules." />
      <div className="max-w-3xl p-5 sm:p-8">
        <Reveal fallback={<PanelSkeleton className="h-96" />}>
          <Content />
        </Reveal>
      </div>
    </>
  );
}

async function Content() {
  await requireOwner();
  return <SettingsForm settings={await getSettings()} />;
}
