import { ExternalLink } from "lucide-react";
import { author } from "@/config/author";

export function SiteFooter() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto grid max-w-3xl gap-4 px-4 py-8 text-sm sm:grid-cols-2">
        <div className="grid gap-1">
          <p className="font-medium">Academic research study</p>
          <p className="text-muted-foreground">Voluntary. Your details are used only for this study and are never shared.</p>
        </div>
        <div className="grid gap-1 sm:justify-items-end">
          <p className="font-medium">
            {author.name} <span className="font-normal text-muted-foreground">· {author.role}</span>
          </p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
            {author.links.map((l) => (
              <li key={l.href}>
                <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline" data-track={`footer_${l.label.toLowerCase()}`}>
                  {l.display} <ExternalLink className="size-3" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
