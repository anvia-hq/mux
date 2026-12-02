import {
  IconBrandAirtable,
  IconBrandAsana,
  IconBrandAws,
  IconBrandBitbucket,
  IconBrandCloudflare,
  IconBrandDiscord,
  IconBrandDocker,
  IconBrandDropbox,
  IconBrandFigma,
  IconBrandGithub,
  IconBrandGitlab,
  IconBrandGmail,
  IconBrandGoogle,
  IconBrandGoogleDrive,
  IconBrandJira,
  IconBrandMongodb,
  IconBrandMysql,
  IconBrandNotion,
  IconBrandOpenai,
  IconBrandSentry,
  IconBrandSlack,
  IconBrandStripe,
  IconBrandSupabase,
  IconBrandTrello,
  IconBrandVercel,
  IconBrandX,
  IconBrandYoutube,
  IconBrandZapier,
  IconBrandZoom,
  type Icon,
} from "@tabler/icons-react";
import { useState } from "react";

const BRANDS: ReadonlyArray<{ match: string; icon: Icon }> = [
  { match: "github", icon: IconBrandGithub },
  { match: "gitlab", icon: IconBrandGitlab },
  { match: "bitbucket", icon: IconBrandBitbucket },
  { match: "notion", icon: IconBrandNotion },
  { match: "slack", icon: IconBrandSlack },
  { match: "figma", icon: IconBrandFigma },
  { match: "stripe", icon: IconBrandStripe },
  { match: "gmail", icon: IconBrandGmail },
  { match: "drive", icon: IconBrandGoogleDrive },
  { match: "google", icon: IconBrandGoogle },
  { match: "vercel", icon: IconBrandVercel },
  { match: "supabase", icon: IconBrandSupabase },
  { match: "discord", icon: IconBrandDiscord },
  { match: "aws", icon: IconBrandAws },
  { match: "jira", icon: IconBrandJira },
  { match: "openai", icon: IconBrandOpenai },
  { match: "sentry", icon: IconBrandSentry },
  { match: "docker", icon: IconBrandDocker },
  { match: "asana", icon: IconBrandAsana },
  { match: "trello", icon: IconBrandTrello },
  { match: "airtable", icon: IconBrandAirtable },
  { match: "zapier", icon: IconBrandZapier },
  { match: "cloudflare", icon: IconBrandCloudflare },
  { match: "mongo", icon: IconBrandMongodb },
  { match: "mysql", icon: IconBrandMysql },
  { match: "twitter", icon: IconBrandX },
  { match: "youtube", icon: IconBrandYoutube },
  { match: "dropbox", icon: IconBrandDropbox },
  { match: "zoom", icon: IconBrandZoom },
];

const monogramOf = (name: string): string => {
  const words = name
    .replace(/[^a-zA-Z0-9 ]/g, " ")
    .trim()
    .split(/\s+/);

  if (words.length >= 2) {
    return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase();
  }

  const initials = (words[0] ?? "").slice(0, 2).toUpperCase();

  return initials.length > 0 ? initials : "?";
};

const BOX_SIZE = { sm: "size-6", md: "size-10", lg: "size-11" } as const;

const BRAND_ICON_SIZE = { sm: 14, md: 22, lg: 24 } as const;

interface SourceMarkProps {
  slug: string;
  name: string;
  hint?: string;
  iconUrl?: string | null;
  size?: "sm" | "md" | "lg";
  muted?: boolean;
}

export function SourceMark({
  slug,
  name,
  hint = "",
  iconUrl = null,
  size = "md",
  muted = false,
}: SourceMarkProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const haystack = `${slug} ${name} ${hint}`.toLowerCase();
  const brand = BRANDS.find((entry) => haystack.includes(entry.match));
  const box = BOX_SIZE[size];

  if (iconUrl && failedUrl !== iconUrl) {
    return (
      <img
        src={iconUrl}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailedUrl(iconUrl)}
        className={`${box} shrink-0 rounded-md object-contain transition-[filter,opacity] duration-300 ${muted ? "opacity-50 grayscale group-hover:opacity-100 group-hover:grayscale-0" : ""}`}
      />
    );
  }

  if (brand) {
    const BrandIcon = brand.icon;

    return (
      <span
        className={`flex ${box} shrink-0 items-center justify-center rounded-md border border-border bg-background`}
      >
        <BrandIcon size={BRAND_ICON_SIZE[size]} stroke={1.6} className="text-foreground" />
      </span>
    );
  }

  return (
    <span
      className={`flex ${box} shrink-0 items-center justify-center rounded-md border border-border bg-muted font-mono font-semibold text-foreground ${size === "sm" ? "text-[0.625rem]" : "text-sm"}`}
    >
      {monogramOf(name)}
    </span>
  );
}
