import {ActionProgress} from "@/components/navigation-progress";
import {Star} from "lucide-react";
import {setNoteFavoriteAction} from "@/lib/actions/notes";
import {PendingButton} from "@/components/pending-button";
export function FavoriteButton({id,favorite}:{id:string;favorite:boolean}){
 return <form action={setNoteFavoriteAction}><ActionProgress/><input type="hidden" name="id" value={id}/><input type="hidden" name="favorite" value={String(!favorite)}/><PendingButton className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 py-2 text-xs text-muted hover:text-accent" aria-pressed={favorite}><Star className={"size-4 "+(favorite?"fill-current text-accent":"")}/>{favorite?"В избранном":"В избранное"}</PendingButton></form>;
}
