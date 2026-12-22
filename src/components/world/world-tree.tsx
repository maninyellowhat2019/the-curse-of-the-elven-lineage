import Link from "@/components/navigation-progress";
import { ChevronRight } from "lucide-react";
import type { WorldTreeNode } from "@/lib/world";
import { WorldTypeIcon } from "./world-badge";
import { WorldLinkPending } from "./world-link-pending";

function TreeItem({ node, depth }: { node: WorldTreeNode; depth: number }) {
  const hasChildren = node.children.length > 0;
  const link = (
    <Link prefetch={false}
      href={`/world/${node.id}`}
      className="flex min-w-0 items-center gap-1.5 rounded-lg px-1 py-1 text-sm text-zinc-400 transition hover:bg-panel-2 hover:text-zinc-100"
    >
      <WorldTypeIcon type={node.type} className="size-3.5 shrink-0 text-zinc-500" />
      <span className="min-w-0 break-words">{node.title}</span>
      <WorldLinkPending />
    </Link>
  );

  if (!hasChildren) {
    return <li>{link}</li>;
  }

  return (
    <li>
      {link}
      <details open={depth < 1} className="group ml-2">
        <summary className="flex cursor-pointer list-none items-center gap-1 py-1 text-xs text-muted [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3.5 shrink-0 transition group-open:rotate-90" />
          <span>Ветвь ({node.children.length})</span>
        </summary>
        <ul className="ml-[7px] space-y-0.5 border-l border-line pl-2">
          {node.children.map((child) => <TreeItem key={child.id} node={child} depth={depth + 1} />)}
        </ul>
      </details>
    </li>
  );
}

export function WorldTree({ nodes }: { nodes: WorldTreeNode[] }) {
  if (nodes.length === 0) {
    return <p className="text-sm text-zinc-500">Пока нет видимых статей в дереве мира.</p>;
  }

  return (
    <ul className="space-y-0.5">
      {nodes.map((node) => (
        <TreeItem key={node.id} node={node} depth={0} />
      ))}
    </ul>
  );
}
