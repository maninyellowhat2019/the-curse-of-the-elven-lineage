import Link from "@/components/navigation-progress";
import {pageHref} from "@/lib/pagination";
export function Pagination({path,filters,page,hasNext}:{path:string;filters:Record<string,string|null|undefined>;page:number;hasNext:boolean}){
 if(page===1&&!hasNext)return null;
 const cls="rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm text-ink hover:border-accent/50";
 return <nav aria-label="Страницы списка" className="flex items-center justify-between gap-2">
  {page>1?<Link href={pageHref(path,filters,page-1)} className={cls}>← Назад</Link>:<span/>}
  <span className="text-sm text-muted">Страница {page}</span>
  {hasNext?<Link href={pageHref(path,filters,page+1)} className={cls}>Далее →</Link>:<span/>}
 </nav>;
}
