import { createFileRoute } from "@tanstack/react-router";
import { OverviewPanel } from "@/modules/overview/components/overview-panel";

export const Route = createFileRoute("/")({ component: OverviewPanel });
