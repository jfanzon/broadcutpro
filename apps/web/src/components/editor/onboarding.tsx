"use client";
import { useLocalStorage } from "@/services/storage/use-local-storage";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogTitle } from "@/components/ui/dialog";

export function Onboarding() {
  const [seen,setSeen]=useLocalStorage({key:"broadcutOnboarding",defaultValue:false});
  const close=()=>setSeen({value:true});
  return <Dialog open={!seen} onOpenChange={close}>
    <DialogContent className="sm:max-w-[425px]">
      <DialogTitle>Welcome to BroadCut Pro</DialogTitle>
      <DialogBody>
        <p className="mb-4 text-sm text-muted-foreground">Import your footage, arrange layers on the timeline, and use Broadcast Essentials for news editing tools.</p>
        <Button onClick={close}>Start editing</Button>
      </DialogBody>
    </DialogContent>
  </Dialog>;
}
