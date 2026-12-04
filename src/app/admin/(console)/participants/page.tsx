import { format } from "date-fns";
import { EmptyState, PageHeader } from "@/components/admin/ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/admin/auth";
import { loadParticipants } from "@/lib/admin/data";
import { pseudonym } from "@/lib/server/participant";

export const metadata = { title: "Participants" };

export default async function ParticipantsPage() {
  await requireAdmin();
  const participants = await loadParticipants();
  return (
    <div className="grid gap-6">
      <PageHeader title="Participants" description={`${participants.length} participants. Name and email are shown to admins only.`} />
      <Alert>
        <AlertTitle>Personal data</AlertTitle>
        <AlertDescription>Names and emails are stored to enforce one submission per email. They are visible only to admins (Row Level Security), are included in the CSV export, and are removed by the retention purge. Analytics tools only ever see the pseudonym.</AlertDescription>
      </Alert>
      {participants.length === 0 ? (
        <EmptyState title="No participants yet" description="A participant is created when someone enters their name and email and starts the questionnaire." />
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Pseudonym</TableHead>
                <TableHead>First seen</TableHead>
                <TableHead>Last seen</TableHead>
                <TableHead className="text-right">Sessions</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {participants.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.full_name ?? "—"}</TableCell>
                  <TableCell>{p.email ?? "—"}</TableCell>
                  <TableCell className="font-mono text-xs">{pseudonym(p.id)}</TableCell>
                  <TableCell>{format(new Date(p.created_at), "d MMM yyyy, HH:mm")}</TableCell>
                  <TableCell>{format(new Date(p.last_seen_at), "d MMM yyyy, HH:mm")}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.sessions}</TableCell>
                  <TableCell>{p.completed ? <Badge>Completed</Badge> : <Badge variant="secondary">Not completed</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
