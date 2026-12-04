import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuestionnaireRunner } from "@/components/questionnaire/questionnaire-runner";
import { questionnaire } from "@/lib/questionnaire";

export const metadata: Metadata = { title: "Questionnaire", robots: { index: false } };

export function generateStaticParams() {
  return [{ slug: questionnaire.slug }];
}

export default async function QuestionnairePage({ params }: PageProps<"/questionnaire/[slug]">) {
  const { slug } = await params;
  if (slug !== questionnaire.slug) notFound();
  return <QuestionnaireRunner config={questionnaire} />;
}
