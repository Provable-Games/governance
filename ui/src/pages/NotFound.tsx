import { Link } from "react-router-dom";
import { Skull } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/gov/States";
import { Panel } from "@/components/gov/Panel";

export function NotFound({
  title = "Page not found",
  description = "This path leads nowhere. The page may have moved, or the link is mistyped.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <Panel>
      <EmptyState
        icon={Skull}
        title={title}
        description={description}
        action={
          <Button asChild>
            <Link to="/">Back to proposals</Link>
          </Button>
        }
      />
    </Panel>
  );
}
