import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/admin/auth";
import { questionnaire } from "@/lib/questionnaire";

export const metadata = { title: "Questions" };

const TYPE_LABEL: Record<string, string> = {
  short_text: "Short text", long_text: "Long text", single_choice: "Single choice", multiple_choice: "Multiple choice", dropdown: "Dropdown",
  likert: "Likert", yes_no: "Yes / No", number: "Number", date: "Date", rating: "Rating",
};

export default async function QuestionsPage() {
  await requireAdmin();
  const originals = questionnaire.questions.filter((q) => q.origin === "original").length;
  return (
    <div className="grid gap-6">
      <PageHeader title="Questions" description={`${questionnaire.questions.length} questions (${originals} from the paper, ${questionnaire.questions.length - originals} added) in ${questionnaire.sections.length} sections.`} />
      <Alert>
        <AlertTitle>The questionnaire is configuration, not code in components</AlertTitle>
        <AlertDescription>
          Edit <code className="font-mono text-xs">src/config/questionnaire.ts</code>. Any change to wording, options or rules creates a new immutable questionnaire version in the database; existing responses keep the wording they were answered with.
        </AlertDescription>
      </Alert>
      {questionnaire.sections.map((s) => (
        <Card key={s.id}>
          <CardHeader>
            <CardTitle className="text-base">{s.title}</CardTitle>
            <CardDescription>{s.description}</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Question</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Variable</TableHead>
                  <TableHead>Maps to</TableHead>
                  <TableHead>Source</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {questionnaire.questions.filter((q) => q.sectionId === s.id).map((q) => (
                  <TableRow key={q.id}>
                    <TableCell className="tabular-nums text-muted-foreground">{questionnaire.questions.indexOf(q) + 1}</TableCell>
                    <TableCell className="max-w-md">
                      <Link href={`/admin/questions/${q.id}`} className="font-medium underline-offset-4 hover:underline">{q.text}</Link>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {!q.required ? <Badge variant="outline">Optional</Badge> : null}
                        {q.showIf ? <Badge variant="outline">Conditional</Badge> : null}
                      </div>
                      {q.rationale ? <p className="mt-2 text-xs text-muted-foreground">{q.rationale}</p> : null}
                    </TableCell>
                    <TableCell>{TYPE_LABEL[q.type]}</TableCell>
                    <TableCell>{q.variable}</TableCell>
                    <TableCell>{q.objectives.join("; ")}</TableCell>
                    <TableCell>{q.origin === "original" ? <Badge variant="secondary">Paper Q{q.originalNumber}</Badge> : <Badge>Added</Badge>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
