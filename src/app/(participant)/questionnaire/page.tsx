import { redirect } from "next/navigation";
import { questionnaire } from "@/lib/questionnaire";

export default function QuestionnaireIndex() {
  redirect(`/questionnaire/${questionnaire.slug}`);
}
