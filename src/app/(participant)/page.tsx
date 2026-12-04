import { Clock, Lock, Target, Users } from "lucide-react";
import { StartForm } from "@/components/questionnaire/start-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { study } from "@/config/study";
import { questionnaire } from "@/lib/questionnaire";

export default function LandingPage() {
  return (
    <div className="grid gap-8">
      <section className="grid gap-4">
        <p className="text-sm font-medium uppercase tracking-wide text-primary">Research survey</p>
        <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">{study.title}</h1>
        <p className="text-lg text-muted-foreground">{study.intro}</p>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <InfoCard icon={<Target className="size-5" />} title="Purpose of the study">
          {study.purpose}
        </InfoCard>
        <InfoCard icon={<Users className="size-5" />} title="Who can take part">
          {study.participants}
        </InfoCard>
        <InfoCard icon={<Clock className="size-5" />} title="Time needed">
          About {study.estimatedMinutes} minutes. Up to {questionnaire.questions.length} questions; fewer if you do not use AI for documentation. Your unfinished answers stay saved on this device, so you can close the page and continue later with the same email.
        </InfoCard>
        <InfoCard icon={<Lock className="size-5" />} title="Your details">
          We ask for your name and email only to prevent duplicate submissions. They are never shared or sent to analytics tools, and results are reported only in aggregate.
        </InfoCard>
      </div>

      <Card>
        <CardContent className="grid gap-5">
          <p className="text-sm text-muted-foreground">
            {study.consentPoints.join(" ")} <strong className="text-foreground">By starting, you agree to take part.</strong>
          </p>
          <StartForm slug={questionnaire.slug} />
        </CardContent>
      </Card>
    </div>
  );
}

function InfoCard({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <Card className="gap-3">
      <CardHeader className="flex flex-row items-center gap-2">
        <span className="text-primary" aria-hidden>{icon}</span>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">{children}</CardContent>
    </Card>
  );
}
